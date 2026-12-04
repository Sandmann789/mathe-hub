import { FLECKS, GRID_SIZE } from "./config.js";
import { createRandom } from "./random.js";

const FLECK_SHAPES = [
  [[0, 0], [1, 0], [0, 1], [1, 1]],
  [[0, 0], [1, 0], [2, 0], [1, 1]],
  [[0, 0], [0, 1], [1, 1], [1, 2]],
  [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]],
  [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [1, 2]],
  [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]],
  [[0, 0], [1, 0]],
  [[0, 0]],
];

function parseHex(hex) {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mixHex(from, to, amount) {
  const start = parseHex(from);
  const end = parseHex(to);
  const mixed = start.map((channel, index) => Math.round(channel + (end[index] - channel) * amount));
  return `rgb(${mixed.join(",")})`;
}

function paint(context, x, y, color) {
  context.fillStyle = color;
  context.fillRect(x, y, 1, 1);
}

function drawGrass(context, grass, random, size) {
  for (let x = 0; x < size; x += 1) {
    const depth = Math.max(1, Math.round((2 + Math.floor(random() * 3)) * (size / GRID_SIZE)));
    for (let y = 0; y < depth; y += 1) {
      let color = grass.base;
      if (y === 0) color = grass.light;
      else if (y === depth - 1) color = grass.dark;
      else if (random() < 0.2) color = grass.light;
      paint(context, x, y, color);
    }
  }
}

function drawFlecks(context, ore, random, count, size) {
  const scale = size / GRID_SIZE;
  const total = Math.max(2, Math.round(count * scale * scale));
  const minY = ore.grass ? Math.max(2, Math.round(5 * scale)) : Math.max(1, Math.round(2 * scale));
  for (let index = 0; index < total; index += 1) {
    const shape = FLECK_SHAPES[Math.floor(random() * FLECK_SHAPES.length)];
    const x = 1 + Math.floor(random() * (size - 4));
    const y = minY + Math.floor(random() * Math.max(1, size - minY - 4));
    for (const [offsetX, offsetY] of shape) paint(context, x + offsetX, y + offsetY, ore.fleck);
    paint(context, x + shape[0][0], y + shape[0][1], "rgba(255, 255, 255, 0.35)");
    const tail = shape[shape.length - 1];
    paint(context, x + tail[0], y + tail[1], "rgba(0, 0, 0, 0.3)");
  }
}

function drawBossFace(context) {
  const scale = GRID_SIZE / 20;
  const pixel = (x, y, color) => {
    context.fillStyle = color;
    context.fillRect(x * scale, y * scale, scale, scale);
  };
  const both = (x, y, color) => {
    pixel(x, y, color);
    pixel(19 - x, y, color);
  };
  context.fillStyle = "rgba(90, 0, 0, 0.28)";
  context.fillRect(0, 0, GRID_SIZE, GRID_SIZE);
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

function drawFrame(context, size) {
  const last = size - 1;
  for (let index = 1; index < last; index += 1) {
    paint(context, index, 1, "rgba(255, 255, 255, 0.22)");
    paint(context, 1, index, "rgba(255, 255, 255, 0.22)");
    paint(context, index, last - 1, "rgba(0, 0, 0, 0.28)");
    paint(context, last - 1, index, "rgba(0, 0, 0, 0.28)");
  }
  for (let index = 0; index <= last; index += 1) {
    paint(context, index, 0, "rgba(0, 0, 0, 0.5)");
    paint(context, index, last, "rgba(0, 0, 0, 0.5)");
    paint(context, 0, index, "rgba(0, 0, 0, 0.5)");
    paint(context, last, index, "rgba(0, 0, 0, 0.5)");
  }
}

export function drawBlockTexture(context, ore, seed, isBoss, size = GRID_SIZE) {
  const random = createRandom(seed);
  const palette = {
    base: mixHex(ore.base, ore.fleck, FLECKS.tint),
    dark: mixHex(ore.dark, ore.fleck, FLECKS.tint),
    light: mixHex(ore.light, ore.fleck, FLECKS.tint),
  };
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const noise = random();
      let color = palette.base;
      if (noise < 0.16) color = palette.dark;
      else if (noise > 0.88) color = palette.light;
      paint(context, x, y, color);
    }
  }
  if (ore.grass) drawGrass(context, ore.grass, random, size);
  drawFlecks(context, ore, random, isBoss ? FLECKS.boss : FLECKS.normal, size);
  if (isBoss) drawBossFace(context);
  drawFrame(context, size);
}