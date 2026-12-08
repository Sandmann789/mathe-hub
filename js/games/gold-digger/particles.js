import { createNode } from "../../core/dom.js";
import { toPixels } from "./scale.js";

function randomBetween(minimum, maximum) {
  return minimum + Math.random() * (maximum - minimum);
}

export function createParticleBurst(poolSize) {
  const layer = createNode("div", "gd-layer");
  const nodes = Array.from({ length: poolSize }, () => createNode("span", "gd-particle"));
  layer.append(...nodes);
  let cursor = 0;

  function spawn(settings, count, xPercent, yPercent, colors) {
    const seconds = settings.duration / 1000;
    for (let index = 0; index < count; index += 1) {
      const node = nodes[cursor];
      cursor = (cursor + 1) % nodes.length;
      node.style.left = `${xPercent.toFixed(1)}%`;
      node.style.top = `${yPercent.toFixed(1)}%`;
      node.style.background = colors[Math.floor(Math.random() * colors.length)];
      node.style.setProperty("--particle-size", `calc(var(--u) * ${settings.size})`);
      const speedX = randomBetween(-settings.speedX, settings.speedX);
      const speedUp = randomBetween(settings.speedUpMin, settings.speedUpMax);
      const spin = randomBetween(-300, 300);
      const frames = [];
      for (let step = 0; step <= settings.samples; step += 1) {
        const progress = step / settings.samples;
        const time = seconds * progress;
        const x = toPixels(speedX * time);
        const y = toPixels(-speedUp * time + 0.5 * settings.gravity * time * time);
        frames.push({
          opacity: progress < 0.7 ? 1 : 1 - (progress - 0.7) / 0.3,
          transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(spin * progress).toFixed(0)}deg)`,
        });
      }
      for (const animation of node.getAnimations()) animation.cancel();
      node.animate(frames, { duration: settings.duration, easing: "linear" });
    }
  }

  return { layer, spawn };
}