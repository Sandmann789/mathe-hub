export { BIOMES } from "./biomes.js";
export { ARTIFACTS, ARTIFACT_BY_ID, ARTIFACT_RARITIES, ARTIFACT_SETTINGS, RARITY_BY_ID } from "./artifacts.js";

const ICON_ROOT = "assets/games/gold-digger";

export function iconPath(folder, id) {
  return `${ICON_ROOT}/${folder}/${id}.png`;
}

export const DESIGN = { width: 200, height: 100 };

export const BLOCKS_PER_ORE = 10;
export const GRID_SIZE = 32;
export const ORE_ICON_GRID = 8;

export const CLICK = { damage: 1, maxPerSecond: 12 };

export const HP = { base: 25, oreGrowth: 1.5, blockGrowth: 1.15, worldGrowth: 6 };

export const CASH = { perHp: 0.2 };

export const BIOME_COST = { factor: 80, steps: [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5] };

export const LOCK_TEXT = "Im Prestige-Baum freischalten";

export const UPGRADE_ROWS = { showName: true };

export const PRESTIGE = {
  minDepth: 0,
  minBiome: 0,
  starsBase: 3,
  starsGrowth: 1.25,
  title: "Prestige",
  subtitle: "Beginne neu und werde mit Sternen stärker.",
  gainLabel: "Sterne beim Prestige",
  resetTitle: "Wird zurückgesetzt",
  resets: ["Münzen", "Kristalle", "Upgrades", "Arbeiter", "Welten", "Tiefe"],
  keepTitle: "Bleibt erhalten",
  keeps: ["Sterne", "Artefakte", "Prestige-Upgrades"],
  openLabel: "Prestige",
  confirmQuestion: "Wirklich Prestige machen? Dein Fortschritt wird zurückgesetzt.",
  confirmYes: "Ja, Prestige",
  confirmNo: "Abbrechen",
  doLabel: "Prestige",
  closeLabel: "Zurück",
  treeLabel: "Baum ansehen",
};

export const UNLOCKS = { crits: false, artifacts: false };

export const BOSS = {
  hpMultiplier: 4,
  timeLimit: 30,
  urgentTime: 5,
  crystalsBase: 1,
  crystalsPerOre: 0.5,
};

export const STAT_BASE = {
  clickDamage: CLICK.damage,
  critChance: 0,
  critMultiplier: 2,
  cashGain: 1,
  crystalGain: 1,
  bossTime: BOSS.timeLimit,
  workerPower: 1,
  starGain: 1,
  startCash: 0,
  autoClick: 0,
};

export const CURRENCIES = {
  cash: { name: "Münzen", one: "Münze", accent: "#ffc233" },
  crystals: { name: "Kristalle", one: "Kristall", accent: "#ff5a5f" },
  stars: { name: "Sterne", one: "Stern", accent: "#c86bff" },
};

export const HUD_PLATES = ["cash", "crystals", "stars"];

export const ICONS = {
  cash: iconPath("icons", "cash"),
  crystals: iconPath("icons", "crystals"),
  stars: iconPath("icons", "stars"),
  boss: iconPath("icons", "boss"),
  lock: "assets/ui/lock.png",
};

export const UPGRADES = [
  {
    id: "click-power",
    tab: "upgrades",
    name: "Klickkraft",
    label: "Schaden pro Klick",
    stat: "clickDamage",
    kind: "add",
    perLevel: 1,
    format: "number",
    currency: "cash",
    baseCost: 10,
    costGrowth: 1.25,
  },
  {
    id: "heavy-hand",
    tab: "upgrades",
    name: "Schwere Hand",
    label: "Schaden pro Klick",
    stat: "clickDamage",
    kind: "increase",
    perLevel: 0.25,
    format: "percent",
    currency: "cash",
    baseCost: 60,
    costGrowth: 1.3,
  },
  {
    id: "gold-nose",
    tab: "upgrades",
    name: "Goldnase",
    label: "Münzen pro Block",
    stat: "cashGain",
    kind: "increase",
    perLevel: 0.2,
    format: "percent",
    currency: "cash",
    baseCost: 25,
    costGrowth: 1.3,
  },
  {
    id: "sharp-eye",
    tab: "upgrades",
    name: "Scharfes Auge",
    label: "Krit-Chance",
    stat: "critChance",
    kind: "add",
    perLevel: 0.02,
    format: "percent",
    currency: "cash",
    baseCost: 80,
    costGrowth: 1.55,
    maxLevel: 25,
    lock: "crits",
  },
  {
    id: "smash",
    tab: "upgrades",
    name: "Wuchtschlag",
    label: "Krit-Schaden",
    stat: "critMultiplier",
    kind: "add",
    perLevel: 0.25,
    format: "percent",
    currency: "cash",
    baseCost: 120,
    costGrowth: 1.6,
    lock: "crits",
  },
];

export const BUFFS = [
  {
    id: "click-boost",
    name: "Kristallkraft",
    label: "Schaden pro Klick",
    stat: "clickDamage",
    kind: "more",
    coefficient: 0.4,
    exponent: 0.5,
    currency: "crystals",
  },
];

export const BUFF_DEPOSITS = [0.5, 1];

export const WORKERS = [
  { id: "miner", name: "Bergarbeiter", baseCost: 15, costGrowth: 1.15, baseDps: 1 , art: { size: 20, x: -4, y: 1 }},
  { id: "blaster", name: "Sprengmeister", baseCost: 150, costGrowth: 1.15, baseDps: 8 , art: { size: 20, x: -4, y: 1 }},
  { id: "driller", name: "Bohrspezialist", baseCost: 2000, costGrowth: 1.15, baseDps: 60 , art: { size: 20, x: -3, y: 1 }},
  { id: "dwarf-squad", name: "Zwergentrupp", baseCost: 30000, costGrowth: 1.15, baseDps: 450 },
  { id: "mole", name: "Grubenmaulwurf", baseCost: 5e5, costGrowth: 1.15, baseDps: 3500 },
  { id: "steam-drill", name: "Dampfbohrer", baseCost: 1e7, costGrowth: 1.15, baseDps: 28000 },
  { id: "rock-eater", name: "Felsenschlinger", baseCost: 3e8, costGrowth: 1.15, baseDps: 220000 },
  { id: "crystal-golem", name: "Kristallgolem", baseCost: 1e10, costGrowth: 1.15, baseDps: 2e6 },
  { id: "lava-dragon", name: "Lavadrache", baseCost: 5e11, costGrowth: 1.15, baseDps: 2e7 },
  { id: "titan", name: "Urriese", baseCost: 2e13, costGrowth: 1.15, baseDps: 2e8 },
];
export const WORKER_SETTINGS = {
  currency: "cash",
  milestones: [25, 50, 100, 150, 200, 250, 300, 400, 500, 600, 700, 800, 900, 1000],
  milestoneMultiplier: 2,
  effectLabel: "Schaden pro Sek.",
  hiddenName: "???",
  discoverFraction: 0.5,
  labelText: "Anzahl +1",
};

export const WORKER_LOOP = { maxStep: 0.5, renderInterval: 0.1, effectInterval: 0.4 };

export const PANEL_TABS = [
  { id: "upgrades", label: "Upgrades", placeholder: "" },
  { id: "workers", label: "Arbeiter", placeholder: "" },
  { id: "crystals", label: "Kristalle", placeholder: "" },
  { id: "artifacts", label: "Artefakte", placeholder: "", lock: "artifacts" },
];

export const STRIPES = {
  image: "assets/ui/progress-stripes.png",
  height: 200,
  speed: 48,
  opacity: 0.2,
};

export const BAR_TRAIL = { max: 0.05, duration: 320, delay: 60 };

export const CRACKS = {
  stages: 8,
  arms: 7,
  turnSpread: 1,
  runMin: 2,
  runMax: 5,
  branchChance: 0.35,
  branchMin: 3,
  branchMax: 8,
  thickChance: 0.12,
  chips: 26,
};

export const FLECKS = { count: 14, bossFactor: 1.6, tint: 0.14 };

export const HIT = {
  squish: 0.92,
  tilt: 1.8,
  flashOpacity: 0.28,
  critFlashOpacity: 0.55,
  flashDuration: 110,
  barShake: 0.7,
};

export const PARTICLES = {
  poolSize: 120,
  perHit: 10,
  perBreak: 40,
  size: 2.6,
  samples: 10,
  speedX: 24,
  speedUpMin: 20,
  speedUpMax: 48,
  gravity: 120,
  duration: 850,
};

export const UPGRADE_FX = {
  poolSize: 24,
  count: 16,
  colors: ["#ffd23f", "#78d957", "#fff3c4", "#ffffff"],
  sweepDuration: 500,
  goldDuration: 700,
  labelText: "Stufe +1",
  deniedDuration: 260,
  particles: {
    samples: 8,
    speedX: 26,
    speedUpMin: 14,
    speedUpMax: 34,
    gravity: 100,
    duration: 700,
    size: 1.2,
  },
};

export const DAMAGE_POPUP = { poolSize: 10, duration: 700, rise: 10 };

export const BANNER = { duration: 1800 };

export const BACKDROP = { dimTop: 0.2, dimBottom: 0.5, stretch: 0.6 };