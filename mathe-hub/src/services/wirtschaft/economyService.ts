import {
  AuditAction,
  EconomyAssetType,
  EconomySource,
  Prisma,
  UserStatus,
} from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";
import { hashIp } from "../../security/crypto.js";
import { writeAuditLog } from "../system/auditService.js";

/** Öffentliches Ergebnis einer Buchung – ohne interne DB-Felder. */
export type EconomyBookingResult = {
  idempotentReplay: boolean;
  assetType: "coins" | "gems" | "item";
  delta: number;
  balanceAfter: number;
  wallet: { coins: number; gems: number };
  itemId?: string;
  itemQuantityAfter?: number;
};

const applyTransactionSchema = z
  .object({
    userId: z.string().min(1),
    assetType: z.enum(["coins", "gems", "item"]),
    /** Vorzeichenbehaftete Ganzzahl; negativ = Abbuchung. Mutually exclusive with setTo. */
    delta: z.number().int().optional(),
    /** Absolutes Zielguthaben (nur coins/gems, z. B. Admin-Set). */
    setTo: z.number().int().min(0).max(1_000_000).optional(),
    reason: z.string().trim().min(3).max(240),
    source: z.enum(["admin", "system", "spiel", "shop", "roulette", "plinko"]),
    idempotencyKey: z.string().trim().min(8).max(120),
    adminId: z.string().min(1).optional(),
    itemId: z.string().min(1).optional(),
    /**
     * Nur Admin-Korrekturen: Buchung auch bei gesperrten Konten erlauben.
     * Spieler-Aktionen (spiel/shop) lassen das standardmaessig aus.
     */
    allowInactiveUser: z.boolean().default(false),
  })
  .superRefine((value, ctx) => {
    const hasDelta = value.delta !== undefined;
    const hasSetTo = value.setTo !== undefined;
    if (hasDelta === hasSetTo) {
      ctx.addIssue({
        code: "custom",
        message: "Genau eines von delta oder setTo angeben.",
      });
    }
    if (hasDelta && value.delta === 0) {
      ctx.addIssue({
        code: "custom",
        message: "delta darf nicht 0 sein.",
      });
    }
    if (hasSetTo && value.assetType === "item") {
      ctx.addIssue({
        code: "custom",
        message: "setTo ist nur fuer Coins/Gems erlaubt.",
      });
    }
  });

const adjustSchema = z.object({
  userId: z.string().min(1),
  adminId: z.string().min(1),
  assetType: z.enum(["coins", "gems"]),
  mode: z.enum(["add", "remove", "set"]),
  amount: z.number().int().min(0).max(1_000_000),
  reason: z.string().trim().min(3).max(240),
  idempotencyKey: z.string().trim().min(8).max(120),
  ip: z.string().min(1),
});

const bulkSchema = z.object({
  adminId: z.string().min(1),
  assetType: z.enum(["coins", "gems"]),
  mode: z.enum(["add", "remove", "set"]),
  amount: z.number().int().min(0).max(1_000_000),
  reason: z.string().trim().min(3).max(240),
  idempotencyKey: z.string().trim().min(8).max(120),
  targetUserIds: z.array(z.string().min(1)).min(1).max(200),
  ip: z.string().min(1),
});

const itemSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(2).max(240),
  rarity: z.string().trim().min(2).max(40),
  stackable: z.boolean().default(true),
  active: z.boolean().default(true),
  adminId: z.string().min(1),
  ip: z.string().min(1),
});

async function ensureWallet(tx: Prisma.TransactionClient, userId: string) {
  await tx.wallet.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
}

async function loadWalletBalances(tx: Prisma.TransactionClient, userId: string) {
  const wallet = await tx.wallet.findUniqueOrThrow({
    where: { userId },
    select: { coins: true, gems: true },
  });
  return { coins: wallet.coins, gems: wallet.gems };
}

function mapSource(source: z.infer<typeof applyTransactionSchema>["source"]): EconomySource {
  switch (source) {
    case "admin":
      return EconomySource.admin;
    case "system":
      return EconomySource.system;
    case "spiel":
      return EconomySource.spiel;
    case "shop":
      return EconomySource.shop;
    case "roulette":
      return EconomySource.roulette;
    case "plinko":
      return EconomySource.plinko;
    default: {
      const _exhaustive: never = source;
      return _exhaustive;
    }
  }
}

type ParsedApplyInput = z.infer<typeof applyTransactionSchema>;

/**
 * Buchungslogik innerhalb einer bereits offenen Transaktion (z. B. Roulette-Runde).
 * Öffnet kein eigenes prisma.$transaction.
 */
export async function applyTransactionInTx(
  tx: Prisma.TransactionClient,
  input: z.input<typeof applyTransactionSchema>,
): Promise<EconomyBookingResult> {
  assertNoRealMoneyPath(input as Record<string, unknown>);
  const parsed = applyTransactionSchema.parse(input);
  validateApplyPreconditions(parsed);
  return executeBookingInTx(tx, parsed);
}

function validateApplyPreconditions(parsed: ParsedApplyInput) {
  if (parsed.assetType === "item" && !parsed.itemId) {
    throw new Error("itemId ist fuer Item-Buchungen Pflicht.");
  }

  if (parsed.assetType !== "item" && parsed.itemId) {
    throw new Error("itemId ist nur bei Item-Buchungen erlaubt.");
  }

  if (parsed.source === "admin" && !parsed.adminId) {
    throw new Error("adminId ist fuer Admin-Buchungen Pflicht.");
  }
}

async function executeBookingInTx(
  tx: Prisma.TransactionClient,
  parsed: ParsedApplyInput,
): Promise<EconomyBookingResult> {
  const existing = await tx.economyTransaction.findUnique({
    where: { idempotencyKey: parsed.idempotencyKey },
  });
  if (existing) {
    return buildReplayResult(tx, existing, parsed.userId);
  }

  const user = await tx.user.findUnique({
    where: { id: parsed.userId },
    select: { id: true, status: true },
  });
  if (!user) {
    throw new Error("Spieler nicht gefunden.");
  }
  if (!parsed.allowInactiveUser && user.status !== UserStatus.active) {
    throw new Error("Gesperrte Spieler koennen nichts buchen.");
  }

  await ensureWallet(tx, parsed.userId);

  let balanceAfter = 0;
  let delta = 0;
  let itemQuantityAfter: number | undefined;

  if (parsed.setTo !== undefined) {
    // Absolutes Setzen (Admin): Ist-Stand und Ziel in derselben Transaktion.
    const field = parsed.assetType as "coins" | "gems";
    const before = await loadWalletBalances(tx, parsed.userId);
    const current = before[field];
    delta = parsed.setTo - current;
    await tx.wallet.update({
      where: { userId: parsed.userId },
      data: { [field]: parsed.setTo },
    });
    balanceAfter = parsed.setTo;
  } else if (parsed.assetType === "coins" || parsed.assetType === "gems") {
    delta = parsed.delta!;
    const field = parsed.assetType;
    const updated = await tx.wallet.updateMany({
      where: {
        userId: parsed.userId,
        ...(delta < 0 ? { [field]: { gte: -delta } } : {}),
      },
      data: { [field]: { increment: delta } },
    });
    if (updated.count !== 1) {
      throw new Error("Guthaben darf nicht negativ werden.");
    }
    const wallet = await loadWalletBalances(tx, parsed.userId);
    balanceAfter = wallet[field];
  } else {
    delta = parsed.delta!;
    const item = await tx.item.findUnique({
      where: { id: parsed.itemId! },
      select: { id: true, active: true },
    });
    if (!item || !item.active) {
      throw new Error("Item nicht gefunden oder inaktiv.");
    }

    await tx.inventory.upsert({
      where: {
        userId_itemId: { userId: parsed.userId, itemId: parsed.itemId! },
      },
      create: {
        userId: parsed.userId,
        itemId: parsed.itemId!,
        amount: 0,
      },
      update: {},
    });

    const updated = await tx.inventory.updateMany({
      where: {
        userId: parsed.userId,
        itemId: parsed.itemId!,
        ...(delta < 0 ? { amount: { gte: -delta } } : {}),
      },
      data: { amount: { increment: delta } },
    });
    if (updated.count !== 1) {
      throw new Error("Inventar-Menge darf nicht negativ werden.");
    }

    const inventory = await tx.inventory.findUniqueOrThrow({
      where: {
        userId_itemId: { userId: parsed.userId, itemId: parsed.itemId! },
      },
      select: { amount: true },
    });
    itemQuantityAfter = inventory.amount;
    balanceAfter = inventory.amount;
  }

  const wallet = await loadWalletBalances(tx, parsed.userId);

  // Auch delta === 0 (No-Op-Set) schreibt einen Ledger-Eintrag wegen Idempotency.
  await tx.economyTransaction.create({
    data: {
      userId: parsed.userId,
      adminId: parsed.adminId,
      itemId: parsed.itemId,
      assetType: mapAssetType(parsed.assetType),
      delta,
      balanceAfter,
      reason: parsed.reason,
      source: mapSource(parsed.source),
      idempotencyKey: parsed.idempotencyKey,
      itemQuantity: itemQuantityAfter,
    },
  });

  return {
    idempotentReplay: false,
    assetType: parsed.assetType,
    delta,
    balanceAfter,
    wallet,
    itemId: parsed.itemId,
    itemQuantityAfter,
  };
}

function mapAssetType(assetType: "coins" | "gems" | "item"): EconomyAssetType {
  switch (assetType) {
    case "coins":
      return EconomyAssetType.coins;
    case "gems":
      return EconomyAssetType.gems;
    case "item":
      return EconomyAssetType.item;
    default: {
      const _exhaustive: never = assetType;
      return _exhaustive;
    }
  }
}

function isUniqueConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

/** Schreibkonflikt unter Serializable – kurz erneut versuchen. */
function isSerializationConflict(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
    return true;
  }
  const message = error instanceof Error ? error.message : String(error);
  return /could not serialize|database is locked|SQLITE_BUSY|write conflict|deadlock/i.test(
    message,
  );
}

const APPLY_MAX_RETRIES = 8;

/**
 * Absicherung gegen Echtgeld: Kauf/Verkauf/Auszahlung sind im Code nicht vorgesehen.
 * Jeder Versuch über verdächtige Felder wird hart abgelehnt.
 */
export function assertNoRealMoneyPath(payload: Record<string, unknown>) {
  const forbiddenKeys = [
    "price",
    "priceEur",
    "amountEur",
    "euro",
    "eur",
    "usd",
    "payment",
    "stripe",
    "paypal",
    "checkout",
    "purchase",
    "buy",
    "sell",
    "payout",
    "withdraw",
    "iban",
    "realMoney",
  ];

  for (const key of forbiddenKeys) {
    if (key in payload && payload[key] != null && payload[key] !== false && payload[key] !== "") {
      throw new Error(
        "Echtgeld-Kauf/Verkauf ist deaktiviert. Coins/Gems/Items haben keinen Geldwert.",
      );
    }
  }
}

async function buildReplayResult(
  tx: Prisma.TransactionClient,
  row: {
    assetType: EconomyAssetType;
    delta: number;
    balanceAfter: number;
    itemId: string | null;
    itemQuantity: number | null;
  },
  userId: string,
): Promise<EconomyBookingResult> {
  const wallet = await loadWalletBalances(tx, userId);
  return {
    idempotentReplay: true,
    assetType: row.assetType,
    delta: row.delta,
    balanceAfter: row.balanceAfter,
    wallet,
    itemId: row.itemId ?? undefined,
    itemQuantityAfter: row.itemQuantity ?? undefined,
  };
}

/**
 * Einzige erlaubte Schreibstelle für Wallet-/Inventar-Salden.
 * Wallet-Update und Ledger-Eintrag erfolgen atomar; Idempotency-Key verhindert Doppelbuchungen.
 * Relative Änderungen nutzen atomare increment mit WHERE-Schutz (kein RMW-Race).
 */
/**
 * Einzige erlaubte Schreibstelle für Wallet-/Inventar-Salden (eigene Transaktion).
 * Für Nesting in einer äußeren TX: applyTransactionInTx verwenden.
 */
export async function applyTransaction(
  input: z.input<typeof applyTransactionSchema>,
): Promise<EconomyBookingResult> {
  assertNoRealMoneyPath(input as Record<string, unknown>);
  const parsed = applyTransactionSchema.parse(input);
  validateApplyPreconditions(parsed);

  let lastError: unknown;
  for (let attempt = 0; attempt < APPLY_MAX_RETRIES; attempt += 1) {
    try {
      return await prisma.$transaction(
        async (tx) => executeBookingInTx(tx, parsed),
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      lastError = error;

      // Paralleler Doppelklick mit gleichem Idempotency-Key: Unique-Konflikt → Replay lesen
      if (isUniqueConflict(error)) {
        const existing = await prisma.economyTransaction.findUnique({
          where: { idempotencyKey: parsed.idempotencyKey },
        });
        if (existing) {
          const wallet = await prisma.wallet.findUnique({
            where: { userId: parsed.userId },
            select: { coins: true, gems: true },
          });
          return {
            idempotentReplay: true,
            assetType: existing.assetType,
            delta: existing.delta,
            balanceAfter: existing.balanceAfter,
            wallet: { coins: wallet?.coins ?? 0, gems: wallet?.gems ?? 0 },
            itemId: existing.itemId ?? undefined,
            itemQuantityAfter: existing.itemQuantity ?? undefined,
          };
        }
      }

      if (isSerializationConflict(error) && attempt < APPLY_MAX_RETRIES - 1) {
        continue;
      }
      throw error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Buchung nach Retries fehlgeschlagen.");
}

/** Aktuelles Wallet (lazy anlegen). Für Anzeige-Endpunkte. */
export async function getOrCreateWallet(userId: string) {
  const existing = await prisma.wallet.findUnique({
    where: { userId },
    select: { coins: true, gems: true },
  });
  if (existing) {
    return existing;
  }
  const created = await prisma.wallet.create({
    data: { userId },
    select: { coins: true, gems: true },
  });
  return created;
}

/** Admin-Korrektur (add/remove/set) – immer über applyTransaction. */
export async function adjustWallet(input: z.input<typeof adjustSchema>) {
  assertNoRealMoneyPath(input as Record<string, unknown>);
  const parsed = adjustSchema.parse(input);

  const bookingInput =
    parsed.mode === "set"
      ? {
          userId: parsed.userId,
          assetType: parsed.assetType,
          setTo: parsed.amount,
          reason: parsed.reason,
          source: "admin" as const,
          idempotencyKey: parsed.idempotencyKey,
          adminId: parsed.adminId,
          allowInactiveUser: true,
        }
      : {
          userId: parsed.userId,
          assetType: parsed.assetType,
          delta: parsed.mode === "remove" ? -parsed.amount : parsed.amount,
          reason: parsed.reason,
          source: "admin" as const,
          idempotencyKey: parsed.idempotencyKey,
          adminId: parsed.adminId,
          allowInactiveUser: true,
        };

  // remove/add mit amount 0: ablehnen (sinnlos und würde delta 0 erzeugen)
  if (parsed.mode !== "set" && parsed.amount === 0) {
    throw new Error("Betrag muss groesser als 0 sein.");
  }

  const result = await applyTransaction(bookingInput);

  // Audit nur bei echter Erstbuchung (kein Idempotency-Replay)
  if (!result.idempotentReplay) {
    await writeAuditLog({
      actorId: parsed.adminId,
      action: AuditAction.economy_adjusted,
      targetType: "user",
      targetId: parsed.userId,
      detail: `${parsed.assetType}:${parsed.mode}:${parsed.amount}:${parsed.reason}`,
      ipHash: hashIp(parsed.ip),
    });
  }

  return result;
}

export async function getEconomyOverview() {
  const [transactions, totalCoins, totalGems, items] = await Promise.all([
    prisma.economyTransaction.findMany({
      include: {
        user: { select: { username: true } },
        admin: { select: { username: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.wallet.aggregate({ _sum: { coins: true } }),
    prisma.wallet.aggregate({ _sum: { gems: true } }),
    prisma.item.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return {
    totals: {
      coins: totalCoins._sum.coins ?? 0,
      gems: totalGems._sum.gems ?? 0,
    },
    transactions: transactions.map((row) => ({
      id: row.id,
      username: row.user.username,
      admin: row.admin?.username ?? "System",
      assetType: row.assetType,
      delta: row.delta,
      balanceAfter: row.balanceAfter,
      reason: row.reason,
      source: row.source,
      createdAt: row.createdAt.toISOString(),
    })),
    items: items.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      rarity: item.rarity,
      stackable: item.stackable,
      active: item.active,
    })),
  };
}

export async function adjustWalletBulk(input: z.input<typeof bulkSchema>) {
  assertNoRealMoneyPath(input as Record<string, unknown>);
  const parsed = bulkSchema.parse(input);
  const results = [];

  for (const userId of parsed.targetUserIds) {
    results.push(
      await adjustWallet({
        userId,
        adminId: parsed.adminId,
        assetType: parsed.assetType,
        mode: parsed.mode,
        amount: parsed.amount,
        reason: parsed.reason,
        idempotencyKey: `${parsed.idempotencyKey}:${userId}`,
        ip: parsed.ip,
      }),
    );
  }

  await writeAuditLog({
    actorId: parsed.adminId,
    action: AuditAction.economy_bulk_adjusted,
    targetType: "bulk_economy",
    detail: `${parsed.assetType}:${parsed.mode}:${parsed.amount}:${parsed.targetUserIds.length}`,
    ipHash: hashIp(parsed.ip),
  });

  return {
    affected: results.length,
  };
}

export async function createItem(input: z.input<typeof itemSchema>) {
  const parsed = itemSchema.parse(input);
  const item = await prisma.item.create({
    data: {
      name: parsed.name,
      description: parsed.description,
      rarity: parsed.rarity,
      stackable: parsed.stackable,
      active: parsed.active,
    },
  });

  await writeAuditLog({
    actorId: parsed.adminId,
    action: AuditAction.item_created,
    targetType: "item",
    targetId: item.id,
    detail: item.name,
    ipHash: hashIp(parsed.ip),
  });

  return {
    id: item.id,
    name: item.name,
    description: item.description,
    rarity: item.rarity,
    stackable: item.stackable,
    active: item.active,
  };
}

/** Summe aller Ledger-Deltas eines Assets = aktueller Wallet-Stand (Konsistenzhilfe). */
export async function sumLedgerDeltas(userId: string, assetType: "coins" | "gems") {
  const aggregate = await prisma.economyTransaction.aggregate({
    where: { userId, assetType },
    _sum: { delta: true },
  });
  return aggregate._sum.delta ?? 0;
}
