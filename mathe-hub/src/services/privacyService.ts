import {
  AuditAction,
  PrivacyRequestStatus,
  PrivacyRequestType,
  UserRole,
  UserStatus,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import {
  LEGAL_PLACEHOLDERS,
  PRIVACY_VERSION,
  TERMS_VERSION,
  CASINO_FEATURE,
  LEGAL_MIN_AGE_PLACEHOLDER,
} from "../legal/versions.js";
import { env } from "../config/env.js";
import { hashIp, hashPassword, verifyPassword } from "../security/crypto.js";
import { randomBytes } from "node:crypto";
import { writeAuditLog } from "./auditService.js";

const acceptSchema = z.object({
  termsAccepted: z.literal(true),
  privacyAccepted: z.literal(true),
  ageGroupConfirmed: z.literal(true),
});

/** Prüft, ob aktuelle Textversionen akzeptiert sind. */
export function needsLegalReaccept(user: {
  termsVersion: string | null;
  privacyVersion: string | null;
}): boolean {
  return user.termsVersion !== TERMS_VERSION || user.privacyVersion !== PRIVACY_VERSION;
}

export async function acceptCurrentLegalVersions(input: {
  userId: string;
  ip: string;
}) {
  const now = new Date();
  await prisma.user.update({
    where: { id: input.userId },
    data: {
      termsVersion: TERMS_VERSION,
      privacyVersion: PRIVACY_VERSION,
      acceptedAt: now,
    },
  });

  await writeAuditLog({
    actorId: input.userId,
    action: AuditAction.terms_accepted,
    targetType: "user",
    targetId: input.userId,
    detail: `Zustimmung ${TERMS_VERSION} / ${PRIVACY_VERSION}`,
    ipHash: hashIp(input.ip),
  });
}

/** Export der eigenen Daten (JSON-fähig). */
export async function exportOwnData(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      username: true,
      role: true,
      status: true,
      createdAt: true,
      lastLogin: true,
      lastSeenAt: true,
      lastOnlineAt: true,
      currentArea: true,
      currentGame: true,
      termsVersion: true,
      privacyVersion: true,
      acceptedAt: true,
      ageGroupConfirmed: true,
      ageConfirmedAt: true,
      totalPlaytimeMinutes: true,
      registrationKey: { select: { label: true, usedAt: true, createdAt: true } },
      wallet: { select: { coins: true, gems: true, updatedAt: true } },
      inventory: {
        select: {
          amount: true,
          item: { select: { name: true, rarity: true } },
        },
      },
      warnings: {
        select: { reason: true, severity: true, state: true, createdAt: true, acknowledgedAt: true },
      },
      mutes: {
        select: { reason: true, state: true, startsAt: true, endsAt: true, createdAt: true },
      },
      bans: {
        select: {
          reason: true,
          category: true,
          permanent: true,
          state: true,
          startsAt: true,
          endsAt: true,
          createdAt: true,
        },
      },
      activityEvents: {
        orderBy: { createdAt: "desc" },
        take: 500,
        select: { type: true, detail: true, createdAt: true },
      },
      economyTransactions: {
        orderBy: { createdAt: "desc" },
        take: 500,
        select: {
          assetType: true,
          delta: true,
          balanceAfter: true,
          reason: true,
          source: true,
          createdAt: true,
        },
      },
      sessions: {
        where: { revokedAt: null },
        select: {
          createdAt: true,
          lastSeenAt: true,
          expiresAt: true,
          userAgent: true,
        },
      },
    },
  });

  await writeAuditLog({
    actorId: userId,
    action: AuditAction.privacy_export,
    targetType: "user",
    targetId: userId,
    detail: "Datenexport durch Nutzer",
    ipHash: null,
  });

  return {
    exportedAt: new Date().toISOString(),
    notice: "Passwort-Hashes und TOTP-Geheimnisse sind nicht enthalten.",
    data: user,
  };
}

/**
 * Selbstlöschung: Sessions beenden, Username anonymisieren, sensible Felder leeren,
 * Wallet auf 0, Inventar löschen. Audit/Ledger bleiben ohne Personenbezug soweit möglich.
 */
export async function deleteOwnAccount(input: {
  userId: string;
  password: string;
  ip: string;
}) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: input.userId },
  });

  if (user.role !== UserRole.user) {
    throw new Error("Admin-Konten koennen so nicht geloescht werden.");
  }

  if (!(await verifyPassword(user.passwordHash, input.password))) {
    throw new Error("Passwort falsch.");
  }

  const anonName = `geloescht_${user.id.slice(-8)}`;
  const now = new Date();
  // Ungueltiger Klartext-Hash vermeiden: zufaelliges, nicht wiederherstellbares Passwort
  const burnedPasswordHash = await hashPassword(randomBytes(32).toString("base64url"));

  await prisma.$transaction(async (tx) => {
    await tx.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: now },
    });

    await tx.inventory.deleteMany({ where: { userId: user.id } });

    await tx.wallet.updateMany({
      where: { userId: user.id },
      data: { coins: 0, gems: 0 },
    });

    await tx.activityEvent.deleteMany({ where: { userId: user.id } });

    await tx.user.update({
      where: { id: user.id },
      data: {
        username: anonName,
        usernameLower: anonName.toLowerCase(),
        passwordHash: burnedPasswordHash,
        status: UserStatus.deleted,
        deletedAt: now,
        currentArea: null,
        currentGame: null,
        currentTabState: null,
        totpSecret: null,
        totpBackupCodes: null,
        totpEnabled: false,
        ageGroupConfirmed: false,
        ageConfirmedAt: null,
        termsVersion: null,
        privacyVersion: null,
        acceptedAt: null,
        forcePasswordReset: true,
      },
    });
  });

  await writeAuditLog({
    actorId: null,
    action: AuditAction.user_self_deleted,
    targetType: "user",
    targetId: user.id,
    detail: "Account durch Nutzer geloescht/anonymisiert",
    ipHash: hashIp(input.ip),
  });
}

export async function createPrivacyRequest(input: {
  userId?: string;
  usernameHint?: string;
  type: string;
  message: string;
  ip: string;
}) {
  const type = z.nativeEnum(PrivacyRequestType).parse(input.type);
  const message = z.string().trim().min(5).max(2000).parse(input.message);
  const dueAt = new Date(Date.now() + 30 * 24 * 60 * 60_000);

  const row = await prisma.privacyRequest.create({
    data: {
      userId: input.userId,
      usernameHint: input.usernameHint?.slice(0, 40) ?? null,
      type,
      message,
      dueAt,
    },
  });

  await writeAuditLog({
    actorId: input.userId ?? null,
    action: AuditAction.privacy_request_created,
    targetType: "privacy_request",
    targetId: row.id,
    detail: `Anfrage ${type}`,
    ipHash: hashIp(input.ip),
  });

  return row;
}

export async function listPrivacyRequests() {
  return prisma.privacyRequest.findMany({
    orderBy: [{ status: "asc" }, { dueAt: "asc" }],
    include: {
      user: { select: { id: true, username: true } },
    },
  });
}

export async function updatePrivacyRequest(input: {
  id: string;
  status: string;
  adminNote?: string;
  adminId: string;
  ip: string;
}) {
  const status = z.nativeEnum(PrivacyRequestStatus).parse(input.status);
  const resolvedAt =
    status === PrivacyRequestStatus.erledigt || status === PrivacyRequestStatus.abgelehnt
      ? new Date()
      : null;

  const row = await prisma.privacyRequest.update({
    where: { id: input.id },
    data: {
      status,
      adminNote: input.adminNote?.slice(0, 2000) ?? undefined,
      resolvedAt,
    },
  });

  await writeAuditLog({
    actorId: input.adminId,
    action: AuditAction.privacy_request_updated,
    targetType: "privacy_request",
    targetId: row.id,
    detail: `Status ${status}`,
    ipHash: hashIp(input.ip),
  });

  return row;
}

export function getLegalAdminOverview() {
  return {
    termsVersion: TERMS_VERSION,
    privacyVersion: PRIVACY_VERSION,
    minAgePlaceholder: LEGAL_MIN_AGE_PLACEHOLDER,
    casinoFeature: CASINO_FEATURE,
    placeholders: LEGAL_PLACEHOLDERS,
    activityRetentionDays: env.ACTIVITY_RETENTION_DAYS,
    loginAttemptRetentionDays: env.LOGIN_ATTEMPT_RETENTION_DAYS,
    auditRetentionDays: env.AUDIT_RETENTION_DAYS,
  };
}

export { acceptSchema };
