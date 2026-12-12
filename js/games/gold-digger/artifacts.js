export const ARTIFACT_RARITIES = [
  { id: "common", name: "Gewöhnlich", color: "#b4bcc8", weight: 60 },
  { id: "uncommon", name: "Ungewöhnlich", color: "#33d14a", weight: 25 },
  { id: "rare", name: "Selten", color: "#2f8bff", weight: 10 },
  { id: "epic", name: "Episch", color: "#a24bff", weight: 3.5 },
  { id: "legendary", name: "Legendär", color: "#ff9a1f", weight: 1 },
  { id: "mythic", name: "Mythisch", color: "#ff3d6e", weight: 0.25 },
];

export const ARTIFACT_SETTINGS = {
  dropChance: 0.05,
  slots: 5,
  maxLevel: 10,
  cardsBase: 2,
  cardsGrowth: 1.6,
  findDuration: 3200,
  newFindDuration: 3600,
};

export const ARTIFACTS = [
  { id: "old-copper-coin", name: "Alte Kupfermünze", rarity: "common", label: "Münzen pro Block", stat: "cashGain", kind: "increase", perLevel: 0.02, format: "percent" },
  { id: "rusty-axe", name: "Verrostete Spitzhacke", rarity: "common", label: "Schaden pro Klick", stat: "clickDamage", kind: "increase", perLevel: 0.03, format: "percent" },
  { id: "miner-lantern", name: "Bergmannslaterne", rarity: "uncommon", label: "Krit-Chance", stat: "critChance", kind: "add", perLevel: 0.004, format: "percent" },
  { id: "fossil-tooth", name: "Versteinerter Haizahn", rarity: "uncommon", label: "Krit-Schaden", stat: "critMultiplier", kind: "add", perLevel: 0.05, format: "percent" },
  { id: "pocket-watch", name: "Alte Taschenuhr", rarity: "rare", label: "Boss-Zeit", stat: "bossTime", kind: "add", perLevel: 1, format: "seconds" },
  { id: "bronze-helmet", name: "Bronzehelm", rarity: "rare", label: "Arbeiter-Schaden", stat: "workerPower", kind: "increase", perLevel: 0.04, format: "percent" },
  { id: "king-chalice", name: "Kelch der Ahnen", rarity: "epic", label: "Münzen pro Block", stat: "cashGain", kind: "more", perLevel: 0.03, format: "percent" },
  { id: "king-crown", name: "Tiefenkrone", rarity: "epic", label: "Arbeiter-Schaden", stat: "workerPower", kind: "more", perLevel: 0.03, format: "percent" },
  { id: "meteor-shard", name: "Meteoritensplitter", rarity: "legendary", label: "Schaden pro Klick", stat: "clickDamage", kind: "more", perLevel: 0.04, format: "percent" },
  { id: "forgotten-sword", name: "Herrscherklinge", rarity: "legendary", label: "Krit-Schaden", stat: "critMultiplier", kind: "add", perLevel: 0.1, format: "percent" },
  { id: "golden-statue", name: "Goldener Götze", rarity: "mythic", label: "Münzen pro Block", stat: "cashGain", kind: "more", perLevel: 0.06, format: "percent" },
  { id: "crystal-heart", name: "Herz der Erde", rarity: "mythic", label: "Kristalle pro Boss", stat: "crystalGain", kind: "more", perLevel: 0.05, format: "percent" },
];

export const ARTIFACT_BY_ID = new Map(ARTIFACTS.map((artifact) => [artifact.id, artifact]));
export const RARITY_BY_ID = new Map(ARTIFACT_RARITIES.map((rarity) => [rarity.id, rarity]));