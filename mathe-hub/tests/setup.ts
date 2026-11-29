import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const rootDir = path.resolve(__dirname, "..");
const testDbPath = path.join(rootDir, "test.db");

process.chdir(rootDir);
process.env.NODE_ENV = "test";
process.env.PORT = "3100";
process.env.APP_ORIGIN = "http://localhost:3100";
process.env.DATABASE_URL = "file:./test.db";
process.env.SESSION_COOKIE_NAME = "__Host-mathehub-session";
process.env.SESSION_SECRET = "test-session-secret-which-is-long-enough-123456";
process.env.PASSWORD_PEPPER = "test-password-pepper-which-is-long-enough-1234";
process.env.SETUP_TOKEN = "test-setup-token-which-is-long-enough";
process.env.TRUST_PROXY = "false";
process.env.ENABLE_HSTS = "false";
process.env.COOKIE_SECURE = "false";
process.env.GLOBAL_RATE_LIMIT_WINDOW_MS = "60000";
process.env.GLOBAL_RATE_LIMIT_MAX = "1000";
process.env.LOGIN_WINDOW_MINUTES = "15";
process.env.LOGIN_LOCK_THRESHOLD = "5";
process.env.LOGIN_MAX_DELAY_MS = "100";
process.env.ADMIN_IDLE_MINUTES = "30";
process.env.ADMIN_ABSOLUTE_HOURS = "12";
process.env.USER_IDLE_DAYS = "7";
process.env.USER_ABSOLUTE_DAYS = "30";

async function resetDatabase() {
  const { prisma } = await import("../src/db/prisma.js");
  const client = prisma as unknown as Record<string, { deleteMany: () => Promise<unknown> }>;
  await client.reAuthToken.deleteMany();
  await client.privacyRequest.deleteMany();
  await client.economyTransaction.deleteMany();
  await client.inventory.deleteMany();
  await client.item.deleteMany();
  await client.wallet.deleteMany();
  await client.adminNote.deleteMany();
  await client.ban.deleteMany();
  await client.mute.deleteMany();
  await client.warning.deleteMany();
  await client.activityEvent.deleteMany();
  await client.auditLog.deleteMany();
  await client.loginAttempt.deleteMany();
  await client.session.deleteMany();
  await client.registrationKey.deleteMany();
  await client.user.deleteMany();
}

beforeAll(async () => {
  fs.rmSync(testDbPath, { force: true });
  execSync("npx prisma db push --schema prisma/schema.prisma --skip-generate", {
    cwd: rootDir,
    stdio: "inherit",
  });
});

beforeEach(async () => {
  await resetDatabase();
});

afterEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  const { prisma } = await import("../src/db/prisma.js");
  await prisma.$disconnect();
  fs.rmSync(testDbPath, { force: true });
});
