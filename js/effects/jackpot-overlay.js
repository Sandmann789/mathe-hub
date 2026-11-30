import { createNode } from "../core/dom.js";
import { createRewardDisplay } from "../components/reward-display.js";
import { JACKPOT } from "../config/effects.js";
import { fireConfetti, rainConfetti } from "./confetti.js";
import { rainIcons } from "./rain.js";

const WORD = "JACKPOT";

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function createWord() {
  const word = createNode("div", "jackpot-word");
  WORD.split("").forEach((letter, index) => {
    const span = createNode("span", "jackpot-letter", letter);
    span.style.setProperty("--letter-index", String(index));
    word.append(span);
  });
  return word;
}

async function countUp(element, target, duration, isSkipped) {
  const startTime = performance.now();
  await new Promise((resolve) => {
    function frame(now) {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - (1 - progress) ** 3;
      element.textContent = Math.round(target * eased).toLocaleString("de-DE");
      if (progress < 1 && !isSkipped()) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
  element.textContent = target.toLocaleString("de-DE");
}

export async function playJackpotOverlay({ gradient, rainIcon, reward }) {
  if (prefersReducedMotion()) return;

  const overlay = createNode("div", "jackpot-overlay");
  overlay.style.setProperty("--jackpot-gradient", gradient);
  const rays = createNode("div", "jackpot-rays");
  const stage = createNode("div", "jackpot-stage");
  const word = createWord();
  const display = createRewardDisplay("jackpot-reward");
  display.node.hidden = true;
  const counter = createNode("div", "jackpot-counter");
  counter.hidden = true;
  const counterValue = createNode("div", "jackpot-counter-value", "0");
  const counterUnit = createNode("div", "jackpot-counter-unit text-outline", reward.unit ?? "");
  counter.append(counterValue, counterUnit);
  stage.append(word, display.node, counter);
  const rain = createNode("div", "jackpot-rain");
  overlay.append(rays, stage, rain);
  document.body.append(overlay);

  let isSkipped = false;
  let skip = () => {};
  const skipped = new Promise((resolve) => {
    skip = () => {
      isSkipped = true;
      resolve();
    };
  });
  overlay.addEventListener("click", () => skip());
  const wait = (milliseconds) => Promise.race([sleep(milliseconds), skipped]);

  requestAnimationFrame(() => overlay.classList.add("is-visible"));
  const center = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  fireConfetti({ x: center.x, y: center.y, count: JACKPOT.confettiBurst, power: 1.3 });
  rainConfetti({ count: JACKPOT.confettiRain, duration: 3 });
  rainIcons({ layer: rain, icon: rainIcon, count: JACKPOT.rainCount, duration: 2600, size: JACKPOT.rainSize });

  await wait(JACKPOT.wordDuration);
  word.classList.add("is-leaving");
  await wait(JACKPOT.wordLeave);
  word.hidden = true;

  overlay.classList.add("is-revealed");
  display.show({ image: reward.image, kind: reward.label, title: reward.title });
  display.node.hidden = false;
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
    await countUp(counterValue, reward.amount, JACKPOT.countDuration, () => isSkipped);
    fireConfetti({ x: center.x, y: center.y, count: Math.round(JACKPOT.confettiBurst * 0.6), power: 1.1 });
  }

  await wait(JACKPOT.hold);
  overlay.classList.remove("is-visible");
  await sleep(JACKPOT.fadeOut);
  overlay.remove();
}