import {
  ARTIFACTS,
  ARTIFACT_BY_ID,
  ARTIFACT_RARITIES,
  ARTIFACT_SETTINGS,
  BIOMES,
  BUFFS,
  BLOCKS_PER_ORE,
  CLICK,
  PRESTIGE,
  UNLOCKS,
  UPGRADES,
  WORKERS,
  WORKER_SETTINGS,
} from "./config.js";
import {
  ORES,
  computeStat,
  getArtifactCardsNeeded,
  getBiomeCost,
  getBlockCash,
  getBlockHp,
  getBossCrystals,
  getBuffBonus,
  getBossHp,
  getDepth,
  getPrestigeStars,
  getUpgradeCost,
  getWorkerCost,
  getWorkerDps,
} from "./logic.js";
import { TREE_BY_ID } from "./tree-config.js";

function createSeed() {
  return Math.floor(Math.random() * 1000000000);
}

export const gameState = {
  cash: 0,
  crystals: 0,
  stars: 0,
  oreIndex: 0,
  blockNumber: 1,
  blockHp: getBlockHp(0, 1),
  blockSeed: createSeed(),
  unlockedBiomes: 1,
  runDeepestOre: 0,
  runDeepestDepth: 1,
  prestigeCount: 0,
  gate: null,
  boss: null,
  unlocks: { ...UNLOCKS },
  upgradeLevels: {},
  workers: {},
  workersSeen: {},
  buffs: {},
  treeBought: {},
  treeBuyable: false,
  artifacts: {},
  equippedArtifacts: [],
};

export function isUnlocked(id) {
  return gameState.unlocks[id] === true;
}

export function isUpgradeLocked(upgrade) {
  if (upgrade.lock !== undefined && !isUnlocked(upgrade.lock)) return true;
  return upgrade.minDepth !== undefined && gameState.runDeepestDepth < upgrade.minDepth;
}

export function getUpgradeLevel(id) {
  return gameState.upgradeLevels[id] ?? 0;
}

function collectModifiers(stat, levelOf) {
  const modifiers = [];
  for (const upgrade of UPGRADES) {
    if (upgrade.stat !== stat) continue;
    modifiers.push({ kind: upgrade.kind, amount: levelOf(upgrade.id) * upgrade.perLevel });
  }
  for (const buff of BUFFS) {
    if (buff.stat !== stat) continue;
    modifiers.push({ kind: buff.kind, amount: getBuffBonus(buff, getBuffDeposit(buff.id)) });
  }
  for (const id of Object.keys(gameState.treeBought)) {
    for (const effect of TREE_BY_ID.get(id).effects) {
      if (effect.stat !== stat) continue;
      modifiers.push({ kind: effect.kind, amount: effect.amount });
    }
  }
  for (const id of gameState.equippedArtifacts) {
    const artifact = ARTIFACT_BY_ID.get(id);
    if (artifact.stat !== stat) continue;
    modifiers.push({ kind: artifact.kind, amount: gameState.artifacts[id].level * artifact.perLevel });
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
  if (!upgrade || isUpgradeLocked(upgrade) || isUpgradeMaxed(upgrade)) return false;
  const cost = getCurrentUpgradeCost(upgrade);
  if (gameState[upgrade.currency] < cost) return false;
  gameState[upgrade.currency] -= cost;
  gameState.upgradeLevels[id] = getUpgradeLevel(id) + 1;
  return true;
}

export function getBuffDeposit(id) {
  return gameState.buffs[id] ?? 0;
}

export function previewBuffDeposit(buff, fraction) {
  const amount = Math.floor(gameState[buff.currency] * fraction);
  const deposited = getBuffDeposit(buff.id);
  return { amount, gain: getBuffBonus(buff, deposited + amount) - getBuffBonus(buff, deposited) };
}

export function depositBuff(id, fraction) {
  const buff = BUFFS.find((entry) => entry.id === id);
  if (!buff) return false;
  const { amount } = previewBuffDeposit(buff, fraction);
  if (amount < 1) return false;
  gameState[buff.currency] -= amount;
  gameState.buffs[id] = getBuffDeposit(id) + amount;
  return true;
}

export function isTreeNodeBought(id) {
  return gameState.treeBought[id] === true;
}

export function isTreeNodeOpen(node) {
  return node.parents.length === 0 || node.parents.some(isTreeNodeBought);
}

export function canBuyTreeNode(node) {
  return (
    gameState.treeBuyable &&
    !isTreeNodeBought(node.id) &&
    isTreeNodeOpen(node) &&
    gameState.stars >= node.cost
  );
}

export function buyTreeNode(id) {
  const node = TREE_BY_ID.get(id);
  if (!node || !canBuyTreeNode(node)) return false;
  gameState.stars -= node.cost;
  gameState.treeBought[id] = true;
  for (const effect of node.effects) {
    if (effect.unlock) gameState.unlocks[effect.unlock] = true;
  }
  return true;
}

export function endTreeShopping() {
  if (!gameState.treeBuyable) return;
  gameState.treeBuyable = false;
  gameState.cash = Math.max(gameState.cash, Math.floor(getStat("startCash")));
}

export function getWorkerCount(id) {
  return gameState.workers[id] ?? 0;
}

export function getWorkerCurrentCost(worker) {
  return getWorkerCost(worker, getWorkerCount(worker.id));
}

export function revealWorker(worker) {
  if (getWorkerCount(worker.id) > 0) return "owned";
  const reachable = gameState[WORKER_SETTINGS.currency] >= getWorkerCurrentCost(worker) * WORKER_SETTINGS.discoverFraction;
  if (reachable) gameState.workersSeen[worker.id] = true;
  return gameState.workersSeen[worker.id] ? "seen" : "hidden";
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

export function getArtifactData(id) {
  return gameState.artifacts[id] ?? null;
}

export function getArtifactSlots() {
  return ARTIFACT_SETTINGS.slots;
}

export function getEquippedCount() {
  return gameState.equippedArtifacts.length;
}

export function isArtifactEquipped(id) {
  return gameState.equippedArtifacts.includes(id);
}

export function equipArtifact(id) {
  if (!gameState.artifacts[id] || isArtifactEquipped(id)) return false;
  if (gameState.equippedArtifacts.length >= getArtifactSlots()) return false;
  gameState.equippedArtifacts.push(id);
  return true;
}

export function unequipArtifact(id) {
  const index = gameState.equippedArtifacts.indexOf(id);
  if (index < 0) return false;
  gameState.equippedArtifacts.splice(index, 1);
  return true;
}

function pickArtifact() {
  const total = ARTIFACT_RARITIES.reduce((sum, rarity) => sum + rarity.weight, 0);
  let roll = Math.random() * total;
  let picked = ARTIFACT_RARITIES[ARTIFACT_RARITIES.length - 1];
  for (const rarity of ARTIFACT_RARITIES) {
    roll -= rarity.weight;
    if (roll < 0) {
      picked = rarity;
      break;
    }
  }
  const pool = ARTIFACTS.filter((artifact) => artifact.rarity === picked.id);
  return pool[Math.floor(Math.random() * pool.length)];
}

function grantArtifact(artifact) {
  const data = gameState.artifacts[artifact.id];
  if (!data) {
    gameState.artifacts[artifact.id] = { level: 1, cards: 0 };
    if (gameState.equippedArtifacts.length < getArtifactSlots()) gameState.equippedArtifacts.push(artifact.id);
    return { id: artifact.id, isNew: true, leveledUp: false, maxed: false, level: 1 };
  }
  if (data.level >= ARTIFACT_SETTINGS.maxLevel) {
    return { id: artifact.id, isNew: false, leveledUp: false, maxed: true, level: data.level };
  }
  data.cards += 1;
  const needed = getArtifactCardsNeeded(data.level);
  let leveledUp = false;
  if (data.cards >= needed) {
    data.cards -= needed;
    data.level += 1;
    leveledUp = true;
    if (data.level >= ARTIFACT_SETTINGS.maxLevel) data.cards = 0;
  }
  return { id: artifact.id, isNew: false, leveledUp, maxed: false, level: data.level };
}

function rollArtifactDrop() {
  if (!isUnlocked("artifacts")) return null;
  if (Math.random() >= ARTIFACT_SETTINGS.dropChance) return null;
  return grantArtifact(pickArtifact());
}

export function isBossAvailable() {
  return gameState.blockNumber >= BLOCKS_PER_ORE && gameState.gate === null && gameState.boss === null;
}

export function getNextBiomeCost() {
  if (gameState.unlockedBiomes >= BIOMES.length) return null;
  return getBiomeCost(gameState.unlockedBiomes);
}

function trackDepth() {
  gameState.runDeepestDepth = Math.max(gameState.runDeepestDepth, getDepth(gameState.oreIndex, gameState.blockNumber));
}

function enterOre(oreIndex) {
  gameState.oreIndex = oreIndex;
  gameState.runDeepestOre = Math.max(gameState.runDeepestOre, oreIndex);
  gameState.blockNumber = 1;
  gameState.blockHp = getBlockHp(oreIndex, 1);
  gameState.blockSeed = createSeed();
  trackDepth();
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
  trackDepth();
  gameState.blockHp = getBlockHp(gameState.oreIndex, gameState.blockNumber);
  gameState.blockSeed = createSeed();
  return { type: "block-broken", cash, drop: rollArtifactDrop() };
}

let lastHitTime = -Infinity;

export function hit() {
  const now = performance.now();
  if (now - lastHitTime < 1000 / CLICK.maxPerSecond) return { type: "limited", damage: 0, crit: false };
  lastHitTime = now;
  const crit = isUnlocked("crits") && Math.random() < getStat("critChance");
  const damage = getStat("clickDamage") * (crit ? getStat("critMultiplier") : 1);
  return { ...dealDamage(damage), damage, crit };
}

export function tickWorkers(seconds) {
  if (seconds <= 0) return null;
  const dps = getTotalDps() + getStat("autoClick") * getStat("clickDamage");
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

export function getPrestigeInfo() {
  const depth = gameState.runDeepestDepth;
  const stars = Math.floor(getPrestigeStars(gameState.runDeepestOre) * getStat("starGain"));
  return {
    available: stars > 0 && depth >= PRESTIGE.minDepth,
    depth,
    stars,
    totalStars: gameState.stars,
    count: gameState.prestigeCount,
  };
}

export function prestige() {
  const info = getPrestigeInfo();
  if (!info.available) return 0;
  gameState.stars += info.stars;
  gameState.prestigeCount += 1;
  gameState.crystals = 0;
  gameState.upgradeLevels = {};
  gameState.buffs = {};
  gameState.workers = {};
  gameState.workersSeen = {};
  gameState.unlockedBiomes = 1;
  gameState.runDeepestOre = 0;
  gameState.runDeepestDepth = 0;
  gameState.gate = null;
  gameState.boss = null;
  gameState.treeBuyable = true;
  gameState.cash = Math.floor(getStat("startCash"));
  enterOre(0);
  return info.stars;
}