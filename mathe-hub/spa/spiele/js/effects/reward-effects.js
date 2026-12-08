import { burstAndFly, bump } from "./particles.js";
import { renderTitleImage } from "./title-image.js";
import { beginHeavyEffects } from "./fx-mode.js";
import { loadSprite } from "./sprite.js";
import { holdCurrencyDisplay, releaseCurrencyDisplay } from "../components/currency-bar.js";
import { findCosmetic } from "../core/cosmetics.js";
import { CURRENCIES } from "../config/currencies.js";
import { COSMETIC_BURST, CURRENCY_BURST } from "../config/effects.js";

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function pickCount(currencyId, amount) {
  const steps = CURRENCY_BURST.steps[currencyId] ?? CURRENCY_BURST.steps.coins;
  let count = steps[0].count;
  for (const step of steps) {
    if (amount >= step.min) count = step.count;
  }
  return Math.max(1, Math.min(count, amount));
}

function findCurrencyDisplay(currencyId) {
  return document.querySelector(`[data-currency="${currencyId}"]`);
}

function findCurrencyIcon(currencyId) {
  return document.querySelector(`[data-currency="${currencyId}"] .currency-icon`);
}

export async function playCurrencyReward({ currencyId, amount, origin, grant }) {
  holdCurrencyDisplay(currencyId, amount);
  grant();
  if (prefersReducedMotion()) {
    releaseCurrencyDisplay(currencyId, amount);
    return;
  }
  const count = pickCount(currencyId, amount);
  const base = Math.floor(amount / count);
  const remainder = amount - base * count;
  const currency = CURRENCIES.find((entry) => entry.id === currencyId);
  const sprite = await loadSprite(currency.icon);
  const release = beginHeavyEffects();
  try {
    await burstAndFly({
      origin,
      count,
      settings: CURRENCY_BURST,
      createParticle: () => {
        const image = document.createElement("img");
        image.src = sprite;
        image.alt = "";
        image.style.width = `${CURRENCY_BURST.size}vmin`;
        return image;
      },
      getTarget: () => findCurrencyIcon(currencyId),
      onArrive: (index) => {
        releaseCurrencyDisplay(currencyId, base + (index < remainder ? 1 : 0));
        bump(findCurrencyDisplay(currencyId));
      },
    });
  } finally {
    release();
  }
}

export function playCosmeticReward({ category, id, origin }) {
  if (prefersReducedMotion()) return Promise.resolve();
  const item = findCosmetic(category, id);
  return burstAndFly({
    origin,
    count: 1,
    settings: COSMETIC_BURST,
    createParticle: () => {
      if (category === "title") return renderTitleImage(item, COSMETIC_BURST.titleSize);
      const image = document.createElement("img");
      image.src = item.image;
      image.alt = "";
      image.style.width = `${COSMETIC_BURST.imageSize}vmin`;
      return image;
    },
    getTarget: () => document.getElementById("profile-button"),
    onArrive: () => bump(document.getElementById("profile-button")),
  });
}