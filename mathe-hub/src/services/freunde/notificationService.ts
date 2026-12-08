import { NotificationType, Prisma, UserRole, UserStatus } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { env } from "../../config/env.js";

type Db = Prisma.TransactionClient | typeof prisma;

/** Payload bleibt bewusst winzig: nur IDs, niemals Texte oder HTML aus Nutzereingaben. */
type NotificationPayload = {
  fromUserId?: string;
  inviteId?: string;
  gameId?: string;
};

const MAX_PAYLOAD_LENGTH = 500;
const LIST_LIMIT = 30;

export async function createNotification(
  db: Db,
  input: { userId: string; type: NotificationType; payload: NotificationPayload },
) {
  const payload = JSON.stringify(input.payload);
  if (payload.length > MAX_PAYLOAD_LENGTH) {
    throw new Error("Benachrichtigung zu groß.");
  }
  await db.notification.create({
    data: { userId: input.userId, type: input.type, payload },
  });
}

/** Ungelesene Benachrichtigungen von einem bestimmten Absender löschen (z. B. nach Zurückziehen). */
export async function deleteUnreadFrom(
  db: Db,
  input: { userId: string; fromUserId: string; types: NotificationType[] },
) {
  await db.notification.deleteMany({
    where: {
      userId: input.userId,
      readAt: null,
      type: { in: input.types },
      payload: { contains: `"fromUserId":"${input.fromUserId}"` },
    },
  });
}

function parsePayload(raw: string): NotificationPayload {
  try {
    const value = JSON.parse(raw) as NotificationPayload;
    return typeof value === "object" && value ? value : {};
  } catch {
    return {};
  }
}

/** Zähler für Kopfzeile (Glocke) und Freunde-Menüpunkt in einer einzigen Abfrage-Runde. */
export async function getSocialCounters(userId: string) {
  const expiryCutoff = new Date(Date.now() - env.FRIEND_REQUEST_EXPIRY_DAYS * 24 * 60 * 60_000);
  const [unread, incomingRequests] = await Promise.all([
    prisma.notification.count({ where: { userId, readAt: null } }),
    prisma.friendship.count({
      where: {
        status: "pending",
        requestedAt: { gt: expiryCutoff },
        requesterId: { not: userId },
        OR: [{ userLowId: userId }, { userHighId: userId }],
        requester: { status: UserStatus.active },
      },
    }),
  ]);
  return { unreadNotifications: unread, incomingRequests };
}

/**
 * Liste für die Glocke. Absender werden live aufgelöst: Gesperrte, gelöschte oder
 * blockierte Spieler erscheinen nicht, ohne dass die Zeile gelöscht werden muss.
 */
export async function listNotifications(userId: string) {
  const rows = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: LIST_LIMIT,
  });

  const parsed = rows.map((row) => ({ row, payload: parsePayload(row.payload) }));
  const senderIds = [...new Set(parsed.map((entry) => entry.payload.fromUserId).filter(Boolean))] as string[];

  const [senders, blocks] = await Promise.all([
    senderIds.length
      ? prisma.user.findMany({
          where: { id: { in: senderIds }, role: UserRole.user, status: UserStatus.active },
          select: { id: true, username: true },
        })
      : Promise.resolve([]),
    senderIds.length
      ? prisma.userBlock.findMany({
          where: {
            OR: [
              { blockerId: userId, blockedId: { in: senderIds } },
              { blockedId: userId, blockerId: { in: senderIds } },
            ],
          },
          select: { blockerId: true, blockedId: true },
        })
      : Promise.resolve([]),
  ]);

  const names = new Map(senders.map((sender) => [sender.id, sender.username]));
  const blocked = new Set(blocks.flatMap((block) => [block.blockerId, block.blockedId]));

  return parsed
    .filter(({ payload }) => {
      if (!payload.fromUserId) return true;
      return names.has(payload.fromUserId) && !blocked.has(payload.fromUserId);
    })
    .map(({ row, payload }) => ({
      id: row.id,
      type: row.type,
      fromUsername: payload.fromUserId ? names.get(payload.fromUserId) ?? null : null,
      inviteId: payload.inviteId ?? null,
      gameId: payload.gameId ?? null,
      read: row.readAt !== null,
      createdAt: row.createdAt.toISOString(),
    }));
}

export async function markNotificationsRead(userId: string, ids: string[] | "all") {
  const now = new Date();
  const result = await prisma.notification.updateMany({
    where: {
      userId,
      readAt: null,
      ...(ids === "all" ? {} : { id: { in: ids } }),
    },
    data: { readAt: now },
  });
  return { updated: result.count };
}

/** Gelesene Benachrichtigungen nach Frist löschen, ungelesene nach doppelter Frist. */
export async function cleanupNotifications() {
  const days = env.NOTIFICATION_RETENTION_DAYS;
  const readCutoff = new Date(Date.now() - days * 24 * 60 * 60_000);
  const unreadCutoff = new Date(Date.now() - days * 2 * 24 * 60 * 60_000);
  await prisma.notification.deleteMany({
    where: {
      OR: [
        { readAt: { not: null, lt: readCutoff } },
        { readAt: null, createdAt: { lt: unreadCutoff } },
      ],
    },
  });
}
