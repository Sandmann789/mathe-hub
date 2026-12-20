import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const rootDir = path.resolve(__dirname, "..");
/** Eigener Dateiname erlaubt parallele Testläufe, ohne sich die Datenbank zu teilen. */
const testDbFile = process.env.TEST_DB_FILE ?? "test.db";
const testDbPath = path.join(rootDir, testDbFile);

process.chdir(rootDir);
process.env.NODE_ENV = "test";
process.env.PORT = "3100";
process.env.APP_ORIGIN = "http://localhost:3100";
process.env.DATABASE_URL = `file:./${testDbFile}`;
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
process.env.GAME_SERVER_PUBLIC_URL = "http://localhost:3200";
process.env.GAME_SERVER_INTERNAL_URL = "http://127.0.0.1:9";
process.env.GAME_JOIN_SECRET = "test-game-join-secret-which-is-long-enough-1234";
process.env.GAME_RESULT_SECRET = "test-game-result-secret-which-is-long-enough-123";
process.env.CRON_SECRET = "test-cron-secret-1234567890";
process.env.CASINO_ENABLED = "true";
process.env.ROULETTE_MIN_ROUND_INTERVAL_MS = "0";
process.env.ROULETTE_RATE_LIMIT_PER_MINUTE = "100";
process.env.ROULETTE_LOCK_TTL_MS = "30000";

async function resetDatabase() {
  const { prisma } = await import("../src/db/prisma.js");
  const client = prisma as unknown as Record<string, { deleteMany: () => Promise<unknown> }>;
  await client.serverRequestNonce.deleteMany();
  await client.matchPlayer.deleteMany();
  await client.duelInvite.deleteMany();
  await client.match.deleteMany();
  await client.leaderboardScore.deleteMany();
  await client.notification.deleteMany();
  await client.userReport.deleteMany();
  await client.userBlock.deleteMany();
  await client.friendship.deleteMany();
  await client.rateLimitBucket.deleteMany();
  await client.appSetting.deleteMany();
  await client.reAuthToken.deleteMany();
  await client.privacyRequest.deleteMany();
  await client.rouletteRound.deleteMany();
  await client.roulettePlayerState.deleteMany();
  await client.plinkoWager.deleteMany();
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

/** SQLite kennt keine Prisma-CHECK-Felder – Trigger spiegeln die Postgres-Constraints. */
async function installSqliteNonNegativeGuards() {
  const { prisma } = await import("../src/db/prisma.js");
  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER IF NOT EXISTS wallets_non_negative_insert
    BEFORE INSERT ON wallets
    FOR EACH ROW
    WHEN NEW.coins < 0 OR NEW.gems < 0
    BEGIN
      SELECT RAISE(ABORT, 'Guthaben darf nicht negativ werden.');
    END;
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER IF NOT EXISTS wallets_non_negative_update
    BEFORE UPDATE OF coins, gems ON wallets
    FOR EACH ROW
    WHEN NEW.coins < 0 OR NEW.gems < 0
    BEGIN
      SELECT RAISE(ABORT, 'Guthaben darf nicht negativ werden.');
    END;
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER IF NOT EXISTS inventory_non_negative_insert
    BEFORE INSERT ON inventory
    FOR EACH ROW
    WHEN NEW.menge < 0
    BEGIN
      SELECT RAISE(ABORT, 'Inventar-Menge darf nicht negativ werden.');
    END;
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER IF NOT EXISTS inventory_non_negative_update
    BEFORE UPDATE OF menge ON inventory
    FOR EACH ROW
    WHEN NEW.menge < 0
    BEGIN
      SELECT RAISE(ABORT, 'Inventar-Menge darf nicht negativ werden.');
    END;
  `);
}

beforeAll(async () => {
  fs.rmSync(testDbPath, { force: true });
  execSync("npx prisma db push --schema prisma/schema.prisma --skip-generate", {
    cwd: rootDir,
    stdio: "inherit",
  });
  await installSqliteNonNegativeGuards();
});

/** Hintergrund-Schreibzugriffe abschließen und Session-Zwischenspeicher leeren. */
async function settleBackground() {
  const { flushBackgroundTasks } = await import("../src/services/system/backgroundTasks.js");
  const { clearSessionCache } = await import("../src/middleware/sessionCache.js");
  await flushBackgroundTasks();
  clearSessionCache();
}

beforeEach(async () => {
  await settleBackground();
  await resetDatabase();
});

afterEach(async () => {
  await settleBackground();
  await resetDatabase();
});

afterAll(async () => {
  const { prisma } = await import("../src/db/prisma.js");
  await prisma.$disconnect();
  fs.rmSync(testDbPath, { force: true });
});
