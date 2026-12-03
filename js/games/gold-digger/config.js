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
};

export const CRACKS = {
  resolution: 40,
  stages: 8,
  walkCount: 5,
  minSteps: 12,
  maxSteps: 18,
  runMin: 2,
  runMax: 4,
  branchChance: 0.8,
  branchMin: 4,
  branchMax: 7,
};

export const FLECKS = { normal: 6, boss: 12 };

export const HIT = { squish: 0.92, tilt: 1.8, flashOpacity: 0.28, flashDuration: 110 };

export const PARTICLES = {
  poolSize: 90,
  perHit: 10,
  perBreak: 40,
  size: 2.6,
  spread: 20,
  rise: 14,
  fall: 24,
  duration: 650,
};

export const DAMAGE_POPUP = { poolSize: 10, duration: 700, rise: 10 };

export const BANNER = { duration: 1800 };

export const BACKDROP = { dimTop: 0.2, dimBottom: 0.5 };

const CRYSTAL_STONE = { base: "#5b5b80", dark: "#424263", light: "#75759b" };

export const BIOMES = [
  {
    id: "cave",
    name: "Höhle",
    unlockCost: 0,
    background: { top: "#4b3526", bottom: "#1a110b" },
    backdrop: "assets/games/gold-digger/backgrounds/cave.png",
    ores: [
      {
        id: "dirt",
        name: "Dreck",
        base: "#8a5a33",
        dark: "#6a4224",
        light: "#a8774a",
        fleck: "#c19a6b",
        grass: { base: "#4fae3a", dark: "#2f7d2a", light: "#7fd24f" },
      },
      { id: "stone", name: "Stein", base: "#7d8087", dark: "#5f6269", light: "#9a9da4", fleck: "#b9bcc2" },
      { id: "coal", name: "Kohle", base: "#6a6d74", dark: "#4d5057", light: "#84878e", fleck: "#16171b" },
      { id: "copper", name: "Kupfer", base: "#85807b", dark: "#68635e", light: "#a09b96", fleck: "#e0803a" },
      { id: "tin", name: "Zinn", base: "#80858c", dark: "#646970", light: "#9ca1a8", fleck: "#d3dde8" },
      { id: "iron", name: "Eisen", base: "#7b7f86", dark: "#5e6168", light: "#979ba2", fleck: "#d9b49c" },
      { id: "silver", name: "Silber", base: "#767b84", dark: "#595e67", light: "#92979f", fleck: "#f1f5fb" },
      { id: "gold", name: "Gold", base: "#7d7570", dark: "#5f5753", light: "#98908a", fleck: "#ffc233" },
      { id: "ruby", name: "Rubin", base: "#706a70", dark: "#534d53", light: "#8b858b", fleck: "#e0314b" },
      { id: "emerald", name: "Smaragd", base: "#6b7370", dark: "#4e5654", light: "#868e8b", fleck: "#2fcf7a" },
    ],
  },
  {
    id: "crystal-cave",
    name: "Kristallhöhle",
    unlockCost: 50000,
    background: { top: "#2c2a6b", bottom: "#120f33" },
    backdrop: "assets/games/gold-digger/backgrounds/crystal-cave.png",
    ores: [
      { id: "quartz", name: "Quarz", ...CRYSTAL_STONE, fleck: "#f4efe6" },
      { id: "amethyst", name: "Amethyst", ...CRYSTAL_STONE, fleck: "#b46bff" },
      { id: "topaz", name: "Topas", ...CRYSTAL_STONE, fleck: "#ffb23d" },
      { id: "sapphire", name: "Saphir", ...CRYSTAL_STONE, fleck: "#3a7bff" },
      { id: "aquamarine", name: "Aquamarin", ...CRYSTAL_STONE, fleck: "#4fe0d0" },
      { id: "opal", name: "Opal", ...CRYSTAL_STONE, fleck: "#ffa6d8" },
      { id: "tourmaline", name: "Turmalin", ...CRYSTAL_STONE, fleck: "#5be07a" },
      { id: "diamond", name: "Diamant", ...CRYSTAL_STONE, fleck: "#9be8ff" },
      { id: "moonstone", name: "Mondstein", ...CRYSTAL_STONE, fleck: "#dfe6ff" },
      { id: "star-crystal", name: "Sternkristall", ...CRYSTAL_STONE, fleck: "#fff27a" },
    ],
  },
];