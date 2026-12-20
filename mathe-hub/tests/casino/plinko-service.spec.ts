import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { prisma } from "../../src/db/prisma.js";
import { dealPlinko, settlePlinko } from "../../src/services/casino/plinkoService.js";
import { applyTransaction } from "../../src/services/wirtschaft/economyService.js";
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
    reason: "Test-Startguthaben Plinko",
    source: "system",
    idempotencyKey: `test-plinko-start-${user.id}-${coins}`,
  });

  return { app, playerAgent, user };
}

describe("Plinko-Service – Buchung", () => {
  it("zieht den Einsatz beim Deal ab und zahlt erst beim Settle aus owed", async () => {
    const { user } = await registerPlayer("PlinkoDeal", 1000);
    const deal = await dealPlinko({
      userId: user.id,
      stake: 10,
      risk: "med",
      rows: 12,
      idempotencyKey: "plinko-deal-once-key",
      ip: "127.0.0.1",
    });

    expect(deal.rows).toBe(12);
    expect(deal.path).toHaveLength(12);
    expect(deal.bucket).toBe(deal.path.reduce((sum, bit) => sum + bit, 0));
    expect(deal.wallet.coins).toBe(990);

    const settled = await settlePlinko({
      userId: user.id,
      wagerIds: [deal.wagerId],
      ip: "127.0.0.1",
    });
    expect(settled.totalPayout).toBe(deal.payout);
    expect(settled.wallet.coins).toBe(990 + deal.payout);
  });

  it("bucht denselben Deal-Key nur einmal", async () => {
    const { user } = await registerPlayer("PlinkoIdem", 500);
    const first = await dealPlinko({
      userId: user.id,
      stake: 25,
      risk: "low",
      rows: 8,
      idempotencyKey: "plinko-idempotency-key-1",
      ip: "127.0.0.1",
    });
    const second = await dealPlinko({
      userId: user.id,
      stake: 25,
      risk: "low",
      rows: 8,
      idempotencyKey: "plinko-idempotency-key-1",
      ip: "127.0.0.1",
    });
    expect(second.idempotentReplay).toBe(true);
    expect(second.wagerId).toBe(first.wagerId);
    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: user.id } });
    expect(wallet.coins).toBe(475);
  });

  it("lehnt Einsatz ueber Guthaben ab", async () => {
    const { user } = await registerPlayer("PlinkoArm", 5);
    await expect(
      dealPlinko({
        userId: user.id,
        stake: 10,
        risk: "med",
        rows: 12,
        idempotencyKey: "plinko-insufficient-key",
        ip: "127.0.0.1",
      }),
    ).rejects.toMatchObject({ status: 400, code: "insufficient_funds" });
    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: user.id } });
    expect(wallet.coins).toBe(5);
  });

  it("ignoriert eine Client-Auszahlung beim Settle", async () => {
    const { playerAgent, user } = await registerPlayer("PlinkoCheat", 200);
    const csrf = await getCsrf(playerAgent, "/app/");
    const dealRes = await playerAgent
      .post("/api/casino/plinko/deal")
      .set("x-csrf-token", csrf)
      .send({
        stake: 10,
        risk: "high",
        rows: 16,
        idempotencyKey: "plinko-http-deal-key-1",
      });
    expect(dealRes.status).toBe(200);

    const cheat = await playerAgent
      .post("/api/casino/plinko/settle")
      .set("x-csrf-token", csrf)
      .send({ wagerIds: [dealRes.body.wagerId], payout: 999999 });
    expect(cheat.status).toBe(400);

    const settle = await playerAgent
      .post("/api/casino/plinko/settle")
      .set("x-csrf-token", csrf)
      .send({ wagerIds: [dealRes.body.wagerId] });
    expect(settle.status).toBe(200);
    expect(settle.body.totalPayout).toBe(dealRes.body.payout);
    expect(settle.body.wallet.coins).toBe(190 + dealRes.body.payout);

    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: user.id } });
    expect(wallet.coins).toBe(190 + dealRes.body.payout);
  });

  it("laesst zwei offene Kugeln gleichzeitig zu", async () => {
    const { user } = await registerPlayer("PlinkoMulti", 100);
    const a = await dealPlinko({
      userId: user.id,
      stake: 10,
      risk: "med",
      rows: 12,
      idempotencyKey: "plinko-multi-a-key",
      ip: "127.0.0.1",
    });
    const b = await dealPlinko({
      userId: user.id,
      stake: 10,
      risk: "med",
      rows: 12,
      idempotencyKey: "plinko-multi-b-key",
      ip: "127.0.0.1",
    });
    expect(a.wagerId).not.toBe(b.wagerId);
    const open = await prisma.plinkoWager.count({ where: { userId: user.id, settledAt: null } });
    expect(open).toBe(2);
  });
});
