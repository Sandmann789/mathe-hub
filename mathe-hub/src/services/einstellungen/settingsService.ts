import { AuditAction, UserRole, UserStatus } from "@prisma/client";
import { z } from "zod";
import { env } from "../../config/env.js";
import { prisma } from "../../db/prisma.js";
import {
  generateBackupCodes,
  hashPassword,
  hashIp,
  openSealedText,
  sealText,
  verifyPassword,
} from "../../security/crypto.js";
import { hashBackupCode } from "../../security/totp.js";
import { writeAuditLog } from "../system/auditService.js";
import { consumeReauthToken } from "../admin/moderationService.js";

const COMMON_PASSWORDS = new Set([
  "123456789",
  "1234567890",
  "password",
  "password123",
  "qwerty123",
  "letmein123",
  "adminadmin",
  "welcome123",
  "hallo1234",
  "iloveyou",
]);

function assertAdminPassword(password: string) {
  if (password.length < 14 || password.length > 128) {
    throw new Error("Admin-Passwort muss zwischen 14 und 128 Zeichen lang sein.");
  }

  const checks = [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ];

  if (checks.filter(Boolean).length < 3) {
    throw new Error(
      "Passwort ist zu schwach. Nutze Gross-/Kleinbuchstaben, Zahlen und Sonderzeichen.",
    );
  }

  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    throw new Error("Passwort ist zu haeufig und deshalb nicht erlaubt.");
  }
}

export async function getAdminSettings(adminId: string) {
  const [admin, activeSessions, openKeys, playersTotal] = await Promise.all([
    prisma.user.findFirstOrThrow({
      where: { id: adminId, role: UserRole.admin },
      select: {
        username: true,
        totpEnabled: true,
        lastLogin: true,
        createdAt: true,
        totpBackupCodes: true,
      },
    }),
    prisma.session.findMany({
      where: { userId: adminId, revokedAt: null },
      orderBy: { lastSeenAt: "desc" },
      select: {
        id: true,
        createdAt: true,
        lastSeenAt: true,
        expiresAt: true,
        userAgent: true,
        type: true,
      },
    }),
    prisma.registrationKey.count({ where: { status: "open" } }),
    prisma.user.count({ where: { role: UserRole.user, status: { not: UserStatus.deleted } } }),
  ]);

  const backupCodesLeft = admin.totpBackupCodes
    ? (JSON.parse(openSealedText(admin.totpBackupCodes)) as string[]).length
    : 0;

  return {
    account: {
      username: admin.username,
      totpEnabled: admin.totpEnabled,
      backupCodesLeft,
      lastLogin: admin.lastLogin?.toISOString() ?? "",
      createdAt: admin.createdAt.toISOString(),
    },
    system: {
      appOrigin: env.APP_ORIGIN,
      nodeEnv: env.NODE_ENV,
      cookieSecure: env.COOKIE_SECURE,
      hstsEnabled: env.ENABLE_HSTS,
      adminIdleMinutes: env.ADMIN_IDLE_MINUTES,
      adminAbsoluteHours: env.ADMIN_ABSOLUTE_HOURS,
      userIdleDays: env.USER_IDLE_DAYS,
      userAbsoluteDays: env.USER_ABSOLUTE_DAYS,
      activityRetentionDays: env.ACTIVITY_RETENTION_DAYS,
      loginLockThreshold: env.LOGIN_LOCK_THRESHOLD,
      playersTotal,
      openKeys,
    },
    sessions: activeSessions.map((session) => ({
      id: session.id,
      createdAt: session.createdAt.toISOString(),
      lastSeenAt: session.lastSeenAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
      userAgent: session.userAgent ?? "",
      type: session.type,
    })),
  };
}

const passwordChangeSchema = z.object({
  adminId: z.string().min(1),
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(14).max(128),
  reauthToken: z.string().min(8),
  ip: z.string().min(1),
});

export async function changeAdminPassword(input: z.input<typeof passwordChangeSchema>) {
  const parsed = passwordChangeSchema.parse(input);
  assertAdminPassword(parsed.newPassword);
  await consumeReauthToken({ adminId: parsed.adminId, token: parsed.reauthToken });

  const admin = await prisma.user.findFirstOrThrow({
    where: { id: parsed.adminId, role: UserRole.admin, status: UserStatus.active },
    select: { id: true, passwordHash: true },
  });

  const currentOk = await verifyPassword(admin.passwordHash, parsed.currentPassword);
  if (!currentOk) {
    throw new Error("Aktuelles Passwort ist falsch.");
  }

  await prisma.user.update({
    where: { id: admin.id },
    data: { passwordHash: await hashPassword(parsed.newPassword) },
  });

  await writeAuditLog({
    actorId: admin.id,
    action: AuditAction.reauth_verified,
    targetType: "admin",
    targetId: admin.id,
    detail: "Admin-Passwort geaendert",
    ipHash: hashIp(parsed.ip),
  });
}

export async function regenerateAdminBackupCodes(input: {
  adminId: string;
  reauthToken: string;
  ip: string;
}) {
  await consumeReauthToken({ adminId: input.adminId, token: input.reauthToken });

  const codes = generateBackupCodes();
  await prisma.user.update({
    where: { id: input.adminId },
    data: {
      totpBackupCodes: sealText(JSON.stringify(codes.map(hashBackupCode))),
    },
  });

  await writeAuditLog({
    actorId: input.adminId,
    action: AuditAction.reauth_verified,
    targetType: "admin",
    targetId: input.adminId,
    detail: "Backup-Codes neu erzeugt",
    ipHash: hashIp(input.ip),
  });

  return { backupCodes: codes };
}
