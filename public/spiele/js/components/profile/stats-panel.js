import { createNode } from "../../core/dom.js";
import { formatStat } from "../../core/format.js";
import { STATS } from "../../config/stats.js";

export function createStatsPanel(profile) {
  const grid = createNode("div", "stat-grid");
  for (const stat of STATS) {
    const tile = createNode("div", "stat-tile layered");
    tile.append(
      createNode("div", "stat-value", formatStat(profile.stats[stat.id] ?? 0, stat.format)),
      createNode("div", "stat-label", stat.label),
    );
    grid.append(tile);
  }
  return grid;
}