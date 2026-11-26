import { createNode } from "../core/dom.js";

const PLACEHOLDER_CARD_COUNT = 24;

export function createPlaceholderPage(route) {
  const page = createNode("section", "page");
  page.append(createNode("h1", "page-title", route.label));
  const grid = createNode("div", "placeholder-grid");
  for (let index = 0; index < PLACEHOLDER_CARD_COUNT; index += 1) {
    grid.append(createNode("div", "placeholder-card layered"));
  }
  page.append(grid);
  return page;
}
