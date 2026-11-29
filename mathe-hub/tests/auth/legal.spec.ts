import { describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { prisma } from "../../src/db/prisma.js";
import {
  createAgent,
  createRegistrationKeyViaApi,
  getCsrf,
  loginAdmin,
  loginUser,
  registerUserViaApi,
  setupAdmin,
  currentAdminTotp,
} from "./helpers.js";

describe("Recht & Datenschutz", () => {
  it("liefert Rechtsseiten ohne Login", async () => {
    const app = createApp();
    const agent = createAgent(app);

    for (const path of [
      "/impressum",
      "/datenschutz",
      "/nutzungsbedingungen",
      "/jugendschutz",
      "/virtuelle-waehrung",
      "/schulnutzung",
      "/cookies",
    ]) {
      const response = await agent.get(path);
      expect(response.status).toBe(200);
      expect(response.text).toContain("Impressum");
      expect(response.text).toContain("/js/cookies.js");
    }

    const impressum = await agent.get("/impressum");
    expect(impressum.text).toContain("school.mathe.hub@protonmail.com");
    expect(impressum.text).toContain("Elias Kaiser");
  });

  it("lehnt Registrierung ohne Zustimmung ab", async () => {
    const app = createApp();
    const adminAgent = createAgent(app);
    await setupAdmin(adminAgent);
    const totp = await currentAdminTotp();
    await loginAdmin(adminAgent, totp);
    const key = (await createRegistrationKeyViaApi(adminAgent)).body.key;

    const agent = createAgent(app);
    const csrf = await getCsrf(agent, "/register");
    const response = await agent.post("/api/register").set("x-csrf-token", csrf).send({
      registrationKey: key,
      username: "ohnezustimmung",
      password: "SicheresSpielerPasswort!42",
      ageBand: "ok",
    });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/Zustimmung/);
  });

  it("erlaubt Datenexport und Account-Loeschung", async () => {
    const app = createApp();
    const adminAgent = createAgent(app);
    await setupAdmin(adminAgent);
    const totp = await currentAdminTotp();
    await loginAdmin(adminAgent, totp);
    const key = (await createRegistrationKeyViaApi(adminAgent)).body.key;

    const userAgent = createAgent(app);
    const registered = await registerUserViaApi(userAgent, {
      key,
      username: "loeschspieler",
    });
    expect(registered.status).toBe(201);

    const login = await loginUser(userAgent, { username: "loeschspieler" });
    expect(login.status).toBe(200);

    const lobbyCsrf = await getCsrf(userAgent, "/lobby");
    const exported = await userAgent
      .post("/api/me/export")
      .set("x-csrf-token", lobbyCsrf)
      .send({});
    expect(exported.status).toBe(200);
    expect(exported.body.data.username).toBe("loeschspieler");
    expect(exported.body.data.passwordHash).toBeUndefined();

    const deleted = await userAgent
      .post("/api/me/delete")
      .set("x-csrf-token", lobbyCsrf)
      .send({ password: "SicheresSpielerPasswort!42" });
    expect(deleted.status).toBe(200);

    const user = await prisma.user.findFirst({
      where: { usernameLower: { startsWith: "geloescht_" } },
      orderBy: { deletedAt: "desc" },
    });
    expect(user?.status).toBe("deleted");
  });
});
