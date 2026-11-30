import { burstAndFly, bump } from "./particles.js";
import { renderTitleImage } from "./title-image.js";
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
  return count;
}

function findCurrencyDisplay(currencyId) {
  return document.querySelector(`[data-currency="${currencyId}"]`);
}

export function playCurrencyReward({ currencyId, amount, origin, grant }) {
  holdCurrencyDisplay(currencyId, amount);
  grant();
  if (prefersReducedMotion()) {
    releaseCurrencyDisplay(currencyId, amount);
    return Promise.resolve();
  }
  const count = pickCount(currencyId, amount);
  const part = Math.floor(amount / count);
  const currency = CURRENCIES.find((entry) => entry.id === currencyId);
  return burstAndFly({
    origin,
    count,
    settings: CURRENCY_BURST,
    createParticle: () => {
      const image = document.createElement("img");
      image.src = currency.icon;
      image.alt = "";
      image.style.width = `${CURRENCY_BURST.size}vmin`;
      return image;
    },
    getTarget: () => findCurrencyDisplay(currencyId),
    onArrive: (index) => {
      releaseCurrencyDisplay(currencyId, index === count - 1 ? amount - part * (count - 1) : part);
      bump(findCurrencyDisplay(currencyId));
    },
  });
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