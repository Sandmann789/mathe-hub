import { createNode } from "../../core/dom.js";
import { navigateTo } from "../../core/router.js";
import { formatAmount } from "../../core/format.js";
import { pickWeighted } from "../../core/random.js";
import { findCosmetic } from "../../core/cosmetics.js";
import { applyRarityStyle, getRarityGradient } from "../../core/rarity-style.js";
import { addCurrency, grantCosmetic, spendCurrency } from "../../state/player-store.js";
import { setCasinoColors } from "../../backgrounds/casino-background.js";
import { getCenterPoint } from "../../effects/particles.js";
import { playCosmeticReward, playCurrencyReward } from "../../effects/reward-effects.js";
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
  SPARKLES,
  SPIN_MODES,
} from "./config.js";
import { buildRingPositions, pickFieldIndex } from "./logic.js";

const GAME_ID = "lucky-board";
const rarityById = new Map(RARITIES.map((rarity) => [rarity.id, rarity]));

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

function randomBetween(minimum, maximum) {
  return minimum + Math.random() * (maximum - minimum);
}

function describeReward(reward) {
  if (reward.type === "coins") {
    return { text: formatAmount(reward.amount), image: getRewardImage(reward) };
  }
  const item = findCosmetic(reward.category, reward.id);
  return { text: `${getCategoryLabel(reward.category)}: ${item.name}`, image: null };
}

function createRewardContent(reward) {
  if (reward.type === "coins") {
    const image = createNode("img", "board-field-image");
    image.src = getRewardImage(reward);
    image.alt = "";
    return [image, createNode("span", "board-field-amount text-outline", formatAmount(reward.amount))];
  }
  const item = findCosmetic(reward.category, reward.id);
  return [
    createNode("span", "board-field-kind text-outline", getCategoryLabel(reward.category)),
    createNode("span", "board-field-amount text-outline", item.name),
  ];
}

function placeSparkle(sparkle) {
  sparkle.style.left = `${randomBetween(SPARKLES.margin, 100 - SPARKLES.margin).toFixed(1)}%`;
  sparkle.style.top = `${randomBetween(SPARKLES.margin, 100 - SPARKLES.margin).toFixed(1)}%`;
  sparkle.style.setProperty("--sparkle-scale", randomBetween(SPARKLES.minScale, SPARKLES.maxScale).toFixed(2));
}

function createSparkles(rarity) {
  return Array.from({ length: rarity.sparkles }, () => {
    const sparkle = createNode("img", "board-sparkle");
    sparkle.src = SPARKLES.image;
    sparkle.alt = "";
    placeSparkle(sparkle);
    sparkle.style.animationDuration = `${randomBetween(1.4, 2.4).toFixed(2)}s`;
    sparkle.style.animationDelay = `${randomBetween(0, 2).toFixed(2)}s`;
    sparkle.addEventListener("animationiteration", () => placeSparkle(sparkle));
    return sparkle;
  });
}

function createSpinButton(mode, onClick) {
  const button = createNode("button", `board-spin-button layered layered-button mode-${mode.id}`);
  button.type = "button";
  const icon = createNode("img", "board-spin-icon");
  icon.src = findCurrency(mode.currency).icon;
  icon.alt = "";
  const price = createNode("span", "board-spin-price");
  price.append(icon, createNode("span", "", formatAmount(mode.price)));
  button.append(createNode("span", "board-spin-label", mode.label), price);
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
    applyRarityStyle(swatch, rarity);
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
  header.append(backButton, createNode("h1", "lucky-board-title text-outline", game.name));

  const board = createNode("div", "board");
  board.style.setProperty("--board-columns", String(BOARD_COLUMNS));
  board.style.setProperty("--board-rows", String(BOARD_ROWS));
  board.style.setProperty("--board-ratio", String((BOARD_COLUMNS * CELL_RATIO) / BOARD_ROWS));
  const fieldNodes = FIELDS.map((entry, index) => {
    const rarity = rarityById.get(entry.rarity);
    const node = createNode("div", "board-field");
    node.classList.toggle("is-shimmer", Boolean(rarity.shimmer));
    applyRarityStyle(node, rarity);
    node.style.gridRow = String(positions[index].row + 1);
    node.style.gridColumn = String(positions[index].col + 1);
    node.append(...createRewardContent(entry.reward), ...createSparkles(rarity));
    board.append(node);
    return node;
  });

  const burst = createNode("div", "board-sunburst");
  const resultImage = createNode("img", "board-result-image");
  resultImage.alt = "";
  resultImage.hidden = true;
  const resultText = createNode("div", "board-result-text text-outline", "Drehe am Brett!");
  const result = createNode("div", "board-result");
  result.append(resultImage, resultText);
  const center = createNode("div", "board-center");
  center.style.gridArea = `2 / 2 / ${BOARD_ROWS} / ${BOARD_COLUMNS}`;
  center.append(burst, result);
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

  function showReward({ text, image }) {
    resultText.textContent = text;
    resultImage.hidden = !image;
    if (image) resultImage.src = image;
  }

  function popResult() {
    result.classList.remove("is-popping");
    void result.offsetWidth;
    result.classList.add("is-popping");
  }

  function previewField(index) {
    const entry = FIELDS[index];
    burst.style.setProperty("--burst-background", getRarityGradient(rarityById.get(entry.rarity)));
    burst.classList.add("is-visible");
    showReward(describeReward(entry.reward));
  }

  function setActive(index) {
    fieldNodes[activeIndex].classList.remove("is-active", "is-winner");
    activeIndex = index;
    fieldNodes[activeIndex].classList.add("is-active");
    previewField(index);
  }

  function runHighlight(targetIndex) {
    const count = FIELDS.length;
    const startIndex = activeIndex;
    const steps = ANIMATION.loops * count + ((targetIndex - startIndex + count) % count);
    return new Promise((resolve) => {
      const startTime = performance.now();
      let shownStep = 0;
      function frame(now) {
        const progress = Math.min((now - startTime) / ANIMATION.duration, 1);
        const eased = 1 - (1 - progress) ** ANIMATION.easing;
        const step = Math.floor(steps * eased);
        while (shownStep < step) {
          shownStep += 1;
          setActive((startIndex + shownStep) % count);
        }
        if (progress < 1) requestAnimationFrame(frame);
        else resolve();
      }
      requestAnimationFrame(frame);
    });
  }

  function finishSpin(reward) {
    const origin = getCenterPoint(center);
    if (reward.type === "coins") {
      showReward({ text: `+${formatAmount(reward.amount)} Coins`, image: getRewardImage(reward) });
      popResult();
      playCurrencyReward({
        currencyId: "coins",
        amount: reward.amount,
        origin,
        grant: () => addCurrency("coins", reward.amount),
      });
      return;
    }
    const item = findCosmetic(reward.category, reward.id);
    const label = getCategoryLabel(reward.category);
    const isNew = grantCosmetic(reward.category, reward.id);
    showReward({
      text: isNew ? `Neuer ${label}: ${item.name}!` : `${label} ${item.name} hattest du schon`,
      image: null,
    });
    popResult();
    if (isNew) playCosmeticReward({ category: reward.category, id: reward.id, origin });
  }

  async function spin(mode) {
    if (isSpinning) return;
    if (mode.price > 0 && !spendCurrency(mode.currency, mode.price)) {
      showReward({ text: `Nicht genug ${findCurrency(mode.currency).label}`, image: null });
      popResult();
      return;
    }
    isSpinning = true;
    for (const button of buttons) button.disabled = true;
    result.classList.remove("is-popping");
    const rarity = pickWeighted(RARITIES, (entry) => mode.weights[entry.id] ?? 0);
    const targetIndex = pickFieldIndex(FIELDS, rarity.id);
    await runHighlight(targetIndex);
    fieldNodes[activeIndex].classList.add("is-winner");
    finishSpin(FIELDS[targetIndex].reward);
    for (const button of buttons) button.disabled = false;
    isSpinning = false;
  }

  return view;
}