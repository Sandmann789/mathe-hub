import { createPlaceholderPage } from "./placeholder-page.js";
import { createCasinoPage } from "./casino-page.js";
import { createProfilePage } from "./profile-page.js";
import { createLuckyBoardView } from "../games/lucky-board/view.js";

const PAGE_FACTORIES = {
  casino: createCasinoPage,
  profile: createProfilePage,
  "lucky-board": createLuckyBoardView,
};

const pageContainer = document.getElementById("page-container");

export function renderPage(route) {
  const createPage = PAGE_FACTORIES[route.id] ?? createPlaceholderPage;
  pageContainer.replaceChildren(createPage(route));
  pageContainer.scrollTop = 0;
}