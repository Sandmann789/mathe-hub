import { timingSafeEqual } from "node:crypto";
import type { Express, NextFunction, Request, Response } from "express";
import { env } from "../../config/env.js";
import { verifyServerRequest } from "../../multiplayer/signing.js";
import {
  abortAllOpenMatches,
  cleanupDuels,
  consumeServerNonce,
  markMatchStarted,
  settleMatchResult,
} from "../../services/duelle/duelService.js";
import { runSocialCleanup } from "../../services/freunde/socialCleanup.js";
import { runRetentionCleanup } from "../../services/system/cleanupService.js";
import { asyncRoute } from "../routeUtils.js";

/**
 * Prüft Signatur, Zeitfenster (±60 s) und Einmal-Nonce einer Anfrage des Spiel-Servers.
 * Ohne konfiguriertes Secret sind die Endpunkte komplett aus.
 */
function requireGameServerSignature(request: Request, response: Response, next: NextFunction) {
  if (!env.GAME_RESULT_SECRET) {
    response.status(404).json({ error: "Nicht gefunden." });
    return;
  }
  const check = verifyServerRequest(env.GAME_RESULT_SECRET, {
    method: request.method,
    path: request.originalUrl.split("?")[0]!,
    body: request.rawBody ?? "",
    timestamp: request.get("x-gs-timestamp"),
    nonce: request.get("x-gs-nonce"),
    signature: request.get("x-gs-signature"),
  });
  if (!check.ok) {
    response.status(401).json({ error: "Signatur ungültig.", reason: check.reason });
    return;
  }
  consumeServerNonce(check.nonce)
    .then((fresh) => {
      if (!fresh) {
        response.status(409).json({ error: "Anfrage wurde schon verarbeitet.", reason: "replay" });
        return;
      }
      next();
    })
    .catch(next);
}

/** Vercel Cron schickt "Authorization: Bearer <CRON_SECRET>". */
function requireCronSecret(request: Request, response: Response, next: NextFunction) {
  const expected = env.CRON_SECRET ? Buffer.from(`Bearer ${env.CRON_SECRET}`) : null;
  const given = Buffer.from(request.get("authorization") ?? "");
  if (!expected || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    response.status(404).json({ error: "Nicht gefunden." });
    return;
  }
  next();
}

export function registerInternalRoutes(app: Express) {
  app.post("/api/internal/game/boot", requireGameServerSignature, asyncRoute(async (_request, response) => {
    response.json(await abortAllOpenMatches("server_neustart"));
  }));

  app.post("/api/internal/game/match-started", requireGameServerSignature, asyncRoute(async (request, response) => {
    response.json(await markMatchStarted(request.body?.matchId));
  }));

  app.post("/api/internal/game/result", requireGameServerSignature, asyncRoute(async (request, response) => {
    response.json(await settleMatchResult(request.body));
  }));

  app.get("/api/internal/cron/cleanup", requireCronSecret, asyncRoute(async (_request, response) => {
    await runRetentionCleanup();
    await runSocialCleanup();
    await cleanupDuels();
    response.json({ ok: true });
  }));
}
