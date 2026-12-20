import { createPlaceholderPage } from "./placeholder-page.js";
import { createCasinoPage } from "./casino-page.js";
import { createGamesPage } from "./games-page.js";
import { createProfilePage } from "./profile-page.js";
import { createFriendsPage } from "./friends-page.js";
import { createLuckyBoardView } from "../games/lucky-board/view.js";
import { createGoldDiggerView } from "../games/gold-digger/view.js";
import { createRouletteView } from "../games/roulette/view.js";
import { createPlinkoView } from "../games/plinko/view.js";

const PAGE_FACTORIES = {
  games: createGamesPage,
  casino: createCasinoPage,
  profile: createProfilePage,
  friends: createFriendsPage,
  leaderboard: createFriendsPage,
  "lucky-board": createLuckyBoardView,
  "gold-digger": createGoldDiggerView,
  roulette: createRouletteView,
  plinko: createPlinkoView,
};

const pageContainer = document.getElementById("page-container");
const CASINO_ROUTES = new Set(["casino", "roulette", "plinko", "lucky-board"]);

export function renderPage(route) {
  const createPage = PAGE_FACTORIES[route.id] ?? createPlaceholderPage;
  document.querySelector(".app-frame")?.classList.toggle("is-casino", CASINO_ROUTES.has(route.id));
  pageContainer.replaceChildren(createPage(route));
  pageContainer.scrollTop = 0;
}
