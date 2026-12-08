import { CASINO_GAMES } from "./casino-games.js";
import { GAMES } from "./games.js";

export const NAV_ROUTES = [
  { id: "games", label: "Spiele" },
  { id: "casino", label: "Casino" },
  { id: "shop", label: "Shop" },
  { id: "leaderboard", label: "Bestenliste" },
  { id: "friends", label: "Freunde" },
];

export const PROFILE_ROUTE = { id: "profile", label: "Profil" };

export const GAME_ROUTES = CASINO_GAMES
  .filter((game) => game.isAvailable)
  .map((game) => ({ id: game.id, label: game.name, parent: "casino" }));

export const ARCADE_ROUTES = GAMES.map((game) => ({ id: game.id, label: game.name, parent: "games" }));

export const ALL_ROUTES = [...NAV_ROUTES, PROFILE_ROUTE, ...GAME_ROUTES, ...ARCADE_ROUTES];

/** SPA-Default: Spiele-Lobby (Goldgräber), nicht Casino */
export const DEFAULT_ROUTE_ID = "games";
