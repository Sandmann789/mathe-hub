import { createNode } from "../core/dom.js";

export function createCasinoPage(route) {
  const page = createNode("section", "page");
  page.append(createNode("h1", "page-title", route.label));
  return page;
}