import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import {
  createAgent,
  createRegistrationKeyViaApi,
  currentAdminTotp,
  getCsrf,
  loginAdmin,
  registerUserViaApi,
  setupAdmin,
} from "./helpers.js";

describe("Brute-Force-Schutz", () => {
  it("blockiert weitere Login-Versuche nach mehreren Fehlversuchen", async () => {
    const app = createApp();
    const adminAgent = createAgent(app);

    await setupAdmin(adminAgent);
    await loginAdmin(adminAgent, await currentAdminTotp());
    const keyResponse = await createRegistrationKeyViaApi(adminAgent);

    const playerAgent = createAgent(app);
    await registerUserViaApi(playerAgent, {
      key: keyResponse.body.key,
      username: "spieler5",
    });

    for (let index = 0; index < 5; index += 1) {
      const csrf = await getCsrf(playerAgent, "/login");
      const response = await playerAgent.post("/api/login").set("x-csrf-token", csrf).send({
        username: "spieler5",
        password: "FalschesPasswort!42",
      });
      expect(response.status).toBe(400);
      expect(response.body.error).toBe("Benutzername oder Passwort falsch");
    }

    const csrf = await getCsrf(playerAgent, "/login");
    const blocked = await playerAgent.post("/api/login").set("x-csrf-token", csrf).send({
      username: "spieler5",
      password: "FalschesPasswort!42",
    });
    expect(blocked.status).toBe(429);
  });
});
