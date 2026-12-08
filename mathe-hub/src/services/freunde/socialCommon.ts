import { FriendshipStatus, Prisma, UserRole, UserStatus, type Friendship } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";
import { env } from "../../config/env.js";
import { HttpError, parseInput } from "../../utils/httpError.js";

export type Db = Prisma.TransactionClient | typeof prisma;

/** Nur aktive, normale Spieler sind für andere Spieler sichtbar (kein Admin, kein Bann, keine Löschung). */
export const ACTIVE_PLAYER = {
  role: UserRole.user,
  status: UserStatus.active,
} as const;

export const usernameParamSchema = z
  .string()
  .trim()
  .min(3)
  .max(20)
  .regex(/^[A-Za-z0-9_-]+$/);

export function parseUsername(value: unknown): string {
  return parseInput(usernameParamSchema, value, "Ungültiger Username.").toLowerCase();
}

/** Beziehungen werden immer mit sortiertem Paar gespeichert (userLowId < userHighId). */
export function sortPair(a: string, b: string): { userLowId: string; userHighId: string } {
  return a < b ? { userLowId: a, userHighId: b } : { userLowId: b, userHighId: a };
}

export function friendRequestExpiryCutoff(now = Date.now()): Date {
  return new Date(now - env.FRIEND_REQUEST_EXPIRY_DAYS * 24 * 60 * 60_000);
}

export type Relation = "none" | "outgoing" | "incoming" | "friends";

/** Abgelaufene Anfragen werden beim Lesen wie "keine Anfrage" behandelt (kein Cron nötig). */
export function relationFor(
  row: Pick<Friendship, "status" | "requesterId" | "requestedAt"> | null | undefined,
  meId: string,
): Relation {
  if (!row) return "none";
  if (row.status === FriendshipStatus.accepted) return "friends";
  if (row.status === FriendshipStatus.pending && row.requestedAt > friendRequestExpiryCutoff()) {
    return row.requesterId === meId ? "outgoing" : "incoming";
  }
  return "none";
}

export function otherUserId(row: Pick<Friendship, "userLowId" | "userHighId">, meId: string): string {
  return row.userLowId === meId ? row.userHighId : row.userLowId;
}

export async function findActivePlayerByUsername(db: Db, usernameLower: string) {
  return db.user.findFirst({
    where: { usernameLower, ...ACTIVE_PLAYER },
    select: { id: true, username: true },
  });
}

export async function blocksBetween(db: Db, a: string, b: string) {
  const rows = await db.userBlock.findMany({
    where: {
      OR: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    },
    select: { blockerId: true },
  });
  return {
    aBlockedB: rows.some((row) => row.blockerId === a),
    bBlockedA: rows.some((row) => row.blockerId === b),
  };
}

export async function areFriends(db: Db, a: string, b: string): Promise<boolean> {
  const row = await db.friendship.findUnique({
    where: { userLowId_userHighId: sortPair(a, b) },
    select: { status: true },
  });
  return row?.status === FriendshipStatus.accepted;
}

function isRetryable(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === "P2002" || error.code === "P2034";
  }
  const message = error instanceof Error ? error.message : String(error);
  return /could not serialize|database is locked|SQLITE_BUSY|write conflict|deadlock/i.test(message);
}

/**
 * Führt eine Transaktion mit Wiederholung aus. Gleichzeitige Klicks laufen in den
 * Unique-Constraint (P2002) oder einen Serialisierungskonflikt und werden dann mit
 * dem inzwischen gespeicherten Zustand erneut ausgewertet.
 */
export async function serializableRetry<T>(
  work: (tx: Prisma.TransactionClient) => Promise<T>,
  attempts = 6,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await prisma.$transaction(work, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (error instanceof HttpError) throw error;
      lastError = error;
      if (!isRetryable(error) || attempt === attempts - 1) throw error;
      await new Promise((resolve) => setTimeout(resolve, 15 + Math.random() * 40 * (attempt + 1)));
    }
  }
  throw lastError;
}
