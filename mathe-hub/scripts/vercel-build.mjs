import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  writeFileSync,
  cpSync,
  readFileSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const parent = join(root, "..");

function run(cmd) {
  console.log(">", cmd);
  execSync(cmd, { stdio: "inherit", cwd: root, env: process.env });
}

function ensureDatabaseUrl() {
  if (process.env.DATABASE_URL?.startsWith("postgres")) {
    console.log("using existing DATABASE_URL");
    return process.env.DATABASE_URL;
  }
  console.log("creating temporary Prisma Postgres...");
  const output = execSync("npx --yes create-db create -r eu-central-1", {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, npm_config_engine_strict: "false" },
  });
  console.log(output);
  const match = output.match(/postgres:\/\/\S+/);
  if (!match) throw new Error("create-db returned no connection string");
  return match[0];
}

function secret(seed, databaseUrl) {
  return createHash("sha256")
    .update(`mathe-hub-${seed}-${databaseUrl.slice(0, 32)}`)
    .digest("hex");
}

function copySpiele() {
  const dest = join(root, "spa", "spiele");
  if (existsSync(join(dest, "index.html"))) {
    console.log("spa/spiele already present");
    return;
  }

  const readySpa = join(parent, "public", "spiele");
  if (existsSync(join(readySpa, "index.html"))) {
    mkdirSync(dest, { recursive: true });
    cpSync(readySpa, dest, { recursive: true });
    console.log("copied spa/spiele from repo public/spiele");
    return;
  }

  const spa = join(parent, "index.html");
  if (!existsSync(spa)) {
    console.warn("parent SPA missing; skip /spiele");
    return;
  }

  mkdirSync(dest, { recursive: true });
  let html = readFileSync(spa, "utf8");
  html = html
    .replaceAll('href="css/', 'href="/spiele/css/')
    .replaceAll('src="js/', 'src="/spiele/js/')
    .replaceAll('href="assets/', 'href="/spiele/assets/"');
  writeFileSync(join(dest, "index.html"), html);
  for (const dir of ["css", "js", "assets"]) {
    const src = join(parent, dir);
    if (existsSync(src)) cpSync(src, join(dest, dir), { recursive: true });
  }
  console.log("copied spa/spiele from root SPA");
}

const databaseUrl = ensureDatabaseUrl();
const origin = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : process.env.APP_ORIGIN ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "https://schoolmathehub-peach.vercel.app");

const envText = `NODE_ENV=production
PORT=3000
APP_ORIGIN=${origin}
DATABASE_PROVIDER=postgresql
DATABASE_URL=${databaseUrl}
SESSION_COOKIE_NAME=__Host-mathehub-session
SESSION_SECRET=${process.env.SESSION_SECRET || secret("session", databaseUrl)}
PASSWORD_PEPPER=${process.env.PASSWORD_PEPPER || secret("pepper", databaseUrl)}
SETUP_TOKEN=${process.env.SETUP_TOKEN || secret("setup", databaseUrl).slice(0, 48)}
TRUST_PROXY=true
ENABLE_HSTS=true
COOKIE_SECURE=true
CASINO_ENABLED=true
LEGAL_MIN_AGE=0
`;

writeFileSync(join(root, ".env"), envText);
Object.assign(process.env, {
  NODE_ENV: "production",
  DATABASE_URL: databaseUrl,
  DATABASE_PROVIDER: "postgresql",
  APP_ORIGIN: origin,
  TRUST_PROXY: "true",
  COOKIE_SECURE: "true",
  ENABLE_HSTS: "true",
});

console.log("APP_ORIGIN=", origin);
console.log("SETUP_TOKEN configured (open /setup?token=… while no admin exists)");

run("npx prisma generate --schema prisma/schema.postgres.prisma");
run("npx prisma db push --schema prisma/schema.postgres.prisma --accept-data-loss");
copySpiele();
writeFileSync(join(root, "build-id.txt"), `built=${new Date().toISOString()}\napi=express\n`);
console.log("vercel-build done");
