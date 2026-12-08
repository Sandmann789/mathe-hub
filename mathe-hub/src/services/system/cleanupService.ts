import { prisma } from "../../db/prisma.js";
import { env } from "../../config/env.js";

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60_000);
}

/** Löscht abgelaufene Aktivitäts-, Login- und alte Audit-Daten gemäß Datenschutzerklärung. */
export async function cleanupOldActivityEvents() {
  await prisma.activityEvent.deleteMany({
    where: { createdAt: { lt: daysAgo(env.ACTIVITY_RETENTION_DAYS) } },
  });
}

export async function cleanupExpiredSessions() {
  const now = new Date();
  await prisma.session.deleteMany({
    where: {
      OR: [
        { expiresAt: { lt: now } },
        { absoluteExpiresAt: { lt: now } },
        { revokedAt: { not: null, lt: daysAgo(30) } },
      ],
    },
  });
}

export async function cleanupLoginAttempts() {
  await prisma.loginAttempt.deleteMany({
    where: { createdAt: { lt: daysAgo(env.LOGIN_ATTEMPT_RETENTION_DAYS) } },
  });
}

export async function cleanupAuditLogs() {
  await prisma.auditLog.deleteMany({
    where: { createdAt: { lt: daysAgo(env.AUDIT_RETENTION_DAYS) } },
  });
}

export async function cleanupExpiredReauthTokens() {
  await prisma.reAuthToken.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  });
}

/** Gesamter Cleanup-Lauf (Server-Start und täglicher Job). */
export async function runRetentionCleanup() {
  await cleanupOldActivityEvents();
  await cleanupExpiredSessions();
  await cleanupLoginAttempts();
  await cleanupAuditLogs();
  await cleanupExpiredReauthTokens();
}
