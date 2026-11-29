import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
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

describe("Admin-Zugriffsschutz", () => {
  it("verweigert einem normalen Spieler den Zugriff auf Admin-Routen", async () => {
    const app = createApp();
    const adminAgent = createAgent(app);

    await setupAdmin(adminAgent);
    await loginAdmin(adminAgent, await currentAdminTotp());
    const keyResponse = await createRegistrationKeyViaApi(adminAgent);

    const playerAgent = createAgent(app);
    await registerUserViaApi(playerAgent, {
      key: keyResponse.body.key,
      username: "spieler4",
    });
    const login = await loginUser(playerAgent, { username: "spieler4" });
    expect(login.status).toBe(200);

    const pageResponse = await playerAgent.get("/admin");
    expect([403, 404]).toContain(pageResponse.status);

    const csrf = await getCsrf(playerAgent, "/lobby");
    const apiResponse = await playerAgent
      .post("/api/admin/keys")
      .set("x-csrf-token", csrf)
      .send({ label: "Nicht erlaubt" });
    expect(apiResponse.status).toBe(403);
  });
});
