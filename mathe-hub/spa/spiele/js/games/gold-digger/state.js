import { BIOMES, BLOCKS_PER_ORE, UPGRADES, WORKERS, WORKER_SETTINGS } from "./config.js";
import {
  ORES,
  computeStat,
  getBlockCash,
  getBlockHp,
  getBossCrystals,
  getBossHp,
  getUpgradeCost,
  getWorkerCost,
  getWorkerDps,
} from "./logic.js";

function createSeed() {
  return Math.floor(Math.random() * 1000000000);
}

export const gameState = {
  cash: 1e245,
  crystals: 0,
  stars: 0,
  oreIndex: 0,
  blockNumber: 1,
  blockHp: getBlockHp(0, 1),
  blockSeed: createSeed(),
  unlockedBiomes: 1,
  gate: null,
  boss: null,
  upgradeLevels: {},
  workers: {},
};

export function getUpgradeLevel(id) {
  return gameState.upgradeLevels[id] ?? 0;
}

function collectModifiers(stat, levelOf) {
  const modifiers = [];
  for (const upgrade of UPGRADES) {
    if (upgrade.stat !== stat) continue;
    modifiers.push({ kind: upgrade.kind, amount: levelOf(upgrade.id) * upgrade.perLevel });
  }
  return modifiers;
}

export function getStat(stat) {
  return computeStat(stat, collectModifiers(stat, getUpgradeLevel));
}

export function getStatAfterBuy(upgrade) {
  const levelOf = (id) => getUpgradeLevel(id) + (id === upgrade.id ? 1 : 0);
  return computeStat(upgrade.stat, collectModifiers(upgrade.stat, levelOf));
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

export function getWorkerCount(id) {
  return gameState.workers[id] ?? 0;
}

export function getWorkerCurrentCost(worker) {
  return getWorkerCost(worker, getWorkerCount(worker.id));
}

export function getWorkerOutput(worker, count = getWorkerCount(worker.id)) {
  return getWorkerDps(worker, count) * getStat("workerPower");
}

export function getWorkerOutputAfterBuy(worker) {
  return getWorkerOutput(worker, getWorkerCount(worker.id) + 1);
}

export function getTotalDps() {
  return WORKERS.reduce((sum, worker) => sum + getWorkerOutput(worker), 0);
}

export function buyWorker(id) {
  const worker = WORKERS.find((entry) => entry.id === id);
  if (!worker) return false;
  const cost = getWorkerCurrentCost(worker);
  if (gameState[WORKER_SETTINGS.currency] < cost) return false;
  gameState[WORKER_SETTINGS.currency] -= cost;
  gameState.workers[id] = getWorkerCount(id) + 1;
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
  const base = getBossCrystals(gameState.oreIndex);
  const crystals = Math.max(1, Math.floor(base * getStat("crystalGain")));
  gameState.crystals += crystals;
  gameState.boss = null;
  const nextOre = gameState.oreIndex + 1;
  if (nextOre >= ORES.length) {
    gameState.gate = "end";
  } else if (ORES[nextOre].biomeIndex >= gameState.unlockedBiomes) {
    gameState.gate = "biome";
  } else {
    enterOre(nextOre);
  }
  return crystals;
}

function dealDamage(damage) {
  if (gameState.boss) {
    gameState.boss.hp -= damage;
    if (gameState.boss.hp <= 0) return { type: "boss-won", crystals: winBoss() };
    return { type: "hit" };
  }
  gameState.blockHp -= damage;
  if (gameState.blockHp > 0) return { type: "hit" };
  const base = getBlockCash(gameState.oreIndex, gameState.blockNumber);
  const cash = Math.max(1, Math.floor(base * getStat("cashGain")));
  gameState.cash += cash;
  if (gameState.blockNumber < BLOCKS_PER_ORE) gameState.blockNumber += 1;
  gameState.blockHp = getBlockHp(gameState.oreIndex, gameState.blockNumber);
  gameState.blockSeed = createSeed();
  return { type: "block-broken", cash };
}

export function hit() {
  const crit = Math.random() < getStat("critChance");
  const damage = getStat("clickDamage") * (crit ? getStat("critMultiplier") : 1);
  return { ...dealDamage(damage), damage, crit };
}

export function tickWorkers(seconds) {
  if (seconds <= 0) return null;
  const dps = getTotalDps();
  if (dps <= 0) return null;
  return dealDamage(dps * seconds);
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