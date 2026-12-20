/**
 * Gewinnshow: die Zahl wächst als Kreis über die Scheibe, blinkt,
 * dazu Konfetti und Glitzer, bis Maestro den Tisch geräumt hat.
 */

import { createNode } from "../../core/dom.js";
import { fireConfetti, startConfettiRain } from "../../effects/confetti.js";
import { ASSET_BASE } from "./assets.js";
import { colorOf } from "./board.js";

const SPARKLE_SPOTS = [
  [12, 18],
  [78, 14],
  [88, 46],
  [70, 82],
  [22, 78],
  [8, 48],
  [48, 8],
  [52, 90],
];

const DISC_SRC = {
  red: `${ASSET_BASE}ui/win-disc-red.webp`,
  black: `${ASSET_BASE}ui/win-disc-black.webp`,
  green: `${ASSET_BASE}ui/win-disc-green.webp`,
};

function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
}

function wheelCenter(wheelHost) {
  const rect = wheelHost.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

export function createWinShow({ view, wheelHost }) {
  const root = createNode("div", "rou-win-burst");
  root.hidden = true;
  root.setAttribute("aria-hidden", "true");

  const disc = createNode("div", "rou-win-burst-disc");
  const discArt = createNode("img", "rou-win-burst-art");
  discArt.alt = "";
  discArt.draggable = false;
  discArt.src = DISC_SRC.red;
  const numberEl = createNode("span", "rou-win-burst-num", "");
  disc.append(discArt, numberEl);
  root.append(disc);

  const sparkles = SPARKLE_SPOTS.map(([left, top], index) => {
    const sparkle = createNode("img", "rou-win-sparkle");
    sparkle.src = `${ASSET_BASE}ui/sparkle.webp`;
    sparkle.alt = "";
    sparkle.draggable = false;
    sparkle.style.left = `${left}%`;
    sparkle.style.top = `${top}%`;
    sparkle.style.animationDelay = `${index * 90}ms`;
    root.append(sparkle);
    return sparkle;
  });

  let stopRain = null;
  let hideTimer = 0;
  let burstTimer = 0;
  let active = false;

  function attach() {
    if (root.parentNode !== wheelHost) wheelHost.append(root);
  }

  function clearTimers() {
    if (hideTimer) window.clearTimeout(hideTimer);
    if (burstTimer) window.clearTimeout(burstTimer);
    hideTimer = 0;
    burstTimer = 0;
  }

  function stopConfetti() {
    stopRain?.();
    stopRain = null;
  }

  function start({ number, big = false } = {}) {
    attach();
    clearTimers();
    stopConfetti();
    active = true;
    const color = colorOf(number);
    root.hidden = false;
    root.dataset.color = color;
    root.classList.remove("is-leaving");
    root.classList.toggle("is-big", Boolean(big));
    discArt.src = DISC_SRC[color] || DISC_SRC.black;
    numberEl.textContent = String(number);
    view.classList.add("is-win-show");
    view.dataset.winNumber = String(number);

    if (prefersReducedMotion()) return;

    const origin = wheelCenter(wheelHost);
    fireConfetti({
      x: origin.x,
      y: origin.y,
      count: big ? 160 : 110,
      power: big ? 1.35 : 1.15,
      size: 1.35,
    });
    stopRain = startConfettiRain({ rate: big ? 42 : 28 });
    burstTimer = window.setTimeout(() => {
      if (!active) return;
      const again = wheelCenter(wheelHost);
      fireConfetti({
        x: again.x,
        y: again.y,
        count: big ? 90 : 64,
        power: 1.05,
        size: 1.2,
      });
    }, 860);
  }

  function stop() {
    if (!active && root.hidden) {
      view.classList.remove("is-win-show");
      delete view.dataset.winNumber;
      return Promise.resolve();
    }
    active = false;
    clearTimers();
    stopConfetti();
    view.classList.remove("is-win-show");
    delete view.dataset.winNumber;
    if (root.hidden || prefersReducedMotion()) {
      root.hidden = true;
      root.classList.remove("is-leaving", "is-big");
      return Promise.resolve();
    }
    root.classList.add("is-leaving");
    return new Promise((resolve) => {
      hideTimer = window.setTimeout(() => {
        hideTimer = 0;
        root.hidden = true;
        root.classList.remove("is-leaving", "is-big");
        resolve();
      }, 280);
    });
  }

  function destroy() {
    clearTimers();
    stopConfetti();
    active = false;
    view.classList.remove("is-win-show");
    root.remove();
  }

  attach();

  return {
    root,
    attach,
    start,
    stop,
    destroy,
    sparkles,
  };
}
