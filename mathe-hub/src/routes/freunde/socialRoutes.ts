import type { Express } from "express";
import { z } from "zod";
import { requireCsrf } from "../../security/csrf.js";
import {
  blockPlayer,
  enforceSocialRead,
  getFriendProfile,
  getSocialSettings,
  listBlocked,
  listFriendRequests,
  listFriends,
  removeFriend,
  reportPlayer,
  respondToFriendRequest,
  searchPlayers,
  sendFriendRequest,
  unblockPlayer,
  updateSocialSettings,
  withdrawFriendRequest,
} from "../../services/freunde/friendService.js";
import {
  getSocialCounters,
  listNotifications,
  markNotificationsRead,
} from "../../services/freunde/notificationService.js";
import { getLeaderboard, listLeaderboardGames } from "../../services/freunde/leaderboardService.js";
import { parseInput } from "../../utils/httpError.js";
import { asyncRoute, getClientIp, me, requireUserApi } from "../routeUtils.js";

/** Freunde, Benachrichtigungen, Meldungen und Bestenlisten (für eingeloggte Spieler). */
export function registerSocialRoutes(app: Express) {
  const read = [requireUserApi] as const;
  const write = [requireUserApi, requireCsrf] as const;

  app.get("/api/social/summary", ...read, asyncRoute(async (request, response) => {
    await enforceSocialRead(me(request).id);
    response.json(await getSocialCounters(me(request).id));
  }));

  app.get("/api/friends", ...read, asyncRoute(async (request, response) => {
    await enforceSocialRead(me(request).id);
    response.json(await listFriends(me(request)));
  }));

  app.get("/api/friends/requests", ...read, asyncRoute(async (request, response) => {
    await enforceSocialRead(me(request).id);
    response.json(await listFriendRequests(me(request)));
  }));

  app.get("/api/friends/blocked", ...read, asyncRoute(async (request, response) => {
    await enforceSocialRead(me(request).id);
    response.json(await listBlocked(me(request)));
  }));

  app.get("/api/friends/search", ...read, asyncRoute(async (request, response) => {
    response.json(await searchPlayers(me(request), request.authSession!.id, request.query.q));
  }));

  app.get("/api/friends/profile/:username", ...read, asyncRoute(async (request, response) => {
    await enforceSocialRead(me(request).id);
    response.json(await getFriendProfile(me(request), request.params.username));
  }));

  app.post("/api/friends/requests", ...write, asyncRoute(async (request, response) => {
    response.status(201).json(await sendFriendRequest(me(request), request.body?.username));
  }));

  app.post("/api/friends/requests/respond", ...write, asyncRoute(async (request, response) => {
    response.json(await respondToFriendRequest(me(request), request.body?.username, request.body?.action));
  }));

  app.post("/api/friends/requests/withdraw", ...write, asyncRoute(async (request, response) => {
    response.json(await withdrawFriendRequest(me(request), request.body?.username));
  }));

  app.post("/api/friends/remove", ...write, asyncRoute(async (request, response) => {
    response.json(await removeFriend(me(request), request.body?.username));
  }));

  app.post("/api/friends/block", ...write, asyncRoute(async (request, response) => {
    response.json(await blockPlayer(me(request), request.body?.username));
  }));

  app.post("/api/friends/unblock", ...write, asyncRoute(async (request, response) => {
    response.json(await unblockPlayer(me(request), request.body?.username));
  }));

  app.get("/api/social/settings", ...read, asyncRoute(async (request, response) => {
    await enforceSocialRead(me(request).id);
    response.json(await getSocialSettings(me(request)));
  }));

  app.post("/api/social/settings", ...write, asyncRoute(async (request, response) => {
    response.json(await updateSocialSettings(me(request), request.body));
  }));

  app.post("/api/reports", ...write, asyncRoute(async (request, response) => {
    response.status(201).json(await reportPlayer(me(request), request.body, getClientIp(request)));
  }));

  app.get("/api/notifications", ...read, asyncRoute(async (request, response) => {
    await enforceSocialRead(me(request).id);
    response.json({ items: await listNotifications(me(request).id) });
  }));

  const readSchema = z.union([
    z.object({ all: z.literal(true) }).strict(),
    z.object({ ids: z.array(z.string().min(1).max(40)).min(1).max(50) }).strict(),
  ]);

  app.post("/api/notifications/read", ...write, asyncRoute(async (request, response) => {
    await enforceSocialRead(me(request).id);
    const input = parseInput(readSchema, request.body);
    response.json(await markNotificationsRead(me(request).id, "all" in input ? "all" : input.ids));
  }));

  app.get("/api/leaderboard/games", ...read, asyncRoute(async (request, response) => {
    await enforceSocialRead(me(request).id);
    response.setHeader("Cache-Control", "private, max-age=60");
    response.json(await listLeaderboardGames());
  }));

  app.get("/api/leaderboard", ...read, asyncRoute(async (request, response) => {
    await enforceSocialRead(me(request).id);
    response.setHeader("Cache-Control", "private, max-age=30");
    response.json(await getLeaderboard(me(request), request.query));
  }));
}
