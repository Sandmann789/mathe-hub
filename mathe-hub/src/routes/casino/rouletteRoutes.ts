import type { Express } from "express";
import { z } from "zod";
import { env } from "../../config/env.js";
import { getPublicRouletteConfig, ROULETTE_LIMITS } from "../../config/rouletteConfig.js";
import { canAccessCasino, isCasinoEnabled } from "../../legal/casino.js";
import { requireCsrf } from "../../security/csrf.js";
import {
  getLastRouletteRound,
  playRouletteRound,
} from "../../services/casino/rouletteService.js";
import { enforceRateLimit, MINUTE } from "../../services/system/rateLimitService.js";
import { HttpError, parseInput } from "../../utils/httpError.js";
import { asyncRoute, getClientIp, me, requireUserApi } from "../routeUtils.js";

const playBodySchema = z
  .object({
    bets: z
      .array(
        z.object({
          type: z.string().min(1).max(32),
          numbers: z.array(z.number().int().min(0).max(36)).min(1).max(36),
          amount: z.number().int().positive().max(ROULETTE_LIMITS.maxBetPerSpot),
        }),
      )
      .min(1)
      .max(ROULETTE_LIMITS.maxBetsPerRound),
    idempotencyKey: z.string().trim().min(8).max(120),
  })
  .strict();

function assertCasinoAccess(user: { id: string; status: string } | undefined) {
  if (!isCasinoEnabled()) {
    throw new HttpError(403, "Casino ist derzeit deaktiviert.", "casino_disabled");
  }
  if (!canAccessCasino(user ?? null)) {
    throw new HttpError(403, "Kein Casino-Zugang.", "casino_forbidden");
  }
}

/** Roulette-API für angemeldete Spieler. */
export function registerRouletteRoutes(app: Express) {
  const write = [requireUserApi, requireCsrf] as const;

  app.get(
    "/api/casino/roulette/config",
    requireUserApi,
    asyncRoute(async (request, response) => {
      assertCasinoAccess(request.authUser);
      response.setHeader("Cache-Control", "no-store");
      response.json(getPublicRouletteConfig());
    }),
  );

  app.get(
    "/api/casino/roulette/last",
    requireUserApi,
    asyncRoute(async (request, response) => {
      assertCasinoAccess(request.authUser);
      response.setHeader("Cache-Control", "no-store");
      const last = await getLastRouletteRound(me(request).id);
      response.json({ round: last });
    }),
  );

  app.post(
    "/api/casino/roulette/play",
    ...write,
    asyncRoute(async (request, response) => {
      assertCasinoAccess(request.authUser);

      await enforceRateLimit({
        scope: "roulette:play",
        subject: me(request).id,
        limit: env.ROULETTE_RATE_LIMIT_PER_MINUTE,
        windowMs: MINUTE,
        message: "Zu viele Roulette-Runden. Bitte warte kurz.",
      });

      const body = parseInput(playBodySchema, request.body, "Ungueltige Roulette-Anfrage.");
      const result = await playRouletteRound({
        userId: me(request).id,
        bets: body.bets,
        idempotencyKey: body.idempotencyKey,
        ip: getClientIp(request),
      });
      response.json(result);
    }),
  );
}
