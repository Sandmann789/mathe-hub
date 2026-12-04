import { BIOMES, BLOCKS_PER_ORE, STAT_BASE, UPGRADES } from "./config.js";
import {
  ORES,
  getBlockCash,
  getBlockHp,
  getBossHp,
  getBossShards,
  getUpgradeCost,
} from "./logic.js";

function createSeed() {
  return Math.floor(Math.random() * 1000000000);
}

export const gameState = {
  cash: 100000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000,
  shards: 0,
  cores: 0,
  oreIndex: 0,
  blockNumber: 1,
  blockHp: getBlockHp(0, 1),
  blockSeed: createSeed(),
  unlockedBiomes: 1,
  gate: null,
  boss: null,
  upgradeLevels: {},
};

export function getUpgradeLevel(id) {
  return gameState.upgradeLevels[id] ?? 0;
}

export function getStat(stat) {
  return UPGRADES.filter((upgrade) => upgrade.stat === stat).reduce(
    (sum, upgrade) => sum + getUpgradeLevel(upgrade.id) * upgrade.perLevel,
    STAT_BASE[stat],
  );
}

export function isUpgradeMaxed(upgrade) {
  return upgrade.maxLevel !== undefined && getUpgradeLevel(upgrade.id) >= upgrade.maxLevel;
}

export function getCurrentUpgradeCost(upgrade) {
  return getUpgradeCost(upgrade, getUpgradeLevel(upgrade.id));
}

export function buyUpgrade(id) {
  const upgrade = UPGRADES.find((entry) => entry.id === id);
  if (!upgrade || isUpgradeMaxed(upgrade)) return false;
  const cost = getCurrentUpgradeCost(upgrade);
  if (gameState[upgrade.currency] < cost) return false;
  gameState[upgrade.currency] -= cost;
  gameState.upgradeLevels[id] = getUpgradeLevel(id) + 1;
  return true;
}

export function isBossAvailable() {
  return gameState.blockNumber >= BLOCKS_PER_ORE && gameState.gate === null && gameState.boss === null;
}

export function getNextBiomeCost() {
  return BIOMES[gameState.unlockedBiomes]?.unlockCost ?? null;
}

function enterOre(oreIndex) {
  gameState.oreIndex = oreIndex;
  gameState.blockNumber = 1;
  gameState.blockHp = getBlockHp(oreIndex, 1);
  gameState.blockSeed = createSeed();
}

function winBoss() {
  const shards = getBossShards(gameState.oreIndex);
  gameState.shards += shards;
  gameState.boss = null;
  const nextOre = gameState.oreIndex + 1;
  if (nextOre >= ORES.length) {
    gameState.gate = "end";
  } else if (ORES[nextOre].biomeIndex >= gameState.unlockedBiomes) {
    gameState.gate = "biome";
  } else {
    enterOre(nextOre);
  }
  return shards;
}

export function hit() {
  const damage = getStat("clickDamage");
  if (gameState.boss) {
    gameState.boss.hp -= damage;
    if (gameState.boss.hp <= 0) return { type: "boss-won", damage, shards: winBoss() };
    return { type: "hit", damage };
  }
  gameState.blockHp -= damage;
  if (gameState.blockHp > 0) return { type: "hit", damage };
  const base = getBlockCash(gameState.oreIndex, gameState.blockNumber);
  const cash = Math.max(1, Math.floor(base * (1 + getStat("cashBonus"))));
  gameState.cash += cash;
  if (gameState.blockNumber < BLOCKS_PER_ORE) gameState.blockNumber += 1;
  gameState.blockHp = getBlockHp(gameState.oreIndex, gameState.blockNumber);
  gameState.blockSeed = createSeed();
  return { type: "block-broken", damage, cash };
}

export function startBoss() {
  if (!isBossAvailable()) return false;
  const maxHp = getBossHp(gameState.oreIndex);
  const time = getStat("bossTime");
  gameState.boss = { hp: maxHp, maxHp, timeLeft: time, maxTime: time, seed: createSeed() };
  return true;
}

export function tickBoss(seconds) {
  if (!gameState.boss) return null;
  gameState.boss.timeLeft -= seconds;
  if (gameState.boss.timeLeft <= 0) {
    gameState.boss = null;
    return "failed";
  }
  return "running";
}

export function cancelBoss() {
  gameState.boss = null;
}

export function buyBiome() {
  if (gameState.gate !== "biome") return false;
  const cost = getNextBiomeCost();
  if (gameState.cash < cost) return false;
  gameState.cash -= cost;
  gameState.unlockedBiomes += 1;
  gameState.gate = null;
  enterOre(gameState.oreIndex + 1);
  return true;
}