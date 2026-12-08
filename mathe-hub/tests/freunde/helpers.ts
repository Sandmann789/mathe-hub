import type { Express } from "express";
import { UserRole, UserStatus } from "@prisma/client";
import { prisma } from "../../src/db/prisma.js";
import { hashPassword } from "../../src/security/crypto.js";
import { PRIVACY_VERSION, TERMS_VERSION } from "../../src/legal/versions.js";
import { createAgent, getCsrf, loginUser, setupAdmin } from "../auth/helpers.js";

export const PASSWORD = "SicheresSpielerPasswort!42";
let cachedHash: string | null = null;

/** Spieler direkt in der DB anlegen (schneller als Registrierung; ein Argon2-Hash für alle). */
export async function createPlayer(username: string, extra: Record<string, unknown> = {}) {
  cachedHash ??= await hashPassword(PASSWORD);
  const now = new Date();
  return prisma.user.create({
    data: {
      username,
      usernameLower: username.toLowerCase(),
      passwordHash: cachedHash,
      role: UserRole.user,
      status: UserStatus.active,
      termsVersion: TERMS_VERSION,
      privacyVersion: PRIVACY_VERSION,
      acceptedAt: now,
      ageGroupConfirmed: true,
      ageConfirmedAt: now,
      ...extra,
    },
    select: { id: true, username: true },
  });
}

export type Player = {
  id: string;
  username: string;
  agent: ReturnType<typeof createAgent>;
  csrf: string;
  post: (url: string, body?: unknown) => ReturnType<ReturnType<typeof createAgent>["post"]>;
  get: (url: string) => ReturnType<ReturnType<typeof createAgent>["get"]>;
};

/** Angemeldeter Spieler mit CSRF-Token. */
export async function loginPlayer(app: Express, username: string): Promise<Player> {
  const user = await prisma.user.findFirstOrThrow({ where: { usernameLower: username.toLowerCase() } });
  const agent = createAgent(app);
  const login = await loginUser(agent, { username, password: PASSWORD });
  if (login.status !== 200) throw new Error(`Login fehlgeschlagen für ${username}: ${login.status}`);
  const csrf = await getCsrf(agent, "/konto");
  return {
    id: user.id,
    username: user.username,
    agent,
    csrf,
    post: (url, body = {}) => agent.post(url).set("x-csrf-token", csrf).send(body as object),
    get: (url) => agent.get(url),
  };
}

export async function createAndLogin(app: Express, username: string, extra: Record<string, unknown> = {}) {
  await createPlayer(username, extra);
  return loginPlayer(app, username);
}

/** Admin für Tests, die einen Admin brauchen (z. B. Meldungs-Queue). */
export async function ensureAdmin(app: Express) {
  const agent = createAgent(app);
  await setupAdmin(agent);
  return agent;
}

export async function makeFriends(a: Player, b: Player) {
  const sent = await a.post("/api/friends/requests", { username: b.username });
  if (sent.status !== 201) throw new Error(`Anfrage fehlgeschlagen: ${sent.status} ${JSON.stringify(sent.body)}`);
  const accepted = await b.post("/api/friends/requests/respond", { username: a.username, action: "accept" });
  if (accepted.status !== 200) throw new Error(`Annehmen fehlgeschlagen: ${accepted.status}`);
}

export async function markOnline(userId: string) {
  await prisma.user.update({ where: { id: userId }, data: { lastSeenAt: new Date(), currentTabState: "active" } });
}
