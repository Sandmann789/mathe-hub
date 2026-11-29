import { AuditAction, EconomyAssetType, EconomySource, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { hashIp } from "../security/crypto.js";
import { writeAuditLog } from "./auditService.js";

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
  const existing = await tx.wallet.findUnique({ where: { userId } });
  if (existing) {
    return existing;
  }

  return tx.wallet.create({
    data: { userId },
  });
}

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

export async function adjustWallet(input: z.input<typeof adjustSchema>) {
  assertNoRealMoneyPath(input as Record<string, unknown>);
  const parsed = adjustSchema.parse(input);

  const existingTransaction = await prisma.economyTransaction.findUnique({
    where: { idempotencyKey: parsed.idempotencyKey },
  });

  if (existingTransaction) {
    return existingTransaction;
  }

  const result = await prisma.$transaction(async (tx) => {
    const wallet = await ensureWallet(tx, parsed.userId);
    const currentValue = parsed.assetType === EconomyAssetType.coins ? wallet.coins : wallet.gems;

    const nextValue =
      parsed.mode === "add"
        ? currentValue + parsed.amount
        : parsed.mode === "remove"
          ? currentValue - parsed.amount
          : parsed.amount;

    if (nextValue < 0) {
      throw new Error("Guthaben darf nicht negativ werden.");
    }

    const updatedWallet = await tx.wallet.update({
      where: { userId: parsed.userId },
      data:
        parsed.assetType === EconomyAssetType.coins
          ? { coins: nextValue }
          : { gems: nextValue },
    });

    const delta =
      parsed.mode === "set"
        ? nextValue - currentValue
        : parsed.mode === "remove"
          ? -parsed.amount
          : parsed.amount;

    return tx.economyTransaction.create({
      data: {
        userId: parsed.userId,
        adminId: parsed.adminId,
        assetType: parsed.assetType,
        delta,
        balanceAfter: parsed.assetType === EconomyAssetType.coins ? updatedWallet.coins : updatedWallet.gems,
        reason: parsed.reason,
        source: EconomySource.admin,
        idempotencyKey: parsed.idempotencyKey,
      },
    });
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
  });

  await writeAuditLog({
    actorId: parsed.adminId,
    action: AuditAction.economy_adjusted,
    targetType: "user",
    targetId: parsed.userId,
    detail: `${parsed.assetType}:${parsed.mode}:${parsed.amount}:${parsed.reason}`,
    ipHash: hashIp(parsed.ip),
  });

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
    results.push(await adjustWallet({
      userId,
      adminId: parsed.adminId,
      assetType: parsed.assetType,
      mode: parsed.mode,
      amount: parsed.amount,
      reason: parsed.reason,
      idempotencyKey: `${parsed.idempotencyKey}:${userId}`,
      ip: parsed.ip,
    }));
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

  return item;
}
