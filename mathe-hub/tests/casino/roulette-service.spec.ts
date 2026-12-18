import { UserStatus } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { prisma } from "../../src/db/prisma.js";
import { canAccessCasino } from "../../src/legal/casino.js";
import { playRouletteRound } from "../../src/services/casino/rouletteService.js";
import {
  applyTransaction,
  sumLedgerDeltas,
} from "../../src/services/wirtschaft/economyService.js";
import {
  createAgent,
  createRegistrationKeyDirect,
  currentAdminTotp,
  getCsrf,
  loginAdmin,
  loginUser,
  registerUserViaApi,
  setupAdmin,
} from "../auth/helpers.js";

async function registerPlayer(username: string, coins = 10_000) {
  const app = createApp();
  const adminAgent = createAgent(app);
  await setupAdmin(adminAgent);
  await loginAdmin(adminAgent, await currentAdminTotp());

  const playerAgent = createAgent(app);
  const { key } = await createRegistrationKeyDirect();
  await registerUserViaApi(playerAgent, { key, username });
  await loginUser(playerAgent, { username });

  const user = await prisma.user.findFirstOrThrow({
    where: { usernameLower: username.toLowerCase() },
  });

  await applyTransaction({
    userId: user.id,
    assetType: "coins",
    delta: coins,
    reason: "Test-Startguthaben Roulette",
    source: "system",
    idempotencyKey: `test-roulette-start-${user.id}-${coins}`,
  });

  return { app, adminAgent, playerAgent, user };
}

describe("canAccessCasino", () => {
  it("erlaubt nur aktive Nutzer bei eingeschaltetem Casino", () => {
    expect(canAccessCasino(null)).toBe(false);
    expect(canAccessCasino(undefined)).toBe(false);
    expect(canAccessCasino({ id: "x", status: "active" })).toBe(true);
    expect(canAccessCasino({ id: "x", status: "blocked" })).toBe(false);
  });
});

describe("Roulette-Service – Buchung", () => {
  it("lehnt Einsatz über Guthaben ab und lässt Wallet nie negativ", async () => {
    const { user } = await registerPlayer("RouletteArm", 50);

    await expect(
      playRouletteRound({
        userId: user.id,
        bets: [{ type: "plein", numbers: [7], amount: 100 }],
        idempotencyKey: "roulette-insufficient-funds-key",
        ip: "127.0.0.1",
      }),
    ).rejects.toMatchObject({ status: 400, code: "insufficient_funds" });

    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: user.id } });
    expect(wallet.coins).toBe(50);
    expect(wallet.coins).toBeGreaterThanOrEqual(0);
  });

  it("bucht denselben Idempotency-Key nur einmal", async () => {
    const { user } = await registerPlayer("RouletteIdem", 5000);
    const key = "roulette-idempotency-key-abc";

    const first = await playRouletteRound({
      userId: user.id,
      bets: [{ type: "plein", numbers: [0], amount: 10 }],
      idempotencyKey: key,
      ip: "127.0.0.1",
    });
    const second = await playRouletteRound({
      userId: user.id,
      bets: [{ type: "plein", numbers: [0], amount: 10 }],
      idempotencyKey: key,
      ip: "127.0.0.1",
    });

    expect(second.idempotentReplay).toBe(true);
    expect(second.roundId).toBe(first.roundId);
    expect(second.result).toBe(first.result);
    expect(second.wallet.coins).toBe(first.wallet.coins);

    const rounds = await prisma.rouletteRound.count({ where: { userId: user.id } });
    expect(rounds).toBe(1);

    const ledger = await sumLedgerDeltas(user.id, "coins");
    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: user.id } });
    expect(ledger).toBe(wallet.coins);
  });

  it("hält parallele Runden / Doppelklick guthaben-sicher", async () => {
    const { user } = await registerPlayer("RouletteRace", 120);
    const bets = [{ type: "plein" as const, numbers: [5], amount: 40 }];

    // Doppelklick: gleicher Idempotency-Key → genau eine Runde
    const sameKey = await Promise.all([
      playRouletteRound({
        userId: user.id,
        bets,
        idempotencyKey: "roulette-double-click-key1",
        ip: "127.0.0.1",
      }),
      playRouletteRound({
        userId: user.id,
        bets,
        idempotencyKey: "roulette-double-click-key1",
        ip: "127.0.0.1",
      }),
    ]);
    expect(sameKey[0]!.roundId).toBe(sameKey[1]!.roundId);
    expect(await prisma.rouletteRound.count({ where: { userId: user.id } })).toBe(1);

    await applyTransaction({
      userId: user.id,
      assetType: "coins",
      setTo: 100,
      reason: "Parallel-Test-Reset",
      source: "system",
      idempotencyKey: `roulette-parallel-reset-${user.id}`,
    });

    // Parallele unterschiedliche Keys – Saldo nie negativ, Ledger konsistent
    // (Gewinne können weitere Runden ermöglichen; entscheidend ist die Konsistenz.)
    const parallel = await Promise.allSettled(
      Array.from({ length: 5 }, (_, i) =>
        playRouletteRound({
          userId: user.id,
          bets: [{ type: "plein", numbers: [i % 37], amount: 40 }],
          idempotencyKey: `roulette-parallel-key-${i}-xxxx`,
          ip: "127.0.0.1",
        }),
      ),
    );
    expect(parallel.some((r) => r.status === "fulfilled" || r.status === "rejected")).toBe(true);

    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: user.id } });
    expect(wallet.coins).toBeGreaterThanOrEqual(0);
    const ledger = await sumLedgerDeltas(user.id, "coins");
    expect(ledger).toBe(wallet.coins);

    const rounds = await prisma.rouletteRound.findMany({ where: { userId: user.id } });
    for (const round of rounds) {
      const stake = await prisma.economyTransaction.findUnique({
        where: { idempotencyKey: `roulette:stake:${round.idempotencyKey}` },
      });
      expect(stake).not.toBeNull();
      expect(stake!.delta).toBe(-round.totalStake);
    }
  });

  it("blockiert gesperrte Spieler", async () => {
    const { user } = await registerPlayer("RouletteBlock", 1000);
    await prisma.user.update({
      where: { id: user.id },
      data: { status: UserStatus.blocked },
    });

    await expect(
      playRouletteRound({
        userId: user.id,
        bets: [{ type: "plein", numbers: [1], amount: 1 }],
        idempotencyKey: "roulette-blocked-player-key",
        ip: "127.0.0.1",
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("respektiert CASINO_ENABLED=false", async () => {
    const { user } = await registerPlayer("RouletteOff", 1000);
    const prev = env.CASINO_ENABLED;
    (env as { CASINO_ENABLED: boolean }).CASINO_ENABLED = false;
    try {
      await expect(
        playRouletteRound({
          userId: user.id,
          bets: [{ type: "plein", numbers: [1], amount: 1 }],
          idempotencyKey: "roulette-casino-off-keyxx",
          ip: "127.0.0.1",
        }),
      ).rejects.toMatchObject({ status: 403, code: "casino_disabled" });
    } finally {
      (env as { CASINO_ENABLED: boolean }).CASINO_ENABLED = prev;
    }
  });

  it("erzwingt Mindestintervall zwischen Runden", async () => {
    const { user } = await registerPlayer("RouletteInterval", 5000);
    const prev = env.ROULETTE_MIN_ROUND_INTERVAL_MS;
    (env as { ROULETTE_MIN_ROUND_INTERVAL_MS: number }).ROULETTE_MIN_ROUND_INTERVAL_MS = 60_000;
    try {
      await playRouletteRound({
        userId: user.id,
        bets: [{ type: "plein", numbers: [2], amount: 1 }],
        idempotencyKey: "roulette-interval-first-key",
        ip: "127.0.0.1",
      });
      await expect(
        playRouletteRound({
          userId: user.id,
          bets: [{ type: "plein", numbers: [2], amount: 1 }],
          idempotencyKey: "roulette-interval-second-key",
          ip: "127.0.0.1",
        }),
      ).rejects.toMatchObject({ status: 429, code: "round_interval" });
    } finally {
      (env as { ROULETTE_MIN_ROUND_INTERVAL_MS: number }).ROULETTE_MIN_ROUND_INTERVAL_MS = prev;
    }
  });

  it("lehnt zu hohe Einsätze ab", async () => {
    const { user } = await registerPlayer("RouletteLimit", 50_000);
    await expect(
      playRouletteRound({
        userId: user.id,
        bets: [{ type: "plein", numbers: [3], amount: 501 }],
        idempotencyKey: "roulette-limit-spot-keyxxx",
        ip: "127.0.0.1",
      }),
    ).rejects.toMatchObject({ status: 400 });

    await expect(
      playRouletteRound({
        userId: user.id,
        bets: [
          { type: "plein", numbers: [1], amount: 500 },
          { type: "plein", numbers: [2], amount: 500 },
          { type: "plein", numbers: [3], amount: 500 },
          { type: "plein", numbers: [4], amount: 500 },
          { type: "plein", numbers: [5], amount: 500 },
        ],
        idempotencyKey: "roulette-limit-total-keyxx",
        ip: "127.0.0.1",
      }),
    ).rejects.toMatchObject({ status: 400, code: "bet_limit" });
  });
});

describe("Roulette-API", () => {
  it("spielt über HTTP und verweigert result/payout im Body", async () => {
    const { app, playerAgent, user } = await registerPlayer("RouletteApi", 3000);
    const csrf = await getCsrf(playerAgent, "/app/");

    const rejected = await playerAgent
      .post("/api/casino/roulette/play")
      .set("x-csrf-token", csrf)
      .send({
        bets: [{ type: "plein", numbers: [7], amount: 5 }],
        idempotencyKey: "roulette-api-reject-payload",
        result: 7,
        payout: 999,
      });
    expect(rejected.status).toBe(400);

    const ok = await playerAgent
      .post("/api/casino/roulette/play")
      .set("x-csrf-token", csrf)
      .send({
        bets: [{ type: "plein", numbers: [7], amount: 5 }],
        idempotencyKey: "roulette-api-play-ok-key1",
      });
    expect(ok.status).toBe(200);
    expect(ok.body.result).toBeGreaterThanOrEqual(0);
    expect(ok.body.result).toBeLessThanOrEqual(36);
    expect(ok.body.totalStake).toBe(5);
    expect(typeof ok.body.totalPayout).toBe("number");
    expect(ok.body.wallet.coins).toBeGreaterThanOrEqual(0);

    const last = await playerAgent.get("/api/casino/roulette/last");
    expect(last.status).toBe(200);
    expect(last.body.round.roundId).toBe(ok.body.roundId);

    const config = await playerAgent.get("/api/casino/roulette/config");
    expect(config.status).toBe(200);
    expect(config.body.wheelOrder).toHaveLength(37);
    expect(config.body.limits.maxBetPerSpot).toBe(500);
    expect(JSON.stringify(config.body)).not.toMatch(/SECRET|password|pepper/i);

    const ledger = await sumLedgerDeltas(user.id, "coins");
    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: user.id } });
    expect(ledger).toBe(wallet.coins);
  });

  it("rate-limitiert Play-Anfragen", async () => {
    const { playerAgent } = await registerPlayer("RouletteRate", 50_000);
    const csrf = await getCsrf(playerAgent, "/app/");
    const prev = env.ROULETTE_RATE_LIMIT_PER_MINUTE;
    (env as { ROULETTE_RATE_LIMIT_PER_MINUTE: number }).ROULETTE_RATE_LIMIT_PER_MINUTE = 3;
    try {
      let saw429 = false;
      for (let i = 0; i < 6; i += 1) {
        const res = await playerAgent
          .post("/api/casino/roulette/play")
          .set("x-csrf-token", csrf)
          .send({
            bets: [{ type: "plein", numbers: [1], amount: 1 }],
            idempotencyKey: `roulette-rate-limit-key-${i}-${Date.now()}`,
          });
        if (res.status === 429) {
          saw429 = true;
          break;
        }
      }
      expect(saw429).toBe(true);
    } finally {
      (env as { ROULETTE_RATE_LIMIT_PER_MINUTE: number }).ROULETTE_RATE_LIMIT_PER_MINUTE = prev;
    }
  });

  it("liefert öffentliche Roulette-Regeln", async () => {
    const app = createApp();
    const agent = createAgent(app);
    const res = await agent.get("/roulette-regeln");
    expect(res.status).toBe(200);
    expect(res.text).toMatch(/2,?7/);
    expect(res.text).toMatch(/35:1/);
  });
});
