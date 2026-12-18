import { createNode } from "../../core/dom.js";
import { navigateTo } from "../../core/router.js";
import { formatAmount } from "../../core/format.js";
import { createFullscreenButton } from "../../core/fullscreen.js";
import { pickWeighted } from "../../core/random.js";
import { findCosmetic } from "../../core/cosmetics.js";
import { applyRarityStyle, getRarityGradient } from "../../core/rarity-style.js";
import { addCurrency, grantCosmetic, spendCurrency } from "../../state/player-store.js";
import { setCasinoColors } from "../../backgrounds/casino-background.js";
import { createRewardDisplay } from "../../components/reward-display.js";
import { createTitleText } from "../../components/title-text.js";
import { fireConfetti } from "../../effects/confetti.js";
import { beginHeavyEffects } from "../../effects/fx-mode.js";
import { playJackpotOverlay } from "../../effects/jackpot-overlay.js";
import { getCenterPoint } from "../../effects/particles.js";
import { playCosmeticReward, playCurrencyReward } from "../../effects/reward-effects.js";
import { preloadImages, preloadSprites } from "../../effects/sprite.js";
import { CASINO_GAMES } from "../../config/casino-games.js";
import { COSMETIC_CATEGORIES } from "../../config/cosmetics.js";
import { CURRENCIES } from "../../config/currencies.js";
import { RARITIES } from "../../config/rarities.js";
import {
  ANIMATION,
  BOARD_COLUMNS,
  BOARD_ROWS,
  CELL_RATIO,
  COSMETIC_HOLD,
  FIELDS,
  REWARD_IMAGES,
  SPARKLES,
  SPIN_MODES,
} from "./config.js";
import { buildDelays, buildRingPositions, pickExtraCount, pickFieldIndex } from "./logic.js";

const GAME_ID = "lucky-board";
const rarityById = new Map(RARITIES.map((rarity) => [rarity.id, rarity]));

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
  return REWARD_IMAGES[reward.image] ?? findCurrency(reward.currency).icon;
}

function formatChance(fraction) {
  return `${(fraction * 100).toLocaleString("de-DE", { maximumFractionDigits: 1 })} %`;
}

function randomBetween(minimum, maximum) {
  return minimum + Math.random() * (maximum - minimum);
}

function describeReward(reward, kindText = null) {
  if (reward.type === "currency") {
    return { image: getRewardImage(reward), text: formatAmount(reward.amount) };
  }
  const item = findCosmetic(reward.category, reward.id);
  const kind = kindText ?? getCategoryLabel(reward.category);
  if (reward.category === "title") return { kind, title: item };
  return { kind, image: item.image, text: item.name };
}

function createRewardContent(reward) {
  if (reward.type === "currency") {
    const image = createNode("img", "board-field-image");
    image.src = getRewardImage(reward);
    image.alt = "";
    return [image, createNode("span", "board-field-amount text-outline", formatAmount(reward.amount))];
  }
  const item = findCosmetic(reward.category, reward.id);
  const kind = createNode("span", "board-field-kind text-outline", getCategoryLabel(reward.category));
  if (reward.category === "title") return [kind, createTitleText(item, "board-field-title")];
  return [kind, createNode("span", "board-field-amount text-outline", item.name)];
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

function playJackpot(reward, rarity) {
  const gradient = getRarityGradient(rarity);
  if (reward.type === "currency") {
    const currency = findCurrency(reward.currency);
    return playJackpotOverlay({
      gradient,
      rainIcon: currency.icon,
      reward: { kind: "amount", image: getRewardImage(reward), amount: reward.amount, unit: currency.label },
    });
  }
  const item = findCosmetic(reward.category, reward.id);
  const isTitle = reward.category === "title";
  return playJackpotOverlay({
    gradient,
    rainIcon: findCurrency("coins").icon,
    reward: {
      kind: "cosmetic",
      label: getCategoryLabel(reward.category),
      title: isTitle ? item : null,
      image: isTitle ? null : item.image,
    },
  });
}

export function createLuckyBoardView() {
  const game = CASINO_GAMES.find((entry) => entry.id === GAME_ID);
  setCasinoColors(game.colors);
  preloadSprites(CURRENCIES.map((currency) => currency.icon));
  preloadImages(Object.values(REWARD_IMAGES));

  const positions = buildRingPositions(BOARD_COLUMNS, BOARD_ROWS);
  if (FIELDS.length !== positions.length) {
    throw new Error(`Das Brett braucht ${positions.length} Felder, in config.js stehen ${FIELDS.length}.`);
  }

  const view = createNode("section", "lucky-board");
  const backButton = createNode("button", "lucky-board-back layered layered-button", "‹ Zurück");
  backButton.type = "button";
  backButton.addEventListener("click", () => navigateTo("casino"));
  const header = createNode("div", "lucky-board-header");
  header.append(
    backButton,
    createNode("h1", "lucky-board-title text-outline", game.name),
    createFullscreenButton(view),
  );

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
  const display = createRewardDisplay("board-result");
  display.show({ text: "Drehe am Brett!" });
  const center = createNode("div", "board-center");
  center.style.gridArea = `2 / 2 / ${BOARD_ROWS} / ${BOARD_COLUMNS}`;
  center.append(burst, display.node);
  board.append(center);

  const burstLayers = new Map();
  let activeLayer = null;

  function getBurstLayer(rarity) {
    if (!burstLayers.has(rarity.id)) {
      const layer = createNode("div", "board-sunburst-layer");
      layer.style.setProperty("--burst-background", getRarityGradient(rarity));
      burst.append(layer);
      burstLayers.set(rarity.id, layer);
    }
    return burstLayers.get(rarity.id);
  }

  const panels = SPIN_MODES.map((mode) => createSpinPanel(mode, () => spin(mode)));
  const buttons = panels.map((panel) => panel.button);
  const body = createNode("div", "lucky-board-body");
  body.append(board, ...panels.map((panel) => panel.node));
  view.append(header, body);

  let activeIndex = 0;
  let isSpinning = false;

  function popResult() {
    display.node.classList.remove("is-popping");
    void display.node.offsetWidth;
    display.node.classList.add("is-popping");
  }

  function previewField(index) {
    const entry = FIELDS[index];
    const next = getBurstLayer(rarityById.get(entry.rarity));
    if (next !== activeLayer) {
      if (activeLayer) activeLayer.classList.remove("is-visible");
      next.classList.add("is-visible");
      activeLayer = next;
    }
    burst.classList.add("is-visible");
    display.show(describeReward(entry.reward));
  }

  function setActive(index) {
    fieldNodes[activeIndex].classList.remove("is-active", "is-winner");
    activeIndex = index;
    fieldNodes[activeIndex].classList.add("is-active");
    previewField(index);
  }

  async function runHighlight(targetIndex) {
    const count = FIELDS.length;
    const startIndex = activeIndex;
    const steps = ANIMATION.loops * count + ((targetIndex - startIndex + count) % count);
    const delays = buildDelays(
      steps,
      Math.random() < ANIMATION.teaseChance,
      pickExtraCount(ANIMATION.extraChances),
      ANIMATION,
    );
    for (let step = 1; step <= steps; step += 1) {
      await sleep(delays[step - 1]);
      setActive((startIndex + step) % count);
    }
  }

  async function finishSpin(entry) {
    const rarity = rarityById.get(entry.rarity);
    const reward = entry.reward;
    const origin = getCenterPoint(center);
    if (rarity.fullscreen) await playJackpot(reward, rarity);
    if (!rarity.fullscreen && rarity.confetti > 0) {
      fireConfetti({ x: origin.x, y: origin.y, count: rarity.confetti });
    }
    if (reward.type === "currency") {
      const currency = findCurrency(reward.currency);
      display.show({
        image: getRewardImage(reward),
        text: `+${formatAmount(reward.amount)} ${currency.label}`,
      });
      popResult();
      playCurrencyReward({
        currencyId: reward.currency,
        amount: reward.amount,
        origin,
        grant: () => addCurrency(reward.currency, reward.amount),
      });
    } else {
      const label = getCategoryLabel(reward.category);
      const isNew = grantCosmetic(reward.category, reward.id);
      display.show(describeReward(reward, isNew ? `Neuer ${label}` : `${label} (schon vorhanden)`));
      popResult();
      if (isNew) {
        await sleep(COSMETIC_HOLD);
        playCosmeticReward({ category: reward.category, id: reward.id, origin });
      }
    }
  }

  async function spin(mode) {
    if (isSpinning) return;
    if (mode.price > 0 && !spendCurrency(mode.currency, mode.price)) {
      display.show({ text: `Nicht genug ${findCurrency(mode.currency).label}` });
      popResult();
      return;
    }
    isSpinning = true;
    for (const button of buttons) button.disabled = true;
    display.node.classList.remove("is-popping");
    const release = beginHeavyEffects();
    try {
      const rarity = pickWeighted(RARITIES, (entry) => mode.weights[entry.id] ?? 0);
      const targetIndex = pickFieldIndex(FIELDS, rarity.id);
      await runHighlight(targetIndex);
      fieldNodes[activeIndex].classList.add("is-winner");
      await finishSpin(FIELDS[targetIndex]);
    } finally {
      release();
      for (const button of buttons) button.disabled = false;
      isSpinning = false;
    }
  }

  return view;
}