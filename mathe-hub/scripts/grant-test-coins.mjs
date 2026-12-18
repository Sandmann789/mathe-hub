/**
 * Setzt Test1 (und DevSpieler) auf ein sehr hohes Coin-Guthaben für lokale Tests.
 */
import { PrismaClient } from "@prisma/client";

const COINS = 1_000_000;
const NAMES = ["test1", "devspieler"];

const prisma = new PrismaClient();

try {
  for (const name of NAMES) {
    const user = await prisma.user.findFirst({
      where: { usernameLower: name },
      select: { id: true, username: true },
    });
    if (!user) {
      console.log(`Kein Konto „${name}“ gefunden.`);
      continue;
    }
    await prisma.wallet.upsert({
      where: { userId: user.id },
      create: { userId: user.id, coins: COINS, gems: 0 },
      update: { coins: COINS },
    });
    console.log(`${user.username}: ${COINS.toLocaleString("de-DE")} Coins`);
  }
} finally {
  await prisma.$disconnect();
}
