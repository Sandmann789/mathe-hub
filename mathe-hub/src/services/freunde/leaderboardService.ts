import { AuditAction, FriendshipStatus, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";
import { env } from "../../config/env.js";
import { hashIp } from "../../security/crypto.js";
import { getDuelGame, type DuelLeaderboardMetric } from "../../multiplayer/duelGames.js";
import { HttpError, parseInput } from "../../utils/httpError.js";
import { getMultiplayerConfig } from "../einstellungen/appSettingsService.js";
import { writeAuditLog } from "../system/auditService.js";
import { ACTIVE_PLAYER } from "./socialCommon.js";

/*
 * Bestenlisten lesen nur aus der kleinen Aggregat-Tabelle leaderboard_scores.
 * Geschrieben wird ausschließlich von der serverseitigen Abrechnung (recordLeaderboardResult).
 * Es gibt bewusst keine Liste nach Coins, Gems oder Items.
 */

export const TOP_LIMIT = 50;
export type Period = "week" | "month" | "all";

function isoWeek(date: Date): { year: number; week: number } {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return { year: target.getUTCFullYear(), week };
}

export function periodKey(period: Period, date = new Date()): string {
  if (period === "all") return "all";
  if (period === "month") {
    return `m:${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  }
  const { year, week } = isoWeek(date);
  return `w:${year}-W${String(week).padStart(2, "0")}`;
}

export function allPeriodKeys(date = new Date()): string[] {
  return [periodKey("all", date), periodKey("month", date), periodKey("week", date)];
}

/**
 * Einzige Schreibstelle für Bestenlisten. Läuft in derselben Transaktion wie die
 * Match-Abrechnung. Große Sprünge werden für das Admin-Dashboard markiert.
 */
export async function recordLeaderboardResult(
  tx: Prisma.TransactionClient,
  input: { userId: string; gameId: string; metric: DuelLeaderboardMetric; value: number; at?: Date },
) {
  if (!Number.isInteger(input.value) || input.value <= 0) return;
  for (const key of allPeriodKeys(input.at)) {
    const where = {
      userId_gameId_metric_periodKey: {
        userId: input.userId,
        gameId: input.gameId,
        metric: input.metric.metric,
        periodKey: key,
      },
    };
    const existing = await tx.leaderboardScore.findUnique({ where, select: { id: true, value: true } });
    const delta =
      input.metric.mode === "increment"
        ? input.value
        : Math.max(input.value - (existing?.value ?? 0), 0);
    if (existing && delta === 0) continue;

    const flagged = delta >= env.LEADERBOARD_JUMP_FLAG ? true : undefined;
    if (!existing) {
      await tx.leaderboardScore.create({
        data: {
          userId: input.userId,
          gameId: input.gameId,
          metric: input.metric.metric,
          periodKey: key,
          value: input.value,
          lastDelta: delta,
          flagged: flagged ?? false,
        },
      });
    } else {
      await tx.leaderboardScore.update({
        where: { id: existing.id },
        data: {
          value: input.metric.mode === "increment" ? { increment: delta } : input.value,
          lastDelta: delta,
          flagged,
        },
      });
    }
  }
}

/** Spiele mit serverseitig geprüften Ergebnissen. Partner-Spiele im iframe kommen hier nie vor. */
export async function listLeaderboardGames() {
  const config = await getMultiplayerConfig();
  if (!config.enabled) return { games: [] };
  return {
    games: config.games
      .filter((game) => game.enabled)
      .map((game) => getDuelGame(game.id))
      .filter((game): game is NonNullable<typeof game> => Boolean(game))
      .filter((game) => game.leaderboard.length > 0)
      .map((game) => ({
        id: game.id,
        name: game.name,
        metrics: game.leaderboard.map((metric) => ({ id: metric.metric, label: metric.label })),
      })),
  };
}

const querySchema = z.object({
  gameId: z.string().trim().min(1).max(60),
  metric: z.string().trim().min(1).max(40),
  period: z.enum(["week", "month", "all"]).default("week"),
  scope: z.enum(["friends", "global"]).default("friends"),
});

type Entry = { rank: number; username: string; value: number; isMe: boolean };

function rankSorted(rows: Array<{ userId: string; username: string; value: number }>, meId: string): Entry[] {
  const entries: Entry[] = [];
  let lastValue: number | null = null;
  let lastRank = 0;
  rows.forEach((row, index) => {
    const rank = row.value === lastValue ? lastRank : index + 1;
    lastValue = row.value;
    lastRank = rank;
    entries.push({ rank, username: row.username, value: row.value, isMe: row.userId === meId });
  });
  return entries;
}

export async function getLeaderboard(me: { id: string }, raw: unknown) {
  const input = parseInput(querySchema, raw, "Ungültige Bestenlisten-Auswahl.");
  const game = getDuelGame(input.gameId);
  const metric = game?.leaderboard.find((entry) => entry.metric === input.metric);
  if (!game || !metric) throw new HttpError(404, "Diese Bestenliste gibt es nicht.");

  const key = periodKey(input.period);
  const visibleUser = { ...ACTIVE_PLAYER, leaderboardHidden: false };
  const base = { gameId: game.id, metric: metric.metric, periodKey: key };

  if (input.scope === "friends") {
    const friendRows = await prisma.friendship.findMany({
      where: {
        status: FriendshipStatus.accepted,
        OR: [{ userLowId: me.id }, { userHighId: me.id }],
      },
      select: { userLowId: true, userHighId: true },
      take: env.FRIEND_MAX_FRIENDS + 50,
    });
    const ids = [me.id, ...friendRows.map((row) => (row.userLowId === me.id ? row.userHighId : row.userLowId))];
    const rows = await prisma.leaderboardScore.findMany({
      where: { ...base, userId: { in: ids }, user: visibleUser, value: { gt: 0 } },
      select: { userId: true, value: true, user: { select: { username: true } } },
      orderBy: [{ value: "desc" }, { updatedAt: "asc" }],
    });
    const ranked = rankSorted(
      rows.map((row) => ({ userId: row.userId, username: row.user.username, value: row.value })),
      me.id,
    );
    const mine = ranked.find((entry) => entry.isMe) ?? null;
    return {
      scope: "friends" as const,
      period: input.period,
      entries: ranked.slice(0, TOP_LIMIT),
      me: mine ? { rank: mine.rank, value: mine.value } : null,
    };
  }

  const meRow = await prisma.user.findUniqueOrThrow({
    where: { id: me.id },
    select: { leaderboardGlobalOptIn: true, leaderboardHidden: true },
  });
  if (!meRow.leaderboardGlobalOptIn) {
    throw new HttpError(
      403,
      "Die globale Bestenliste siehst du, wenn du in den Einstellungen „In der globalen Bestenliste anzeigen“ einschaltest.",
    );
  }

  const globalUser = { ...visibleUser, leaderboardGlobalOptIn: true };
  const rows = await prisma.leaderboardScore.findMany({
    where: { ...base, user: globalUser, value: { gt: 0 } },
    select: { userId: true, value: true, user: { select: { username: true } } },
    orderBy: [{ value: "desc" }, { updatedAt: "asc" }],
    take: TOP_LIMIT,
  });
  const entries = rankSorted(
    rows.map((row) => ({ userId: row.userId, username: row.user.username, value: row.value })),
    me.id,
  );

  let mine: { rank: number; value: number } | null = null;
  const inTop = entries.find((entry) => entry.isMe);
  if (inTop) {
    mine = { rank: inTop.rank, value: inTop.value };
  } else if (!meRow.leaderboardHidden) {
    const myScore = await prisma.leaderboardScore.findUnique({
      where: { userId_gameId_metric_periodKey: { userId: me.id, ...base } },
      select: { value: true },
    });
    if (myScore && myScore.value > 0) {
      const better = await prisma.leaderboardScore.count({
        where: { ...base, user: globalUser, value: { gt: myScore.value } },
      });
      mine = { rank: better + 1, value: myScore.value };
    }
  }

  return { scope: "global" as const, period: input.period, entries, me: mine };
}

/* ------------------------------------------------------------------ */
/* Admin                                                                */
/* ------------------------------------------------------------------ */

const reasonSchema = z.string().trim().min(3).max(240);

const removeSchema = z
  .object({
    userId: z.string().min(1).max(60),
    gameId: z.string().trim().min(1).max(60),
    periodKey: z.string().trim().max(20).optional(),
    reason: reasonSchema,
  })
  .strict();

export async function adminRemoveLeaderboardEntries(raw: unknown, adminId: string, ip: string) {
  const input = parseInput(removeSchema, raw, "Spieler, Spiel und Grund sind Pflicht.");
  const result = await prisma.leaderboardScore.deleteMany({
    where: { userId: input.userId, gameId: input.gameId, ...(input.periodKey ? { periodKey: input.periodKey } : {}) },
  });
  await writeAuditLog({
    actorId: adminId,
    action: AuditAction.leaderboard_entry_removed,
    targetType: "user",
    targetId: input.userId,
    detail: `${input.gameId}/${input.periodKey ?? "alle Zeiträume"}: ${result.count} Einträge – ${input.reason}`,
    ipHash: hashIp(ip),
  });
  return { removed: result.count };
}

const resetSchema = z
  .object({
    gameId: z.string().trim().min(1).max(60),
    periodKey: z.string().trim().max(20).optional(),
    reason: reasonSchema,
  })
  .strict();

export async function adminResetLeaderboard(raw: unknown, adminId: string, ip: string) {
  const input = parseInput(resetSchema, raw, "Spiel und Grund sind Pflicht.");
  const result = await prisma.leaderboardScore.deleteMany({
    where: { gameId: input.gameId, ...(input.periodKey ? { periodKey: input.periodKey } : {}) },
  });
  await writeAuditLog({
    actorId: adminId,
    action: AuditAction.leaderboard_reset,
    targetType: "leaderboard",
    targetId: input.gameId,
    detail: `${input.periodKey ?? "alle Zeiträume"}: ${result.count} Einträge – ${input.reason}`,
    ipHash: hashIp(ip),
  });
  return { removed: result.count };
}

const hideSchema = z
  .object({
    userId: z.string().min(1).max(60),
    hidden: z.boolean(),
    reason: reasonSchema,
  })
  .strict();

export async function adminSetLeaderboardHidden(raw: unknown, adminId: string, ip: string) {
  const input = parseInput(hideSchema, raw, "Spieler und Grund sind Pflicht.");
  await prisma.user.update({ where: { id: input.userId }, data: { leaderboardHidden: input.hidden } });
  await writeAuditLog({
    actorId: adminId,
    action: AuditAction.leaderboard_visibility_changed,
    targetType: "user",
    targetId: input.userId,
    detail: `${input.hidden ? "ausgeblendet" : "wieder sichtbar"} – ${input.reason}`,
    ipHash: hashIp(ip),
  });
  return { hidden: input.hidden };
}

export async function adminListFlaggedScores() {
  const rows = await prisma.leaderboardScore.findMany({
    where: { flagged: true },
    orderBy: { updatedAt: "desc" },
    take: 50,
    select: {
      userId: true,
      gameId: true,
      metric: true,
      periodKey: true,
      value: true,
      lastDelta: true,
      updatedAt: true,
      user: { select: { username: true } },
    },
  });
  return rows.map((row) => ({
    userId: row.userId,
    username: row.user.username,
    gameId: row.gameId,
    metric: row.metric,
    periodKey: row.periodKey,
    value: row.value,
    lastDelta: row.lastDelta,
    updatedAt: row.updatedAt.toISOString(),
  }));
}

/** Alte Wochen-/Monatslisten löschen. Die Gesamtliste bleibt. */
export async function cleanupLeaderboardPeriods() {
  const cutoff = new Date(Date.now() - env.LEADERBOARD_PERIOD_RETENTION_DAYS * 24 * 60 * 60_000);
  await prisma.leaderboardScore.deleteMany({
    where: {
      periodKey: { not: "all" },
      updatedAt: { lt: cutoff },
    },
  });
}
