import { createPlaceholderPage } from "./placeholder-page.js";
import { createCasinoPage } from "./casino-page.js";
import { createGamesPage } from "./games-page.js";
import { createProfilePage } from "./profile-page.js";
import { createFriendsPage } from "./friends-page.js";
import { createLuckyBoardView } from "../games/lucky-board/view.js";
import { createGoldDiggerView } from "../games/gold-digger/view.js";
import { createRouletteView } from "../games/roulette/view.js";

const PAGE_FACTORIES = {
  games: createGamesPage,
  casino: createCasinoPage,
  profile: createProfilePage,
  friends: createFriendsPage,
  leaderboard: createFriendsPage,
  "lucky-board": createLuckyBoardView,
  "gold-digger": createGoldDiggerView,
  roulette: createRouletteView,
};

const pageContainer = document.getElementById("page-container");

export function renderPage(route) {
  const createPage = PAGE_FACTORIES[route.id] ?? createPlaceholderPage;
  pageContainer.replaceChildren(createPage(route));
  pageContainer.scrollTop = 0;
}
