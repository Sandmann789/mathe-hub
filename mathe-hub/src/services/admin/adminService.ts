import {
  AuditAction,
  ModerationState,
  RegistrationKeyStatus,
  UserRole,
  UserStatus,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";
import { hashIp } from "../../security/crypto.js";
import { makeNewRegistrationKey } from "../auth/authService.js";
import { writeAuditLog } from "../system/auditService.js";

const pagingSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});

const createKeySchema = z.object({
  label: z.string().trim().min(2).max(120),
  expiresAt: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? new Date(value) : null))
    .refine((value) => value === null || !Number.isNaN(value.getTime()), {
      message: "Ablaufdatum ist ungueltig.",
    }),
});

export async function createRegistrationKey(input: {
  label: string;
  expiresAt?: string;
  actorId: string;
  ip: string;
}) {
  const parsed = createKeySchema.parse(input);
  const { key, keyHash } = makeNewRegistrationKey();

  const created = await prisma.registrationKey.create({
    data: {
      keyHash,
      label: parsed.label,
      createdById: input.actorId,
      expiresAt: parsed.expiresAt,
    },
  });

  await writeAuditLog({
    actorId: input.actorId,
    action: AuditAction.registration_key_created,
    targetType: "registration_key",
    targetId: created.id,
    detail: parsed.label,
    ipHash: hashIp(input.ip),
  });

  return {
    id: created.id,
    key,
  };
}

export async function revokeRegistrationKey(input: {
  keyId: string;
  actorId: string;
  ip: string;
}) {
  const updated = await prisma.registrationKey.updateMany({
    where: {
      id: input.keyId,
      status: RegistrationKeyStatus.open,
      usedById: null,
    },
    data: {
      status: RegistrationKeyStatus.revoked,
    },
  });

  if (updated.count !== 1) {
    throw new Error("Schluessel kann nicht widerrufen werden.");
  }

  await writeAuditLog({
    actorId: input.actorId,
    action: AuditAction.registration_key_revoked,
    targetType: "registration_key",
    targetId: input.keyId,
    ipHash: hashIp(input.ip),
  });
}

export async function listDashboardData(search: string | undefined) {
  const term = search?.trim().toLowerCase() ?? "";
  const now = new Date();

  const keys = await prisma.registrationKey.findMany({
    where: term
      ? {
          OR: [
            { label: { contains: term } },
            { usedBy: { usernameLower: { contains: term } } },
          ],
        }
      : undefined,
    include: {
      usedBy: {
        select: {
          username: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const players = await prisma.user.findMany({
    where: { role: UserRole.user },
    select: {
      id: true,
      username: true,
      status: true,
      createdAt: true,
      lastLogin: true,
      registrationKey: {
        select: {
          label: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const sessions = await prisma.session.findMany({
    where: {
      revokedAt: null,
    },
    include: {
      user: {
        select: {
          username: true,
          role: true,
        },
      },
    },
    orderBy: { lastSeenAt: "desc" },
  });

  const counters = {
    created: keys.length,
    used: keys.filter((key) => key.status === RegistrationKeyStatus.used).length,
    open: keys.filter(
      (key) =>
        key.status === RegistrationKeyStatus.open &&
        (!key.expiresAt || key.expiresAt > now),
    ).length,
  };

  return {
    keys: keys.map((key) => ({
      id: key.id,
      label: key.label,
      createdAt: key.createdAt.toISOString(),
      status:
        key.status === RegistrationKeyStatus.open && key.expiresAt && key.expiresAt <= now
          ? "abgelaufen"
          : key.status === RegistrationKeyStatus.open
            ? "offen"
            : key.status === RegistrationKeyStatus.used
              ? "verwendet"
              : "widerrufen",
      usedBy: key.usedBy?.username ?? "",
      usedAt: key.usedAt?.toISOString() ?? "",
      expiresAt: key.expiresAt?.toISOString() ?? "",
    })),
    players,
    sessions: sessions.map((session) => ({
      id: session.id,
      username: session.user.username,
      role: session.user.role,
      lastSeenAt: session.lastSeenAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
      persistent: session.persistent,
    })),
    counters,
  };
}

export async function getOverviewData() {
  const now = new Date();
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  const onlineThreshold = new Date(now.getTime() - 60_000);
  const registrationsSince = new Date(now.getTime() - 30 * 24 * 60 * 60_000);

  const [
    playersTotal,
    onlineNow,
    todayNew,
    activeWarnings,
    activeBans,
    openKeys,
    recentActions,
    recentUsers,
    recentPresence,
  ] = await Promise.all([
    prisma.user.count({ where: { role: UserRole.user } }),
    prisma.user.count({
      where: {
        role: UserRole.user,
        status: UserStatus.active,
        lastSeenAt: { gte: onlineThreshold },
      },
    }),
    prisma.user.count({
      where: {
        role: UserRole.user,
        createdAt: { gte: dayStart },
      },
    }),
    prisma.warning.count({
      where: {
        state: ModerationState.active,
      },
    }),
    prisma.ban.count({
      where: {
        state: ModerationState.active,
      },
    }),
    prisma.registrationKey.count({
      where: {
        status: RegistrationKeyStatus.open,
      },
    }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      include: {
        actor: {
          select: {
            username: true,
          },
        },
      },
    }),
    prisma.user.findMany({
      where: {
        role: UserRole.user,
        createdAt: { gte: registrationsSince },
      },
      select: { createdAt: true },
    }),
    prisma.activityEvent.findMany({
      where: {
        type: "area_change",
        createdAt: { gte: new Date(now.getTime() - 24 * 60 * 60_000) },
      },
      select: { createdAt: true },
    }),
  ]);

  const online24h = Array.from({ length: 24 }, (_, offset) => {
    const bucket = new Date(now.getTime() - (23 - offset) * 60 * 60_000);
    const label = `${bucket.getHours().toString().padStart(2, "0")}:00`;
    const next = new Date(bucket.getTime() + 60 * 60_000);
    const value = recentPresence.filter(
      (entry) => entry.createdAt >= bucket && entry.createdAt < next,
    ).length;
    return { label, value };
  });

  const registrations30d = Array.from({ length: 30 }, (_, offset) => {
    const bucket = new Date(now.getTime() - (29 - offset) * 24 * 60 * 60_000);
    bucket.setHours(0, 0, 0, 0);
    const next = new Date(bucket);
    next.setDate(next.getDate() + 1);
    const value = recentUsers.filter(
      (entry) => entry.createdAt >= bucket && entry.createdAt < next,
    ).length;
    return {
      label: `${bucket.getDate()}.${bucket.getMonth() + 1}`,
      value,
    };
  });

  return {
    cards: {
      playersTotal,
      onlineNow,
      todayNew,
      activeWarnings,
      activeBans,
      openKeys,
    },
    charts: {
      online24h,
      registrations30d,
    },
    recentActions: recentActions.map((entry) => ({
      id: entry.id,
      action: entry.action,
      actor: entry.actor?.username ?? "System",
      detail: entry.detail ?? "",
      createdAt: entry.createdAt.toISOString(),
    })),
  };
}

export async function adminSearch(input: {
  query?: string;
  page?: number;
  pageSize?: number;
}) {
  const paging = pagingSchema.parse(input);
  const term = input.query?.trim().toLowerCase() ?? "";

  if (!term) {
    return {
      items: [],
      page: paging.page,
      pageSize: paging.pageSize,
      total: 0,
      totalPages: 0,
    };
  }

  const allUsers = await prisma.user.findMany({
    where: {
      OR: [
        { usernameLower: { contains: term } },
        { id: { contains: term } },
      ],
    },
    select: {
      id: true,
      username: true,
      role: true,
      registrationKey: {
        select: {
          label: true,
        },
      },
    },
    take: 20,
  });

  const allKeys = await prisma.registrationKey.findMany({
    where: {
      label: { contains: term },
    },
    select: {
      id: true,
      label: true,
      usedBy: {
        select: {
          username: true,
        },
      },
    },
    take: 20,
  });

  const merged = [
    ...allUsers.map((user) => ({
      id: user.id,
      type: "spieler",
      title: user.username,
      subtitle: user.registrationKey?.label ?? user.role,
    })),
    ...allKeys.map((key) => ({
      id: key.id,
      type: "schluessel",
      title: key.label,
      subtitle: key.usedBy?.username ?? "offen",
    })),
  ];

  const start = (paging.page - 1) * paging.pageSize;
  const items = merged.slice(start, start + paging.pageSize);

  return {
    items,
    page: paging.page,
    pageSize: paging.pageSize,
    total: merged.length,
    totalPages: Math.ceil(merged.length / paging.pageSize),
  };
}

export async function listRegistrationKeysPaged(input: {
  page?: number;
  pageSize?: number;
  query?: string;
}) {
  const paging = pagingSchema.parse(input);
  const term = input.query?.trim().toLowerCase() ?? "";
  const where = term
    ? {
        OR: [
          { label: { contains: term } },
          { usedBy: { usernameLower: { contains: term } } },
        ],
      }
    : {};

  const [total, keys] = await Promise.all([
    prisma.registrationKey.count({ where }),
    prisma.registrationKey.findMany({
      where,
      include: {
        usedBy: {
          select: {
            username: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: (paging.page - 1) * paging.pageSize,
      take: paging.pageSize,
    }),
  ]);

  const now = new Date();

  return {
    items: keys.map((key) => ({
      id: key.id,
      label: key.label,
      createdAt: key.createdAt.toISOString(),
      status:
        key.status === RegistrationKeyStatus.open && key.expiresAt && key.expiresAt <= now
          ? "abgelaufen"
          : key.status === RegistrationKeyStatus.open
            ? "offen"
            : key.status === RegistrationKeyStatus.used
              ? "verwendet"
              : "widerrufen",
      usedBy: key.usedBy?.username ?? "",
      usedAt: key.usedAt?.toISOString() ?? "",
      expiresAt: key.expiresAt?.toISOString() ?? "",
    })),
    page: paging.page,
    pageSize: paging.pageSize,
    total,
    totalPages: Math.ceil(total / paging.pageSize),
  };
}

export async function listAuditLogsPaged(input: { page?: number; pageSize?: number }) {
  const paging = pagingSchema.parse(input);
  const [total, rows] = await Promise.all([
    prisma.auditLog.count(),
    prisma.auditLog.findMany({
      include: {
        actor: {
          select: {
            username: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: (paging.page - 1) * paging.pageSize,
      take: paging.pageSize,
    }),
  ]);

  return {
    items: rows.map((row) => ({
      id: row.id,
      actor: row.actor?.username ?? "System",
      action: row.action,
      detail: row.detail ?? "",
      targetType: row.targetType ?? "",
      targetId: row.targetId ?? "",
      createdAt: row.createdAt.toISOString(),
    })),
    page: paging.page,
    pageSize: paging.pageSize,
    total,
    totalPages: Math.ceil(total / paging.pageSize),
  };
}

export async function blockUser(input: { userId: string; actorId: string; ip: string }) {
  const user = await prisma.user.update({
    where: { id: input.userId },
    data: { status: UserStatus.blocked },
  });

  await prisma.session.updateMany({
    where: { userId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  await writeAuditLog({
    actorId: input.actorId,
    action: AuditAction.user_blocked,
    targetType: "user",
    targetId: user.id,
    detail: user.username,
    ipHash: hashIp(input.ip),
  });
}

export async function deleteUser(input: { userId: string; actorId: string; ip: string }) {
  const now = new Date();
  const user = await prisma.user.update({
    where: { id: input.userId },
    data: {
      status: UserStatus.deleted,
      deletedAt: now,
      currentArea: null,
      currentGame: null,
      currentTabState: null,
    },
  });

  await prisma.session.updateMany({
    where: { userId: user.id, revokedAt: null },
    data: { revokedAt: now },
  });

  await writeAuditLog({
    actorId: input.actorId,
    action: AuditAction.user_deleted,
    targetType: "user",
    targetId: user.id,
    detail: user.username,
    ipHash: hashIp(input.ip),
  });
}

export async function revokeSessionByAdmin(input: {
  sessionId: string;
  actorId: string;
  ip: string;
}) {
  await prisma.session.update({
    where: { id: input.sessionId },
    data: { revokedAt: new Date() },
  });

  await writeAuditLog({
    actorId: input.actorId,
    action: AuditAction.session_revoked_by_admin,
    targetType: "session",
    targetId: input.sessionId,
    ipHash: hashIp(input.ip),
  });
}
