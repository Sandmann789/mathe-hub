import { createNode } from "../../core/dom.js";
import { navigateTo } from "../../core/router.js";
import { formatAmount } from "../../core/format.js";
import { pickWeighted } from "../../core/random.js";
import { findCosmetic } from "../../core/cosmetics.js";
import { addCurrency, grantCosmetic, spendCurrency } from "../../state/player-store.js";
import { setCasinoColors } from "../../backgrounds/casino-background.js";
import { CASINO_GAMES } from "../../config/casino-games.js";
import { COSMETIC_CATEGORIES } from "../../config/cosmetics.js";
import { CURRENCIES } from "../../config/currencies.js";
import { RARITIES } from "../../config/rarities.js";
import {
  ANIMATION,
  BOARD_COLUMNS,
  BOARD_ROWS,
  CELL_RATIO,
  FIELDS,
  REWARD_IMAGES,
  SPIN_MODES,
} from "./config.js";
import { buildRingPositions, pickFieldIndex } from "./logic.js";

const GAME_ID = "lucky-board";

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function findCurrency(id) {
  return CURRENCIES.find((currency) => currency.id === id);
}

function getCategoryLabel(categoryId) {
  return COSMETIC_CATEGORIES.find((category) => category.id === categoryId).label;
}

function getRewardImage(reward) {
  return REWARD_IMAGES[reward.image] ?? findCurrency("coins").icon;
}

function formatChance(fraction) {
  return `${(fraction * 100).toLocaleString("de-DE", { maximumFractionDigits: 1 })} %`;
}

function createRewardContent(reward) {
  if (reward.type === "coins") {
    const image = createNode("img", "board-field-image");
    image.src = getRewardImage(reward);
    image.alt = "";
    return [image, createNode("span", "board-field-amount", formatAmount(reward.amount))];
  }
  const item = findCosmetic(reward.category, reward.id);
  return [
    createNode("span", "board-field-kind", getCategoryLabel(reward.category)),
    createNode("span", "board-field-amount", item.name),
  ];
}

function createSpinButton(mode, onClick) {
  const button = createNode("button", `board-spin-button layered layered-button mode-${mode.id}`);
  button.type = "button";
  button.append(createNode("span", "board-spin-label", mode.label));
  const price = createNode("span", "board-spin-price");
  if (mode.price === 0) {
    price.append(createNode("span", "", "Gratis"));
  } else {
    const icon = createNode("img", "board-spin-icon");
    icon.src = findCurrency(mode.currency).icon;
    icon.alt = "";
    price.append(icon, createNode("span", "", formatAmount(mode.price)));
  }
  button.append(price);
  button.addEventListener("click", onClick);
  return button;
}

function createSpinPanel(mode, onSpin) {
  const node = createNode("section", `spin-panel mode-${mode.id}`);
  node.append(createNode("h2", "spin-panel-title", mode.name));
  const total = RARITIES.reduce((sum, rarity) => sum + (mode.weights[rarity.id] ?? 0), 0);
  const list = createNode("ul", "rarity-list");
  for (const rarity of [...RARITIES].reverse()) {
    const row = createNode("li", "rarity-row");
    const swatch = createNode("span", "rarity-swatch");
    swatch.style.setProperty("--rarity-color", rarity.color);
    row.append(
      swatch,
      createNode("span", "rarity-name", rarity.name),
      createNode("span", "rarity-chance", formatChance((mode.weights[rarity.id] ?? 0) / total)),
    );
    list.append(row);
  }
  const button = createSpinButton(mode, onSpin);
  node.append(list, button);
  return { node, button };
}

export function createLuckyBoardView() {
  const game = CASINO_GAMES.find((entry) => entry.id === GAME_ID);
  setCasinoColors(game.colors);

  const positions = buildRingPositions(BOARD_COLUMNS, BOARD_ROWS);
  if (FIELDS.length !== positions.length) {
    throw new Error(`Das Brett braucht ${positions.length} Felder, in config.js stehen ${FIELDS.length}.`);
  }

  const view = createNode("section", "lucky-board");
  const backButton = createNode("button", "lucky-board-back layered layered-button", "‹ Zurück");
  backButton.type = "button";
  backButton.addEventListener("click", () => navigateTo("casino"));
  const header = createNode("div", "lucky-board-header");
  header.append(backButton, createNode("h1", "lucky-board-title", game.name));

  const board = createNode("div", "board");
  board.style.setProperty("--board-columns", String(BOARD_COLUMNS));
  board.style.setProperty("--board-rows", String(BOARD_ROWS));
  board.style.setProperty("--board-ratio", String((BOARD_COLUMNS * CELL_RATIO) / BOARD_ROWS));
  const fieldNodes = FIELDS.map((entry, index) => {
    const rarity = RARITIES.find((item) => item.id === entry.rarity);
    const node = createNode("div", "board-field");
    node.style.setProperty("--field-color", rarity.color);
    node.style.gridRow = String(positions[index].row + 1);
    node.style.gridColumn = String(positions[index].col + 1);
    node.append(...createRewardContent(entry.reward));
    board.append(node);
    return node;
  });

  const resultImage = createNode("img", "board-result-image");
  resultImage.alt = "";
  resultImage.hidden = true;
  const resultText = createNode("div", "board-result-text", "Drehe am Brett!");
  const result = createNode("div", "board-result");
  result.append(resultImage, resultText);
  const center = createNode("div", "board-center");
  center.style.gridArea = `2 / 2 / ${BOARD_ROWS} / ${BOARD_COLUMNS}`;
  center.append(result);
  board.append(center);

  const stage = createNode("div", "lucky-board-stage");
  stage.append(board);

  const panels = SPIN_MODES.map((mode) => createSpinPanel(mode, () => spin(mode)));
  const buttons = panels.map((panel) => panel.button);
  const body = createNode("div", "lucky-board-body");
  body.append(stage, ...panels.map((panel) => panel.node));
  view.append(header, body);

  let activeIndex = 0;
  let isSpinning = false;

  function setActive(index) {
    fieldNodes[activeIndex].classList.remove("is-active", "is-winner");
    activeIndex = index;
    fieldNodes[activeIndex].classList.add("is-active");
  }

  function showResult(text, imageSource) {
    resultText.textContent = text;
    resultImage.hidden = !imageSource;
    if (imageSource) resultImage.src = imageSource;
    result.classList.remove("is-popping");
    void result.offsetWidth;
    result.classList.add("is-popping");
  }

  function applyReward(reward) {
    if (reward.type === "coins") {
      addCurrency("coins", reward.amount);
      return { text: `+${formatAmount(reward.amount)} Coins`, image: getRewardImage(reward) };
    }
    const item = findCosmetic(reward.category, reward.id);
    const label = getCategoryLabel(reward.category);
    const text = grantCosmetic(reward.category, reward.id)
      ? `Neuer ${label}: ${item.name}!`
      : `${label} ${item.name} hattest du schon`;
    return { text, image: null };
  }

  async function runHighlight(targetIndex) {
    const count = FIELDS.length;
    const startIndex = activeIndex;
    const steps = ANIMATION.loops * count + ((targetIndex - startIndex + count) % count);
    for (let step = 1; step <= steps; step += 1) {
      setActive((startIndex + step) % count);
      const progress = step / steps;
      await sleep(ANIMATION.minDelay + (ANIMATION.maxDelay - ANIMATION.minDelay) * progress ** 3);
    }
  }

  async function spin(mode) {
    if (isSpinning) return;
    if (mode.price > 0 && !spendCurrency(mode.currency, mode.price)) {
      showResult(`Nicht genug ${findCurrency(mode.currency).label}`, null);
      return;
    }
    isSpinning = true;
    for (const button of buttons) button.disabled = true;
    result.classList.remove("is-popping");
    resultImage.hidden = true;
    resultText.textContent = "…";
    const rarity = pickWeighted(RARITIES, (entry) => mode.weights[entry.id] ?? 0);
    const targetIndex = pickFieldIndex(FIELDS, rarity.id);
    await runHighlight(targetIndex);
    fieldNodes[activeIndex].classList.add("is-winner");
    const outcome = applyReward(FIELDS[targetIndex].reward);
    showResult(outcome.text, outcome.image);
    for (const button of buttons) button.disabled = false;
    isSpinning = false;
  }

  return view;
}