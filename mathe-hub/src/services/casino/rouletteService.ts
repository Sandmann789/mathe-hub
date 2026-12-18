import { AuditAction, Prisma, UserStatus } from "@prisma/client";
import { z } from "zod";
import { env } from "../../config/env.js";
import { ROULETTE_LIMITS } from "../../config/rouletteConfig.js";
import { prisma } from "../../db/prisma.js";
import { canAccessCasino, isCasinoEnabled } from "../../legal/casino.js";
import { hashIp } from "../../security/crypto.js";
import { HttpError, parseInput } from "../../utils/httpError.js";
import { writeAuditLogInBackground } from "../system/auditService.js";
import { applyTransactionInTx } from "../wirtschaft/economyService.js";
import {
  calculatePayout,
  rollResult,
  validateBet,
  type PlacedBet,
  type ValidatedBet,
} from "./rouletteRules.js";

const betSchema = z.object({
  type: z.string().min(1).max(32),
  numbers: z.array(z.number().int().min(0).max(36)).min(1).max(36),
  amount: z.number().int().positive().max(ROULETTE_LIMITS.maxBetPerSpot),
});

const playSchema = z
  .object({
    userId: z.string().min(1),
    bets: z.array(betSchema).min(1).max(ROULETTE_LIMITS.maxBetsPerRound),
    idempotencyKey: z.string().trim().min(8).max(120),
    ip: z.string().min(1),
  })
  // Client darf kein result/payout mitschicken – Keys strippen/ablehnen
  .strict();

export type RouletteRoundView = {
  roundId: string;
  result: number;
  totalStake: number;
  totalPayout: number;
  bets: PlacedBet[];
  wallet: { coins: number; gems: number };
  createdAt: string;
  idempotentReplay: boolean;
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

function mapRoundRow(row: {
  id: string;
  result: number;
  totalStake: number;
  totalPayout: number;
  betsJson: string;
  createdAt: Date;
}): Omit<RouletteRoundView, "wallet" | "idempotentReplay"> {
  let bets: PlacedBet[] = [];
  try {
    bets = JSON.parse(row.betsJson) as PlacedBet[];
  } catch {
    bets = [];
  }
  return {
    roundId: row.id,
    result: row.result,
    totalStake: row.totalStake,
    totalPayout: row.totalPayout,
    bets,
    createdAt: row.createdAt.toISOString(),
  };
}

async function loadRoundByIdempotency(
  idempotencyKey: string,
  userId: string,
): Promise<RouletteRoundView | null> {
  const row = await prisma.rouletteRound.findUnique({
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
  return {
    ...mapRoundRow(row),
    wallet: { coins: wallet?.coins ?? 0, gems: wallet?.gems ?? 0 },
    idempotentReplay: true,
  };
}

function validateAndSumBets(rawBets: z.infer<typeof betSchema>[]): {
  bets: ValidatedBet[];
  totalStake: number;
} {
  const bets: ValidatedBet[] = [];
  let totalStake = 0;

  for (const raw of rawBets) {
    if (raw.amount < ROULETTE_LIMITS.minBetPerSpot) {
      throw new HttpError(
        400,
        `Mindesteinsatz pro Spot: ${ROULETTE_LIMITS.minBetPerSpot}.`,
        "bet_limit",
      );
    }
    if (raw.amount > ROULETTE_LIMITS.maxBetPerSpot) {
      throw new HttpError(
        400,
        `Maximaleinsatz pro Spot: ${ROULETTE_LIMITS.maxBetPerSpot}.`,
        "bet_limit",
      );
    }
    try {
      const validated = validateBet(raw);
      bets.push(validated);
      totalStake += validated.amount;
    } catch (error) {
      throw new HttpError(
        400,
        error instanceof Error ? error.message : "Ungueltige Wette.",
        "invalid_bet",
      );
    }
  }

  if (totalStake > ROULETTE_LIMITS.maxTotalStakePerRound) {
    throw new HttpError(
      400,
      `Maximaler Gesamteinsatz: ${ROULETTE_LIMITS.maxTotalStakePerRound}.`,
      "bet_limit",
    );
  }

  return { bets, totalStake };
}

const PLAY_MAX_RETRIES = 8;

/**
 * Eine Roulette-Runde: Validierung außerhalb, Buchung in genau einer Serializable-TX.
 */
export async function playRouletteRound(input: unknown): Promise<RouletteRoundView> {
  if (!isCasinoEnabled()) {
    throw new HttpError(403, "Casino ist derzeit deaktiviert.", "casino_disabled");
  }

  const parsed = parseInput(playSchema, input, "Ungueltige Roulette-Anfrage.");

  const existing = await loadRoundByIdempotency(parsed.idempotencyKey, parsed.userId);
  if (existing) {
    return existing;
  }

  const { bets, totalStake } = validateAndSumBets(parsed.bets);
  const betsForStore: PlacedBet[] = bets.map((b) => ({
    type: b.type,
    numbers: b.numbers,
    amount: b.amount,
  }));
  const betsJson = JSON.stringify(betsForStore);

  let lastError: unknown;
  for (let attempt = 0; attempt < PLAY_MAX_RETRIES; attempt += 1) {
    try {
      const settled = await prisma.$transaction(
        async (tx) => {
          // Erneuter Idempotency-Check innerhalb der TX
          const already = await tx.rouletteRound.findUnique({
            where: { idempotencyKey: parsed.idempotencyKey },
          });
          if (already) {
            const wallet = await tx.wallet.findUnique({
              where: { userId: parsed.userId },
              select: { coins: true, gems: true },
            });
            return {
              view: {
                ...mapRoundRow(already),
                wallet: { coins: wallet?.coins ?? 0, gems: wallet?.gems ?? 0 },
                idempotentReplay: true,
              } satisfies RouletteRoundView,
              audit: false,
            };
          }

          const user = await tx.user.findUnique({
            where: { id: parsed.userId },
            select: { id: true, status: true },
          });
          if (!user || !canAccessCasino(user)) {
            throw new HttpError(403, "Kein Casino-Zugang.", "casino_forbidden");
          }
          if (user.status !== UserStatus.active) {
            throw new HttpError(403, "Konto ist nicht aktiv.", "user_inactive");
          }

          const now = new Date();
          const state = await tx.roulettePlayerState.upsert({
            where: { userId: parsed.userId },
            create: { userId: parsed.userId },
            update: {},
          });

          if (state.lockedUntil && state.lockedUntil > now) {
            throw new HttpError(409, "Eine Runde wird gerade abgerechnet. Bitte kurz warten.", "round_locked");
          }

          if (
            state.lastRoundAt &&
            env.ROULETTE_MIN_ROUND_INTERVAL_MS > 0 &&
            now.getTime() - state.lastRoundAt.getTime() < env.ROULETTE_MIN_ROUND_INTERVAL_MS
          ) {
            throw new HttpError(
              429,
              "Bitte warte einen Moment, bevor du die naechste Runde startest.",
              "round_interval",
            );
          }

          const lockUntil = new Date(now.getTime() + env.ROULETTE_LOCK_TTL_MS);
          await tx.roulettePlayerState.update({
            where: { userId: parsed.userId },
            data: { lockedUntil: lockUntil },
          });

          // Einsatz abbuchen – kein "payout"-Key in applyTransaction
          const debit = await applyTransactionInTx(tx, {
            userId: parsed.userId,
            assetType: "coins",
            delta: -totalStake,
            reason: "Roulette-Einsatz",
            source: "roulette",
            idempotencyKey: `roulette:stake:${parsed.idempotencyKey}`,
          });

          const result = rollResult();
          const payout = calculatePayout(bets, result);

          let wallet = debit.wallet;
          if (payout.totalPayout > 0) {
            const credit = await applyTransactionInTx(tx, {
              userId: parsed.userId,
              assetType: "coins",
              delta: payout.totalPayout,
              reason: "Roulette-Gewinn",
              source: "roulette",
              idempotencyKey: `roulette:win:${parsed.idempotencyKey}`,
            });
            wallet = credit.wallet;
          }

          const round = await tx.rouletteRound.create({
            data: {
              userId: parsed.userId,
              idempotencyKey: parsed.idempotencyKey,
              betsJson,
              result,
              totalStake: payout.totalStake,
              totalPayout: payout.totalPayout,
            },
          });

          await tx.roulettePlayerState.update({
            where: { userId: parsed.userId },
            data: { lockedUntil: null, lastRoundAt: now },
          });

          return {
            view: {
              roundId: round.id,
              result,
              totalStake: payout.totalStake,
              totalPayout: payout.totalPayout,
              bets: betsForStore,
              wallet,
              createdAt: round.createdAt.toISOString(),
              idempotentReplay: false,
            } satisfies RouletteRoundView,
            audit: true,
          };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );

      if (settled.audit) {
        writeAuditLogInBackground({
          actorId: parsed.userId,
          action: AuditAction.roulette_round_settled,
          targetType: "roulette_round",
          targetId: settled.view.roundId,
          detail: `result=${settled.view.result};stake=${settled.view.totalStake};payout=${settled.view.totalPayout}`,
          ipHash: hashIp(parsed.ip),
        });
      }

      return settled.view;
    } catch (error) {
      lastError = error;

      if (error instanceof HttpError) {
        throw error;
      }

      // Unique auf Round-Idempotency → Replay
      if (isUniqueConflict(error)) {
        const replay = await loadRoundByIdempotency(parsed.idempotencyKey, parsed.userId);
        if (replay) return replay;
      }

      // Buchungsfehler (z. B. zu wenig Guthaben) als 400
      if (error instanceof Error && /Guthaben darf nicht negativ/i.test(error.message)) {
        throw new HttpError(400, "Nicht genug Coins fuer diesen Einsatz.", "insufficient_funds");
      }

      if (isSerializationConflict(error) && attempt < PLAY_MAX_RETRIES - 1) {
        continue;
      }
      throw error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Roulette-Runde nach Retries fehlgeschlagen.");
}

/** Letzte Runde des Spielers (Resume nach Reload). */
export async function getLastRouletteRound(userId: string): Promise<RouletteRoundView | null> {
  if (!isCasinoEnabled()) {
    throw new HttpError(403, "Casino ist derzeit deaktiviert.", "casino_disabled");
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, status: true },
  });
  if (!canAccessCasino(user)) {
    throw new HttpError(403, "Kein Casino-Zugang.", "casino_forbidden");
  }

  const row = await prisma.rouletteRound.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
  if (!row) return null;

  const wallet = await prisma.wallet.findUnique({
    where: { userId },
    select: { coins: true, gems: true },
  });

  return {
    ...mapRoundRow(row),
    wallet: { coins: wallet?.coins ?? 0, gems: wallet?.gems ?? 0 },
    idempotentReplay: false,
  };
}
