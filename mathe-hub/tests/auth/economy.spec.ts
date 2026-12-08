import { UserStatus } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { prisma } from "../../src/db/prisma.js";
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
} from "./helpers.js";

async function registerPlayer(username: string) {
  const app = createApp();
  const adminAgent = createAgent(app);
  await setupAdmin(adminAgent);
  await loginAdmin(adminAgent, await currentAdminTotp());

  const playerAgent = createAgent(app);
  const { key } = await createRegistrationKeyDirect();
  await registerUserViaApi(playerAgent, { key, username });
  const user = await prisma.user.findFirstOrThrow({
    where: { usernameLower: username.toLowerCase() },
  });
  return { app, adminAgent, playerAgent, user };
}

describe("Economy – zentrale Buchung", () => {
  it("verhindert negatives Guthaben und respektiert Idempotency (Admin-API)", async () => {
    const { app, adminAgent, user } = await registerPlayer("WalletSpieler");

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
    expect(await sumLedgerDeltas(user.id, "coins")).toBe(wallet.coins);

    // App-Referenz nutzen, damit der Import nicht als ungenutzt gilt
    expect(app).toBeTruthy();
  });

  it("parallele Buchungen und Doppelklicks ergeben den richtigen Saldo", async () => {
    const { user } = await registerPlayer("ParallelSpieler");
    const admin = await prisma.user.findFirstOrThrow({ where: { role: "admin" } });

    await applyTransaction({
      userId: user.id,
      assetType: "coins",
      delta: 100,
      reason: "Grundstock",
      source: "system",
      idempotencyKey: "parallel-seed-100",
    });

    // 10 parallele +10 mit unterschiedlichen Keys → 200
    await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        applyTransaction({
          userId: user.id,
          assetType: "coins",
          delta: 10,
          reason: "Parallel-Gutschrift",
          source: "system",
          idempotencyKey: `parallel-add-${index}`,
        }),
      ),
    );

    // Doppelklick: gleicher Key 8× parallel → nur einmal +5
    await Promise.all(
      Array.from({ length: 8 }, () =>
        applyTransaction({
          userId: user.id,
          assetType: "coins",
          delta: 5,
          reason: "Doppelklick",
          source: "admin",
          adminId: admin.id,
          idempotencyKey: "parallel-same-key-once",
          allowInactiveUser: true,
        }),
      ),
    );

    // Parallele Abbuchungen die zusammen mehr als Guthaben wären – keine Negativsalden
    const startBeforeSpend = 100 + 100 + 5;
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, (_, index) =>
        applyTransaction({
          userId: user.id,
          assetType: "coins",
          delta: -50,
          reason: "Parallel-Abbuchung",
          source: "spiel",
          idempotencyKey: `parallel-spend-${index}`,
        }),
      ),
    );

    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: user.id } });
    expect(wallet.coins).toBeGreaterThanOrEqual(0);
    expect(wallet.coins).toBeLessThanOrEqual(startBeforeSpend);
    expect(wallet.coins % 50).toBe(startBeforeSpend % 50);

    const fulfilled = results.filter((row) => row.status === "fulfilled").length;
    expect(fulfilled).toBeLessThanOrEqual(Math.floor(startBeforeSpend / 50));
    expect(await sumLedgerDeltas(user.id, "coins")).toBe(wallet.coins);
    expect(wallet.coins).toBe(startBeforeSpend - fulfilled * 50);
  });

  it("Summe aller Ledger-Eintraege entspricht dem Wallet-Stand", async () => {
    const { user } = await registerPlayer("KonsistenzSpieler");

    await applyTransaction({
      userId: user.id,
      assetType: "coins",
      delta: 40,
      reason: "Gutschrift A",
      source: "system",
      idempotencyKey: "ledger-sum-a",
    });
    await applyTransaction({
      userId: user.id,
      assetType: "gems",
      delta: 7,
      reason: "Gutschrift B",
      source: "system",
      idempotencyKey: "ledger-sum-b",
    });
    await applyTransaction({
      userId: user.id,
      assetType: "coins",
      delta: -15,
      reason: "Abbuchung C",
      source: "spiel",
      idempotencyKey: "ledger-sum-c",
    });

    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: user.id } });
    expect(wallet.coins).toBe(25);
    expect(wallet.gems).toBe(7);
    expect(await sumLedgerDeltas(user.id, "coins")).toBe(25);
    expect(await sumLedgerDeltas(user.id, "gems")).toBe(7);
  });

  it("gesperrte Spieler koennen nichts buchen (spiel/shop/system)", async () => {
    const { user } = await registerPlayer("GesperrtSpieler");

    await prisma.user.update({
      where: { id: user.id },
      data: { status: UserStatus.blocked },
    });

    await expect(
      applyTransaction({
        userId: user.id,
        assetType: "coins",
        delta: 10,
        reason: "Versuch trotz Sperre",
        source: "spiel",
        idempotencyKey: "blocked-spiel-1",
      }),
    ).rejects.toThrow(/Gesperrte Spieler/);

    // Admin-Korrektur bleibt erlaubt
    const admin = await prisma.user.findFirstOrThrow({ where: { role: "admin" } });
    const adminResult = await applyTransaction({
      userId: user.id,
      assetType: "coins",
      delta: 3,
      reason: "Admin-Korrektur trotz Sperre",
      source: "admin",
      adminId: admin.id,
      idempotencyKey: "blocked-admin-ok",
      allowInactiveUser: true,
    });
    expect(adminResult.wallet.coins).toBe(3);
  });

  it("Spieler kann Admin-Economy-Routen nicht nutzen und keinen Wert setzen", async () => {
    const { app, playerAgent, user } = await registerPlayer("KeinAdminEco");
    await loginUser(playerAgent, { username: "KeinAdminEco" });

    const csrf = await getCsrf(playerAgent, "/konto");

    const adjust = await playerAgent
      .post("/api/admin/economy/adjust")
      .set("x-csrf-token", csrf)
      .send({
        userId: user.id,
        assetType: "coins",
        mode: "set",
        amount: 999999,
        reason: "Manipulation",
        idempotencyKey: "player-set-attack-1",
      });
    expect(adjust.status).toBe(403);

    const bulk = await playerAgent
      .post("/api/admin/economy/bulk-adjust")
      .set("x-csrf-token", csrf)
      .send({
        assetType: "coins",
        mode: "add",
        amount: 100,
        reason: "Manipulation",
        idempotencyKey: "player-bulk-attack-1",
        targetUserIds: [user.id],
      });
    expect(bulk.status).toBe(403);

    const overview = await playerAgent.get("/api/admin/economy");
    expect(overview.status).toBe(403);

    // Es gibt keinen Spieler-Endpoint zum direkten Setzen
    const fakeSet = await playerAgent
      .post("/api/wallet/set")
      .set("x-csrf-token", csrf)
      .send({ coins: 999999 });
    expect(fakeSet.status).toBe(404);

    const wallet = await prisma.wallet.findUnique({ where: { userId: user.id } });
    expect(wallet?.coins ?? 0).toBe(0);
    expect(app).toBeTruthy();
  });

  it("Item-Buchungen laufen atomar ueber dieselbe Funktion", async () => {
    const { user } = await registerPlayer("ItemSpieler");
    const admin = await prisma.user.findFirstOrThrow({ where: { role: "admin" } });

    const item = await prisma.item.create({
      data: {
        name: "Testschild",
        description: "Nur fuer Tests",
        rarity: "common",
      },
    });

    const granted = await applyTransaction({
      userId: user.id,
      assetType: "item",
      delta: 2,
      reason: "Belohnung",
      source: "spiel",
      idempotencyKey: "item-grant-1",
      itemId: item.id,
    });
    expect(granted.itemQuantityAfter).toBe(2);

    await expect(
      applyTransaction({
        userId: user.id,
        assetType: "item",
        delta: -5,
        reason: "Zu viel verbrauchen",
        source: "shop",
        idempotencyKey: "item-spend-fail",
        itemId: item.id,
      }),
    ).rejects.toThrow(/nicht negativ/);

    const spent = await applyTransaction({
      userId: user.id,
      assetType: "item",
      delta: -1,
      reason: "Verbrauch",
      source: "shop",
      idempotencyKey: "item-spend-ok",
      itemId: item.id,
    });
    expect(spent.itemQuantityAfter).toBe(1);

    // Replay
    const replay = await applyTransaction({
      userId: user.id,
      assetType: "item",
      delta: -1,
      reason: "Verbrauch",
      source: "shop",
      idempotencyKey: "item-spend-ok",
      itemId: item.id,
    });
    expect(replay.idempotentReplay).toBe(true);
    expect(replay.itemQuantityAfter).toBe(1);

    expect(admin.id).toBeTruthy();
  });
});
