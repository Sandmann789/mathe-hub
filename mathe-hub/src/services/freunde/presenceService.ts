import { UserRole, UserStatus, type Session, type User } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";

const heartbeatState = new Map<string, number>();

const heartbeatSchema = z.object({
  area: z.string().trim().min(1).max(50),
  currentGame: z.string().trim().max(80).optional().nullable(),
  visibility: z.enum(["active", "hidden"]),
});

function classifyDevice(userAgent: string | null): string {
  const value = (userAgent ?? "").toLowerCase();
  return /android|iphone|ipad|mobile/.test(value) ? "Handy" : "PC";
}

function relativeLabel(date: Date): string {
  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60_000);
  if (diffMinutes < 1) {
    return "vor weniger als 1 Min";
  }
  if (diffMinutes < 60) {
    return `vor ${diffMinutes} Min`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `vor ${diffHours} Std`;
  }
  return `vor ${Math.floor(diffHours / 24)} Tagen`;
}

/** Gemeinsame Presence-Regel für Admin-Live-Ansicht und Freundesliste. */
export function getPresenceStatus(user: Pick<User, "lastSeenAt" | "currentTabState" | "status">) {
  if (user.status !== UserStatus.active) {
    return "offline";
  }

  const now = Date.now();
  const lastSeen = user.lastSeenAt?.getTime() ?? 0;
  const delta = now - lastSeen;

  if (delta > 60_000) {
    return "offline";
  }

  if (user.currentTabState === "hidden") {
    return "inaktiv";
  }

  return "online";
}

export async function recordHeartbeat(input: {
  user: Pick<User, "id" | "status">;
  session: Pick<Session, "id">;
  area: string;
  currentGame?: string | null;
  visibility: "active" | "hidden";
}) {
  const parsed = heartbeatSchema.parse(input);

  const key = input.session.id;
  const nowMs = Date.now();
  const last = heartbeatState.get(key) ?? 0;

  if (nowMs - last < 5_000) {
    throw new Error("Heartbeat zu schnell.");
  }

  heartbeatState.set(key, nowMs);

  if (input.user.status !== UserStatus.active) {
    return;
  }

  const now = new Date(nowMs);
  const currentUser = await prisma.user.findUnique({
    where: { id: input.user.id },
    select: {
      currentArea: true,
      currentGame: true,
      sessionStartedAt: true,
      lastInteractionAt: true,
    },
  });

  const updates: Record<string, unknown> = {
    lastSeenAt: now,
    lastOnlineAt: now,
    currentArea: parsed.area,
    currentGame: parsed.currentGame ?? null,
    currentTabState: parsed.visibility,
  };

  if (!currentUser?.sessionStartedAt) {
    updates.sessionStartedAt = now;
  }

  if (parsed.visibility === "active") {
    updates.lastInteractionAt = now;
  }

  await prisma.user.update({
    where: { id: input.user.id },
    data: updates,
  });

  if (
    currentUser?.currentArea !== parsed.area ||
    currentUser?.currentGame !== (parsed.currentGame ?? null)
  ) {
    await prisma.activityEvent.create({
      data: {
        userId: input.user.id,
        type: "area_change",
        detail: parsed.currentGame
          ? `Spiel: ${parsed.currentGame} (${parsed.area})`
          : parsed.area,
      },
    });
  }
}

export async function markOffline(input: { userId: string }) {
  await prisma.user.update({
    where: { id: input.userId },
    data: {
      currentTabState: "offline",
      currentArea: null,
      currentGame: null,
    },
  });
}

export async function getLivePresence() {
  const users = await prisma.user.findMany({
    where: {
      role: UserRole.user,
      status: UserStatus.active,
      OR: [
        { currentTabState: "active" },
        { currentTabState: "hidden" },
      ],
    },
    orderBy: { lastSeenAt: "desc" },
    include: {
      sessions: {
        where: { revokedAt: null },
        orderBy: { lastSeenAt: "desc" },
        take: 1,
      },
    },
  });

  return users
    .map((user) => {
      const status = getPresenceStatus(user);
      if (status === "offline") {
        return null;
      }

      const latestSession = user.sessions[0];
      return {
        id: user.id,
        username: user.username,
        status,
        area: user.currentArea ?? "Lobby",
        currentGame: user.currentGame ?? "",
        onlineSince: user.sessionStartedAt?.toISOString() ?? user.lastSeenAt?.toISOString() ?? "",
        deviceType: classifyDevice(latestSession?.userAgent ?? null),
      };
    })
    .filter(Boolean);
}

export async function getOfflinePresence() {
  const users = await prisma.user.findMany({
    where: {
      role: UserRole.user,
    },
    orderBy: { lastSeenAt: "desc" },
    include: {
      sessions: {
        where: { revokedAt: null },
        orderBy: { lastSeenAt: "desc" },
        take: 1,
      },
    },
  });

  return users
    .filter((user) => getPresenceStatus(user) === "offline")
    .map((user) => ({
      id: user.id,
      username: user.username,
      lastSeenRelative: user.lastSeenAt ? relativeLabel(user.lastSeenAt) : "Noch nie online",
      lastSeenAbsolute: user.lastSeenAt
        ? user.lastSeenAt.toISOString()
        : "",
      deviceType: classifyDevice(user.sessions[0]?.userAgent ?? null),
    }));
}
