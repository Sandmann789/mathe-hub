import { asset } from "../../core/assets.js";

export const BOARD_COLUMNS = 6;
export const BOARD_ROWS = 5;
export const CELL_RATIO = 1.4;

export const ANIMATION = {
  loops: 2,
  startDelay: 30,
  lastDelay: 500,
  ratio: 0.87,
  extraGrowth: 1.35,
  extraChances: [0.3, 0.4, 0.3],
  teaseDelay: 900,
  teaseChance: 0.35,
};

export const COSMETIC_HOLD = 1800;

export const REWARD_IMAGES = {
  "coin-stack": asset("assets/games/lucky-board/coin-stack.png"),
  "coin-pile": asset("assets/games/lucky-board/coin-pile.png"),
  "coin-sack": asset("assets/games/lucky-board/coin-sack.png"),
  "coin-crate": asset("assets/games/lucky-board/coin-crate.png"),
  "coin-chest": asset("assets/games/lucky-board/coin-chest.png"),
  "gem-stack": asset("assets/games/lucky-board/gem-stack.png"),
  "gem-pile": asset("assets/games/lucky-board/gem-pile.png"),
  "gem-sack": asset("assets/games/lucky-board/gem-sack.png"),
  // Fehlende Dateien bewusst auf vorhandene Gems mappen
  "gem-crate": asset("assets/games/lucky-board/gem-sack.png"),
  "gem-chest": asset("assets/games/lucky-board/gem-pile.png"),
};

export const SPARKLES = {
  image: asset("assets/ui/sparkle.png"),
  margin: 12,
  minScale: 0.5,
  maxScale: 1.1,
};

export const SPIN_MODES = [
  {
    id: "coins",
    name: "Normal",
    label: "Drehen",
    currency: "coins",
    price: 0,
    weights: { common: 60, rare: 25, epic: 10, legendary: 4, jackpot: 1 },
  },
  {
    id: "gems",
    name: "Premium",
    label: "Premium-Dreh",
    currency: "gems",
    price: 0,
    weights: { common: 0, rare: 0, epic: 0, legendary: 0, jackpot: 100 },
  },
];

const currency = (currencyId, amount, image) => ({ type: "currency", currency: currencyId, amount, image });
const coins = (amount, image) => currency("coins", amount, image);
const gems = (amount, image) => currency("gems", amount, image);
const title = (id) => ({ type: "cosmetic", category: "title", id });
const field = (rarity, reward) => ({ rarity, reward });

export const FIELDS = [
  field("jackpot", coins(1000000, "coin-chest")),
  field("rare", gems(2, "gem-stack")),
  field("common", coins(50, "coin-stack")),
  field("epic", coins(1000, "coin-sack")),
  field("rare", coins(250, "coin-pile")),
  field("legendary", coins(10000, "coin-crate")),
  field("epic", gems(5, "gem-pile")),
  field("common", coins(50, "coin-stack")),
  field("rare", coins(250, "coin-pile")),
  field("jackpot", title("jackpot")),
  field("common", coins(50, "coin-stack")),
  field("rare", gems(2, "gem-stack")),
  field("epic", coins(1000, "coin-sack")),
  field("common", coins(50, "coin-stack")),
  field("legendary", gems(10, "gem-sack")),
  field("common", coins(50, "coin-stack")),
  field("rare", coins(250, "coin-pile")),
  field("common", coins(50, "coin-stack")),
];
