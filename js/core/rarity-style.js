export function applyRarityStyle(node, rarity) {
    node.style.setProperty("--rarity-top", rarity.top);
    node.style.setProperty("--rarity-bottom", rarity.bottom);
    node.style.setProperty("--rarity-outline", rarity.outline);
  }