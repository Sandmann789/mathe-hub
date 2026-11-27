import { createNode } from "../core/dom.js";

export function createCasinoBackground() {
  const background = createNode("div", "casino-background");
  background.append(createNode("div", "casino-stars"));
  return background;
}