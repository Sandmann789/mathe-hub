import { createNode } from "../../core/dom.js";
import { createBar, setBarFill } from "./bar.js";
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

export function createDepthMeter() {
  const node = createNode("section", "gd-card gd-depth-card");
  const title = createNode("h3", "gd-depth-title text-outline");
  const depthValue = createNode("span", "gd-depth-value text-outline");
  const head = createNode("div", "gd-depth-head");
  head.append(title, depthValue);

  const rail = createBar("gd-depth-rail");
  const list = createNode("ol", "gd-depth-list");
  const body = createNode("div", "gd-depth-body");
  body.append(rail.node, list);

  const gateName = createNode("span", "gd-depth-gate-name text-outline");
  const gate = createNode("div", "gd-depth-gate");
  gate.append(createNode("span", "gd-depth-gate-caption text-outline", "NÄCHSTES BIOM"), gateName);

  node.append(head, body, gate);

  let entries = [];
  let renderedBiome = -1;

  function build(biomeIndex) {
    const biome = BIOMES[biomeIndex];
    const nextBiome = BIOMES[biomeIndex + 1];
    entries = biome.ores.map((ore, index) => {
      const row = createNode("li", "gd-depth-row");
      const icon = createOreIcon(ore, 500 + index);
      const unknown = createNode("span", "gd-depth-unknown text-outline", "?");
      const name = createNode("span", "gd-depth-name text-outline");
      row.append(icon, unknown, name);
      return { row, icon, unknown, name, ore };
    });
    list.replaceChildren(...entries.map((entry) => entry.row));
    body.style.setProperty("--nodes", String(entries.length));
    title.textContent = biome.name;
    gateName.textContent = nextBiome ? nextBiome.name : "Ende";
    renderedBiome = biomeIndex;
  }

  function render() {
    const ore = ORES[gameState.oreIndex];
    if (ore.biomeIndex !== renderedBiome) build(ore.biomeIndex);
    const localIndex = gameState.oreIndex - BIOME_OFFSETS[ore.biomeIndex];
    const gated = gameState.gate !== null;
    entries.forEach((entry, index) => {
      const revealed = index <= localIndex + 1;
      entry.icon.hidden = !revealed;
      entry.unknown.hidden = revealed;
      entry.name.textContent = revealed ? entry.ore.name : "???";
      entry.row.classList.toggle("is-done", index < localIndex || (index === localIndex && gated));
      entry.row.classList.toggle("is-current", index === localIndex && !gated);
      entry.row.classList.toggle("is-hidden", !revealed);
    });
    depthValue.textContent = `Tiefe ${gameState.oreIndex * BLOCKS_PER_ORE + gameState.blockNumber} m`;
    gate.classList.toggle("is-current", gated);
    const fraction = gated ? 1 : (localIndex + (gameState.blockNumber - 1) / BLOCKS_PER_ORE) / entries.length;
    setBarFill(rail, fraction, true);
  }

  return { node, render };
}