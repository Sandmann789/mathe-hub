/**
 * Lokale Messung (SQLite, kein Netz): zählt DB-Anfragen, Roundtrips und
 * SQL-Anweisungen je Anfrage und schätzt die Dauer auf Vercel hoch.
 * Aufruf: npx tsx scripts/perf-measure.ts [rttMs]
 * Optional zweiter Wert = RTT nach Optimierung (Standard 3 ms für fra1).
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);
const dbFiles = [path.join(root, "perf.db"), path.join(root, "prisma", "perf.db")];
for (const file of dbFiles) fs.rmSync(file, { force: true });

Object.assign(process.env, {
  NODE_ENV: "test",
  DATABASE_URL: "file:./perf.db",
  SESSION_SECRET: "perf-session-secret-which-is-long-enough-123456",
  PASSWORD_PEPPER: "perf-password-pepper-which-is-long-enough-1234",
  SETUP_TOKEN: "perf-setup-token-which-is-long-enough",
  GLOBAL_RATE_LIMIT_MAX: "100000",
  PERF_TIMING: "true",
  PERF_LOG: "false",
  GAME_SERVER_PUBLIC_URL: "http://localhost:3200",
  GAME_SERVER_INTERNAL_URL: "http://127.0.0.1:9",
  GAME_JOIN_SECRET: "perf-game-join-secret-which-is-long-enough-1234",
  GAME_RESULT_SECRET: "perf-game-result-secret-which-is-long-enough-12",
  CRON_SECRET: "perf-cron-secret-1234567890",
});

const RTT_OLD_MS = Number(process.argv[2] ?? 90);
const RTT_NEW_MS = Number(process.argv[3] ?? 3);

execSync("npx prisma db push --schema prisma/schema.prisma --skip-generate", {
  stdio: "ignore",
});

const importStart = performance.now();
const { createApp } = await import("../src/app.js");
const app = createApp();
const initMs = performance.now() - importStart;
const { hashPassword } = await import("../src/security/crypto.js");
const { perfListeners } = await import("../src/perf/timing.js");
const { prisma } = await import("../src/db/prisma.js");
const { makeNewRegistrationKey } = await import("../src/services/auth/authService.js");
const { flushBackgroundTasks } = await import("../src/services/system/backgroundTasks.js");
const supertest = (await import("supertest")).default;

type Row = {
  step: string;
  status: number;
  ms: number;
  ops: number;
  rt: number;
  sql: number;
  spans: string;
  bytes: number;
  estOld: number;
  estNew: number;
};
const rows: Row[] = [];
let last: import("../src/perf/timing.js").PerfRecord | null = null;
perfListeners.add((record) => {
  last = record;
});

function estimate(r: NonNullable<typeof last>, rtt: number): number {
  const sequentialSql = Math.max(r.sql.count - (r.db.count - r.db.roundtrips), r.db.roundtrips);
  return Math.round(r.totalMs - r.sql.engineMs + sequentialSql * rtt);
}

function push(step: string) {
  const r = last!;
  rows.push({
    step,
    status: r.status,
    ms: r.totalMs,
    ops: r.db.count,
    rt: r.db.roundtrips,
    sql: r.sql.count,
    spans: Object.entries(r.spans)
      .map(([name, s]) => `${name}=${s.ms}${s.count > 1 ? `x${s.count}` : ""}`)
      .join(" "),
    bytes: r.bytes,
    estOld: estimate(r, RTT_OLD_MS),
    estNew: estimate(r, RTT_NEW_MS),
  });
  return r;
}

const admin = await prisma.user.create({
  data: {
    username: "Admin",
    usernameLower: "admin",
    passwordHash: await hashPassword("Admin-Passwort-123!"),
    role: "admin",
  },
});
const { key, keyHash } = makeNewRegistrationKey();
await prisma.registrationKey.create({
  data: { keyHash, label: "perf", createdById: admin.id },
});

const agent = supertest.agent(app);
const csrfOf = (res: { headers: Record<string, unknown> }) => {
  const cookies = (res.headers["set-cookie"] as string[] | undefined) ?? [];
  const entry = cookies.find((c) => c.startsWith("mathehub-csrf="));
  return entry ? decodeURIComponent(entry.split(";")[0].split("=")[1]) : "";
};

let res = await agent.get("/register");
push("GET /register (erste Anfrage der Instanz)");
let csrf = csrfOf(res);

res = await agent
  .post("/api/register")
  .set("x-csrf-token", csrf)
  .send({
    registrationKey: key,
    username: "perfspieler",
    password: "Sicheres-Passwort-123!",
    passwordConfirm: "Sicheres-Passwort-123!",
    acceptTerms: true,
    acceptPrivacy: true,
    ageBand: "ok",
  });
push("POST /api/register");
await flushBackgroundTasks();
csrf = csrfOf(res) || csrf;

res = await agent
  .post("/api/login")
  .set("x-csrf-token", csrf)
  .send({ username: "unbekannt", password: "irgendwas-falsch", remember: false });
push("POST /api/login (unbekannter Nutzer)");
await flushBackgroundTasks();
csrf = csrfOf(res) || csrf;

const loginBody = { username: "perfspieler", password: "Sicheres-Passwort-123!", remember: true };
res = await agent.post("/api/login").set("x-csrf-token", csrf).send(loginBody);
const loginRecord = push("POST /api/login (Erfolg)");
await flushBackgroundTasks();
csrf = csrfOf(res) || csrf;

res = await agent.get("/app/");
push("GET /app/ (index.html)");
csrf = csrfOf(res) || csrf;

// Gebündelte Dist-Dateien (+ ein paar Icons aus dem JS, falls noch ungebündelt).
const distDir = path.join(root, "spa", "spiele", "dist");
const bundled = fs.existsSync(distDir)
  ? fs
      .readdirSync(distDir, { recursive: true, withFileTypes: true })
      .filter((d) => d.isFile() && d.name !== "index.html")
      .map((d) => path.relative(path.join(root, "spa", "spiele"), path.join(d.parentPath, d.name)).replaceAll("\\", "/"))
  : [];
const iconFiles = ["assets/icons/coin.png", "assets/icons/gem.png"].filter((f) =>
  fs.existsSync(path.join(root, "spa", "spiele", f)),
);
const assetFiles = [...bundled, ...iconFiles];
let assetDb = 0;
let assetSql = 0;
let assetBytes = 0;
let assetMs = 0;
let assetEstOld = 0;
let assetEstNew = 0;
for (const file of assetFiles) {
  await agent.get(`/app/${file}`);
  const r = last!;
  assetDb += r.db.count;
  assetSql += r.sql.count;
  assetBytes += r.bytes;
  assetMs += r.totalMs;
  assetEstOld += estimate(r, RTT_OLD_MS);
  assetEstNew += estimate(r, RTT_NEW_MS);
}
rows.push({
  step: `GET /app/* (${assetFiles.length} Dateien nach Bundle)`,
  status: 200,
  ms: Math.round(assetMs),
  ops: assetDb,
  rt: assetDb,
  sql: assetSql,
  spans: "Session-Cache: meist 0 DB",
  bytes: assetBytes,
  estOld: assetEstOld,
  estNew: assetEstNew,
});

res = await agent.get("/api/me");
push("GET /api/me (erste Lobby-Anfrage)");
csrf = csrfOf(res) || csrf;

res = await agent.get("/api/me");
push("GET /api/me (2. Mal, Session-Cache)");

res = await agent
  .post("/api/heartbeat")
  .set("x-csrf-token", csrf)
  .send({ area: "Lobby", visibility: "active" });
push("POST /api/heartbeat");
csrf = csrfOf(res) || csrf;

res = await agent.post("/api/login").set("x-csrf-token", csrf).send(loginBody);
push("POST /api/login (Erfolg, 2. Mal)");
await flushBackgroundTasks();
csrf = csrfOf(res) || csrf;

res = await agent.post("/api/logout").set("x-csrf-token", csrf).send({});
push("POST /api/logout");
await flushBackgroundTasks();

console.log(`\nInit (Import + createApp): ${initMs.toFixed(0)} ms`);
console.log(
  `Schätzung: lokal ohne SQL + sequentielle SQL × ${RTT_OLD_MS} ms (früher iad1) bzw. ${RTT_NEW_MS} ms (fra1)\n`,
);
console.log(
  "| Schritt | Status | lokal ms | Prisma-Ops | seq. | SQL | Vercel alt ms | Vercel neu ms | Bytes | Abschnitte |",
);
console.log("|---|---|---|---|---|---|---|---|---|---|");
for (const r of rows) {
  console.log(
    `| ${r.step} | ${r.status} | ${r.ms} | ${r.ops} | ${r.rt} | ${r.sql} | ${r.estOld} | ${r.estNew} | ${r.bytes} | ${r.spans} |`,
  );
}
console.log("\nLogin-Operationen (synchron):", loginRecord.dbOps.join(", "));

await prisma.$disconnect();
for (const file of dbFiles) fs.rmSync(file, { force: true });
