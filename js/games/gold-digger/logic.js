import { BIOMES, BLOCKS_PER_ORE, BOSS, CASH, CRACKS, HP } from "./config.js";

export const ORES = BIOMES.flatMap((biome, biomeIndex) =>
  biome.ores.map((ore) => ({ ...ore, biomeIndex })),
);

export const BIOME_OFFSETS = BIOMES.map((_, index) =>
  BIOMES.slice(0, index).reduce((sum, biome) => sum + biome.ores.length, 0),
);

export function getBlockHp(oreIndex, blockNumber) {
  return Math.max(1, Math.floor(HP.base * HP.oreGrowth ** oreIndex * HP.blockGrowth ** (blockNumber - 1)));
}

export function getBossHp(oreIndex) {
  return getBlockHp(oreIndex, BLOCKS_PER_ORE) * BOSS.hpMultiplier;
}

export function getBlockCash(oreIndex, blockNumber) {
  return Math.max(1, Math.floor(getBlockHp(oreIndex, blockNumber) * CASH.perHp));
}

export function getBossShards(oreIndex) {
  return Math.floor(BOSS.shardsBase + oreIndex * BOSS.shardsPerOre);
}

export function getCrackStage(hp, maxHp) {
  return Math.min(CRACKS.stages, Math.floor((1 - hp / maxHp) * CRACKS.stages));
}

export function getUpgradeCost(upgrade, level) {
  return Math.ceil(upgrade.baseCost * upgrade.costGrowth ** level);
}