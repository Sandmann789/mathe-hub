import { AuditAction } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";
import { hashIp } from "../../security/crypto.js";
import { listEnvironmentDuelGames } from "../../multiplayer/duelGames.js";
import { HttpError, parseInput } from "../../utils/httpError.js";
import { writeAuditLog } from "../system/auditService.js";

const MULTIPLAYER_KEY = "multiplayer_enabled";
const gameKey = (gameId: string) => `duel_game:${gameId}`;

export type MultiplayerConfig = {
  /** Globales Feature-Flag (Standard: aus) */
  enabled: boolean;
  /** Pro Spiel aktiviert? Nur Spiele, die in dieser Umgebung erlaubt sind */
  games: Array<{ id: string; name: string; enabled: boolean; testOnly: boolean }>;
};

/** Eine einzige Abfrage für Flag und alle Spiel-Schalter. */
export async function getMultiplayerConfig(): Promise<MultiplayerConfig> {
  const games = listEnvironmentDuelGames();
  const rows = await prisma.appSetting.findMany({
    where: { key: { in: [MULTIPLAYER_KEY, ...games.map((game) => gameKey(game.id))] } },
    select: { key: true, value: true },
  });
  const values = new Map(rows.map((row) => [row.key, row.value]));
  return {
    enabled: values.get(MULTIPLAYER_KEY) === "on",
    games: games.map((game) => ({
      id: game.id,
      name: game.name,
      testOnly: game.testOnly,
      enabled: values.get(gameKey(game.id)) === "on",
    })),
  };
}

/** Kurzlebiger Cache: das Flag ändert sich selten und blockiert sonst jedes /api/me. */
let multiplayerCache: { value: boolean; until: number } | null = null;
const MULTIPLAYER_CACHE_MS = 30_000;

/** Nur die Info "Multiplayer an/aus" für die Spieler-Oberfläche. */
export async function isMultiplayerEnabled(): Promise<boolean> {
  const now = Date.now();
  if (multiplayerCache && multiplayerCache.until > now) {
    return multiplayerCache.value;
  }
  const row = await prisma.appSetting.findUnique({
    where: { key: MULTIPLAYER_KEY },
    select: { value: true },
  });
  const value = row?.value === "on";
  multiplayerCache = { value, until: now + MULTIPLAYER_CACHE_MS };
  return value;
}

/** Nach Admin-Änderung den Cache dieser Instanz leeren. */
export function clearMultiplayerCache() {
  multiplayerCache = null;
}

const updateSchema = z
  .object({
    enabled: z.boolean().optional(),
    gameId: z.string().trim().min(1).max(60).optional(),
    gameEnabled: z.boolean().optional(),
    reason: z.string().trim().min(3).max(240),
  })
  .strict();

export async function updateMultiplayerConfig(raw: unknown, adminId: string, ip: string) {
  const input = parseInput(updateSchema, raw, "Bitte einen Grund (3–240 Zeichen) angeben.");
  const writes: Array<{ key: string; value: string; label: string }> = [];

  if (input.enabled !== undefined) {
    writes.push({ key: MULTIPLAYER_KEY, value: input.enabled ? "on" : "off", label: `multiplayer=${input.enabled ? "an" : "aus"}` });
  }
  if (input.gameId !== undefined) {
    if (input.gameEnabled === undefined) throw new HttpError(400, "gameEnabled fehlt.");
    const known = listEnvironmentDuelGames().some((game) => game.id === input.gameId);
    if (!known) throw new HttpError(404, "Spiel nicht gefunden.");
    writes.push({
      key: gameKey(input.gameId),
      value: input.gameEnabled ? "on" : "off",
      label: `${input.gameId}=${input.gameEnabled ? "an" : "aus"}`,
    });
  }
  if (!writes.length) throw new HttpError(400, "Keine Änderung angegeben.");

  for (const write of writes) {
    await prisma.appSetting.upsert({
      where: { key: write.key },
      create: { key: write.key, value: write.value, updatedById: adminId },
      update: { value: write.value, updatedById: adminId },
    });
    await writeAuditLog({
      actorId: adminId,
      action: AuditAction.multiplayer_setting_changed,
      targetType: "app_setting",
      targetId: write.key,
      detail: `${write.label} – ${input.reason}`,
      ipHash: hashIp(ip),
    });
  }
  clearMultiplayerCache();
  return getMultiplayerConfig();
}
