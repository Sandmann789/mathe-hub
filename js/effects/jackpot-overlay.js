import { createNode } from "../core/dom.js";
import { createRewardDisplay } from "../components/reward-display.js";
import { JACKPOT } from "../config/effects.js";
import { fireConfetti, startConfettiRain } from "./confetti.js";
import { beginHeavyEffects } from "./fx-mode.js";
import { rainIcons } from "./rain.js";
import { loadSprite } from "./sprite.js";

const WORD = "JACKPOT";

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function randomBetween(minimum, maximum) {
  return minimum + Math.random() * (maximum - minimum);
}

function createLayeredText(className, text) {
  const node = createNode("span", `jackpot-text ${className}`);
  const shadow = createNode("span", "jackpot-text-shadow", text);
  const face = createNode("span", "jackpot-text-face", text);
  node.append(shadow, face);
  return {
    node,
    set(value) {
      shadow.textContent = value;
      face.textContent = value;
    },
  };
}

function placeSparkle(sparkle) {
  sparkle.style.left = `${randomBetween(3, 97).toFixed(1)}%`;
  sparkle.style.top = `${randomBetween(5, 95).toFixed(1)}%`;
  sparkle.style.setProperty("--sparkle-scale", randomBetween(0.5, 1.3).toFixed(2));
}

function createSparkleLayer() {
  const layer = createNode("div", "jackpot-sparkles");
  for (let index = 0; index < JACKPOT.sparkleCount; index += 1) {
    const sparkle = createNode("img", "jackpot-sparkle");
    sparkle.src = JACKPOT.sparkleImage;
    sparkle.alt = "";
    placeSparkle(sparkle);
    sparkle.style.animationDelay = `${Math.round(JACKPOT.impactAt + Math.random() * 1800)}ms`;
    sparkle.style.animationDuration = `${randomBetween(1, 1.8).toFixed(2)}s`;
    sparkle.addEventListener("animationiteration", () => placeSparkle(sparkle));
    layer.append(sparkle);
  }
  return layer;
}

function burstSparkles(layer) {
  for (let index = 0; index < JACKPOT.burstSparkleCount; index += 1) {
    const node = createNode("img", "jackpot-burst-sparkle");
    node.src = JACKPOT.sparkleImage;
    node.alt = "";
    node.style.setProperty("--sparkle-scale", randomBetween(0.6, 1.5).toFixed(2));
    layer.append(node);
    const angle = (index / JACKPOT.burstSparkleCount) * Math.PI * 2 + randomBetween(-0.2, 0.2);
    const distance = randomBetween(25, 60);
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance;
    node
      .animate(
        [
          { transform: "translate(-50%, -50%) scale(0) rotate(0deg)", opacity: 1 },
          { transform: `translate(calc(-50% + ${dx * 0.7}vmin), calc(-50% + ${dy * 0.7}vmin)) scale(1) rotate(120deg)`, opacity: 1, offset: 0.6 },
          { transform: `translate(calc(-50% + ${dx}vmin), calc(-50% + ${dy}vmin)) scale(0) rotate(240deg)`, opacity: 0 },
        ],
        { duration: randomBetween(700, 1100), easing: "cubic-bezier(0.1, 0.7, 0.3, 1)" },
      )
      .finished.then(() => node.remove())
      .catch(() => {});
  }
}

function createWord() {
  const word = createNode("div", "jackpot-word");
  WORD.split("").forEach((letter, index) => {
    const text = createLayeredText("jackpot-letter", letter);
    text.node.style.setProperty("--letter-index", String(index));
    word.append(text.node);
  });
  return word;
}

function countUp(setValue, target, duration, onProgress) {
  const startTime = performance.now();
  return new Promise((resolve) => {
    function frame(now) {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - (1 - progress) ** 3;
      setValue(Math.round(target * eased).toLocaleString("de-DE"));
      onProgress(progress);
      if (progress < 1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}

export async function playJackpotOverlay({ gradient, rainIcon, reward }) {
  if (prefersReducedMotion()) return;
  const release = beginHeavyEffects();
  try {
    await loadSprite(rainIcon);

    const overlay = createNode("div", "jackpot-overlay");
    overlay.style.setProperty("--jackpot-gradient", gradient);
    const glow = createNode("div", "jackpot-glow");
    const rays = createNode("div", "jackpot-rays");
    const stage = createNode("div", "jackpot-stage");
    const word = createWord();
    const display = createRewardDisplay("jackpot-reward");
    display.node.hidden = true;
    const counter = createNode("div", "jackpot-counter");
    counter.hidden = true;
    const counterValue = createLayeredText("jackpot-counter-value", "0");
    const counterUnit = createNode("div", "jackpot-counter-unit text-outline", reward.unit ?? "");
    counter.append(counterValue.node, counterUnit);
    stage.append(word, display.node, counter);
    const rain = createNode("div", "jackpot-rain");
    const sparkles = createSparkleLayer();
    const flash = createNode("div", "jackpot-flash");
    const ring = createNode("div", "jackpot-ring");
    overlay.append(glow, rays, stage, rain, sparkles, flash, ring);
    document.body.append(overlay);

    let isRingPlayed = false;

    function impact() {
      overlay.classList.remove("is-impact");
      void overlay.offsetWidth;
      overlay.classList.add("is-impact");
      overlay.classList.add("is-lit");
      burstSparkles(sparkles);
      if (!isRingPlayed) {
        isRingPlayed = true;
        ring.classList.add("is-ring");
      }
    }

    requestAnimationFrame(() => overlay.classList.add("is-visible"));
    const center = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    fireConfetti({ x: center.x, y: center.y, count: JACKPOT.confettiBurst, power: 1.3 });
    const stopConfettiRain = startConfettiRain({ rate: JACKPOT.confettiRate });
    rainIcons({ layer: rain, icon: rainIcon, count: JACKPOT.rainCount, duration: 2600, size: JACKPOT.rainSize });

    await sleep(JACKPOT.impactAt);
    impact();
    fireConfetti({ x: center.x, y: center.y, count: Math.round(JACKPOT.confettiBurst * 0.6), power: 1.5 });
    await sleep(Math.max(JACKPOT.wordDuration - JACKPOT.impactAt, 0));
    word.classList.add("is-leaving");
    await sleep(JACKPOT.wordLeave);
    word.hidden = true;

    overlay.classList.add("is-revealed");
    display.show({ image: reward.image, kind: reward.label, title: reward.title });
    display.node.hidden = false;
    impact();
    fireConfetti({ x: center.x, y: center.y, count: Math.round(JACKPOT.confettiBurst * 0.8), power: 1.2 });
    rainIcons({
      layer: rain,
      icon: rainIcon,
      count: Math.round(JACKPOT.rainCount * 0.8),
      duration: 2200,
      size: JACKPOT.rainSize,
    });

    if (reward.kind === "amount") {
      counter.hidden = false;
      counterValue.node.classList.add("is-counting");
      rainIcons({
        layer: rain,
        icon: rainIcon,
        count: Math.round(JACKPOT.rainCount * 0.6),
        duration: JACKPOT.countDuration,
        size: JACKPOT.rainSize,
      });
      const pending = [...JACKPOT.countMilestones];
      await countUp(counterValue.set, reward.amount, JACKPOT.countDuration, (progress) => {
        while (pending.length > 0 && progress >= pending[0]) {
          pending.shift();
          burstSparkles(sparkles);
          fireConfetti({ x: center.x, y: center.y, count: Math.round(JACKPOT.confettiBurst * 0.4), power: 1.1 });
        }
      });
      counterValue.node.classList.remove("is-counting");
      counterValue.node.classList.add("is-done");
      impact();
      fireConfetti({ x: center.x, y: center.y, count: Math.round(JACKPOT.confettiBurst * 0.6), power: 1.1 });
    }

    await sleep(JACKPOT.hold);
    stopConfettiRain();
    overlay.classList.remove("is-visible");
    await sleep(JACKPOT.fadeOut);
    overlay.remove();
  } finally {
    release();
  }
}