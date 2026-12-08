import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { createAgent, createRegistrationKeyViaApi, registerUserViaApi, setupAdmin, currentAdminTotp, loginAdmin } from "./helpers.js";

describe("Registrierung", () => {
  it("lehnt Registrierung ohne gueltigen Schluessel ab", async () => {
    const app = createApp();
    const agent = createAgent(app);

    const response = await registerUserViaApi(agent, {
      key: "FALSCH-FALSCH-FALSCH-FALSCH-FALSCH",
      username: "spieler1",
    });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Ungültiger oder bereits verwendeter Zugangscode");
  });

  it("laesst Registrierung mit gueltigem Schluessel zu und blockiert Wiederverwendung", async () => {
    const app = createApp();
    const adminAgent = createAgent(app);
    await setupAdmin(adminAgent);
    const totp = await currentAdminTotp();
    const loginResponse = await loginAdmin(adminAgent, totp);
    expect(loginResponse.response.status).toBe(200);

    const keyResponse = await createRegistrationKeyViaApi(adminAgent);
    const key = keyResponse.body.key;

    const userAgent = createAgent(app);
    const first = await registerUserViaApi(userAgent, {
      key,
      username: "spieler2",
    });
    expect(first.status).toBe(201);

    const second = await registerUserViaApi(createAgent(app), {
      key,
      username: "spieler3",
    });
    expect(second.status).toBe(400);
    expect(second.body.error).toBe("Ungültiger oder bereits verwendeter Zugangscode");
  });
});
