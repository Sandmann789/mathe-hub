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

function requirePostgresUrl(name) {
  const url = process.env[name]?.trim() ?? "";
  if (!url) {
    throw new Error(
      `${name} fehlt. Setze in Vercel die Neon-Variable ${name} ` +
        "(Production + Preview + Development/Build). Temporaere Datenbanken werden nicht erzeugt.",
    );
  }
  if (!url.startsWith("postgres://") && !url.startsWith("postgresql://")) {
    throw new Error(
      `${name} muss eine Postgres-URL sein (postgres:// oder postgresql://).`,
    );
  }
  console.log(`using ${name} from environment (value not logged)`);
  return url;
}

function secret(seed, databaseUrl) {
  return createHash("sha256")
    .update(`mathe-hub-${seed}-${databaseUrl.slice(0, 32)}`)
    .digest("hex");
}

function resolveSecret(name, seed, databaseUrl, minLength) {
  const fromEnv = process.env[name]?.trim();
  if (fromEnv && fromEnv.length >= minLength) {
    console.log(`${name}: from environment`);
    return fromEnv;
  }
  if (fromEnv) {
    throw new Error(`${name} is set but shorter than ${minLength} characters`);
  }
  console.log(
    `${name}: derived for this DATABASE_URL (set ${name} in Vercel for production)`,
  );
  return secret(seed, databaseUrl);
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

const databaseUrl = requirePostgresUrl("DATABASE_URL");
const databaseUrlUnpooled = requirePostgresUrl("DATABASE_URL_UNPOOLED");

const origin = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : process.env.APP_ORIGIN ||
    (process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "https://schoolmathehub.vercel.app");

const sessionSecret = resolveSecret("SESSION_SECRET", "session", databaseUrl, 32);
const passwordPepper = resolveSecret(
  "PASSWORD_PEPPER",
  "pepper",
  databaseUrl,
  32,
);
const setupToken = resolveSecret("SETUP_TOKEN", "setup", databaseUrl, 24);

// Only write .env on Vercel so local builds never overwrite mathe-hub/.env
if (process.env.VERCEL) {
  const envText = `NODE_ENV=production
PORT=3000
APP_ORIGIN=${origin}
DATABASE_PROVIDER=postgresql
DATABASE_URL=${databaseUrl}
DATABASE_URL_UNPOOLED=${databaseUrlUnpooled}
SESSION_COOKIE_NAME=__Host-mathehub-session
SESSION_SECRET=${sessionSecret}
PASSWORD_PEPPER=${passwordPepper}
SETUP_TOKEN=${setupToken}
TRUST_PROXY=true
ENABLE_HSTS=true
COOKIE_SECURE=true
CASINO_ENABLED=true
LEGAL_MIN_AGE=0
`;
  writeFileSync(join(root, ".env"), envText);
  console.log("wrote Vercel runtime .env (secrets not logged)");
}

Object.assign(process.env, {
  NODE_ENV: "production",
  DATABASE_URL: databaseUrl,
  DATABASE_URL_UNPOOLED: databaseUrlUnpooled,
  DATABASE_PROVIDER: "postgresql",
  APP_ORIGIN: origin,
  SESSION_SECRET: sessionSecret,
  PASSWORD_PEPPER: passwordPepper,
  SETUP_TOKEN: setupToken,
  TRUST_PROXY: "true",
  COOKIE_SECURE: "true",
  ENABLE_HSTS: "true",
});

console.log("APP_ORIGIN=", origin);
console.log("SETUP_TOKEN configured (open /setup?token=… while no admin exists)");

// prisma generate runs once via package.json postinstall — do not run again here
// migrate deploy uses directUrl (DATABASE_URL_UNPOOLED) from the schema
run("npx prisma migrate deploy --schema prisma/schema.postgres.prisma");
copySpiele();
run("node scripts/build-spa.mjs");
writeFileSync(
  join(root, "build-id.txt"),
  `built=${new Date().toISOString()}\napi=express\n`,
);
console.log("vercel-build done");
