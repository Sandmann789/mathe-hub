/**
 * Nobles Casino-Theme für Roulette (scoped CSS-Variablen).
 * Bewusst kein Lila-auf-Weiß, kein Creme-Serif, kein Broadsheet.
 */

export const ROULETTE_THEME = {
  felt: "#0b5c38",
  feltDeep: "#063824",
  feltHighlight: "#128a52",
  mahogany: "#3a1c12",
  mahoganyLight: "#5c2e1c",
  brass: "#c4a35a",
  brassBright: "#e6c97a",
  ivory: "#f3e6d0",
  ink: "#140a08",
  rouge: "#b01828",
  noir: "#151515",
  vert: "#0d7a45",
  rail: "#4a1520",
  glow: "rgba(230, 201, 122, 0.35)",
  danger: "#d4453a",
  win: "#f0d878",
  muted: "#cbb89a",
  panel: "rgba(20, 10, 8, 0.72)",
  panelBorder: "rgba(196, 163, 90, 0.45)",
};

/** Schreibt Theme-Variablen auf den Root-Knoten der Roulette-Ansicht. */
export function applyRouletteTheme(root) {
  const style = root.style;
  style.setProperty("--rou-felt", ROULETTE_THEME.felt);
  style.setProperty("--rou-felt-deep", ROULETTE_THEME.feltDeep);
  style.setProperty("--rou-felt-hi", ROULETTE_THEME.feltHighlight);
  style.setProperty("--rou-mahogany", ROULETTE_THEME.mahogany);
  style.setProperty("--rou-mahogany-light", ROULETTE_THEME.mahoganyLight);
  style.setProperty("--rou-brass", ROULETTE_THEME.brass);
  style.setProperty("--rou-brass-bright", ROULETTE_THEME.brassBright);
  style.setProperty("--rou-ivory", ROULETTE_THEME.ivory);
  style.setProperty("--rou-ink", ROULETTE_THEME.ink);
  style.setProperty("--rou-rouge", ROULETTE_THEME.rouge);
  style.setProperty("--rou-noir", ROULETTE_THEME.noir);
  style.setProperty("--rou-vert", ROULETTE_THEME.vert);
  style.setProperty("--rou-rail", ROULETTE_THEME.rail);
  style.setProperty("--rou-glow", ROULETTE_THEME.glow);
  style.setProperty("--rou-danger", ROULETTE_THEME.danger);
  style.setProperty("--rou-win", ROULETTE_THEME.win);
  style.setProperty("--rou-muted", ROULETTE_THEME.muted);
  style.setProperty("--rou-panel", ROULETTE_THEME.panel);
  style.setProperty("--rou-panel-border", ROULETTE_THEME.panelBorder);
  style.setProperty(
    "--rou-font-display",
    '"Cinzel", "Palatino Linotype", "Book Antiqua", Palatino, serif',
  );
  style.setProperty(
    "--rou-font-ui",
    '"Source Sans 3", "Segoe UI", "Helvetica Neue", sans-serif',
  );
}
