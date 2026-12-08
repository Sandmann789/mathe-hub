import { createNode } from "../core/dom.js";

export function applyTitleStyle(node, title) {
  const stops = title.colors.length === 1 ? [title.colors[0], title.colors[0]] : title.colors;
  node.style.setProperty("--title-gradient", `linear-gradient(90deg, ${stops.join(", ")})`);
}

export function createTitleText(title, className) {
  const node = createNode("span", `title-text ${className}`.trim(), title.name);
  applyTitleStyle(node, title);
  return node;
}