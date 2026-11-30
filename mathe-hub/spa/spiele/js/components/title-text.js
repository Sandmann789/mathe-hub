import { createNode } from "../core/dom.js";

export function createTitleText(title, className) {
  const node = createNode("span", `title-text ${className}`.trim(), title.name);
  const stops = title.colors.length === 1 ? [title.colors[0], title.colors[0]] : title.colors;
  node.style.setProperty("--title-gradient", `linear-gradient(90deg, ${stops.join(", ")})`);
  return node;
}