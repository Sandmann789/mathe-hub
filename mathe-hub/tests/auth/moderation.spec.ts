import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { prisma } from "../../src/db/prisma.js";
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

describe("Moderation", () => {
  it("bannt einen Spieler, beendet Sessions sofort und blockiert den Login", async () => {
    const app = createApp();
    const adminAgent = createAgent(app);
    await setupAdmin(adminAgent);
    await loginAdmin(adminAgent, await currentAdminTotp());

    const playerAgent = createAgent(app);
    const { key } = await createRegistrationKeyDirect();
    await registerUserViaApi(playerAgent, { key, username: "SpielerEins" });
    await loginUser(playerAgent, { username: "SpielerEins" });

    const user = await prisma.user.findFirstOrThrow({
      where: { usernameLower: "spielereins" },
    });

    const reauthCsrf = await getCsrf(adminAgent, "/admin");
    const reauth = await adminAgent
      .post("/api/admin/reauth")
      .set("x-csrf-token", reauthCsrf)
      .send({ password: "SuperSicheresAdminPasswort!42" });

    const banResponse = await adminAgent
      .post("/api/admin/moderation/bans")
      .set("x-csrf-token", reauthCsrf)
      .send({
        userId: user.id,
        category: "Test",
        reason: "Schwerer Regelverstoß",
        permanent: true,
        reauthToken: reauth.body.token,
      });

    expect(banResponse.status).toBe(201);

    const activeSessions = await prisma.session.count({
      where: { userId: user.id, revokedAt: null },
    });
    expect(activeSessions).toBe(0);

    const loginAgain = await loginUser(createAgent(app), { username: "SpielerEins" });
    expect(loginAgain.status).toBe(400);
    expect(loginAgain.body.error).toContain("Account gesperrt");
  });
});
