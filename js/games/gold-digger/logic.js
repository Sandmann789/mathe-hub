import { BIOMES, BLOCKS_PER_ORE, BOSS, CASH, CRACKS, HP, STAT_BASE, WORKER_SETTINGS } from "./config.js";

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

export function getBossCrystals(oreIndex) {
  return Math.floor(BOSS.crystalsBase + oreIndex * BOSS.crystalsPerOre);
}

export function getCrackStage(hp, maxHp) {
  return Math.min(CRACKS.stages, Math.floor((1 - hp / maxHp) * CRACKS.stages));
}

export function getUpgradeCost(upgrade, level) {
  return Math.ceil(upgrade.baseCost * upgrade.costGrowth ** level);
}

export function getWorkerCost(worker, count) {
  return Math.ceil(worker.baseCost * worker.costGrowth ** count);
}

export function getWorkerMilestoneBonus(count) {
  const reached = WORKER_SETTINGS.milestones.filter((milestone) => count >= milestone).length;
  return WORKER_SETTINGS.milestoneMultiplier ** reached;
}

export function getNextWorkerMilestone(count) {
  return WORKER_SETTINGS.milestones.find((milestone) => milestone > count) ?? null;
}

export function getWorkerDps(worker, count) {
  return worker.baseDps * count * getWorkerMilestoneBonus(count);
}

export function computeStat(stat, modifiers) {
  let flat = 0;
  let increase = 0;
  let more = 1;
  for (const modifier of modifiers) {
    if (modifier.kind === "add") flat += modifier.amount;
    else if (modifier.kind === "increase") increase += modifier.amount;
    else more *= 1 + modifier.amount;
  }
  return (STAT_BASE[stat] + flat) * (1 + increase) * more;
}