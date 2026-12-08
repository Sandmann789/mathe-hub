import {
  AuditAction,
  DuelInviteStatus,
  MatchOutcome,
  MatchStatus,
  NotificationType,
  Prisma,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";
import { env } from "../../config/env.js";
import { hashIp } from "../../security/crypto.js";
import { DUEL_GAMES, getDuelGame, type DuelGameRules } from "../../multiplayer/duelGames.js";
import { signJoinToken, signServerRequest } from "../../multiplayer/signing.js";
import { HttpError, parseInput } from "../../utils/httpError.js";
import { getMultiplayerConfig } from "../einstellungen/appSettingsService.js";
import { writeAuditLog } from "../system/auditService.js";
import { applyTransaction } from "../wirtschaft/economyService.js";
import { recordLeaderboardResult } from "../freunde/leaderboardService.js";
import { createNotification } from "../freunde/notificationService.js";
import { getPresenceStatus } from "../freunde/presenceService.js";
import { DAY, MINUTE, enforceRateLimit, enforceRateLimits } from "../system/rateLimitService.js";
import {
  areFriends,
  blocksBetween,
  findActivePlayerByUsername,
  parseUsername,
  serializableRetry,
} from "../freunde/socialCommon.js";

/*
 * Duelle zwischen Freunden. Die Haupt-App verwaltet nur Einladungen, legt das Match an,
 * stellt kurzlebige Join-Tokens aus und rechnet am Ende genau einmal ab.
 * Während des Matches spricht der Spiel-Server nicht mit der Datenbank.
 */

type Me = { id: string; username: string };

const NOT_POSSIBLE = "Eine Einladung ist gerade nicht möglich.";
const ACTIVE_STATUSES = [MatchStatus.created, MatchStatus.running];
/** Länger offene Matches gelten als hängengeblieben (z. B. Spiel-Server weg). */
const STALE_GRACE_MS = 5 * MINUTE;
const MAX_MATCH_MS = Math.max(...Object.values(DUEL_GAMES).map((game) => game.maxDurationMs)) + STALE_GRACE_MS;

function activeMatchCutoff() {
  return new Date(Date.now() - MAX_MATCH_MS);
}

function activeMatchFilter(userId: string): Prisma.MatchWhereInput {
  return {
    status: { in: ACTIVE_STATUSES },
    settledAt: null,
    createdAt: { gt: activeMatchCutoff() },
    players: { some: { userId } },
  };
}

/** Multiplayer ist versteckt: Solange das Flag aus ist, verhalten sich alle Endpunkte wie "nicht vorhanden". */
async function requireMultiplayer(gameId?: string): Promise<DuelGameRules | null> {
  const config = await getMultiplayerConfig();
  if (!config.enabled) throw new HttpError(404, "Nicht gefunden.");
  if (gameId === undefined) return null;
  const game = getDuelGame(gameId);
  const enabled = config.games.some((entry) => entry.id === gameId && entry.enabled);
  if (!game || !enabled) throw new HttpError(404, "Dieses Spiel ist gerade nicht verfügbar.");
  return game;
}

function requireGameServer() {
  if (!env.GAME_JOIN_SECRET || !env.GAME_SERVER_PUBLIC_URL) {
    throw new HttpError(503, "Der Spiel-Server ist noch nicht eingerichtet.");
  }
  return { secret: env.GAME_JOIN_SECRET, publicUrl: env.GAME_SERVER_PUBLIC_URL };
}

function websocketUrl(publicUrl: string): string {
  const url = new URL(publicUrl);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = "/ws";
  url.search = "";
  return url.toString();
}

/* ------------------------------------------------------------------ */
/* Einladungen                                                          */
/* ------------------------------------------------------------------ */

const inviteSchema = z
  .object({
    username: z.string(),
    gameId: z.string().trim().min(1).max(60),
  })
  .strict();

export async function sendDuelInvite(me: Me, raw: unknown) {
  const input = parseInput(inviteSchema, raw);
  const game = (await requireMultiplayer(input.gameId))!;
  requireGameServer();
  const usernameLower = parseUsername(input.username);

  await enforceRateLimits([
    { scope: "duel:inv:m", subject: me.id, limit: 6, windowMs: MINUTE },
    { scope: "duel:inv:10m", subject: me.id, limit: env.DUEL_INVITES_PER_10_MIN, windowMs: 10 * MINUTE },
  ]);

  const target = await findActivePlayerByUsername(prisma, usernameLower);
  if (!target) throw new HttpError(404, NOT_POSSIBLE);
  if (target.id === me.id) throw new HttpError(400, "Du kannst dich nicht selbst einladen.");

  const invite = await serializableRetry(async (tx) => {
    if (!(await areFriends(tx, me.id, target.id))) {
      throw new HttpError(409, "Du kannst nur Freunde einladen.");
    }
    const blocks = await blocksBetween(tx, me.id, target.id);
    if (blocks.aBlockedB || blocks.bBlockedA) throw new HttpError(404, NOT_POSSIBLE);

    const targetRow = await tx.user.findUniqueOrThrow({
      where: { id: target.id },
      select: { lastSeenAt: true, currentTabState: true, status: true, friendHideOnline: true },
    });
    if (getPresenceStatus(targetRow) !== "online") {
      // Wer seinen Status verbirgt, verrät ihn auch hier nicht.
      throw new HttpError(409, targetRow.friendHideOnline ? NOT_POSSIBLE : `${target.username} ist gerade nicht online.`);
    }

    const busy = await tx.match.count({
      where: { OR: [activeMatchFilter(me.id), activeMatchFilter(target.id)] },
    });
    if (busy > 0) throw new HttpError(409, "Einer von euch ist gerade schon in einem Duell.");

    const open = await tx.duelInvite.count({
      where: {
        status: DuelInviteStatus.pending,
        expiresAt: { gt: new Date() },
        OR: [
          { fromUserId: me.id, toUserId: target.id },
          { fromUserId: target.id, toUserId: me.id },
        ],
      },
    });
    if (open > 0) throw new HttpError(409, "Zwischen euch gibt es schon eine offene Einladung.");

    const created = await tx.duelInvite.create({
      data: {
        fromUserId: me.id,
        toUserId: target.id,
        gameId: game.id,
        expiresAt: new Date(Date.now() + env.DUEL_INVITE_TTL_SECONDS * 1000),
      },
      select: { id: true, expiresAt: true },
    });
    await createNotification(tx, {
      userId: target.id,
      type: NotificationType.duel_invite,
      payload: { fromUserId: me.id, inviteId: created.id, gameId: game.id },
    });
    return created;
  });

  return { inviteId: invite.id, expiresAt: invite.expiresAt.toISOString() };
}

const respondSchema = z
  .object({
    inviteId: z.string().min(1).max(40),
    action: z.enum(["accept", "decline"]),
  })
  .strict();

async function markInviteNotificationRead(tx: Prisma.TransactionClient, userId: string, inviteId: string) {
  await tx.notification.updateMany({
    where: {
      userId,
      type: NotificationType.duel_invite,
      readAt: null,
      payload: { contains: `"inviteId":"${inviteId}"` },
    },
    data: { readAt: new Date() },
  });
}

export async function respondToDuelInvite(me: Me, raw: unknown) {
  const input = parseInput(respondSchema, raw);
  await requireMultiplayer();
  await enforceRateLimit({ scope: "duel:resp", subject: me.id, limit: 20, windowMs: MINUTE });

  const result = await serializableRetry(async (tx) => {
    const invite = await tx.duelInvite.findFirst({
      where: { id: input.inviteId, toUserId: me.id },
      select: { id: true, fromUserId: true, gameId: true, status: true, expiresAt: true },
    });
    if (!invite) throw new HttpError(404, "Diese Einladung gibt es nicht mehr.");
    if (invite.status !== DuelInviteStatus.pending) {
      throw new HttpError(410, "Diese Einladung ist nicht mehr offen.");
    }
    if (invite.expiresAt <= new Date()) {
      await tx.duelInvite.update({ where: { id: invite.id }, data: { status: DuelInviteStatus.expired } });
      return { status: "expired" as const };
    }
    await markInviteNotificationRead(tx, me.id, invite.id);

    if (input.action === "decline") {
      await tx.duelInvite.update({
        where: { id: invite.id },
        data: { status: DuelInviteStatus.declined, respondedAt: new Date() },
      });
      return { status: "declined" as const };
    }

    // Vorbedingungen beim Annehmen erneut prüfen – seit der Einladung kann sich viel geändert haben.
    const config = await getMultiplayerConfig();
    const game = getDuelGame(invite.gameId);
    if (!game || !config.games.some((entry) => entry.id === invite.gameId && entry.enabled)) {
      throw new HttpError(409, "Dieses Spiel ist gerade nicht verfügbar.");
    }
    const inviter = await tx.user.findUnique({
      where: { id: invite.fromUserId },
      select: { username: true, status: true, role: true, lastSeenAt: true, currentTabState: true },
    });
    if (!inviter || inviter.status !== "active" || inviter.role !== "user") {
      throw new HttpError(409, "Diese Einladung ist nicht mehr gültig.");
    }
    if (!(await areFriends(tx, me.id, invite.fromUserId))) {
      throw new HttpError(409, "Diese Einladung ist nicht mehr gültig.");
    }
    const blocks = await blocksBetween(tx, me.id, invite.fromUserId);
    if (blocks.aBlockedB || blocks.bBlockedA) throw new HttpError(409, "Diese Einladung ist nicht mehr gültig.");
    if (getPresenceStatus(inviter) === "offline") {
      throw new HttpError(409, `${inviter.username} ist nicht mehr online.`);
    }
    const busy = await tx.match.count({
      where: { OR: [activeMatchFilter(me.id), activeMatchFilter(invite.fromUserId)] },
    });
    if (busy > 0) throw new HttpError(409, "Einer von euch ist gerade schon in einem Duell.");

    const match = await tx.match.create({
      data: {
        gameId: game.id,
        status: MatchStatus.created,
        players: {
          create: [
            { userId: invite.fromUserId, role: "a" },
            { userId: me.id, role: "b" },
          ],
        },
      },
      select: { id: true, gameId: true },
    });
    await tx.duelInvite.update({
      where: { id: invite.id },
      data: { status: DuelInviteStatus.accepted, respondedAt: new Date(), matchId: match.id },
    });
    return { status: "accepted" as const, matchId: match.id };
  });

  if (result.status === "expired") throw new HttpError(410, "Diese Einladung ist abgelaufen.");
  if (result.status === "declined") return { status: "declined" as const };
  return { status: "accepted" as const, join: await issueJoinToken(me, result.matchId, { skipRateLimit: true }) };
}

const inviteIdSchema = z.object({ inviteId: z.string().min(1).max(40) }).strict();

export async function withdrawDuelInvite(me: Me, raw: unknown) {
  const input = parseInput(inviteIdSchema, raw);
  await requireMultiplayer();
  await enforceRateLimit({ scope: "duel:resp", subject: me.id, limit: 20, windowMs: MINUTE });
  await serializableRetry(async (tx) => {
    const invite = await tx.duelInvite.findFirst({
      where: { id: input.inviteId, fromUserId: me.id, status: DuelInviteStatus.pending },
      select: { id: true, toUserId: true },
    });
    if (!invite) throw new HttpError(404, "Diese Einladung ist nicht mehr offen.");
    await tx.duelInvite.update({
      where: { id: invite.id },
      data: { status: DuelInviteStatus.withdrawn, respondedAt: new Date() },
    });
    await tx.notification.deleteMany({
      where: {
        userId: invite.toUserId,
        type: NotificationType.duel_invite,
        readAt: null,
        payload: { contains: `"inviteId":"${invite.id}"` },
      },
    });
  });
  return { status: "withdrawn" as const };
}

/* ------------------------------------------------------------------ */
/* Join-Token und Status                                                */
/* ------------------------------------------------------------------ */

export async function issueJoinToken(me: Me, rawMatchId: unknown, options: { skipRateLimit?: boolean } = {}) {
  const matchId = parseInput(z.string().min(1).max(40), rawMatchId, "Ungültiges Match.");
  const server = requireGameServer();
  if (!options.skipRateLimit) {
    await requireMultiplayer();
    await enforceRateLimit({ scope: "duel:tok", subject: me.id, limit: 20, windowMs: MINUTE });
  }

  const player = await prisma.matchPlayer.findFirst({
    where: {
      matchId,
      userId: me.id,
      match: { status: { in: ACTIVE_STATUSES }, settledAt: null, createdAt: { gt: activeMatchCutoff() } },
    },
    select: { role: true, match: { select: { gameId: true } } },
  });
  if (!player) throw new HttpError(404, "Dieses Duell ist nicht mehr aktiv.");

  const token = signJoinToken(
    server.secret,
    { mid: matchId, uid: me.id, name: me.username, role: player.role, gid: player.match.gameId },
    env.DUEL_JOIN_TOKEN_TTL_SECONDS,
  );
  return {
    matchId,
    gameId: player.match.gameId,
    role: player.role,
    url: websocketUrl(server.publicUrl),
    token,
    expiresInSeconds: env.DUEL_JOIN_TOKEN_TTL_SECONDS,
  };
}

/** Kleiner Zustand für den Heartbeat (nur wenn der Client das Flag kennt und "duel: true" schickt). */
export async function getDuelHeartbeatState(userId: string) {
  const config = await getMultiplayerConfig();
  if (!config.enabled) return null;

  const now = new Date();
  const [invites, match] = await Promise.all([
    prisma.duelInvite.findMany({
      where: {
        status: DuelInviteStatus.pending,
        expiresAt: { gt: now },
        OR: [
          { toUserId: userId, fromUser: { status: "active" } },
          { fromUserId: userId },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        gameId: true,
        expiresAt: true,
        fromUserId: true,
        fromUser: { select: { username: true } },
        toUser: { select: { username: true } },
      },
    }),
    prisma.match.findFirst({
      where: activeMatchFilter(userId),
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        gameId: true,
        status: true,
        players: { select: { userId: true, user: { select: { username: true } } } },
      },
    }),
  ]);

  const games = config.games.filter((game) => game.enabled).map((game) => ({ id: game.id, name: game.name }));
  return {
    games,
    incoming: invites
      .filter((invite) => invite.fromUserId !== userId)
      .map((invite) => ({
        id: invite.id,
        gameId: invite.gameId,
        from: invite.fromUser.username,
        expiresAt: invite.expiresAt.toISOString(),
      })),
    outgoing: invites
      .filter((invite) => invite.fromUserId === userId)
      .map((invite) => ({
        id: invite.id,
        gameId: invite.gameId,
        to: invite.toUser.username,
        expiresAt: invite.expiresAt.toISOString(),
      })),
    activeMatch: match
      ? {
          matchId: match.id,
          gameId: match.gameId,
          opponent: match.players.find((player) => player.userId !== userId)?.user.username ?? null,
        }
      : null,
  };
}

export async function getDuelState(me: Me) {
  await requireMultiplayer();
  await enforceRateLimit({ scope: "duel:state", subject: me.id, limit: 30, windowMs: MINUTE });
  return getDuelHeartbeatState(me.id);
}

/* ------------------------------------------------------------------ */
/* Meldungen des Spiel-Servers                                          */
/* ------------------------------------------------------------------ */

/** Nonce einmalig verbrauchen. false = schon gesehen (Replay). */
export async function consumeServerNonce(nonce: string): Promise<boolean> {
  try {
    await prisma.serverRequestNonce.create({ data: { nonce } });
    return true;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false;
    throw error;
  }
}

export async function markMatchStarted(rawMatchId: unknown) {
  const matchId = parseInput(z.string().min(1).max(40), rawMatchId);
  const result = await prisma.match.updateMany({
    where: { id: matchId, status: MatchStatus.created, settledAt: null },
    data: { status: MatchStatus.running, startedAt: new Date() },
  });
  return { updated: result.count };
}

const resultSchema = z
  .object({
    matchId: z.string().min(1).max(40),
    gameId: z.string().min(1).max(60),
    endReason: z.enum(["finished", "forfeit", "aborted"]),
    durationMs: z.number().int().min(0).max(DAY),
    players: z
      .array(
        z
          .object({
            role: z.string().min(1).max(10),
            score: z.number().int().min(0).max(1_000_000),
            outcome: z.enum(["win", "loss", "draw", "forfeit", "aborted"]),
          })
          .strict(),
      )
      .min(2)
      .max(8),
  })
  .strict();

export type MatchResultReport = z.infer<typeof resultSchema>;

function startOfUtcDay(date = new Date()) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** Prüft, ob die gemeldeten Ergebnisse zusammenpassen. Der Spiel-Server ist vertrauenswürdig, aber nicht fehlerfrei. */
function outcomesConsistent(report: MatchResultReport): boolean {
  const outcomes = report.players.map((player) => player.outcome);
  const count = (value: string) => outcomes.filter((outcome) => outcome === value).length;
  if (report.endReason === "aborted") return outcomes.every((outcome) => outcome === "aborted");
  if (report.endReason === "forfeit") return count("forfeit") >= 1 && count("win") === 1 && count("aborted") === 0;
  const draws = count("draw");
  if (draws > 0) return draws === outcomes.length;
  return count("win") === 1 && count("loss") === outcomes.length - 1;
}

type SettledPlayer = { userId: string; rewardCoins: number };

/**
 * Rechnet ein Match genau einmal ab. Schritt 1 beansprucht das Match in einer
 * serialisierbaren Transaktion (settledAt). Schritt 2 bucht die Coins idempotent über
 * applyTransaction. Wird dieselbe Meldung wiederholt, holt Schritt 2 nur fehlende
 * Buchungen nach – doppelt gebucht wird nie.
 */
export async function settleMatchResult(raw: unknown) {
  const report = parseInput(resultSchema, raw, "Ungültige Ergebnis-Meldung.");
  const game = DUEL_GAMES[report.gameId];
  if (!game) throw new HttpError(400, "Unbekanntes Spiel.");
  if (!outcomesConsistent(report)) throw new HttpError(400, "Widersprüchliches Ergebnis.");

  const claim = await serializableRetry(async (tx) => {
    const match = await tx.match.findUnique({
      where: { id: report.matchId },
      select: {
        id: true,
        gameId: true,
        status: true,
        createdAt: true,
        settledAt: true,
        players: { select: { userId: true, role: true, rewardCoins: true } },
      },
    });
    if (!match) throw new HttpError(404, "Match unbekannt.");
    if (match.gameId !== report.gameId) throw new HttpError(400, "Spiel passt nicht zum Match.");

    if (match.settledAt) {
      return { alreadySettled: true as const, status: match.status, players: match.players as SettledPlayer[] };
    }

    const roles = new Set(match.players.map((player) => player.role));
    if (report.players.length !== match.players.length || !report.players.every((player) => roles.has(player.role))) {
      throw new HttpError(400, "Spieler passen nicht zum Match.");
    }

    const now = new Date();
    // Die Dauer kann nie länger sein als die Zeit seit Anlage des Matches.
    const durationMs = Math.min(report.durationMs, now.getTime() - match.createdAt.getTime());
    const flags: string[] = [];
    let rewardable = report.endReason !== "aborted";

    if (rewardable && durationMs < game.minDurationMs) {
      flags.push("kurz");
      rewardable = false;
    }

    const userByRole = new Map(match.players.map((player) => [player.role, player.userId]));
    const userIds = match.players.map((player) => player.userId);

    if (rewardable) {
      const pairRewarded = await tx.match.count({
        where: {
          status: MatchStatus.finished,
          settledAt: { gte: startOfUtcDay(now) },
          AND: [
            ...userIds.map((userId) => ({ players: { some: { userId } } })),
            { players: { some: { rewardCoins: { gt: 0 } } } },
          ],
        },
      });
      if (pairRewarded >= env.DUEL_PAIR_REWARD_LIMIT_PER_DAY) {
        flags.push("paarlimit");
        rewardable = false;
      }
    }

    const winner = report.players.find((player) => player.outcome === "win");
    if (winner && report.endReason !== "aborted") {
      // Auffälliges Muster: immer derselbe Gewinner gegen denselben Gegner am selben Tag
      const winnerId = userByRole.get(winner.role)!;
      const sameWinnerToday = await tx.matchPlayer.count({
        where: {
          userId: winnerId,
          outcome: MatchOutcome.win,
          match: {
            settledAt: { gte: startOfUtcDay(now) },
            AND: userIds.filter((id) => id !== winnerId).map((userId) => ({ players: { some: { userId } } })),
          },
        },
      });
      if (sameWinnerToday + 1 >= 4) flags.push("einseitig");
    }
    if (report.endReason === "forfeit" && durationMs < game.minDurationMs * 2) flags.push("fruehe_aufgabe");

    const claimed = await tx.match.updateMany({
      where: { id: match.id, settledAt: null },
      data: {
        status: report.endReason === "aborted" ? MatchStatus.aborted : MatchStatus.finished,
        endedAt: now,
        durationMs,
        settledAt: now,
        endReason: report.endReason,
        flags: flags.length ? flags.join(",") : null,
      },
    });
    if (claimed.count !== 1) {
      return { alreadySettled: true as const, status: match.status, players: match.players as SettledPlayer[] };
    }

    const settled: SettledPlayer[] = [];
    for (const player of report.players) {
      const userId = userByRole.get(player.role)!;
      const outcome = player.outcome as MatchOutcome;
      const rewardCoins =
        rewardable && (outcome === "win" || outcome === "loss" || outcome === "draw") ? game.rewards[outcome] : 0;
      await tx.matchPlayer.update({
        where: { matchId_role: { matchId: match.id, role: player.role } },
        data: { outcome, score: player.score, rewardCoins },
      });
      settled.push({ userId, rewardCoins });

      if (rewardable) {
        for (const metric of game.leaderboard) {
          const value = metric.source === "wins" ? (outcome === "win" ? 1 : 0) : player.score;
          await recordLeaderboardResult(tx, { userId, gameId: game.id, metric, value, at: now });
        }
      }
    }

    return {
      alreadySettled: false as const,
      status: MatchStatus.finished,
      players: settled,
      detail: `${game.id} ${report.endReason}, ${Math.round(durationMs / 1000)} s${flags.length ? `, Hinweise: ${flags.join(",")}` : ""}`,
    };
  });

  if (!claim.alreadySettled) {
    await writeAuditLog({
      actorId: null,
      action: AuditAction.match_settled,
      targetType: "match",
      targetId: report.matchId,
      detail: claim.detail,
    });
  }

  const booked = await bookMatchRewards(report.matchId, game, claim.players);
  return { matchId: report.matchId, alreadySettled: claim.alreadySettled, booked };
}

/** Coins ausschließlich über die zentrale Buchungsfunktion, idempotent pro Match und Spieler. */
async function bookMatchRewards(matchId: string, game: DuelGameRules, players: SettledPlayer[]) {
  let booked = 0;
  for (const player of players) {
    if (player.rewardCoins <= 0) continue;
    try {
      const result = await applyTransaction({
        userId: player.userId,
        assetType: "coins",
        delta: player.rewardCoins,
        reason: `Duell: ${game.name}`,
        source: "spiel",
        idempotencyKey: `duel:${matchId}:${player.userId}`,
      });
      if (!result.idempotentReplay) booked += 1;
    } catch (error) {
      // Gesperrte Konten bekommen nichts; das Match bleibt trotzdem abgerechnet.
      const message = error instanceof Error ? error.message : String(error);
      if (!/Gesperrte Spieler|nicht gefunden/i.test(message)) throw error;
    }
  }
  return booked;
}

/**
 * Der Spiel-Server meldet beim Start: Alle offenen Matches sind verloren.
 * Sie enden ohne Gewinn und ohne Strafe.
 */
export async function abortAllOpenMatches(reason: string) {
  const now = new Date();
  const open = await prisma.match.findMany({
    where: { status: { in: ACTIVE_STATUSES }, settledAt: null },
    select: { id: true },
    take: 1000,
  });
  if (!open.length) return { aborted: 0 };
  const ids = open.map((match) => match.id);
  await prisma.$transaction([
    prisma.matchPlayer.updateMany({
      where: { matchId: { in: ids }, outcome: null },
      data: { outcome: MatchOutcome.aborted },
    }),
    prisma.match.updateMany({
      where: { id: { in: ids }, settledAt: null },
      data: { status: MatchStatus.aborted, endedAt: now, settledAt: now, endReason: reason },
    }),
  ]);
  return { aborted: ids.length };
}

/* ------------------------------------------------------------------ */
/* Admin                                                                */
/* ------------------------------------------------------------------ */

const abortSchema = z
  .object({
    matchId: z.string().min(1).max(40),
    reason: z.string().trim().min(3).max(240),
  })
  .strict();

export async function adminAbortMatch(raw: unknown, adminId: string, ip: string) {
  const input = parseInput(abortSchema, raw, "Match und Grund sind Pflicht.");
  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.match.updateMany({
      where: { id: input.matchId, settledAt: null },
      data: { status: MatchStatus.aborted, endedAt: now, settledAt: now, endReason: "admin" },
    });
    if (result.count === 0) return 0;
    await tx.matchPlayer.updateMany({
      where: { matchId: input.matchId, outcome: null },
      data: { outcome: MatchOutcome.aborted },
    });
    return result.count;
  });
  if (!updated) throw new HttpError(409, "Dieses Match ist schon beendet.");

  await writeAuditLog({
    actorId: adminId,
    action: AuditAction.match_aborted,
    targetType: "match",
    targetId: input.matchId,
    detail: input.reason,
    ipHash: hashIp(ip),
  });

  // Spiel-Server benachrichtigen (best effort). Auch ohne Antwort ist das Match in der DB beendet
  // und eine spätere Ergebnis-Meldung wird ignoriert.
  let gameServerNotified = false;
  if (env.GAME_SERVER_INTERNAL_URL && env.GAME_RESULT_SECRET) {
    const path = `/internal/matches/${encodeURIComponent(input.matchId)}/abort`;
    const body = JSON.stringify({ reason: "admin" });
    try {
      const response = await fetch(new URL(path, env.GAME_SERVER_INTERNAL_URL), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...signServerRequest(env.GAME_RESULT_SECRET, { method: "POST", path, body }),
        },
        body,
        signal: AbortSignal.timeout(3000),
      });
      gameServerNotified = response.ok;
    } catch {
      gameServerNotified = false;
    }
  }
  return { aborted: true, gameServerNotified };
}

export async function adminListMatches() {
  const select = {
    id: true,
    gameId: true,
    status: true,
    createdAt: true,
    startedAt: true,
    endedAt: true,
    durationMs: true,
    endReason: true,
    flags: true,
    players: {
      select: { role: true, outcome: true, score: true, rewardCoins: true, user: { select: { id: true, username: true } } },
    },
  } satisfies Prisma.MatchSelect;

  const [running, recent, flagged] = await Promise.all([
    prisma.match.findMany({
      where: { status: { in: ACTIVE_STATUSES }, settledAt: null },
      orderBy: { createdAt: "desc" },
      take: 50,
      select,
    }),
    prisma.match.findMany({
      where: { settledAt: { not: null } },
      orderBy: { settledAt: "desc" },
      take: 30,
      select,
    }),
    prisma.match.count({ where: { flags: { not: null }, createdAt: { gt: new Date(Date.now() - 7 * DAY) } } }),
  ]);

  const map = (match: Prisma.MatchGetPayload<{ select: typeof select }>) => ({
    id: match.id,
    gameId: match.gameId,
    status: match.status,
    createdAt: match.createdAt.toISOString(),
    startedAt: match.startedAt?.toISOString() ?? null,
    endedAt: match.endedAt?.toISOString() ?? null,
    durationMs: match.durationMs,
    endReason: match.endReason,
    flags: match.flags ? match.flags.split(",") : [],
    players: match.players.map((player) => ({
      userId: player.user.id,
      username: player.user.username,
      role: player.role,
      outcome: player.outcome,
      score: player.score,
      rewardCoins: player.rewardCoins,
    })),
  });

  return { running: running.map(map), recent: recent.map(map), flaggedLast7Days: flagged };
}

/* ------------------------------------------------------------------ */
/* Aufräumen                                                            */
/* ------------------------------------------------------------------ */

export async function cleanupDuels() {
  const now = new Date();
  await prisma.duelInvite.updateMany({
    where: { status: DuelInviteStatus.pending, expiresAt: { lt: now } },
    data: { status: DuelInviteStatus.expired },
  });
  // Erledigte Einladungen ohne Match nach 30 Tagen löschen
  await prisma.duelInvite.deleteMany({
    where: { status: { not: DuelInviteStatus.pending }, matchId: null, createdAt: { lt: new Date(now.getTime() - 30 * DAY) } },
  });
  // Hängengebliebene Matches (Spiel-Server weg, keine Meldung) ohne Gewinn beenden
  const stale = await prisma.match.findMany({
    where: { status: { in: ACTIVE_STATUSES }, settledAt: null, createdAt: { lt: activeMatchCutoff() } },
    select: { id: true },
    take: 500,
  });
  if (stale.length) {
    const ids = stale.map((match) => match.id);
    await prisma.matchPlayer.updateMany({ where: { matchId: { in: ids }, outcome: null }, data: { outcome: MatchOutcome.aborted } });
    await prisma.match.updateMany({
      where: { id: { in: ids }, settledAt: null },
      data: { status: MatchStatus.aborted, endedAt: now, settledAt: now, endReason: "zeitueberschreitung" },
    });
  }
  await prisma.serverRequestNonce.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - 10 * MINUTE) } } });
}
