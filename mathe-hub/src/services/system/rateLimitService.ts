import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../utils/httpError.js";

/**
 * Rate-Limits ohne Arbeitsspeicher-Zustand: Jede Vercel-Instanz sieht dieselben Zähler,
 * weil sie in der Datenbank liegen. Ein einziges atomares Statement pro Prüfung
 * (INSERT … ON CONFLICT … RETURNING), funktioniert in Postgres und SQLite.
 *
 * Feste Zeitfenster: Der Schlüssel enthält die Fensternummer, ein neues Fenster
 * beginnt also automatisch bei 1. Alte Zeilen räumt der Cleanup-Job weg.
 */
export async function hitRateLimit(input: {
  scope: string;
  subject: string;
  limit: number;
  windowMs: number;
  /** Optional: nur zählen, nicht sperren (z. B. für Kennzahlen) */
  now?: number;
}): Promise<{ allowed: boolean; count: number; retryAfterMs: number }> {
  const now = input.now ?? Date.now();
  const windowIndex = Math.floor(now / input.windowMs);
  const windowEnd = (windowIndex + 1) * input.windowMs;
  const key = `${input.scope}:${input.subject}:${windowIndex}`.slice(0, 190);

  const rows = await prisma.$queryRaw<Array<{ count: number | bigint }>>`
    INSERT INTO "rate_limit_buckets" ("key", "count", "expires_at")
    VALUES (${key}, 1, ${BigInt(windowEnd)})
    ON CONFLICT ("key") DO UPDATE SET "count" = "rate_limit_buckets"."count" + 1
    RETURNING "count"
  `;

  const count = Number(rows[0]?.count ?? 1);
  return {
    allowed: count <= input.limit,
    count,
    retryAfterMs: Math.max(windowEnd - now, 0),
  };
}

/** Wie hitRateLimit, wirft aber bei Überschreitung einen 429-Fehler mit freundlichem Text. */
export async function enforceRateLimit(input: {
  scope: string;
  subject: string;
  limit: number;
  windowMs: number;
  message?: string;
}) {
  const result = await hitRateLimit(input);
  if (!result.allowed) {
    throw new HttpError(
      429,
      input.message ?? "Zu viele Anfragen. Bitte warte kurz und versuche es dann erneut.",
      "rate_limited",
    );
  }
  return result;
}

type RateCheck = {
  scope: string;
  subject: string;
  limit: number;
  windowMs: number;
  message?: string;
};

/**
 * Mehrere Zähler (z. B. pro Session, pro Nutzer/10 min, pro Nutzer/Tag) in einem einzigen
 * Statement erhöhen und prüfen. Spart Datenbank-Runden auf dem Free-Tarif.
 */
export async function enforceRateLimits(checks: RateCheck[]) {
  const now = Date.now();
  const prepared = checks.map((check) => {
    const windowIndex = Math.floor(now / check.windowMs);
    return {
      ...check,
      key: `${check.scope}:${check.subject}:${windowIndex}`.slice(0, 190),
      expiresAt: BigInt((windowIndex + 1) * check.windowMs),
    };
  });

  const values = Prisma.join(
    prepared.map((entry) => Prisma.sql`(${entry.key}, 1, ${entry.expiresAt})`),
  );
  const rows = await prisma.$queryRaw<Array<{ key: string; count: number | bigint }>>`
    INSERT INTO "rate_limit_buckets" ("key", "count", "expires_at")
    VALUES ${values}
    ON CONFLICT ("key") DO UPDATE SET "count" = "rate_limit_buckets"."count" + 1
    RETURNING "key", "count"
  `;
  const counts = new Map(rows.map((row) => [row.key, Number(row.count)]));

  for (const entry of prepared) {
    if ((counts.get(entry.key) ?? 1) > entry.limit) {
      throw new HttpError(
        429,
        entry.message ?? "Zu viele Anfragen. Bitte warte kurz und versuche es dann erneut.",
        "rate_limited",
      );
    }
  }
}

/** Liest einen Zähler, ohne ihn zu erhöhen (für Limits, die nur bei Erfolg zählen). */
export async function peekRateLimit(input: {
  scope: string;
  subject: string;
  windowMs: number;
}): Promise<number> {
  const windowIndex = Math.floor(Date.now() / input.windowMs);
  const key = `${input.scope}:${input.subject}:${windowIndex}`.slice(0, 190);
  const row = await prisma.rateLimitBucket.findUnique({ where: { key }, select: { count: true } });
  return row?.count ?? 0;
}

export async function cleanupRateLimitBuckets() {
  await prisma.rateLimitBucket.deleteMany({
    where: { expiresAt: { lt: BigInt(Date.now()) } },
  });
}

export const MINUTE = 60_000;
export const DAY = 24 * 60 * 60_000;
