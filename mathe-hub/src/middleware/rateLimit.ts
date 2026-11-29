import type { NextFunction, Request, Response } from "express";
import { prisma } from "../db/prisma.js";
import { env } from "../config/env.js";
import { hashIp, normalizeUsername } from "../security/crypto.js";

const requestBuckets = new Map<string, number[]>();

function minutesAgo(minutes: number): Date {
  return new Date(Date.now() - minutes * 60_000);
}

export async function globalRateLimit(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  const ipHash = hashIp(request.clientIp ?? request.ip ?? "0.0.0.0");
  const now = Date.now();
  const windowStart = now - env.GLOBAL_RATE_LIMIT_WINDOW_MS;
  const current = requestBuckets.get(ipHash) ?? [];
  const fresh = current.filter((entry) => entry >= windowStart);
  fresh.push(now);
  requestBuckets.set(ipHash, fresh);

  if (fresh.length > env.GLOBAL_RATE_LIMIT_MAX) {
    response.status(429).json({ error: "Zu viele Anfragen. Bitte spaeter erneut versuchen." });
    return;
  }

  next();
}

export async function getLoginProtectionState(username: string, ip: string) {
  const ipHash = hashIp(ip);
  const usernameLower = normalizeUsername(username);
  const since = minutesAgo(env.LOGIN_WINDOW_MINUTES);

  const [ipFails, userFails] = await Promise.all([
    prisma.loginAttempt.count({
      where: {
        ipHash,
        success: false,
        createdAt: { gte: since },
      },
    }),
    prisma.loginAttempt.count({
      where: {
        usernameLower,
        success: false,
        createdAt: { gte: since },
      },
    }),
  ]);

  const totalFails = Math.max(ipFails, userFails);
  const delayMs = Math.min(totalFails * 400, env.LOGIN_MAX_DELAY_MS);

  let lockUntil: Date | null = null;
  if (totalFails >= env.LOGIN_LOCK_THRESHOLD) {
    const lockMinutes = Math.min(2 ** (totalFails - env.LOGIN_LOCK_THRESHOLD), 30);
    lockUntil = new Date(Date.now() + lockMinutes * 60_000);
  }

  return {
    ipHash,
    usernameLower,
    totalFails,
    delayMs,
    isLocked: totalFails >= env.LOGIN_LOCK_THRESHOLD,
    lockUntil,
  };
}

export async function sleepMs(ms: number) {
  if (ms <= 0) {
    return;
  }

  await new Promise((resolve) => setTimeout(resolve, ms));
}
