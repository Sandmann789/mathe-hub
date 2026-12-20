import {
  AuditAction,
  PrivacyRequestStatus,
  PrivacyRequestType,
  UserRole,
  UserStatus,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";
import {
  LEGAL_PLACEHOLDERS,
  PRIVACY_VERSION,
  TERMS_VERSION,
  CASINO_FEATURE,
  LEGAL_MIN_AGE_PLACEHOLDER,
} from "../../legal/versions.js";
import { env } from "../../config/env.js";
import { hashIp, hashPassword, verifyPassword } from "../../security/crypto.js";
import { randomBytes } from "node:crypto";
import { writeAuditLog } from "../system/auditService.js";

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
      rouletteRounds: {
        orderBy: { createdAt: "desc" },
        take: 500,
        select: {
          id: true,
          betsJson: true,
          result: true,
          totalStake: true,
          totalPayout: true,
          createdAt: true,
        },
      },
      plinkoWagers: {
        orderBy: { createdAt: "desc" },
        take: 500,
        select: {
          id: true,
          stake: true,
          risk: true,
          rows: true,
          pathJson: true,
          bucket: true,
          multiplierHundredths: true,
          owed: true,
          settledAt: true,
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

  const social = await exportSocialData(userId);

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
    data: { ...user, social },
  };
}

/** Freunde, Blockierungen, eigene Meldungen, Benachrichtigungen, Bestenlisten und Duelle. */
async function exportSocialData(userId: string) {
  const [settings, friendships, blocks, reports, notifications, scores, invites, matches] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        friendSearchVisible: true,
        friendHideOnline: true,
        profileShowWallet: true,
        leaderboardGlobalOptIn: true,
        leaderboardHidden: true,
      },
    }),
    prisma.friendship.findMany({
      where: { OR: [{ userLowId: userId }, { userHighId: userId }] },
      select: {
        status: true,
        requesterId: true,
        requestedAt: true,
        respondedAt: true,
        acceptedAt: true,
        cooldownUntil: true,
        userLow: { select: { id: true, username: true } },
        userHigh: { select: { id: true, username: true } },
      },
    }),
    prisma.userBlock.findMany({
      where: { blockerId: userId },
      select: { createdAt: true, blocked: { select: { username: true } } },
    }),
    prisma.userReport.findMany({
      where: { reporterId: userId },
      select: { reason: true, message: true, status: true, createdAt: true, reported: { select: { username: true } } },
    }),
    prisma.notification.findMany({
      where: { userId },
      select: { type: true, payload: true, readAt: true, createdAt: true },
    }),
    prisma.leaderboardScore.findMany({
      where: { userId },
      select: { gameId: true, metric: true, periodKey: true, value: true, updatedAt: true },
    }),
    prisma.duelInvite.findMany({
      where: { OR: [{ fromUserId: userId }, { toUserId: userId }] },
      select: {
        gameId: true,
        status: true,
        createdAt: true,
        fromUser: { select: { username: true } },
        toUser: { select: { username: true } },
      },
    }),
    prisma.matchPlayer.findMany({
      where: { userId },
      select: {
        role: true,
        outcome: true,
        score: true,
        rewardCoins: true,
        match: { select: { gameId: true, status: true, createdAt: true, durationMs: true } },
      },
    }),
  ]);

  return {
    settings,
    friendships: friendships.map((row) => ({
      with: row.userLow.id === userId ? row.userHigh.username : row.userLow.username,
      status: row.status,
      sentByMe: row.requesterId === userId,
      requestedAt: row.requestedAt,
      respondedAt: row.respondedAt,
      acceptedAt: row.acceptedAt,
      cooldownUntil: row.cooldownUntil,
    })),
    blocked: blocks.map((row) => ({ username: row.blocked.username, since: row.createdAt })),
    reportsFiled: reports.map((row) => ({
      reported: row.reported.username,
      reason: row.reason,
      message: row.message,
      status: row.status,
      createdAt: row.createdAt,
    })),
    notifications,
    leaderboard: scores,
    duelInvites: invites.map((row) => ({
      from: row.fromUser.username,
      to: row.toUser.username,
      gameId: row.gameId,
      status: row.status,
      createdAt: row.createdAt,
    })),
    matches,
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

    await tx.rouletteRound.deleteMany({ where: { userId: user.id } });
    await tx.roulettePlayerState.deleteMany({ where: { userId: user.id } });

    await tx.activityEvent.deleteMany({ where: { userId: user.id } });

    // Freunde, Blockierungen, Benachrichtigungen (eigene und solche über mich), Bestenlisten, Einladungen
    await tx.friendship.deleteMany({
      where: { OR: [{ userLowId: user.id }, { userHighId: user.id }, { requesterId: user.id }] },
    });
    await tx.userBlock.deleteMany({ where: { OR: [{ blockerId: user.id }, { blockedId: user.id }] } });
    await tx.notification.deleteMany({
      where: { OR: [{ userId: user.id }, { payload: { contains: `"fromUserId":"${user.id}"` } }] },
    });
    await tx.leaderboardScore.deleteMany({ where: { userId: user.id } });
    await tx.duelInvite.deleteMany({ where: { OR: [{ fromUserId: user.id }, { toUserId: user.id }] } });
    // Eigene Meldungen bleiben für die Moderation, aber ohne Bezug zu mir
    await tx.userReport.updateMany({ where: { reporterId: user.id }, data: { reporterId: null } });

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
        friendSearchVisible: false,
        friendHideOnline: true,
        profileShowWallet: false,
        leaderboardGlobalOptIn: false,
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
