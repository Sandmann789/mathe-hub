import type { Express } from "express";
import { z } from "zod";
import { env } from "../../config/env.js";
import { getPublicPlinkoConfig, PLINKO_LIMITS } from "../../config/plinkoConfig.js";
import { canAccessCasino, isCasinoEnabled } from "../../legal/casino.js";
import { requireCsrf } from "../../security/csrf.js";
import {
  dealPlinko,
  listOpenPlinkoWagers,
  settlePlinko,
} from "../../services/casino/plinkoService.js";
import { enforceRateLimit, MINUTE } from "../../services/system/rateLimitService.js";
import { HttpError, parseInput } from "../../utils/httpError.js";
import { asyncRoute, getClientIp, me, requireUserApi } from "../routeUtils.js";

const dealBodySchema = z
  .object({
    stake: z.number().int().min(PLINKO_LIMITS.minBet).max(PLINKO_LIMITS.maxBet),
    risk: z.string().min(1).max(8),
    rows: z.number().int(),
    idempotencyKey: z.string().trim().min(8).max(120),
  })
  .strict();

const settleBodySchema = z
  .object({
    wagerIds: z.array(z.string().min(1).max(64)).min(1).max(PLINKO_LIMITS.maxOpenWagers),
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

/** Plinko-API für angemeldete Spieler. */
export function registerPlinkoRoutes(app: Express) {
  const write = [requireUserApi, requireCsrf] as const;

  app.get(
    "/api/casino/plinko/config",
    requireUserApi,
    asyncRoute(async (request, response) => {
      assertCasinoAccess(request.authUser);
      response.setHeader("Cache-Control", "no-store");
      response.json(getPublicPlinkoConfig());
    }),
  );

  app.get(
    "/api/casino/plinko/open",
    requireUserApi,
    asyncRoute(async (request, response) => {
      assertCasinoAccess(request.authUser);
      response.setHeader("Cache-Control", "no-store");
      const wagers = await listOpenPlinkoWagers(me(request).id);
      response.json({ wagers });
    }),
  );

  app.post(
    "/api/casino/plinko/deal",
    ...write,
    asyncRoute(async (request, response) => {
      assertCasinoAccess(request.authUser);

      await enforceRateLimit({
        scope: "plinko:deal",
        subject: me(request).id,
        limit: env.PLINKO_RATE_LIMIT_PER_MINUTE,
        windowMs: MINUTE,
        message: "Zu viele Plinko-Kugeln. Bitte warte kurz.",
      });

      const body = parseInput(dealBodySchema, request.body, "Ungueltige Plinko-Anfrage.");
      const result = await dealPlinko({
        userId: me(request).id,
        stake: body.stake,
        risk: body.risk,
        rows: body.rows,
        idempotencyKey: body.idempotencyKey,
        ip: getClientIp(request),
      });
      response.json(result);
    }),
  );

  app.post(
    "/api/casino/plinko/settle",
    ...write,
    asyncRoute(async (request, response) => {
      assertCasinoAccess(request.authUser);

      await enforceRateLimit({
        scope: "plinko:settle",
        subject: me(request).id,
        limit: env.PLINKO_RATE_LIMIT_PER_MINUTE,
        windowMs: MINUTE,
        message: "Zu viele Plinko-Abrechnungen. Bitte warte kurz.",
      });

      const body = parseInput(settleBodySchema, request.body, "Ungueltige Plinko-Abrechnung.");
      const result = await settlePlinko({
        userId: me(request).id,
        wagerIds: body.wagerIds,
        ip: getClientIp(request),
      });
      response.json(result);
    }),
  );
}
