export { BIOMES } from "./biomes.js";

export const BLOCKS_PER_ORE = 10;
export const GRID_SIZE = 20;
export const ORE_ICON_GRID = 8;

export const CLICK = { damage: 1 };

export const HP = { base: 10, oreGrowth: 1.6, blockGrowth: 1.12 };

export const CASH = { perHp: 0.5 };

export const BOSS = {
  hpMultiplier: 2,
  timeLimit: 30,
  urgentTime: 5,
  shardsBase: 1,
  shardsPerOre: 0.5,
};

export const STAT_BASE = {
  clickDamage: CLICK.damage,
  cashBonus: 0,
  bossTime: BOSS.timeLimit,
};

export const UPGRADES = [
  {
    id: "click-power",
    tab: "upgrades",
    name: "Klickkraft",
    label: "Schaden pro Klick",
    stat: "clickDamage",
    perLevel: 1,
    format: "number",
    currency: "cash",
    baseCost: 10,
    costGrowth: 1.35,
  },
  {
    id: "cash-bonus",
    tab: "upgrades",
    name: "Goldnase",
    label: "Cash-Bonus",
    stat: "cashBonus",
    perLevel: 0.1,
    format: "percent",
    currency: "cash",
    baseCost: 25,
    costGrowth: 1.5,
  },
  {
    id: "boss-time",
    tab: "boss-upgrades",
    name: "Ausdauer",
    label: "Boss-Zeit",
    stat: "bossTime",
    perLevel: 3,
    format: "seconds",
    currency: "shards",
    baseCost: 2,
    costGrowth: 1.6,
    maxLevel: 10,
  },
];

export const ICONS = {
  cash: "assets/games/gold-digger/icons/cash.png",
  shards: "assets/games/gold-digger/icons/shards.png",
  cores: "assets/games/gold-digger/icons/cores.png",
  boss: "assets/games/gold-digger/icons/boss.png",
};

export const HUD_PLATES = [
  { id: "cash", label: "Cash", icon: "cash", accent: "#ffc233" },
  { id: "shards", label: "Splitter", icon: "shards", accent: "#4fd2f0" },
  { id: "cores", label: "Kerne", icon: "cores", accent: "#c86bff" },
];

export const PANEL_TABS = [
  { id: "upgrades", label: "Upgrades", placeholder: "" },
  { id: "workers", label: "Worker", placeholder: "Hier kommen die Worker." },
  { id: "boss-upgrades", label: "Boss", placeholder: "" },
  { id: "artifacts", label: "Artefakte", placeholder: "Hier kommen die Artefakte." },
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
  mainCount: 2,
  minLength: 9,
  maxLength: 12,
  branchesPerMain: 3,
  branchMin: 3,
  branchMax: 6,
  drift: 0.12,
  wobble: 0.25,
};

export const FLECKS = { normal: 14, boss: 22, tint: 0.14 };

export const HIT = {
  squish: 0.92,
  tilt: 1.8,
  flashOpacity: 0.28,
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
  colors: ["#ffd23f", "#f0982a", "#fff3c4", "#ffffff"],
  sweepDuration: 500,
  labelText: "Level up!",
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

export const BACKDROP = { dimTop: 0.2, dimBottom: 0.5 };