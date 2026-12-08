import { asset } from "../../core/assets.js";

export { BIOMES } from "./biomes.js";

const ICON_ROOT = "assets/games/gold-digger";

export function iconPath(folder, id) {
  return asset(`${ICON_ROOT}/${folder}/${id}.png`);
}

export const DESIGN = { width: 200, height: 100 };

export const BLOCKS_PER_ORE = 10;
export const GRID_SIZE = 32;
export const ORE_ICON_GRID = 8;

export const CLICK = { damage: 1 };

export const HP = { base: 10, oreGrowth: 1.6, blockGrowth: 1.12 };

export const CASH = { perHp: 0.5 };

export const BOSS = {
  hpMultiplier: 2,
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
};

export const UPGRADES = [
  {
    id: "click-power",
    tab: "upgrades",
    name: "Klickkraft",
    label: "Schaden pro Klick",
    stat: "clickDamage",
    kind: "add",
    perLevel: 1e69,
    format: "number",
    currency: "cash",
    baseCost: 10,
    costGrowth: 1.35,
  },
  {
    id: "heavy-hand",
    tab: "upgrades",
    name: "Schwere Hand",
    label: "Schaden pro Klick",
    stat: "clickDamage",
    kind: "increase",
    perLevel: 0.1,
    format: "number",
    currency: "cash",
    baseCost: 60,
    costGrowth: 1.6,
  },
  {
    id: "gold-nose",
    tab: "upgrades",
    name: "Goldnase",
    label: "Münz-Ertrag",
    stat: "cashGain",
    kind: "increase",
    perLevel: 0.1,
    format: "multiplier",
    currency: "cash",
    baseCost: 25,
    costGrowth: 1.5,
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
  },
  {
    id: "smash",
    tab: "upgrades",
    name: "Wuchtschlag",
    label: "Krit-Schaden",
    stat: "critMultiplier",
    kind: "add",
    perLevel: 0.25,
    format: "multiplier",
    currency: "cash",
    baseCost: 120,
    costGrowth: 1.6,
  },
  {
    id: "endurance",
    tab: "boss-upgrades",
    name: "Ausdauer",
    label: "Boss-Zeit",
    stat: "bossTime",
    kind: "add",
    perLevel: 3,
    format: "seconds",
    currency: "crystals",
    baseCost: 2,
    costGrowth: 1.6,
    maxLevel: 10,
  },
  {
    id: "crystal-eye",
    tab: "boss-upgrades",
    name: "Kristallauge",
    label: "Kristall-Ertrag",
    stat: "crystalGain",
    kind: "increase",
    perLevel: 0.15,
    format: "multiplier",
    currency: "crystals",
    baseCost: 3,
    costGrowth: 1.8,
  },
  {
    id: "boss-breaker",
    tab: "boss-upgrades",
    name: "Bossbrecher",
    label: "Schaden pro Klick",
    stat: "clickDamage",
    kind: "more",
    perLevel: 0.2,
    format: "number",
    currency: "crystals",
    baseCost: 4,
    costGrowth: 2,
  },
];

export const WORKERS = [
  { id: "apprentice", name: "Lehrling", baseCost: 15, costGrowth: 1.15, baseDps: 1 },
  { id: "miner", name: "Schürfer", baseCost: 150, costGrowth: 1.15, baseDps: 8 },
  { id: "blaster", name: "Sprengmeister", baseCost: 2000, costGrowth: 1.15, baseDps: 60 },
  { id: "driller", name: "Bohrmeister", baseCost: 30000, costGrowth: 1.15, baseDps: 450 },
  { id: "dwarf-squad", name: "Zwergentrupp", baseCost: 5e5, costGrowth: 1.15, baseDps: 3500 },
  { id: "steam-digger", name: "Dampfbagger", baseCost: 1e7, costGrowth: 1.15, baseDps: 28000 },
  { id: "stone-golem", name: "Steingolem", baseCost: 3e8, costGrowth: 1.15, baseDps: 220000 },
  { id: "titan", name: "Urriese", baseCost: 1e10, costGrowth: 1.15, baseDps: 2e6 },
];

export const WORKER_SETTINGS = {
  currency: "cash",
  milestones: [25, 50, 100, 150, 200, 250, 300, 400, 500, 600, 700, 800, 900, 1000],
  milestoneMultiplier: 2,
  countLabel: "Anzahl",
  effectLabel: "Schaden pro Sekunde",
  labelText: "Anzahl +1",
};

export const WORKER_LOOP = { maxStep: 0.5, renderInterval: 0.1, effectInterval: 0.4 };

export const PANEL_TABS = [
  { id: "upgrades", label: "Ausbau", placeholder: "" },
  { id: "workers", label: "Helfer", placeholder: "" },
  { id: "boss-upgrades", label: "Boss", placeholder: "" },
  { id: "artifacts", label: "Artefakte", placeholder: "Hier kommen die Artefakte." },
];

export const STRIPES = {
  image: asset("assets/ui/progress-stripes.png"),
  height: 200,
  speed: 48,
  opacity: 0.2,
};

export const BAR_TRAIL = { max: 0.05, duration: 320, delay: 60 };

export const CRACKS = {
  stages: 8,
  mainCount: 7,
  minLength: 5,
  maxLength: 9,
  branchChance: 0.5,
  branchMin: 2,
  branchMax: 4,
  drift: 0.1,
  wobble: 0.2,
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