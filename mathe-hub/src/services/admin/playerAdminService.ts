import { UserRole, UserStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
  query: z.string().trim().optional(),
  status: z.enum(["alle", "online", "inaktiv", "offline", "gesperrt"]).default("alle"),
});

function getPresenceStatus(user: {
  status: UserStatus;
  lastSeenAt: Date | null;
  currentTabState: string | null;
}) {
  if (user.status === UserStatus.blocked || user.status === UserStatus.banned) {
    return "gesperrt";
  }

  const lastSeen = user.lastSeenAt?.getTime() ?? 0;
  const age = Date.now() - lastSeen;

  if (age > 60_000) {
    return "offline";
  }

  if (user.currentTabState === "hidden") {
    return "inaktiv";
  }

  return "online";
}

export async function listPlayers(input: {
  page?: number;
  pageSize?: number;
  query?: string;
  status?: "alle" | "online" | "inaktiv" | "offline" | "gesperrt";
}) {
  const parsed = listSchema.parse(input);
  const all = await prisma.user.findMany({
    where: {
      role: UserRole.user,
      OR: parsed.query
        ? [
            { usernameLower: { contains: parsed.query.toLowerCase() } },
            { registrationKey: { label: { contains: parsed.query } } },
          ]
        : undefined,
    },
    include: {
      registrationKey: {
        select: { label: true },
      },
      wallet: {
        select: { coins: true, gems: true },
      },
      _count: {
        select: { warnings: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const filtered =
    parsed.status === "alle"
      ? all
      : all.filter((user) => getPresenceStatus(user) === parsed.status);

  const start = (parsed.page - 1) * parsed.pageSize;
  const items = filtered.slice(start, start + parsed.pageSize).map((user) => ({
    id: user.id,
    username: user.username,
    status: getPresenceStatus(user),
    rawStatus: user.status,
    lastSeenAt: user.lastSeenAt?.toISOString() ?? "",
    createdAt: user.createdAt.toISOString(),
    registrationLabel: user.registrationKey?.label ?? "",
    coins: user.wallet?.coins ?? 0,
    gems: user.wallet?.gems ?? 0,
    warnings: user._count.warnings,
  }));

  return {
    items,
    page: parsed.page,
    pageSize: parsed.pageSize,
    total: filtered.length,
    totalPages: Math.ceil(filtered.length / parsed.pageSize),
  };
}

export async function getPlayerProfile(userId: string) {
  const user = await prisma.user.findFirstOrThrow({
    where: { id: userId, role: UserRole.user },
    include: {
      registrationKey: {
        select: { label: true },
      },
      wallet: true,
      _count: {
        select: {
          sessions: true,
          loginAttempts: true,
          warnings: true,
        },
      },
      warnings: {
        take: 10,
        orderBy: { createdAt: "desc" },
        include: {
          admin: { select: { username: true } },
        },
      },
      bans: {
        take: 10,
        orderBy: { createdAt: "desc" },
        include: {
          admin: { select: { username: true } },
        },
      },
      adminNotes: {
        take: 10,
        orderBy: { createdAt: "desc" },
        include: {
          author: { select: { username: true } },
        },
      },
      sessions: {
        where: { revokedAt: null },
        orderBy: { lastSeenAt: "desc" },
      },
      inventory: {
        include: {
          item: true,
        },
      },
      economyTransactions: {
        take: 20,
        orderBy: { createdAt: "desc" },
      },
    },
  });

  return {
    id: user.id,
    username: user.username,
    status: getPresenceStatus(user),
    registrationLabel: user.registrationKey?.label ?? "",
    createdAt: user.createdAt.toISOString(),
    lastLogin: user.lastLogin?.toISOString() ?? "",
    currentArea: user.currentArea ?? "",
    currentGame: user.currentGame ?? "",
    totalPlaytimeMinutes: user.totalPlaytimeMinutes,
    loginCount: user._count.loginAttempts,
    warningsCount: user._count.warnings,
    wallet: {
      coins: user.wallet?.coins ?? 0,
      gems: user.wallet?.gems ?? 0,
    },
    warnings: user.warnings.map((warning) => ({
      id: warning.id,
      severity: warning.severity,
      reason: warning.reason,
      createdAt: warning.createdAt.toISOString(),
      admin: warning.admin.username,
      state: warning.state,
    })),
    bans: user.bans.map((ban) => ({
      id: ban.id,
      category: ban.category,
      reason: ban.reason,
      createdAt: ban.createdAt.toISOString(),
      endsAt: ban.endsAt?.toISOString() ?? "",
      state: ban.state,
      admin: ban.admin.username,
    })),
    notes: user.adminNotes.map((note) => ({
      id: note.id,
      note: note.note,
      createdAt: note.createdAt.toISOString(),
      author: note.author.username,
    })),
    sessions: user.sessions.map((session) => ({
      id: session.id,
      createdAt: session.createdAt.toISOString(),
      lastSeenAt: session.lastSeenAt.toISOString(),
      userAgent: session.userAgent ?? "",
    })),
    inventory: user.inventory.map((row) => ({
      id: row.id,
      item: row.item.name,
      amount: row.amount,
      rarity: row.item.rarity,
    })),
    economy: user.economyTransactions.map((row) => ({
      id: row.id,
      assetType: row.assetType,
      delta: row.delta,
      balanceAfter: row.balanceAfter,
      reason: row.reason,
      source: row.source,
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

export async function listPlayerActivity(userId: string, page = 1, pageSize = 20) {
  const [total, rows] = await Promise.all([
    prisma.activityEvent.count({ where: { userId } }),
    prisma.activityEvent.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    items: rows.map((row) => ({
      id: row.id,
      type: row.type,
      detail: row.detail,
      createdAt: row.createdAt.toISOString(),
    })),
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
  };
}
