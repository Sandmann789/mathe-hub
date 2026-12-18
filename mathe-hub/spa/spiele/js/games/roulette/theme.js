/**
 * Roulette-Theme – Filz/Tisch bleiben roulette-eigen,
 * Chrome (Gold, Radius, Typo) folgt der Casino-Plattform.
 */

export const ROULETTE_THEME = {
  bg0: "#050807",
  bg1: "#0a1210",
  felt: "#0c4f34",
  feltDeep: "#06281c",
  mahogany: "#2c1810",
  mahoganyLight: "#4a2c1c",
  /* Plattform-Akzent (#ffc233) als Goldton */
  brass: "#ffc233",
  brassBright: "#ffd56a",
  brassDim: "#c48a1a",
  ivory: "#f8f6ff",
  ink: "#0c0806",
  rouge: "#b91c2c",
  noir: "#141414",
  vert: "#0e7a48",
  muted: "rgba(248, 246, 255, 0.72)",
  panel: "rgba(10, 14, 12, 0.72)",
  panelBorder: "rgba(255, 194, 51, 0.38)",
  glow: "rgba(255, 194, 51, 0.22)",
  win: "#ffd56a",
  danger: "#d4453a",
  rail: "#3a1520",
};

/** Schreibt Theme-Variablen auf den Root-Knoten der Roulette-Ansicht. */
export function applyRouletteTheme(root) {
  const s = root.style;
  const t = ROULETTE_THEME;
  s.setProperty("--rou-bg0", t.bg0);
  s.setProperty("--rou-bg1", t.bg1);
  s.setProperty("--rou-felt", t.felt);
  s.setProperty("--rou-felt-deep", t.feltDeep);
  s.setProperty("--rou-mahogany", t.mahogany);
  s.setProperty("--rou-mahogany-light", t.mahoganyLight);
  s.setProperty("--rou-brass", t.brass);
  s.setProperty("--rou-brass-bright", t.brassBright);
  s.setProperty("--rou-brass-dim", t.brassDim);
  s.setProperty("--rou-ivory", t.ivory);
  s.setProperty("--rou-ink", t.ink);
  s.setProperty("--rou-rouge", t.rouge);
  s.setProperty("--rou-noir", t.noir);
  s.setProperty("--rou-vert", t.vert);
  s.setProperty("--rou-muted", t.muted);
  s.setProperty("--rou-panel", t.panel);
  s.setProperty("--rou-panel-border", t.panelBorder);
  s.setProperty("--rou-glow", t.glow);
  s.setProperty("--rou-win", t.win);
  s.setProperty("--rou-danger", t.danger);
  s.setProperty("--rou-rail", t.rail);
  s.setProperty("--rou-font-display", "var(--font)");
  s.setProperty("--rou-font-ui", "var(--font)");
}

/** Deutsche Kurzinfos zur Gewinnzahl. */
export function describeNumber(n) {
  if (n === 0) return { color: "green", colorLabel: "Grün", parity: "–", range: "Null" };
  const red = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36].includes(n);
  return {
    color: red ? "red" : "black",
    colorLabel: red ? "Rot" : "Schwarz",
    parity: n % 2 === 0 ? "Gerade" : "Ungerade",
    range: n <= 18 ? "1–18" : "19–36",
  };
}
