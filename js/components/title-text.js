import { createNode } from "../core/dom.js";

export function createTitleText(title, className) {
  const node = createNode("span", `title-text ${className}`.trim(), title.name);
  node.style.setProperty("--title-from", title.colors[0]);
  node.style.setProperty("--title-to", title.colors[1]);
  return node;
}