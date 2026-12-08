import type { Express } from "express";
import { requireAdmin } from "../../middleware/auth.js";
import { requireCsrf } from "../../security/csrf.js";
import {
  actOnReport,
  adminDeleteFriendRequest,
  adminRemoveFriendship,
  getPlayerSocial,
  getReportMetrics,
  listReports,
} from "../../services/admin/adminSocialService.js";
import {
  adminListFlaggedScores,
  adminRemoveLeaderboardEntries,
  adminResetLeaderboard,
  adminSetLeaderboardHidden,
} from "../../services/freunde/leaderboardService.js";
import { getMultiplayerConfig, updateMultiplayerConfig } from "../../services/einstellungen/appSettingsService.js";
import { adminAbortMatch, adminListMatches } from "../../services/duelle/duelService.js";
import { env } from "../../config/env.js";
import { asyncRoute, getClientIp } from "../routeUtils.js";

/** Admin: Freunde im Spielerprofil, Meldungen, Bestenlisten und Multiplayer. */
export function registerAdminSocialRoutes(app: Express) {
  const read = [requireAdmin] as const;
  const write = [requireAdmin, requireCsrf] as const;

  app.get("/api/admin/players/:id/social", ...read, asyncRoute(async (request, response) => {
    response.json(await getPlayerSocial(request.params.id));
  }));

  app.post("/api/admin/friendships/remove", ...write, asyncRoute(async (request, response) => {
    response.json(await adminRemoveFriendship(request.body, request.authUser!.id, getClientIp(request)));
  }));

  app.post("/api/admin/friendships/delete-request", ...write, asyncRoute(async (request, response) => {
    response.json(await adminDeleteFriendRequest(request.body, request.authUser!.id, getClientIp(request)));
  }));

  app.get("/api/admin/reports", ...read, asyncRoute(async (request, response) => {
    response.json(await listReports(request.query));
  }));

  app.get("/api/admin/reports/metrics", ...read, asyncRoute(async (_request, response) => {
    response.json(await getReportMetrics());
  }));

  app.post("/api/admin/reports/action", ...write, asyncRoute(async (request, response) => {
    response.json(await actOnReport(request.body, request.authUser!.id, getClientIp(request)));
  }));

  app.get("/api/admin/leaderboard/flagged", ...read, asyncRoute(async (_request, response) => {
    response.json({ items: await adminListFlaggedScores() });
  }));

  app.post("/api/admin/leaderboard/remove", ...write, asyncRoute(async (request, response) => {
    response.json(await adminRemoveLeaderboardEntries(request.body, request.authUser!.id, getClientIp(request)));
  }));

  app.post("/api/admin/leaderboard/reset", ...write, asyncRoute(async (request, response) => {
    response.json(await adminResetLeaderboard(request.body, request.authUser!.id, getClientIp(request)));
  }));

  app.post("/api/admin/leaderboard/hide", ...write, asyncRoute(async (request, response) => {
    response.json(await adminSetLeaderboardHidden(request.body, request.authUser!.id, getClientIp(request)));
  }));

  app.get("/api/admin/multiplayer", ...read, asyncRoute(async (_request, response) => {
    const [config, matches] = await Promise.all([getMultiplayerConfig(), adminListMatches()]);
    response.json({
      ...config,
      gameServer: {
        configured: Boolean(env.GAME_SERVER_PUBLIC_URL && env.GAME_JOIN_SECRET && env.GAME_RESULT_SECRET),
        publicUrl: env.GAME_SERVER_PUBLIC_URL ?? null,
      },
      matches,
    });
  }));

  app.post("/api/admin/multiplayer/settings", ...write, asyncRoute(async (request, response) => {
    response.json(await updateMultiplayerConfig(request.body, request.authUser!.id, getClientIp(request)));
  }));

  app.post("/api/admin/multiplayer/abort", ...write, asyncRoute(async (request, response) => {
    response.json(await adminAbortMatch(request.body, request.authUser!.id, getClientIp(request)));
  }));
}
