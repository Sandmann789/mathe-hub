export const BOARD_COLUMNS = 6;
export const BOARD_ROWS = 5;
export const CELL_RATIO = 1.4;

export const ANIMATION = {
  loops: 2,
  minDelay: 35,
  maxDelay: 260,
};

export const REWARD_IMAGES = {
  stack: "assets/games/lucky-board/coin-stack.png",
  pile: "assets/games/lucky-board/coin-pile.png",
  sack: "assets/games/lucky-board/coin-sack.png",
  crate: null,
  chest: null,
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
  field("common", COMMON),
  field("rare", RARE),
  field("common", COMMON),
  field("epic", EPIC),
  field("common", COMMON),
  field("rare", RARE),
  field("common", COMMON),
  field("legendary", LEGENDARY),
  field("common", COMMON),
  field("rare", RARE),
  field("common", COMMON),
  field("epic", EPIC),
  field("common", COMMON),
  field("jackpot", JACKPOT_TITLE),
  field("legendary", LEGENDARY),
  field("common", COMMON),
  field("rare", RARE),
];