import { FLECKS, GRID_SIZE } from "./config.js";
import { getOreStyle } from "./ore-styles.js";
import { PATTERNS } from "./pixel-ores.js";
import { css, mix, parseHex } from "./pixel-color.js";
import { drawStone } from "./pixel-stone.js";
import { createRandom } from "./random.js";

function drawGrass(raw, grass, random, size) {
  for (let x = 0; x < size; x += 1) {
    const depth = Math.max(1, Math.round((2 + Math.floor(random() * 3)) * (size / 20)));
    for (let y = 0; y < depth; y += 1) {
      let color = grass.base;
      if (y === 0) color = grass.light;
      else if (y === depth - 1) color = grass.dark;
      else if (random() < 0.2) color = grass.light;
      raw(x, y, color);
    }
  }
}

function drawBossFace(context, size) {
  const unit = size / 20;
  const pixel = (x, y, color) => {
    const left = Math.round(x * unit);
    const top = Math.round(y * unit);
    context.fillStyle = color;
    context.fillRect(left, top, Math.round((x + 1) * unit) - left, Math.round((y + 1) * unit) - top);
  };
  const both = (x, y, color) => {
    pixel(x, y, color);
    pixel(19 - x, y, color);
  };
  context.fillStyle = "rgba(90, 0, 0, 0.28)";
  context.fillRect(0, 0, size, size);
  for (const [x, y] of [[3, 7], [4, 7], [5, 8], [6, 8], [7, 8]]) both(x, y, "#1a0808");
  for (let x = 4; x <= 7; x += 1) {
    for (let y = 9; y <= 10; y += 1) both(x, y, "#ff3b30");
  }
  both(5, 9, "#ffe14d");
  both(6, 9, "#ffe14d");
  for (let x = 4; x <= 15; x += 1) {
    for (let y = 13; y <= 15; y += 1) pixel(x, y, "#1a0808");
  }
  for (const x of [5, 6, 9, 10, 13, 14]) pixel(x, 13, "#f4efe6");
  for (const x of [7, 8, 11, 12]) pixel(x, 15, "#f4efe6");
}

function drawFrame(raw, size) {
  const last = size - 1;
  for (let index = 1; index < last; index += 1) {
    raw(index, 1, "rgba(255, 255, 255, 0.22)");
    raw(1, index, "rgba(255, 255, 255, 0.22)");
    raw(index, last - 1, "rgba(0, 0, 0, 0.12)");
    raw(last - 1, index, "rgba(0, 0, 0, 0.12)");
  }
  for (let index = 0; index <= last; index += 1) {
    raw(index, 0, "rgba(0, 0, 0, 0.3)");
    raw(index, last, "rgba(0, 0, 0, 0.3)");
    raw(0, index, "rgba(0, 0, 0, 0.3)");
    raw(last, index, "rgba(0, 0, 0, 0.3)");
  }
}

export function drawBlockTexture(context, ore, seed, isBoss, size = GRID_SIZE) {
  const random = createRandom(seed);
  const style = getOreStyle(ore);
  const fleck = parseHex(ore.fleck);
  const [base, dark, light] = style.stone.palette.map((hex) => mix(parseHex(hex), fleck, FLECKS.tint));
  const scale = size / 32;

  const raw = (x, y, color) => {
    context.fillStyle = typeof color === "string" ? color : css(color);
    context.fillRect(x, y, 1, 1);
  };
  const put = (x, y, color) => {
    const pixelX = Math.round(x);
    const pixelY = Math.round(y);
    if (pixelX >= 1 && pixelY >= 1 && pixelX <= size - 2 && pixelY <= size - 2) raw(pixelX, pixelY, color);
  };

  const tools = { raw, put, random, size, s: scale, base, dark, light };
  drawStone(tools, style.stone);
  if (ore.grass) drawGrass(raw, ore.grass, random, size);

  const draw = PATTERNS[style.pattern] ?? PATTERNS.flecks;
  draw({
    ...tools,
    color: fleck,
    amount: isBoss ? FLECKS.bossFactor : 1,
    minY: ore.grass ? Math.round(size * 0.25) : Math.max(1, Math.round(size * 0.07)),
  });

  if (isBoss) drawBossFace(context, size);
  drawFrame(raw, size);
}