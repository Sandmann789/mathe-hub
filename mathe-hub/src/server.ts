import { createServer } from "node:http";
import { env } from "./config/env.js";
import { createApp } from "./app.js";
import { prisma } from "./db/prisma.js";
import { runRetentionCleanup } from "./services/cleanupService.js";

const app = createApp();
const server = createServer(app);

async function start() {
  await prisma.$connect();
  await runRetentionCleanup();
  setInterval(() => {
    void runRetentionCleanup().catch((error) => console.error(error));
  }, 24 * 60 * 60_000);

  server.listen(env.PORT, () => {
    console.log(`Mathe Hub Auth laeuft auf ${env.APP_ORIGIN}`);
  });
}

start().catch(async (error) => {
  console.error(error);
  await prisma.$disconnect();
  process.exit(1);
});

process.on("SIGINT", async () => {
  await prisma.$disconnect();
  server.close(() => process.exit(0));
});

process.on("SIGTERM", async () => {
  await prisma.$disconnect();
  server.close(() => process.exit(0));
});
