import { AuditAction, Prisma, UserStatus } from "@prisma/client";
import { z } from "zod";
import { PLINKO_LIMITS } from "../../config/plinkoConfig.js";
import { prisma } from "../../db/prisma.js";
import { canAccessCasino, isCasinoEnabled, secureGameRoll } from "../../legal/casino.js";
import { hashIp } from "../../security/crypto.js";
import { HttpError, parseInput } from "../../utils/httpError.js";
import { writeAuditLogInBackground } from "../system/auditService.js";
import { applyTransactionInTx } from "../wirtschaft/economyService.js";
import {
  multiplierHundredths,
  plinkoMultipliers,
  plinkoPayout,
  plinkoRisk,
  plinkoRows,
} from "./plinkoMath.js";

const dealSchema = z
  .object({
    userId: z.string().min(1),
    stake: z.number().int().min(PLINKO_LIMITS.minBet).max(PLINKO_LIMITS.maxBet),
    risk: z.string().min(1).max(8),
    rows: z.number().int(),
    idempotencyKey: z.string().trim().min(8).max(120),
    ip: z.string().min(1),
  })
  .strict();

const settleSchema = z
  .object({
    userId: z.string().min(1),
    wagerIds: z.array(z.string().min(1).max(64)).min(1).max(PLINKO_LIMITS.maxOpenWagers),
    ip: z.string().min(1),
  })
  .strict();

export type PlinkoDealView = {
  wagerId: string;
  path: number[];
  bucket: number;
  rows: number;
  risk: string;
  mult: number;
  payout: number;
  stake: number;
  wallet: { coins: number; gems: number };
  idempotentReplay: boolean;
};

export type PlinkoSettleView = {
  settled: Array<{
    wagerId: string;
    payout: number;
    stake: number;
    mult: number;
    bucket: number;
  }>;
  totalPayout: number;
  totalStake: number;
  wallet: { coins: number; gems: number };
};

function isUniqueConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function isSerializationConflict(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
    return true;
  }
  const message = error instanceof Error ? error.message : String(error);
  return /could not serialize|database is locked|SQLITE_BUSY|write conflict|deadlock/i.test(
    message,
  );
}

function parsePath(pathJson: string): number[] {
  try {
    const parsed = JSON.parse(pathJson) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map((bit) => (Number(bit) >= 1 ? 1 : 0));
  } catch {
    return [];
  }
}

function mapDeal(
  row: {
    id: string;
    pathJson: string;
    bucket: number;
    rows: number;
    risk: string;
    multiplierHundredths: number;
    owed: number;
    stake: number;
  },
  wallet: { coins: number; gems: number },
  idempotentReplay: boolean,
): PlinkoDealView {
  return {
    wagerId: row.id,
    path: parsePath(row.pathJson),
    bucket: row.bucket,
    rows: row.rows,
    risk: row.risk,
    mult: row.multiplierHundredths / 100,
    payout: row.owed,
    stake: row.stake,
    wallet,
    idempotentReplay,
  };
}

/** Server-Würfel: pro Reihe 0 oder 1. 1 heißt rechts. Fach = Summe der Bits. */
export function rollPlinko(stake: number, risk: string, rows: number) {
  const safeRows = plinkoRows(rows);
  const safeRisk = plinkoRisk(risk);
  const path = Array.from({ length: safeRows }, () => (secureGameRoll(2) === 1 ? 1 : 0));
  let bucket = 0;
  for (const bit of path) bucket += bit;
  const mults = plinkoMultipliers(safeRisk, safeRows);
  const mult = mults[bucket] ?? 0;
  return { path, bucket, rows: safeRows, risk: safeRisk, mult, payout: plinkoPayout(stake, mult) };
}

async function loadDealByIdempotency(
  idempotencyKey: string,
  userId: string,
): Promise<PlinkoDealView | null> {
  const row = await prisma.plinkoWager.findUnique({
    where: { idempotencyKey },
  });
  if (!row) return null;
  if (row.userId !== userId) {
    throw new HttpError(409, "Idempotency-Key gehoert zu einem anderen Konto.", "idempotency_conflict");
  }
  const wallet = await prisma.wallet.findUnique({
    where: { userId },
    select: { coins: true, gems: true },
  });
  return mapDeal(row, { coins: wallet?.coins ?? 0, gems: wallet?.gems ?? 0 }, true);
}

const DEAL_MAX_RETRIES = 8;

function assertCasinoPlayer(user: { id: string; status: string } | null) {
  if (!isCasinoEnabled()) {
    throw new HttpError(403, "Casino ist derzeit deaktiviert.", "casino_disabled");
  }
  if (!user || !canAccessCasino(user) || user.status !== UserStatus.active) {
    throw new HttpError(403, "Kein Casino-Zugang.", "casino_forbidden");
  }
}

/** Einsatz abbuchen, Pfad würfeln, Auszahlung in `owed` speichern. */
export async function dealPlinko(input: unknown): Promise<PlinkoDealView> {
  if (!isCasinoEnabled()) {
    throw new HttpError(403, "Casino ist derzeit deaktiviert.", "casino_disabled");
  }

  const parsed = parseInput(dealSchema, input, "Ungueltige Plinko-Anfrage.");
  const existing = await loadDealByIdempotency(parsed.idempotencyKey, parsed.userId);
  if (existing) return existing;

  const safeRows = plinkoRows(parsed.rows);
  const safeRisk = plinkoRisk(parsed.risk);

  let lastError: unknown;
  for (let attempt = 0; attempt < DEAL_MAX_RETRIES; attempt += 1) {
    try {
      const dealt = await prisma.$transaction(
        async (tx) => {
          const already = await tx.plinkoWager.findUnique({
            where: { idempotencyKey: parsed.idempotencyKey },
          });
          if (already) {
            const wallet = await tx.wallet.findUnique({
              where: { userId: parsed.userId },
              select: { coins: true, gems: true },
            });
            return mapDeal(already, { coins: wallet?.coins ?? 0, gems: wallet?.gems ?? 0 }, true);
          }

          const user = await tx.user.findUnique({
            where: { id: parsed.userId },
            select: { id: true, status: true },
          });
          assertCasinoPlayer(user);

          const openCount = await tx.plinkoWager.count({
            where: { userId: parsed.userId, settledAt: null },
          });
          if (openCount >= PLINKO_LIMITS.maxOpenWagers) {
            throw new HttpError(
              409,
              "Zu viele offene Einsaetze. Erst eine Runde zu Ende spielen.",
              "too_many_open",
            );
          }

          const debit = await applyTransactionInTx(tx, {
            userId: parsed.userId,
            assetType: "coins",
            delta: -parsed.stake,
            reason: "Plinko-Einsatz",
            source: "plinko",
            idempotencyKey: `plinko:stake:${parsed.idempotencyKey}`,
          });

          const rolled = rollPlinko(parsed.stake, safeRisk, safeRows);
          const wager = await tx.plinkoWager.create({
            data: {
              userId: parsed.userId,
              idempotencyKey: parsed.idempotencyKey,
              stake: parsed.stake,
              risk: rolled.risk,
              rows: rolled.rows,
              pathJson: JSON.stringify(rolled.path),
              bucket: rolled.bucket,
              multiplierHundredths: multiplierHundredths(rolled.mult),
              owed: rolled.payout,
            },
          });

          return mapDeal(wager, debit.wallet, false);
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );

      return dealt;
    } catch (error) {
      lastError = error;
      if (error instanceof HttpError) throw error;
      if (isUniqueConflict(error)) {
        const replay = await loadDealByIdempotency(parsed.idempotencyKey, parsed.userId);
        if (replay) return replay;
      }
      if (error instanceof Error && /Guthaben darf nicht negativ/i.test(error.message)) {
        throw new HttpError(400, "Nicht genug Coins fuer diesen Einsatz.", "insufficient_funds");
      }
      if (isSerializationConflict(error) && attempt < DEAL_MAX_RETRIES - 1) {
        continue;
      }
      throw error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Plinko-Deal nach Retries fehlgeschlagen.");
}

/** Gutschrift nur aus gespeichertem `owed`. Client-Betraege werden ignoriert. */
export async function settlePlinko(input: unknown): Promise<PlinkoSettleView> {
  if (!isCasinoEnabled()) {
    throw new HttpError(403, "Casino ist derzeit deaktiviert.", "casino_disabled");
  }

  const parsed = parseInput(settleSchema, input, "Ungueltige Plinko-Abrechnung.");
  const uniqueIds = [...new Set(parsed.wagerIds)];

  let lastError: unknown;
  for (let attempt = 0; attempt < DEAL_MAX_RETRIES; attempt += 1) {
    try {
      const settled = await prisma.$transaction(
        async (tx) => {
          const user = await tx.user.findUnique({
            where: { id: parsed.userId },
            select: { id: true, status: true },
          });
          assertCasinoPlayer(user);

          const rows = await tx.plinkoWager.findMany({
            where: { id: { in: uniqueIds }, userId: parsed.userId },
          });
          if (rows.length !== uniqueIds.length) {
            throw new HttpError(404, "Einsatz nicht gefunden.", "wager_not_found");
          }

          const closed: PlinkoSettleView["settled"] = [];
          let totalPayout = 0;
          let totalStake = 0;
          let fresh = false;

          for (const row of rows) {
            totalStake += row.stake;
            if (row.settledAt) {
              closed.push({
                wagerId: row.id,
                payout: row.owed,
                stake: row.stake,
                mult: row.multiplierHundredths / 100,
                bucket: row.bucket,
              });
              continue;
            }

            fresh = true;
            if (row.owed > 0) {
              await applyTransactionInTx(tx, {
                userId: parsed.userId,
                assetType: "coins",
                delta: row.owed,
                reason: "Plinko-Gewinn",
                source: "plinko",
                idempotencyKey: `plinko:win:${row.id}`,
              });
            }

            await tx.plinkoWager.update({
              where: { id: row.id },
              data: { settledAt: new Date() },
            });

            totalPayout += row.owed;
            closed.push({
              wagerId: row.id,
              payout: row.owed,
              stake: row.stake,
              mult: row.multiplierHundredths / 100,
              bucket: row.bucket,
            });
          }

          const current = await tx.wallet.findUnique({
            where: { userId: parsed.userId },
            select: { coins: true, gems: true },
          });
          const wallet = { coins: current?.coins ?? 0, gems: current?.gems ?? 0 };

          return { closed, totalPayout, totalStake, wallet, fresh };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );

      if (settled.fresh) {
        writeAuditLogInBackground({
          actorId: parsed.userId,
          action: AuditAction.plinko_wager_settled,
          targetType: "plinko_wager",
          targetId: uniqueIds[0] ?? parsed.userId,
          detail: `count=${uniqueIds.length};stake=${settled.totalStake};payout=${settled.totalPayout}`,
          ipHash: hashIp(parsed.ip),
        });
      }

      return {
        settled: settled.closed,
        totalPayout: settled.totalPayout,
        totalStake: settled.totalStake,
        wallet: settled.wallet,
      };
    } catch (error) {
      lastError = error;
      if (error instanceof HttpError) throw error;
      if (isSerializationConflict(error) && attempt < DEAL_MAX_RETRIES - 1) {
        continue;
      }
      throw error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Plinko-Settle nach Retries fehlgeschlagen.");
}

/** Offene Tickets des Spielers – nach Reload oder Seitenwechsel sofort schliessen. */
export async function listOpenPlinkoWagers(userId: string) {
  if (!isCasinoEnabled()) {
    throw new HttpError(403, "Casino ist derzeit deaktiviert.", "casino_disabled");
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, status: true },
  });
  assertCasinoPlayer(user);

  const rows = await prisma.plinkoWager.findMany({
    where: { userId, settledAt: null },
    orderBy: { createdAt: "asc" },
    take: PLINKO_LIMITS.maxOpenWagers,
  });

  return rows.map((row) => ({
    wagerId: row.id,
    stake: row.stake,
    risk: row.risk,
    rows: row.rows,
    path: parsePath(row.pathJson),
    bucket: row.bucket,
    mult: row.multiplierHundredths / 100,
    payout: row.owed,
  }));
}
