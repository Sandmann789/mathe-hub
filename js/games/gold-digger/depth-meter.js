import { createNode } from "../../core/dom.js";
import { BIOMES, BLOCKS_PER_ORE, ORE_ICON_GRID } from "./config.js";
import { BIOME_OFFSETS, ORES } from "./logic.js";
import { drawBlockTexture } from "./pixel-block.js";
import { gameState } from "./state.js";

function createOreIcon(ore, seed) {
  const canvas = createNode("canvas", "gd-depth-icon");
  canvas.width = ORE_ICON_GRID;
  canvas.height = ORE_ICON_GRID;
  drawBlockTexture(canvas.getContext("2d"), ore, seed, false, ORE_ICON_GRID);
  return canvas;
}

function createRow(icon, number, name, extraClass) {
  const row = createNode("li", `gd-depth-row ${extraClass}`.trim());
  const label = createNode("span", "gd-depth-label");
  label.append(
    createNode("span", "gd-depth-number text-outline", number),
    createNode("span", "gd-depth-name text-outline", name),
  );
  row.append(icon, label);
  return row;
}

export function createDepthMeter() {
  const node = createNode("section", "gd-card gd-depth-card");
  const title = createNode("h3", "gd-depth-title text-outline");
  const list = createNode("ol", "gd-depth-list");
  node.append(createNode("span", "gd-depth-caption text-outline", "BIOM"), title, list);

  let rows = [];
  let gateRow = null;
  let renderedBiome = -1;

  function build(biomeIndex) {
    const biome = BIOMES[biomeIndex];
    const nextBiome = BIOMES[biomeIndex + 1];
    rows = biome.ores.map((ore, index) =>
      createRow(createOreIcon(ore, 500 + index), String(index + 1), ore.name, ""),
    );
    gateRow = createRow(
      createNode("span", "gd-depth-gate-mark"),
      "Weiter",
      nextBiome ? nextBiome.name : "Ende",
      "gd-depth-gate",
    );
    list.replaceChildren(...rows, gateRow);
    title.textContent = biome.name;
    renderedBiome = biomeIndex;
  }

  function render() {
    const ore = ORES[gameState.oreIndex];
    if (ore.biomeIndex !== renderedBiome) build(ore.biomeIndex);
    const localIndex = gameState.oreIndex - BIOME_OFFSETS[ore.biomeIndex];
    const gated = gameState.gate !== null;
    const fraction = (gameState.blockNumber - 1) / BLOCKS_PER_ORE;
    rows.forEach((row, index) => {
      const isCurrent = index === localIndex && !gated;
      row.classList.toggle("is-done", index < localIndex || (index === localIndex && gated));
      row.classList.toggle("is-current", isCurrent);
      if (isCurrent) row.style.setProperty("--fill", `${(50 + fraction * 50).toFixed(1)}%`);
    });
    gateRow.classList.toggle("is-current", gated);
  }

  return { node, render };
}