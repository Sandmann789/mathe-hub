import { createNode } from "../core/dom.js";
import { navigateTo } from "../core/router.js";
import { GAMES } from "../config/games.js";

export function createGamesPage() {
  const page = createNode("section", "games-page");
  const grid = createNode("div", "games-grid");
  for (const game of GAMES) {
    const card = createNode("button", "games-card layered layered-button");
    card.type = "button";
    card.style.setProperty("--face", game.face);
    card.style.setProperty("--base", game.base);
    card.append(createNode("span", "games-card-name text-outline", game.name));
    card.addEventListener("click", () => navigateTo(game.id));
    grid.append(card);
  }
  page.append(createNode("h1", "games-title text-outline", "Spiele"), grid);
  return page;
}