import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/app.js";
import { prisma } from "../../src/db/prisma.js";
import {
  flushBackgroundTasks,
  getFailedBackgroundTaskCount,
  runInBackground,
} from "../../src/services/system/backgroundTasks.js";
import {
  SESSION_CACHE_TTL_MS,
  setSessionCacheClock,
} from "../../src/middleware/sessionCache.js";
import { ARGON_PARAMS_TAG, DUMMY_HASH, passwordNeedsRehash } from "../../src/security/crypto.js";
import { getSessionCookieName } from "../../src/security/cookies.js";
import {
  createAgent,
  createRegistrationKeyDirect,
  createRegistrationKeyViaApi,
  currentAdminTotp,
  getCsrf,
  loginAdmin,
  loginUser,
  registerUserViaApi,
  setupAdmin,
} from "./helpers.js";

type Agent = ReturnType<typeof createAgent>;

async function registeredPlayer(username: string) {
  const app = createApp();
  const adminAgent = createAgent(app);
  await setupAdmin(adminAgent);
  const { key } = await createRegistrationKeyDirect();
  const playerAgent = createAgent(app);
  const registered = await registerUserViaApi(playerAgent, { key, username });
  expect(registered.status).toBe(201);
  return { app, adminAgent, playerAgent };
}

async function sessionCsrf(agent: Agent): Promise<string> {
  const me = await agent.get("/api/me");
  return me.body.csrfToken as string;
}

function heartbeat(agent: Agent, csrf: string) {
  return agent
    .post("/api/heartbeat")
    .set("x-csrf-token", csrf)
    .send({ area: "Lobby", visibility: "active" });
}

afterEach(() => {
  setSessionCacheClock(null);
});

describe("Login-Antwort", () => {
  it("enthält nur das Weiterleitungsziel und keine Tokens oder Nutzerdaten", async () => {
    const { playerAgent } = await registeredPlayer("perfspieler1");
    const response = await loginUser(playerAgent, { username: "perfspieler1" });

    expect(response.status).toBe(200);
    expect(Object.keys(response.body)).toEqual(["redirectTo"]);
    const raw = JSON.stringify(response.body);
    expect(raw).not.toMatch(/perfspieler1|token|hash|password/i);

    const cookies = ([] as string[]).concat(response.headers["set-cookie"] ?? []);
    const sessionCookie = cookies.find((c) => c.startsWith(`${getSessionCookieName()}=`));
    expect(sessionCookie).toMatch(/HttpOnly/i);
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });
});

describe("Hintergrund-Schreibzugriffe", () => {
  it("schreiben Audit-Log, Activity, Login-Versuch und lastLogin nach der Antwort", async () => {
    const { playerAgent } = await registeredPlayer("perfspieler2");
    const response = await loginUser(playerAgent, { username: "perfspieler2" });
    expect(response.status).toBe(200);

    await flushBackgroundTasks();

    const user = await prisma.user.findUniqueOrThrow({ where: { usernameLower: "perfspieler2" } });
    expect(user.lastLogin).not.toBeNull();
    expect(
      await prisma.auditLog.count({ where: { actorId: user.id, action: "user_login_success" } }),
    ).toBe(1);
    expect(await prisma.auditLog.count({ where: { action: "user_registered" } })).toBe(1);
    expect(await prisma.activityEvent.count({ where: { userId: user.id, type: "login" } })).toBe(1);
    expect(await prisma.loginAttempt.count({ where: { userId: user.id, success: true } })).toBe(1);
  });

  it("wiederholt fehlgeschlagene Aufgaben, bis sie gelingen", async () => {
    let calls = 0;
    runInBackground(
      "test:wiederholung",
      async () => {
        calls += 1;
        if (calls < 3) throw new Error("vorübergehend");
      },
      { retryDelaysMs: [1, 1, 1] },
    );
    await flushBackgroundTasks();
    expect(calls).toBe(3);
  });

  it("verliert endgültig gescheiterte Aufgaben nicht stillschweigend", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const before = getFailedBackgroundTaskCount();
    runInBackground(
      "test:dauerfehler",
      async () => {
        throw new Error("kaputt");
      },
      { retryDelaysMs: [1], fallbackLog: { action: "test" } },
    );
    await flushBackgroundTasks();
    expect(getFailedBackgroundTaskCount()).toBe(before + 1);
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("test:dauerfehler"),
      expect.stringContaining('"action":"test"'),
    );
    errorSpy.mockRestore();
  });
});

describe("Rate-Limit und Sperren wirken sofort", () => {
  it("speichert Fehlversuche synchron und sperrt ohne Wartezeit", async () => {
    const { playerAgent } = await registeredPlayer("perfspieler3");

    for (let index = 0; index < 5; index += 1) {
      const response = await loginUser(playerAgent, {
        username: "perfspieler3",
        password: "FalschesPasswort!42",
      });
      expect(response.status).toBe(400);
      // Ohne auf Hintergrund-Aufgaben zu warten: der Fehlversuch ist schon gespeichert.
      expect(
        await prisma.loginAttempt.count({ where: { usernameLower: "perfspieler3", success: false } }),
      ).toBe(index + 1);
    }

    const blocked = await loginUser(playerAgent, { username: "perfspieler3" });
    expect(blocked.status).toBe(429);
  });

  it("eine Admin-Sperre greift auf derselben Instanz sofort, auch für lesende Anfragen", async () => {
    const { adminAgent, playerAgent } = await registeredPlayer("perfspieler4");
    await loginUser(playerAgent, { username: "perfspieler4" });
    const me = await playerAgent.get("/api/me");
    expect(me.body.user?.username).toBe("perfspieler4");

    await loginAdmin(adminAgent, await currentAdminTotp());
    const adminCsrf = await getCsrf(adminAgent, "/admin");
    const blockResponse = await adminAgent
      .post(`/api/admin/users/${me.body.user.id}/block`)
      .set("x-csrf-token", adminCsrf)
      .send({});
    expect(blockResponse.status).toBe(200);

    const after = await playerAgent.get("/api/me");
    expect(after.body.user).toBeNull();
  });
});

describe("Session-Zwischenspeicher", () => {
  it("Logout macht die Session sofort unwirksam", async () => {
    const { playerAgent } = await registeredPlayer("perfspieler5");
    await loginUser(playerAgent, { username: "perfspieler5" });
    const csrf = await sessionCsrf(playerAgent);

    const logout = await playerAgent.post("/api/logout").set("x-csrf-token", csrf).send({});
    expect(logout.status).toBe(200);

    const me = await playerAgent.get("/api/me");
    expect(me.body.user).toBeNull();
  });

  it("Widerruf von außen: schreibend sofort, lesend spätestens nach der TTL", async () => {
    expect(SESSION_CACHE_TTL_MS).toBeGreaterThan(0);
    expect(SESSION_CACHE_TTL_MS).toBeLessThanOrEqual(30_000);

    const { playerAgent } = await registeredPlayer("perfspieler6");
    await loginUser(playerAgent, { username: "perfspieler6" });
    const csrf = await sessionCsrf(playerAgent); // füllt den Zwischenspeicher

    const start = Date.now();
    setSessionCacheClock(() => start);

    // Simuliert einen Widerruf auf einer anderen Funktionsinstanz (nur DB, kein lokales Leeren).
    await prisma.session.updateMany({ data: { revokedAt: new Date() } });

    // Schreibende Anfragen prüfen immer frisch gegen die Datenbank.
    const write = await heartbeat(playerAgent, csrf);
    expect(write.status).toBe(302);
    expect(write.headers.location).toBe("/login");

    // Nach Ablauf der TTL ist die Session auch für lesende Anfragen ungültig.
    setSessionCacheClock(() => start + SESSION_CACHE_TTL_MS + 1);
    const read = await playerAgent.get("/api/me");
    expect(read.body.user).toBeNull();
  });

  it("lesende Anfragen innerhalb der TTL nutzen den Zwischenspeicher (dokumentierter Kompromiss)", async () => {
    const { playerAgent } = await registeredPlayer("perfspieler7");
    await loginUser(playerAgent, { username: "perfspieler7" });
    await playerAgent.get("/api/me");

    const start = Date.now();
    setSessionCacheClock(() => start);
    await prisma.session.updateMany({ data: { revokedAt: new Date() } });

    // Innerhalb der TTL beantwortet die Instanz lesende Anfragen ohne Session-Abfrage.
    const cached = await playerAgent.get("/api/me");
    expect(cached.body.user?.username).toBe("perfspieler7");
  });
  it("Admin-Sessions werden nie zwischengespeichert", async () => {
    const app = createApp();
    const adminAgent = createAgent(app);
    await setupAdmin(adminAgent);
    await loginAdmin(adminAgent, await currentAdminTotp());
    await adminAgent.get("/admin");

    await prisma.session.updateMany({ data: { revokedAt: new Date() } });
    const response = await adminAgent.get("/admin");
    expect(response.status).toBe(404);
  });
});

describe("Argon2-Parameter", () => {
  it("der feste Dummy-Hash nutzt exakt die aktuellen Parameter (Timing-Schutz)", () => {
    expect(ARGON_PARAMS_TAG).toBe("m=19456,t=2,p=1");
    expect(DUMMY_HASH.startsWith(`$argon2id$v=19$${ARGON_PARAMS_TAG}$`)).toBe(true);
    expect(passwordNeedsRehash(DUMMY_HASH)).toBe(false);
  });
});

describe("Admin-Schlüssel über die API", () => {
  it("bleibt nach den Optimierungen nutzbar", async () => {
    const app = createApp();
    const adminAgent = createAgent(app);
    await setupAdmin(adminAgent);
    await loginAdmin(adminAgent, await currentAdminTotp());
    const response = await createRegistrationKeyViaApi(adminAgent);
    expect(response.status).toBe(201);
  });
});
