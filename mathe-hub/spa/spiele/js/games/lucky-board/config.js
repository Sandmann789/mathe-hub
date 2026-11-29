export const BOARD_COLUMNS = 6;
export const BOARD_ROWS = 5;
export const CELL_RATIO = 1.4;

export const ANIMATION = {
  loops: 2,
  duration: 4000,
  easing: 3,
};

export const REWARD_IMAGES = {
  stack: "assets/games/lucky-board/coin-stack.png",
  pile: "assets/games/lucky-board/coin-pile.png",
  sack: "assets/games/lucky-board/coin-sack.png",
  crate: "assets/games/lucky-board/coin-crate.png",
  chest: "assets/games/lucky-board/coin-chest.png",
};

export const SPARKLES = {
  image: "assets/ui/sparkle.png",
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
    weights: { common: 30, rare: 35, epic: 22, legendary: 10, jackpot: 3 },
  },
];

const coins = (amount, image) => ({ type: "coins", amount, image });
const title = (id) => ({ type: "cosmetic", category: "title", id });
const field = (rarity, reward) => ({ rarity, reward });

const COMMON = coins(50, "stack");
const RARE = coins(250, "pile");
const EPIC = coins(1000, "sack");
const LEGENDARY = coins(10000, "crate");
const JACKPOT_COINS = coins(100000, "chest");
const JACKPOT_TITLE = title("jackpot");

export const FIELDS = [
  field("jackpot", JACKPOT_COINS),
  field("rare", RARE),
  field("common", COMMON),
  field("epic", EPIC),
  field("rare", RARE),
  field("legendary", LEGENDARY),
  field("epic", EPIC),
  field("common", COMMON),
  field("rare", RARE),
  field("jackpot", JACKPOT_TITLE),
  field("common", COMMON),
  field("rare", RARE),
  field("epic", EPIC),
  field("common", COMMON),
  field("legendary", LEGENDARY),
  field("common", COMMON),
  field("rare", RARE),
  field("common", COMMON),
];