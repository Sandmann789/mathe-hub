import { createNode } from "../../core/dom.js";

export function createBar(className) {
  const node = createNode("div", `gd-bar ${className}`);
  const fill = createNode("div", "gd-bar-fill");
  fill.append(createNode("div", "gd-bar-stripes"), createNode("div", "gd-bar-shine"));
  const text = createNode("span", "gd-bar-text text-outline");
  node.append(fill, text);
  return { node, fill, text };
}

export function setBarFill(bar, fraction) {
  const hidden = (1 - Math.min(1, Math.max(0, fraction))) * 100;
  bar.fill.style.clipPath = `inset(0 ${hidden.toFixed(2)}% 0 0)`;
}