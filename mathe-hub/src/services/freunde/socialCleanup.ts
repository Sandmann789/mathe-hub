import { FriendshipStatus } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { env } from "../../config/env.js";
import { cleanupReports } from "../admin/adminSocialService.js";
import { cleanupLeaderboardPeriods } from "./leaderboardService.js";
import { cleanupNotifications } from "./notificationService.js";
import { DAY, cleanupRateLimitBuckets } from "../system/rateLimitService.js";
import { friendRequestExpiryCutoff } from "./socialCommon.js";

/** Aufräumen für Freunde, Benachrichtigungen, Meldungen und Bestenlisten (täglicher Cron). */
export async function runSocialCleanup() {
  await cleanupRateLimitBuckets();
  await cleanupNotifications();
  await cleanupReports();
  await cleanupLeaderboardPeriods();

  // Abgelaufene Anfragen sichtbar als "expired" markieren (gelesen wird ohnehin lazy)
  await prisma.friendship.updateMany({
    where: { status: FriendshipStatus.pending, requestedAt: { lt: friendRequestExpiryCutoff() } },
    data: { status: FriendshipStatus.expired },
  });

  // Beendete Beziehungen nach Ablauf der Sperrfrist und 90 Tagen ganz löschen
  const keepDays = Math.max(90, env.FRIEND_REQUEST_COOLDOWN_DAYS);
  const cutoff = new Date(Date.now() - keepDays * DAY);
  await prisma.friendship.deleteMany({
    where: {
      status: { in: [FriendshipStatus.declined, FriendshipStatus.withdrawn, FriendshipStatus.expired, FriendshipStatus.removed] },
      updatedAt: { lt: cutoff },
      OR: [{ cooldownUntil: null }, { cooldownUntil: { lt: new Date() } }],
    },
  });
}
