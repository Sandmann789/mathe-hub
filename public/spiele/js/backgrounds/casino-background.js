import { createNode } from "../core/dom.js";

export function createCasinoBackground() {
  const background = createNode("div", "casino-background");
  background.append(createNode("div", "casino-stars"));
  return background;
}

export function setCasinoColors(colors) {
  const background = document.querySelector(".casino-background");
  if (!background) return;
  background.style.setProperty("--casino-top", colors.top);
  background.style.setProperty("--casino-bottom", colors.bottom);
}