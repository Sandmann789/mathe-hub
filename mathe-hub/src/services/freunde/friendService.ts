import {
  AuditAction,
  DuelInviteStatus,
  FriendshipStatus,
  NotificationType,
  UserReportReason,
  type Prisma,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";
import { env } from "../../config/env.js";
import { hashIp } from "../../security/crypto.js";
import { HttpError, parseInput } from "../../utils/httpError.js";
import { writeAuditLog } from "../system/auditService.js";
import { createNotification, deleteUnreadFrom } from "./notificationService.js";
import { getPresenceStatus } from "./presenceService.js";
import { DAY, MINUTE, enforceRateLimits, hitRateLimit, peekRateLimit } from "../system/rateLimitService.js";
import {
  ACTIVE_PLAYER,
  blocksBetween,
  findActivePlayerByUsername,
  friendRequestExpiryCutoff,
  otherUserId,
  parseUsername,
  relationFor,
  serializableRetry,
  sortPair,
  type Relation,
} from "./socialCommon.js";

type Me = { id: string; username: string };

/** Neutral, damit niemand erfährt, ob ein Account existiert, gesperrt ist oder einen blockiert hat. */
const NOT_POSSIBLE = "Diese Anfrage ist gerade nicht möglich.";
const WITHDRAW_COOLDOWN_MS = 60 * 60_000;

function socialActionLimit(userId: string) {
  return {
    scope: "social:act",
    subject: userId,
    limit: env.SOCIAL_ACTIONS_PER_MINUTE,
    windowMs: MINUTE,
    message: "Das ging gerade sehr schnell. Bitte warte einen Moment.",
  };
}

export async function enforceSocialRead(userId: string) {
  await enforceRateLimits([
    {
      scope: "social:read",
      subject: userId,
      limit: env.SOCIAL_READS_PER_MINUTE,
      windowMs: MINUTE,
    },
  ]);
}

/* ------------------------------------------------------------------ */
/* Suche                                                                */
/* ------------------------------------------------------------------ */

const searchSchema = z
  .string()
  .trim()
  .min(3)
  .max(20)
  .regex(/^[A-Za-z0-9_-]+$/);

/**
 * Präfix-Suche: ab 3 Zeichen, höchstens 10 Treffer, keine Pagination.
 * Drei Zähler (Session/Minute, Nutzer/10 min, Nutzer/Tag) verhindern das Durchprobieren
 * aller Buchstabenkombinationen und damit das Aufzählen der Nutzerliste.
 */
export async function searchPlayers(me: Me, sessionId: string, rawQuery: unknown) {
  const query = parseInput(
    searchSchema,
    rawQuery,
    "Bitte gib mindestens 3 Zeichen ein (Buchstaben, Zahlen, _ oder -).",
  ).toLowerCase();

  await enforceRateLimits([
    {
      scope: "fsearch:s",
      subject: sessionId,
      limit: env.FRIEND_SEARCH_PER_MINUTE_SESSION,
      windowMs: MINUTE,
      message: "Du suchst gerade sehr schnell. Bitte warte eine Minute.",
    },
    {
      scope: "fsearch:u",
      subject: me.id,
      limit: env.FRIEND_SEARCH_PER_10_MIN,
      windowMs: 10 * MINUTE,
      message: "Du hast viele Suchen gemacht. Bitte warte ein paar Minuten.",
    },
    {
      scope: "fsearch:d",
      subject: me.id,
      limit: env.FRIEND_SEARCH_PER_DAY,
      windowMs: DAY,
      message: "Für heute hast du genug gesucht. Morgen geht es weiter.",
    },
  ]);

  const candidates = await prisma.user.findMany({
    where: {
      usernameLower: { startsWith: query },
      ...ACTIVE_PLAYER,
      friendSearchVisible: true,
      id: { not: me.id },
      blocksGiven: { none: { blockedId: me.id } },
      blocksReceived: { none: { blockerId: me.id } },
    },
    select: { id: true, username: true, usernameLower: true },
    orderBy: { usernameLower: "asc" },
    take: 25,
  });

  // "_" ist in LIKE ein Platzhalter – darum exakt nachfiltern.
  const matches = candidates.filter((user) => user.usernameLower.startsWith(query)).slice(0, 10);
  if (!matches.length) return { results: [] };

  const ids = matches.map((user) => user.id);
  const rows = await prisma.friendship.findMany({
    where: {
      OR: [
        { userLowId: me.id, userHighId: { in: ids } },
        { userHighId: me.id, userLowId: { in: ids } },
      ],
    },
    select: { userLowId: true, userHighId: true, status: true, requesterId: true, requestedAt: true },
  });
  const byOther = new Map(rows.map((row) => [otherUserId(row, me.id), row]));

  return {
    results: matches.map((user) => ({
      username: user.username,
      relation: relationFor(byOther.get(user.id), me.id),
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Anfragen                                                             */
/* ------------------------------------------------------------------ */

async function countFriends(tx: Prisma.TransactionClient, userId: string) {
  return tx.friendship.count({
    where: {
      status: FriendshipStatus.accepted,
      OR: [
        { userLowId: userId, userHigh: ACTIVE_PLAYER },
        { userHighId: userId, userLow: ACTIVE_PLAYER },
      ],
    },
  });
}

async function assertFriendCapacity(tx: Prisma.TransactionClient, meId: string, otherId: string) {
  const [mine, theirs] = await Promise.all([countFriends(tx, meId), countFriends(tx, otherId)]);
  if (mine >= env.FRIEND_MAX_FRIENDS) {
    throw new HttpError(409, `Deine Freundesliste ist voll (höchstens ${env.FRIEND_MAX_FRIENDS} Freunde).`);
  }
  if (theirs >= env.FRIEND_MAX_FRIENDS) {
    throw new HttpError(409, NOT_POSSIBLE);
  }
}

async function assertOutgoingCapacity(tx: Prisma.TransactionClient, meId: string) {
  const open = await tx.friendship.count({
    where: {
      requesterId: meId,
      status: FriendshipStatus.pending,
      requestedAt: { gt: friendRequestExpiryCutoff() },
    },
  });
  if (open >= env.FRIEND_MAX_OPEN_OUTGOING) {
    throw new HttpError(
      409,
      `Du hast schon ${env.FRIEND_MAX_OPEN_OUTGOING} offene Anfragen. Warte auf Antworten oder ziehe eine zurück.`,
    );
  }
}

async function markRequestNotificationsRead(tx: Prisma.TransactionClient, userId: string, fromUserId: string) {
  await tx.notification.updateMany({
    where: {
      userId,
      readAt: null,
      type: NotificationType.friend_request,
      payload: { contains: `"fromUserId":"${fromUserId}"` },
    },
    data: { readAt: new Date() },
  });
}

/**
 * Freundschaftsanfrage senden. Liegt bereits eine offene Gegenanfrage vor,
 * werden beide sofort Freunde. Gleichzeitige Klicks landen über den
 * Unique-Constraint (sortiertes Paar) und Wiederholung immer in genau einer Zeile.
 */
export async function sendFriendRequest(me: Me, rawUsername: unknown): Promise<{ relation: Relation }> {
  const usernameLower = parseUsername(rawUsername);
  await enforceRateLimits([socialActionLimit(me.id)]);

  const target = await findActivePlayerByUsername(prisma, usernameLower);
  if (target?.id === me.id) {
    throw new HttpError(400, "Du kannst dir nicht selbst eine Anfrage schicken.");
  }
  if (!target) {
    throw new HttpError(404, NOT_POSSIBLE);
  }

  const sentToday = await peekRateLimit({ scope: "freq:d", subject: me.id, windowMs: DAY });
  if (sentToday >= env.FRIEND_MAX_REQUESTS_PER_DAY) {
    throw new HttpError(429, "Du hast heute schon genug Anfragen gesendet. Morgen geht es weiter.");
  }

  const pair = sortPair(me.id, target.id);
  const result = await serializableRetry(async (tx) => {
    const blocks = await blocksBetween(tx, me.id, target.id);
    if (blocks.aBlockedB) {
      throw new HttpError(409, "Du hast diesen Spieler blockiert. Entsperre ihn zuerst.");
    }
    if (blocks.bBlockedA) {
      throw new HttpError(404, NOT_POSSIBLE);
    }

    const now = new Date();
    const row = await tx.friendship.findUnique({ where: { userLowId_userHighId: pair } });
    const relation = relationFor(row, me.id);

    if (relation === "friends") throw new HttpError(409, "Ihr seid bereits befreundet.");
    if (relation === "outgoing") throw new HttpError(409, "Du hast dieser Person bereits eine Anfrage geschickt.");

    if (relation === "incoming" && row) {
      await assertFriendCapacity(tx, me.id, target.id);
      await tx.friendship.update({
        where: { id: row.id },
        data: { status: FriendshipStatus.accepted, acceptedAt: now, respondedAt: now, cooldownUntil: null },
      });
      await markRequestNotificationsRead(tx, me.id, target.id);
      await createNotification(tx, {
        userId: target.id,
        type: NotificationType.friend_accepted,
        payload: { fromUserId: me.id },
      });
      return { relation: "friends" as Relation, counted: false };
    }

    if (row) {
      if (row.cooldownUntil && row.cooldownUntil > now && row.requesterId === me.id) {
        throw new HttpError(429, "Du kannst dieser Person gerade keine neue Anfrage schicken. Versuche es später noch einmal.");
      }
      await assertOutgoingCapacity(tx, me.id);
      await tx.friendship.update({
        where: { id: row.id },
        data: {
          status: FriendshipStatus.pending,
          requesterId: me.id,
          requestedAt: now,
          respondedAt: null,
          acceptedAt: null,
          cooldownUntil: null,
        },
      });
    } else {
      await assertOutgoingCapacity(tx, me.id);
      await tx.friendship.create({
        data: { ...pair, requesterId: me.id, status: FriendshipStatus.pending, requestedAt: now },
      });
    }

    await createNotification(tx, {
      userId: target.id,
      type: NotificationType.friend_request,
      payload: { fromUserId: me.id },
    });
    return { relation: "outgoing" as Relation, counted: true };
  });

  if (result.counted) {
    await hitRateLimit({ scope: "freq:d", subject: me.id, limit: env.FRIEND_MAX_REQUESTS_PER_DAY, windowMs: DAY });
  }
  return { relation: result.relation };
}

/** Annehmen oder ablehnen. Bei Ablehnung erfährt der Absender nichts (keine Benachrichtigung). */
export async function respondToFriendRequest(me: Me, rawUsername: unknown, rawAction: unknown) {
  const usernameLower = parseUsername(rawUsername);
  const action = parseInput(z.enum(["accept", "decline"]), rawAction);
  await enforceRateLimits([socialActionLimit(me.id)]);

  const requester = await findActivePlayerByUsername(prisma, usernameLower);
  if (!requester) throw new HttpError(404, "Anfrage nicht gefunden.");

  return serializableRetry(async (tx) => {
    const row = await tx.friendship.findUnique({
      where: { userLowId_userHighId: sortPair(me.id, requester.id) },
    });
    if (!row || relationFor(row, me.id) !== "incoming") {
      throw new HttpError(404, "Anfrage nicht gefunden.");
    }

    const now = new Date();
    if (action === "accept") {
      await assertFriendCapacity(tx, me.id, requester.id);
      await tx.friendship.update({
        where: { id: row.id },
        data: { status: FriendshipStatus.accepted, acceptedAt: now, respondedAt: now },
      });
      await createNotification(tx, {
        userId: requester.id,
        type: NotificationType.friend_accepted,
        payload: { fromUserId: me.id },
      });
    } else {
      await tx.friendship.update({
        where: { id: row.id },
        data: {
          status: FriendshipStatus.declined,
          respondedAt: now,
          cooldownUntil: new Date(now.getTime() + env.FRIEND_REQUEST_COOLDOWN_DAYS * DAY),
        },
      });
    }
    await markRequestNotificationsRead(tx, me.id, requester.id);
    return { relation: (action === "accept" ? "friends" : "none") as Relation };
  });
}

/** Eigene offene Anfrage zurückziehen. Kurze Sperrfrist gegen Benachrichtigungs-Spam. */
export async function withdrawFriendRequest(me: Me, rawUsername: unknown) {
  const usernameLower = parseUsername(rawUsername);
  await enforceRateLimits([socialActionLimit(me.id)]);
  const target = await findActivePlayerByUsername(prisma, usernameLower);
  if (!target) throw new HttpError(404, "Anfrage nicht gefunden.");

  return serializableRetry(async (tx) => {
    const row = await tx.friendship.findUnique({
      where: { userLowId_userHighId: sortPair(me.id, target.id) },
    });
    if (!row || relationFor(row, me.id) !== "outgoing") {
      throw new HttpError(404, "Anfrage nicht gefunden.");
    }
    await tx.friendship.update({
      where: { id: row.id },
      data: {
        status: FriendshipStatus.withdrawn,
        respondedAt: new Date(),
        cooldownUntil: new Date(Date.now() + WITHDRAW_COOLDOWN_MS),
      },
    });
    await deleteUnreadFrom(tx, {
      userId: target.id,
      fromUserId: me.id,
      types: [NotificationType.friend_request],
    });
    return { relation: "none" as Relation };
  });
}

export async function removeFriend(me: Me, rawUsername: unknown) {
  const usernameLower = parseUsername(rawUsername);
  await enforceRateLimits([socialActionLimit(me.id)]);
  const target = await findActivePlayerByUsername(prisma, usernameLower);
  if (!target) throw new HttpError(404, "Freund nicht gefunden.");

  return serializableRetry(async (tx) => {
    const row = await tx.friendship.findUnique({
      where: { userLowId_userHighId: sortPair(me.id, target.id) },
    });
    if (!row || row.status !== FriendshipStatus.accepted) {
      throw new HttpError(404, "Freund nicht gefunden.");
    }
    await tx.friendship.update({
      where: { id: row.id },
      data: { status: FriendshipStatus.removed, respondedAt: new Date() },
    });
    await cancelPendingDuelInvites(tx, me.id, target.id);
    return { relation: "none" as Relation };
  });
}

async function cancelPendingDuelInvites(tx: Prisma.TransactionClient, a: string, b: string) {
  await tx.duelInvite.updateMany({
    where: {
      status: DuelInviteStatus.pending,
      OR: [
        { fromUserId: a, toUserId: b },
        { fromUserId: b, toUserId: a },
      ],
    },
    data: { status: DuelInviteStatus.withdrawn, respondedAt: new Date() },
  });
}

/* ------------------------------------------------------------------ */
/* Blockieren                                                           */
/* ------------------------------------------------------------------ */

/**
 * Blockieren beendet Freundschaft und offene Anfragen/Einladungen in beide Richtungen
 * und blendet beide gegenseitig in der Suche aus. Der Blockierte wird nicht informiert.
 */
export async function blockPlayer(me: Me, rawUsername: unknown) {
  const usernameLower = parseUsername(rawUsername);
  await enforceRateLimits([socialActionLimit(me.id)]);
  const target = await findActivePlayerByUsername(prisma, usernameLower);
  if (target?.id === me.id) throw new HttpError(400, "Du kannst dich nicht selbst blockieren.");
  if (!target) throw new HttpError(404, "Spieler nicht gefunden.");

  await serializableRetry(async (tx) => {
    const existing = await tx.userBlock.findUnique({
      where: { blockerId_blockedId: { blockerId: me.id, blockedId: target.id } },
    });
    if (!existing) {
      await tx.userBlock.create({ data: { blockerId: me.id, blockedId: target.id } });
    }

    const row = await tx.friendship.findUnique({
      where: { userLowId_userHighId: sortPair(me.id, target.id) },
    });
    if (row && (row.status === FriendshipStatus.accepted || row.status === FriendshipStatus.pending)) {
      await tx.friendship.update({
        where: { id: row.id },
        data: {
          status: row.status === FriendshipStatus.accepted ? FriendshipStatus.removed : FriendshipStatus.withdrawn,
          respondedAt: new Date(),
        },
      });
    }

    const notificationTypes = [
      NotificationType.friend_request,
      NotificationType.friend_accepted,
      NotificationType.duel_invite,
    ];
    await deleteUnreadFrom(tx, { userId: me.id, fromUserId: target.id, types: notificationTypes });
    await deleteUnreadFrom(tx, { userId: target.id, fromUserId: me.id, types: notificationTypes });
    await cancelPendingDuelInvites(tx, me.id, target.id);
  });
  return { blocked: true };
}

export async function unblockPlayer(me: Me, rawUsername: unknown) {
  const usernameLower = parseUsername(rawUsername);
  await enforceRateLimits([socialActionLimit(me.id)]);
  const target = await prisma.user.findFirst({
    where: { usernameLower },
    select: { id: true },
  });
  if (target) {
    await prisma.userBlock.deleteMany({ where: { blockerId: me.id, blockedId: target.id } });
  }
  return { blocked: false };
}

export async function listBlocked(me: Me) {
  const rows = await prisma.userBlock.findMany({
    where: { blockerId: me.id, blocked: ACTIVE_PLAYER },
    select: { blocked: { select: { username: true } } },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  return { blocked: rows.map((row) => ({ username: row.blocked.username })) };
}

/* ------------------------------------------------------------------ */
/* Listen und Profil                                                    */
/* ------------------------------------------------------------------ */

const PRESENCE_SELECT = {
  id: true,
  username: true,
  status: true,
  lastSeenAt: true,
  currentTabState: true,
  friendHideOnline: true,
} as const;

type PresenceUser = {
  status: Parameters<typeof getPresenceStatus>[0]["status"];
  lastSeenAt: Date | null;
  currentTabState: string | null;
  friendHideOnline: boolean;
};

export type FriendPresence = "online" | "inaktiv" | "offline" | "verborgen";

export function friendPresence(user: PresenceUser): FriendPresence {
  if (user.friendHideOnline) return "verborgen";
  return getPresenceStatus(user) as FriendPresence;
}

const PRESENCE_ORDER: Record<FriendPresence, number> = { online: 0, inaktiv: 1, offline: 2, verborgen: 3 };

/** Freundesliste: online zuerst. Gesperrte/gelöschte Freunde verschwinden sofort. */
export async function listFriends(me: Me) {
  const rows = await prisma.friendship.findMany({
    where: {
      status: FriendshipStatus.accepted,
      OR: [
        { userLowId: me.id, userHigh: ACTIVE_PLAYER },
        { userHighId: me.id, userLow: ACTIVE_PLAYER },
      ],
    },
    select: {
      userLowId: true,
      userLow: { select: PRESENCE_SELECT },
      userHigh: { select: PRESENCE_SELECT },
    },
    take: env.FRIEND_MAX_FRIENDS + 50,
  });

  const friends = rows
    .map((row) => (row.userLowId === me.id ? row.userHigh : row.userLow))
    .map((user) => ({ username: user.username, status: friendPresence(user) }))
    .sort(
      (a, b) =>
        PRESENCE_ORDER[a.status] - PRESENCE_ORDER[b.status] ||
        a.username.localeCompare(b.username, "de", { sensitivity: "base" }),
    );

  return { friends, max: env.FRIEND_MAX_FRIENDS };
}

export async function listFriendRequests(me: Me) {
  const cutoff = friendRequestExpiryCutoff();
  const rows = await prisma.friendship.findMany({
    where: {
      status: FriendshipStatus.pending,
      requestedAt: { gt: cutoff },
      OR: [
        { userLowId: me.id, userHigh: ACTIVE_PLAYER },
        { userHighId: me.id, userLow: ACTIVE_PLAYER },
      ],
    },
    select: {
      userLowId: true,
      requesterId: true,
      requestedAt: true,
      userLow: { select: { username: true } },
      userHigh: { select: { username: true } },
    },
    orderBy: { requestedAt: "desc" },
    take: 200,
  });

  const incoming: Array<{ username: string }> = [];
  const outgoing: Array<{ username: string }> = [];
  for (const row of rows) {
    const other = row.userLowId === me.id ? row.userHigh : row.userLow;
    (row.requesterId === me.id ? outgoing : incoming).push({ username: other.username });
  }
  return { incoming, outgoing, maxOutgoing: env.FRIEND_MAX_OPEN_OUTGOING };
}

const NEUTRAL_PROFILE_ERROR = "Dieses Profil ist nicht verfügbar.";

/**
 * Profil nur für Freunde und den Besitzer. Für alle anderen (und für nicht existierende
 * Accounts) gibt es dieselbe neutrale Antwort. Niemals enthalten: Label, E-Mail/IP,
 * Aktivitätsverlauf, Notizen, Sperrhistorie.
 */
export async function getFriendProfile(me: Me, rawUsername: unknown) {
  let usernameLower: string;
  try {
    usernameLower = parseUsername(rawUsername);
  } catch {
    throw new HttpError(404, NEUTRAL_PROFILE_ERROR);
  }

  const target = await prisma.user.findFirst({
    where: { usernameLower, ...ACTIVE_PLAYER },
    select: {
      ...PRESENCE_SELECT,
      createdAt: true,
      profileShowWallet: true,
    },
  });
  if (!target) throw new HttpError(404, NEUTRAL_PROFILE_ERROR);

  const isOwn = target.id === me.id;
  if (!isOwn) {
    const row = await prisma.friendship.findUnique({
      where: { userLowId_userHighId: sortPair(me.id, target.id) },
      select: { status: true },
    });
    if (row?.status !== FriendshipStatus.accepted) throw new HttpError(404, NEUTRAL_PROFILE_ERROR);
  }

  const showWallet = isOwn || target.profileShowWallet;
  const [wallet, inventory, stats] = await Promise.all([
    showWallet
      ? prisma.wallet.findUnique({ where: { userId: target.id }, select: { coins: true, gems: true } })
      : Promise.resolve(null),
    showWallet
      ? prisma.inventory.findMany({
          where: { userId: target.id, amount: { gt: 0 }, item: { active: true } },
          select: { amount: true, item: { select: { name: true, rarity: true } } },
          take: 50,
        })
      : Promise.resolve(null),
    prisma.leaderboardScore.findMany({
      where: { userId: target.id, periodKey: "all" },
      select: { gameId: true, metric: true, value: true },
      take: 50,
    }),
  ]);

  return {
    username: target.username,
    isOwn,
    memberSince: target.createdAt.toISOString().slice(0, 10),
    status: friendPresence(target),
    wallet: showWallet ? { coins: wallet?.coins ?? 0, gems: wallet?.gems ?? 0 } : null,
    items: showWallet
      ? (inventory ?? []).map((row) => ({ name: row.item.name, rarity: row.item.rarity, amount: row.amount }))
      : null,
    stats,
  };
}

/* ------------------------------------------------------------------ */
/* Einstellungen                                                        */
/* ------------------------------------------------------------------ */

const settingsSchema = z
  .object({
    searchVisible: z.boolean().optional(),
    hideOnline: z.boolean().optional(),
    showWallet: z.boolean().optional(),
    globalLeaderboard: z.boolean().optional(),
  })
  .strict();

export async function getSocialSettings(me: Me) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: me.id },
    select: {
      friendSearchVisible: true,
      friendHideOnline: true,
      profileShowWallet: true,
      leaderboardGlobalOptIn: true,
    },
  });
  return {
    searchVisible: user.friendSearchVisible,
    hideOnline: user.friendHideOnline,
    showWallet: user.profileShowWallet,
    globalLeaderboard: user.leaderboardGlobalOptIn,
  };
}

export async function updateSocialSettings(me: Me, raw: unknown) {
  const input = parseInput(settingsSchema, raw);
  await enforceRateLimits([socialActionLimit(me.id)]);
  await prisma.user.update({
    where: { id: me.id },
    data: {
      friendSearchVisible: input.searchVisible,
      friendHideOnline: input.hideOnline,
      profileShowWallet: input.showWallet,
      leaderboardGlobalOptIn: input.globalLeaderboard,
    },
  });
  return getSocialSettings(me);
}

/* ------------------------------------------------------------------ */
/* Melden                                                               */
/* ------------------------------------------------------------------ */

const reportSchema = z
  .object({
    username: z.unknown(),
    reason: z.nativeEnum(UserReportReason),
    message: z.string().trim().max(500).default(""),
  })
  .strict();

export async function reportPlayer(me: Me, raw: unknown, ip: string) {
  const input = parseInput(reportSchema, raw, "Bitte wähle einen Grund (Text höchstens 500 Zeichen).");
  const usernameLower = parseUsername(input.username);
  if (input.reason === UserReportReason.sonstiges && input.message.length < 5) {
    throw new HttpError(400, "Bitte beschreibe kurz, was passiert ist (mindestens 5 Zeichen).");
  }

  await enforceRateLimits([
    socialActionLimit(me.id),
    {
      scope: "report:d",
      subject: me.id,
      limit: env.REPORTS_PER_DAY,
      windowMs: DAY,
      message: "Du hast heute schon viele Meldungen geschickt. Danke! Morgen geht es wieder.",
    },
  ]);

  const target = await findActivePlayerByUsername(prisma, usernameLower);
  if (target?.id === me.id) throw new HttpError(400, "Du kannst dich nicht selbst melden.");
  if (!target) throw new HttpError(404, "Meldung nicht möglich.");

  const report = await prisma.userReport.create({
    data: {
      reporterId: me.id,
      reportedId: target.id,
      reason: input.reason,
      message: input.message,
    },
    select: { id: true },
  });

  await writeAuditLog({
    actorId: me.id,
    action: AuditAction.user_report_created,
    targetType: "user",
    targetId: target.id,
    detail: `Meldung ${report.id}: ${input.reason}`,
    ipHash: hashIp(ip),
  });

  return { ok: true };
}
