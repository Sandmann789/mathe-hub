import { MOCK_PLAYER } from "../config/mock-player.js";

let player = structuredClone(MOCK_PLAYER);
const listeners = new Set();

function updatePlayer(nextPlayer) {
  player = nextPlayer;
  for (const listener of listeners) listener(player);
}

export function getPlayer() {
  return player;
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Übernimmt Username und Wallet aus der Server-Session. */
export function applySession({ user, wallet } = {}) {
  if (!user?.username) return;
  updatePlayer({
    ...player,
    name: user.username,
    currencies: {
      ...player.currencies,
      coins: wallet?.coins ?? player.currencies.coins ?? 0,
      gems: wallet?.gems ?? player.currencies.gems ?? 0,
    },
  });
}

export function equipCosmetic(category, id) {
  if (!player.owned[category]?.includes(id)) return false;
  updatePlayer({ ...player, equipped: { ...player.equipped, [category]: id } });
  return true;
}

export function addCurrency(id, amount) {
  updatePlayer({
    ...player,
    currencies: { ...player.currencies, [id]: (player.currencies[id] ?? 0) + amount },
  });
}

export function spendCurrency(id, amount) {
  if ((player.currencies[id] ?? 0) < amount) return false;
  updatePlayer({
    ...player,
    currencies: { ...player.currencies, [id]: player.currencies[id] - amount },
  });
  return true;
}

export function grantCosmetic(category, id) {
  if (player.owned[category]?.includes(id)) return false;
  updatePlayer({
    ...player,
    owned: { ...player.owned, [category]: [...(player.owned[category] ?? []), id] },
  });
  return true;
}