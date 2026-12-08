import crypto from "node:crypto";
import { AuditAction, ModerationState, UserRole, UserStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";
import { hashIp, hashValue, verifyPassword } from "../../security/crypto.js";
import { writeAuditLog } from "../system/auditService.js";

const reasonSchema = z.string().trim().min(3).max(240);

const reauthSchema = z.object({
  adminId: z.string().min(1),
  password: z.string().min(1).max(128),
  ip: z.string().min(1),
});

const warningSchema = z.object({
  userId: z.string().min(1),
  adminId: z.string().min(1),
  reason: reasonSchema,
  severity: z.enum(["leicht", "mittel", "schwer"]).default("mittel"),
  ip: z.string().min(1),
});

const noteSchema = z.object({
  userId: z.string().min(1),
  authorId: z.string().min(1),
  note: z.string().trim().min(3).max(500),
  ip: z.string().min(1),
});

const banSchema = z.object({
  userId: z.string().min(1),
  adminId: z.string().min(1),
  category: z.string().trim().min(2).max(60),
  reason: reasonSchema,
  durationHours: z.number().int().min(1).max(24 * 365).optional(),
  permanent: z.boolean().default(false),
  ip: z.string().min(1),
});

const muteSchema = z.object({
  userId: z.string().min(1),
  adminId: z.string().min(1),
  reason: reasonSchema,
  durationHours: z.number().int().min(1).max(24 * 365),
  ip: z.string().min(1),
});

export async function verifyAdminReauth(input: z.input<typeof reauthSchema>) {
  const parsed = reauthSchema.parse(input);
  const admin = await prisma.user.findFirstOrThrow({
    where: { id: parsed.adminId, role: UserRole.admin, status: UserStatus.active },
    select: { id: true, passwordHash: true },
  });

  const valid = await verifyPassword(admin.passwordHash, parsed.password);
  if (!valid) {
    throw new Error("Re-Authentifizierung fehlgeschlagen.");
  }

  const raw = `${admin.id}:${Date.now()}:${crypto.randomUUID()}`;
  const tokenHash = hashValue(raw);
  const expiresAt = new Date(Date.now() + 5 * 60_000);

  await prisma.reAuthToken.create({
    data: {
      userId: admin.id,
      tokenHash,
      method: "password",
      expiresAt,
    },
  });

  await writeAuditLog({
    actorId: admin.id,
    action: AuditAction.reauth_verified,
    targetType: "admin",
    targetId: admin.id,
    detail: "Re-Auth bestaetigt",
    ipHash: hashIp(parsed.ip),
  });

  return { token: raw, expiresAt: expiresAt.toISOString() };
}

export async function consumeReauthToken(input: { adminId: string; token: string }) {
  const tokenHash = hashValue(input.token);
  const row = await prisma.reAuthToken.findFirst({
    where: {
      userId: input.adminId,
      tokenHash,
      expiresAt: { gt: new Date() },
    },
  });

  if (!row) {
    throw new Error("Re-Authentifizierung erforderlich.");
  }

  await prisma.reAuthToken.delete({ where: { id: row.id } });
}

export async function createWarning(input: z.input<typeof warningSchema>) {
  const parsed = warningSchema.parse(input);
  const warning = await prisma.warning.create({
    data: {
      userId: parsed.userId,
      adminId: parsed.adminId,
      reason: parsed.reason,
      severity: parsed.severity,
    },
  });

  await prisma.activityEvent.create({
    data: {
      userId: parsed.userId,
      type: "warning",
      detail: parsed.reason,
    },
  });

  await writeAuditLog({
    actorId: parsed.adminId,
    action: AuditAction.warning_created,
    targetType: "user",
    targetId: parsed.userId,
    detail: parsed.reason,
    ipHash: hashIp(parsed.ip),
  });

  return warning;
}

export async function createAdminNote(input: z.input<typeof noteSchema>) {
  const parsed = noteSchema.parse(input);
  const note = await prisma.adminNote.create({
    data: {
      userId: parsed.userId,
      authorId: parsed.authorId,
      note: parsed.note,
    },
    include: {
      author: { select: { username: true } },
    },
  });

  await writeAuditLog({
    actorId: parsed.authorId,
    action: AuditAction.admin_note_created,
    targetType: "user",
    targetId: parsed.userId,
    detail: parsed.note,
    ipHash: hashIp(parsed.ip),
  });

  return {
    id: note.id,
    note: note.note,
    author: note.author.username,
    createdAt: note.createdAt.toISOString(),
  };
}

export async function createBan(
  input: z.input<typeof banSchema> & { reauthToken?: string },
) {
  const parsed = banSchema.parse(input);

  if (parsed.permanent && !input.reauthToken) {
    throw new Error("Re-Authentifizierung erforderlich.");
  }

  if (!parsed.permanent && !parsed.durationHours) {
    throw new Error("Fuer temporaere Sperren ist eine Dauer in Stunden noetig.");
  }

  if (parsed.permanent && input.reauthToken) {
    await consumeReauthToken({ adminId: parsed.adminId, token: input.reauthToken });
  }

  const endsAt = parsed.permanent
    ? null
    : new Date(Date.now() + (parsed.durationHours ?? 1) * 60 * 60_000);

  const result = await prisma.$transaction(async (tx) => {
    const ban = await tx.ban.create({
      data: {
        userId: parsed.userId,
        adminId: parsed.adminId,
        category: parsed.category,
        reason: parsed.reason,
        permanent: parsed.permanent,
        endsAt,
      },
    });

    await tx.user.update({
      where: { id: parsed.userId },
      data: {
        status: UserStatus.banned,
      },
    });

    await tx.session.updateMany({
      where: { userId: parsed.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await tx.activityEvent.create({
      data: {
        userId: parsed.userId,
        type: "ban",
        detail: parsed.reason,
      },
    });

    return ban;
  });

  await writeAuditLog({
    actorId: parsed.adminId,
    action: AuditAction.ban_created,
    targetType: "user",
    targetId: parsed.userId,
    detail: parsed.reason,
    ipHash: hashIp(parsed.ip),
  });

  return result;
}

export async function createMute(input: z.input<typeof muteSchema>) {
  const parsed = muteSchema.parse(input);
  const endsAt = new Date(Date.now() + parsed.durationHours * 60 * 60_000);

  const mute = await prisma.mute.create({
    data: {
      userId: parsed.userId,
      adminId: parsed.adminId,
      reason: parsed.reason,
      durationMs: parsed.durationHours * 60 * 60_000,
      endsAt,
    },
  });

  await writeAuditLog({
    actorId: parsed.adminId,
    action: AuditAction.mute_created,
    targetType: "user",
    targetId: parsed.userId,
    detail: parsed.reason,
    ipHash: hashIp(parsed.ip),
  });

  return mute;
}

export async function liftBan(input: {
  banId: string;
  adminId: string;
  reason: string;
  ip: string;
}) {
  const now = new Date();
  const ban = await prisma.ban.update({
    where: { id: input.banId },
    data: {
      state: ModerationState.lifted,
      liftedAt: now,
      liftReason: input.reason,
      liftedById: input.adminId,
    },
  });

  await prisma.user.update({
    where: { id: ban.userId },
    data: { status: UserStatus.active },
  });

  await writeAuditLog({
    actorId: input.adminId,
    action: AuditAction.ban_lifted,
    targetType: "ban",
    targetId: ban.id,
    detail: input.reason,
    ipHash: hashIp(input.ip),
  });
}

export async function acknowledgeWarnings(userId: string) {
  const now = new Date();
  const rows = await prisma.warning.updateMany({
    where: {
      userId,
      state: ModerationState.active,
      acknowledgedAt: null,
    },
    data: {
      acknowledgedAt: now,
    },
  });

  if (rows.count > 0) {
    await writeAuditLog({
      actorId: userId,
      action: AuditAction.warning_acknowledged,
      targetType: "user",
      targetId: userId,
      detail: `${rows.count} Verwarnung(en) gelesen`,
    });
  }
}

export async function getPlayerAlerts(userId: string) {
  const [warnings, bans] = await Promise.all([
    prisma.warning.findMany({
      where: {
        userId,
        state: ModerationState.active,
        acknowledgedAt: null,
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.ban.findMany({
      where: {
        userId,
        state: ModerationState.active,
      },
      orderBy: { createdAt: "desc" },
      take: 1,
    }),
  ]);

  return {
    warnings: warnings.map((warning) => ({
      id: warning.id,
      severity: warning.severity,
      reason: warning.reason,
      createdAt: warning.createdAt.toISOString(),
    })),
    activeBan: bans[0]
      ? {
          id: bans[0].id,
          category: bans[0].category,
          reason: bans[0].reason,
          endsAt: bans[0].endsAt?.toISOString() ?? "",
          permanent: bans[0].permanent,
        }
      : null,
  };
}

export async function listModerationOverview() {
  const [warnings, bans, mutes] = await Promise.all([
    prisma.warning.findMany({
      where: { state: ModerationState.active },
      include: {
        user: { select: { username: true } },
        admin: { select: { username: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.ban.findMany({
      where: { state: ModerationState.active },
      include: {
        user: { select: { username: true } },
        admin: { select: { username: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.mute.findMany({
      where: { state: ModerationState.active },
      include: {
        user: { select: { username: true } },
        admin: { select: { username: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  return {
    warnings: warnings.map((row) => ({
      id: row.id,
      username: row.user.username,
      admin: row.admin.username,
      reason: row.reason,
      severity: row.severity,
      createdAt: row.createdAt.toISOString(),
    })),
    bans: bans.map((row) => ({
      id: row.id,
      username: row.user.username,
      admin: row.admin.username,
      reason: row.reason,
      category: row.category,
      permanent: row.permanent,
      endsAt: row.endsAt?.toISOString() ?? "",
      createdAt: row.createdAt.toISOString(),
    })),
    mutes: mutes.map((row) => ({
      id: row.id,
      username: row.user.username,
      admin: row.admin.username,
      reason: row.reason,
      endsAt: row.endsAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
    })),
  };
}
