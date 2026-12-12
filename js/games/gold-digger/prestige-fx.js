import { createNode } from "../../core/dom.js";
import { formatAmount } from "../../core/format.js";
import { createIcon } from "./icon.js";
import { toPixels } from "./scale.js";

const TITLE = "PRESTIGE";
const COLORS = ["#ffe27a", "#ffffff", "#ffb020", "#c8a0ff", "#8affb0"];
const POP_FRAMES = [{ transform: "scale(1)" }, { transform: "scale(1.18)" }, { transform: "scale(1)" }];

function wait(duration) {
  return new Promise((resolve) => setTimeout(resolve, duration));
}

function run(node, frames, options) {
  return node.animate(frames, { fill: "both", ...options }).finished;
}

function randomBetween(minimum, maximum) {
  return minimum + Math.random() * (maximum - minimum);
}

function createCenter(parent, extraClass = "") {
  const center = createNode("div", `gd-pfx-center ${extraClass}`);
  parent.append(center);
  return center;
}

export function createPrestigeFx(getTarget) {
  const root = createNode("div", "gd-pfx");
  root.hidden = true;
  let playing = false;

  function spawnBurst(center, count, minRadius, maxRadius, duration) {
    for (let index = 0; index < count; index += 1) {
      const isDot = Math.random() < 0.45;
      const size = randomBetween(1.2, isDot ? 2.4 : 4.4);
      const particle = createNode("span", isDot ? "gd-pfx-dot" : "gd-pfx-spark");
      particle.style.setProperty("--size", String(size));
      particle.style.setProperty("--color", COLORS[Math.floor(Math.random() * COLORS.length)]);
      center.append(particle);
      const angle = Math.random() * Math.PI * 2;
      const distance = toPixels(randomBetween(minRadius, maxRadius));
      const x = Math.cos(angle) * distance;
      const y = Math.sin(angle) * distance;
      particle
        .animate(
          [
            { opacity: 0, transform: "translate(0, 0) scale(0.2)" },
            { opacity: 1, transform: `translate(${x * 0.35}px, ${y * 0.35}px) scale(1.1)`, offset: 0.2 },
            { opacity: 0, transform: `translate(${x}px, ${y}px) scale(0.4)` },
          ],
          { duration: duration * randomBetween(0.8, 1.2), delay: randomBetween(0, 250), easing: "ease-out", fill: "both" },
        )
        .finished.then(() => particle.remove());
    }
  }

  function countUp(node, target, duration) {
    const start = performance.now();
    return new Promise((resolve) => {
      function frame(now) {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - (1 - progress) ** 3;
        node.textContent = `+${formatAmount(Math.round(target * eased))}`;
        if (progress < 1) requestAnimationFrame(frame);
        else resolve();
      }
      requestAnimationFrame(frame);
    });
  }

  async function flyStars(origin, rootBox) {
    const target = getTarget();
    if (!target) return;
    const box = target.getBoundingClientRect();
    const dx = box.left + box.width / 2 - (rootBox.left + rootBox.width / 2);
    const dy = box.top + box.height / 2 - (rootBox.top + rootBox.height / 2);
    const flights = [];
    for (let index = 0; index < 9; index += 1) {
      const icon = createIcon("stars", "gd-icon gd-pfx-fly");
      origin.append(icon);
      const spreadX = toPixels(randomBetween(-8, 8));
      const spreadY = toPixels(randomBetween(-6, 6));
      flights.push(
        icon
          .animate(
            [
              { opacity: 0, transform: `translate(${spreadX}px, ${spreadY}px) scale(0.3)` },
              { opacity: 1, transform: `translate(${spreadX}px, ${spreadY}px) scale(1.1)`, offset: 0.2 },
              { opacity: 1, transform: `translate(${dx}px, ${dy}px) scale(0.5)` },
            ],
            { duration: 750, delay: index * 90, easing: "cubic-bezier(0.5, 0, 0.8, 0.4)", fill: "both" },
          )
          .finished.then(() => {
            icon.remove();
            target.animate(POP_FRAMES, { duration: 220 });
          }),
      );
    }
    await Promise.all(flights);
  }

  async function play({ gained, apply }) {
    if (playing) return;
    playing = true;
    root.replaceChildren();
    root.hidden = false;

    const dim = createNode("div", "gd-pfx-dim");
    const stageLayer = createNode("div", "gd-pfx-layer");
    const flash = createNode("div", "gd-pfx-flash");
    root.append(dim, stageLayer, flash);

    const raysCenter = createCenter(stageLayer);
    const rays = createNode("div", "gd-pfx-rays");
    const raysBack = createNode("div", "gd-pfx-rays is-back");
    raysCenter.append(raysBack, rays);

    const ringCenter = createCenter(stageLayer);
    const sparkCenter = createCenter(stageLayer);

    const starCenter = createCenter(stageLayer);
    const star = createIcon("stars", "gd-icon gd-pfx-star");
    starCenter.append(star);

    const titleBox = createNode("div", "gd-pfx-title");
    const letters = [...TITLE].map((letter) => {
      const node = createNode("span", "gd-pfx-letter text-outline", letter);
      titleBox.append(node);
      return node;
    });
    stageLayer.append(titleBox);

    const countBox = createNode("div", "gd-pfx-count-box");
    const count = createNode("span", "gd-pfx-count text-outline", "+0");
    const countLabel = createNode("span", "gd-pfx-count-label text-outline", "Sterne");
    countBox.append(count, countLabel);
    stageLayer.append(countBox);

    const rootBox = root.getBoundingClientRect();

    await run(dim, [{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: "ease-out" });

    run(raysBack, [{ opacity: 0, transform: "scale(0.2) rotate(0deg)" }, { opacity: 0.55, transform: "scale(1.3) rotate(-90deg)" }], {
      duration: 3200,
      easing: "ease-out",
    });
    run(rays, [{ opacity: 0, transform: "scale(0.2) rotate(0deg)" }, { opacity: 1, transform: "scale(1.2) rotate(120deg)" }], {
      duration: 3200,
      easing: "ease-out",
    });
    run(
      star,
      [
        { opacity: 0, transform: "scale(0) rotate(-40deg)" },
        { opacity: 1, transform: "scale(1.35) rotate(8deg)", offset: 0.55 },
        { opacity: 1, transform: "scale(1) rotate(0deg)" },
      ],
      { duration: 800, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" },
    );
    spawnBurst(sparkCenter, 26, 18, 56, 1400);

    letters.forEach((letter, index) => {
      run(
        letter,
        [
          { opacity: 0, transform: `translateY(${toPixels(8)}px) scale(0.3) rotate(${index % 2 ? 12 : -12}deg)` },
          { opacity: 1, transform: "translateY(0) scale(1.25) rotate(0deg)", offset: 0.6 },
          { opacity: 1, transform: "translateY(0) scale(1) rotate(0deg)" },
        ],
        { duration: 520, delay: 500 + index * 70, easing: "ease-out" },
      );
    });

    for (let ring = 0; ring < 3; ring += 1) {
      const node = createNode("div", "gd-pfx-ring");
      ringCenter.append(node);
      run(node, [{ opacity: 0.9, transform: "scale(0.2)" }, { opacity: 0, transform: "scale(5.5)" }], {
        duration: 1300,
        delay: 350 + ring * 380,
        easing: "ease-out",
      });
    }

    await wait(1000);
    run(countBox, [{ opacity: 0, transform: "translateY(12px) scale(0.8)" }, { opacity: 1, transform: "translateY(0) scale(1)" }], {
      duration: 350,
      easing: "ease-out",
    });
    spawnBurst(sparkCenter, 30, 22, 64, 1500);
    await countUp(count, gained, 1500);
    count.animate([{ transform: "scale(1)" }, { transform: "scale(1.3)" }, { transform: "scale(1)" }], { duration: 320 });
    spawnBurst(sparkCenter, 22, 14, 48, 1000);

    run(star, [{ transform: "scale(1)" }, { transform: "scale(1.45)" }], { duration: 650, easing: "ease-in" });
    await wait(450);

    await run(flash, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-in" });
    apply();
    stageLayer.hidden = true;
    dim.hidden = true;
    await wait(120);
    const fade = run(flash, [{ opacity: 1 }, { opacity: 0 }], { duration: 650, easing: "ease-out" });

    const fliers = createCenter(root, "is-middle");
    await Promise.all([fade, flyStars(fliers, rootBox)]);

    root.hidden = true;
    root.replaceChildren();
    playing = false;
  }

  return { node: root, play, isPlaying: () => playing };
}