import { createPlaceholderPage } from "./placeholder-page.js";

const PAGE_FACTORIES = {};

const pageContainer = document.getElementById("page-container");

export function renderPage(route) {
  const createPage = PAGE_FACTORIES[route.id] ?? createPlaceholderPage;
  pageContainer.replaceChildren(createPage(route));
  pageContainer.scrollTop = 0;
}
