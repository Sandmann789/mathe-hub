import { createNode } from "../core/dom.js";

export function createProgressBar(ratio) {
  const clamped = Math.min(Math.max(ratio, 0), 1);
  const bar = createNode("div", "progress-bar");
  const fill = createNode("div", "progress-bar-fill");
  fill.style.width = `${clamped * 100}%`;
  bar.classList.toggle("is-complete", clamped >= 1);
  bar.append(fill);
  return bar;
}