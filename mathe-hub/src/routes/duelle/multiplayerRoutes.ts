import type { Express } from "express";
import { requireCsrf } from "../../security/csrf.js";
import {
  getDuelState,
  issueJoinToken,
  respondToDuelInvite,
  sendDuelInvite,
  withdrawDuelInvite,
} from "../../services/duelle/duelService.js";
import { asyncRoute, me, requireUserApi } from "../routeUtils.js";

/**
 * Duell-Endpunkte für Spieler. Solange das Multiplayer-Flag aus ist, antworten alle mit 404,
 * die Oberfläche zeigt nichts davon an.
 */
export function registerMultiplayerRoutes(app: Express) {
  const write = [requireUserApi, requireCsrf] as const;

  app.get("/api/duels/state", requireUserApi, asyncRoute(async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json(await getDuelState(me(request)));
  }));

  app.post("/api/duels/invites", ...write, asyncRoute(async (request, response) => {
    response.status(201).json(await sendDuelInvite(me(request), request.body));
  }));

  app.post("/api/duels/invites/respond", ...write, asyncRoute(async (request, response) => {
    response.json(await respondToDuelInvite(me(request), request.body));
  }));

  app.post("/api/duels/invites/withdraw", ...write, asyncRoute(async (request, response) => {
    response.json(await withdrawDuelInvite(me(request), request.body));
  }));

  // Neues Join-Token (z. B. für den Einladenden oder nach einem Neuladen der Seite)
  app.post("/api/duels/matches/:id/token", ...write, asyncRoute(async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.json(await issueJoinToken(me(request), request.params.id));
  }));
}
