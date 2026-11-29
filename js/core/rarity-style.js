export function getRarityGradient(rarity) {
  return rarity.gradient ?? `linear-gradient(180deg, ${rarity.top}, ${rarity.bottom})`;
}

export function applyRarityStyle(node, rarity) {
  node.style.setProperty("--rarity-gradient", getRarityGradient(rarity));
  node.style.setProperty("--rarity-top", rarity.top);
  node.style.setProperty("--rarity-bottom", rarity.bottom);
  node.style.setProperty("--rarity-outline", rarity.outline);
}