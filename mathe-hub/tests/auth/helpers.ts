import type { Express } from "express";
import request from "supertest";
import { authenticator } from "otplib";
import { prisma } from "../../src/db/prisma.js";
import { makeNewRegistrationKey } from "../../src/services/auth/authService.js";

type TestAgent = ReturnType<typeof request.agent>;

export function createAgent(app: Express): TestAgent {
  return request.agent(app);
}

export async function getCsrf(agent: TestAgent, page: string) {
  const response = await agent.get(page);
  const rawCookies = response.headers["set-cookie"];
  const cookies = Array.isArray(rawCookies)
    ? rawCookies
    : rawCookies
      ? [rawCookies]
      : [];
  const csrfCookie = cookies.find((cookie: string) => cookie.startsWith("mathehub-csrf="));
  const token = csrfCookie?.split(";")[0].split("=")[1];

  if (!token) {
    throw new Error(`Kein CSRF-Cookie auf ${page} erhalten.`);
  }

  return token;
}

export async function setupAdmin(agent: TestAgent) {
  const csrf = await getCsrf(agent, `/setup?token=${process.env.SETUP_TOKEN}`);
  const response = await agent
    .post("/api/setup")
    .set("x-csrf-token", csrf)
    .send({
      setupToken: process.env.SETUP_TOKEN,
      password: "SuperSicheresAdminPasswort!42",
    });

  return response;
}

export async function loginAdmin(
  agent: TestAgent,
  totpToken?: string,
) {
  const admin = await prisma.user.findFirstOrThrow({
    where: { usernameLower: "admin" },
  });

  const csrf = await getCsrf(agent, "/admin-login");
  const response = await agent
    .post("/api/admin-login")
    .set("x-csrf-token", csrf)
    .send({
      username: "Admin",
      password: "SuperSicheresAdminPasswort!42",
      totpToken: totpToken ?? "000000",
    });

  return { response, admin };
}

export async function createRegistrationKeyViaApi(agent: TestAgent) {
  const dashboardCsrf = await getCsrf(agent, "/admin");
  const response = await agent
    .post("/api/admin/keys")
    .set("x-csrf-token", dashboardCsrf)
    .send({
      label: "Testperson",
    });

  return response;
}

export async function createRegistrationKeyDirect() {
  const admin = await prisma.user.findFirstOrThrow({
    where: { role: "admin" },
  });
  const { key, keyHash } = makeNewRegistrationKey();

  const row = await prisma.registrationKey.create({
    data: {
      keyHash,
      label: "Direkt angelegt",
      createdById: admin.id,
    },
  });

  return { key, row };
}

export async function registerUserViaApi(
  agent: TestAgent,
  input: { key: string; username: string; password?: string },
) {
  const csrf = await getCsrf(agent, "/register");
  const password = input.password ?? "SicheresSpielerPasswort!42";
  return agent.post("/api/register").set("x-csrf-token", csrf).send({
    registrationKey: input.key,
    username: input.username,
    password,
    passwordConfirm: password,
    acceptTerms: true,
    acceptPrivacy: true,
    ageBand: "ok",
    ageGroupConfirmed: true,
    underMinAge: false,
  });
}

export async function loginUser(
  agent: TestAgent,
  input: { username: string; password?: string; remember?: boolean },
) {
  const csrf = await getCsrf(agent, "/login");
  return agent.post("/api/login").set("x-csrf-token", csrf).send({
    username: input.username,
    password: input.password ?? "SicheresSpielerPasswort!42",
    remember: Boolean(input.remember),
  });
}

export async function currentAdminTotp(): Promise<string> {
  const admin = await prisma.user.findFirstOrThrow({
    where: { usernameLower: "admin" },
    select: { totpSecret: true },
  });

  if (!admin.totpSecret) {
    throw new Error("Kein TOTP-Secret vorhanden.");
  }

  const { openSealedText } = await import("../../src/security/crypto.js");
  return authenticator.generate(openSealedText(admin.totpSecret));
}
