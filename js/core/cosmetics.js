import { COSMETICS } from "../config/cosmetics.js";

export function findCosmetic(category, id) {
  return COSMETICS[category].find((item) => item.id === id) ?? null;
}