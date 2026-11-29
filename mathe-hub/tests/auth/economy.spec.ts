import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { prisma } from "../../src/db/prisma.js";
import {
  createAgent,
  createRegistrationKeyDirect,
  currentAdminTotp,
  getCsrf,
  loginAdmin,
  registerUserViaApi,
  setupAdmin,
} from "./helpers.js";

describe("Economy", () => {
  it("verhindert negatives Guthaben und respektiert Idempotency", async () => {
    const app = createApp();
    const adminAgent = createAgent(app);
    await setupAdmin(adminAgent);
    await loginAdmin(adminAgent, await currentAdminTotp());

    const playerAgent = createAgent(app);
    const { key } = await createRegistrationKeyDirect();
    await registerUserViaApi(playerAgent, { key, username: "WalletSpieler" });

    const user = await prisma.user.findFirstOrThrow({
      where: { usernameLower: "walletspieler" },
    });

    const csrf = await getCsrf(adminAgent, "/admin");
    const idem = "fixed-economy-key-123";

    const first = await adminAgent
      .post("/api/admin/economy/adjust")
      .set("x-csrf-token", csrf)
      .send({
        userId: user.id,
        assetType: "coins",
        mode: "add",
        amount: 50,
        reason: "Startguthaben",
        idempotencyKey: idem,
      });

    const second = await adminAgent
      .post("/api/admin/economy/adjust")
      .set("x-csrf-token", csrf)
      .send({
        userId: user.id,
        assetType: "coins",
        mode: "add",
        amount: 50,
        reason: "Startguthaben",
        idempotencyKey: idem,
      });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const wallet = await prisma.wallet.findUniqueOrThrow({
      where: { userId: user.id },
    });
    expect(wallet.coins).toBe(50);

    const fail = await adminAgent
      .post("/api/admin/economy/adjust")
      .set("x-csrf-token", csrf)
      .send({
        userId: user.id,
        assetType: "coins",
        mode: "remove",
        amount: 100,
        reason: "Zu viel",
        idempotencyKey: "remove-too-much-1",
      });

    expect(fail.status).toBe(400);
    expect(fail.body.error).toContain("nicht negativ");

    const ledgerEntries = await prisma.economyTransaction.findMany({
      where: { userId: user.id },
    });
    expect(ledgerEntries).toHaveLength(1);
    expect(ledgerEntries[0].balanceAfter).toBe(wallet.coins);
  });
});
