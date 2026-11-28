import { MOCK_PLAYER } from "../config/mock-player.js";

let player = structuredClone(MOCK_PLAYER);
const listeners = new Set();

export function getPlayer() {
  return player;
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function equipCosmetic(category, id) {
  if (!player.owned[category]?.includes(id)) return false;
  player = { ...player, equipped: { ...player.equipped, [category]: id } };
  for (const listener of listeners) listener(player);
  return true;
}