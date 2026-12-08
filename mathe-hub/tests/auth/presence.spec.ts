import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { prisma } from "../../src/db/prisma.js";
import {
  createAgent,
  createRegistrationKeyViaApi,
  currentAdminTotp,
  getCsrf,
  loginAdmin,
  loginUser,
  registerUserViaApi,
  setupAdmin,
} from "./helpers.js";

describe("Presence", () => {
  it("berechnet online und offline korrekt", async () => {
    const app = createApp();
    const adminAgent = createAgent(app);

    await setupAdmin(adminAgent);
    await loginAdmin(adminAgent, await currentAdminTotp());
    const keyResponse = await createRegistrationKeyViaApi(adminAgent);

    const playerAgent = createAgent(app);
    await registerUserViaApi(playerAgent, {
      key: keyResponse.body.key,
      username: "praesenz1",
    });
    await loginUser(playerAgent, { username: "praesenz1" });

    const lobbyCsrf = await getCsrf(playerAgent, "/konto");
    await playerAgent.post("/api/heartbeat").set("x-csrf-token", lobbyCsrf).send({
      area: "Lobby",
      currentGame: null,
      visibility: "active",
    });

    const live = await adminAgent.get("/api/admin/presence/live");
    expect(live.status).toBe(200);
    expect(live.body.items.some((item: { username: string }) => item.username === "praesenz1")).toBe(true);

    await prisma.user.update({
      where: { usernameLower: "praesenz1" },
      data: {
        lastSeenAt: new Date(Date.now() - 120_000),
        currentTabState: "offline",
      },
    });

    const offline = await adminAgent.get("/api/admin/presence/offline");
    expect(offline.status).toBe(200);
    expect(offline.body.items.some((item: { username: string }) => item.username === "praesenz1")).toBe(true);
  });

  it("zeigt gesperrte Spieler nie als online an", async () => {
    const app = createApp();
    const adminAgent = createAgent(app);

    await setupAdmin(adminAgent);
    await loginAdmin(adminAgent, await currentAdminTotp());
    const keyResponse = await createRegistrationKeyViaApi(adminAgent);

    const playerAgent = createAgent(app);
    await registerUserViaApi(playerAgent, {
      key: keyResponse.body.key,
      username: "praesenz2",
    });
    await loginUser(playerAgent, { username: "praesenz2" });

    const lobbyCsrf = await getCsrf(playerAgent, "/konto");
    await playerAgent.post("/api/heartbeat").set("x-csrf-token", lobbyCsrf).send({
      area: "Lobby",
      currentGame: null,
      visibility: "active",
    });

    const adminCsrf = await getCsrf(adminAgent, "/admin");
    await adminAgent
      .post(`/api/admin/users/${(await prisma.user.findFirstOrThrow({ where: { usernameLower: "praesenz2" }, select: { id: true } })).id}/block`)
      .set("x-csrf-token", adminCsrf)
      .send({});

    const live = await adminAgent.get("/api/admin/presence/live");
    expect(live.status).toBe(200);
    expect(live.body.items.some((item: { username: string }) => item.username === "praesenz2")).toBe(false);
  });
});
