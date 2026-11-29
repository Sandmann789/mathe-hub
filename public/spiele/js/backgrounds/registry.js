import { createCasinoBackground } from "./casino-background.js";

const BACKGROUND_FACTORIES = {
  casino: createCasinoBackground,
};

const backgroundHost = document.getElementById("page-background");

export function renderBackground(route) {
  const createBackground = BACKGROUND_FACTORIES[route.parent ?? route.id];
  if (!createBackground) {
    backgroundHost.replaceChildren();
    return;
  }
  backgroundHost.replaceChildren(createBackground());
}