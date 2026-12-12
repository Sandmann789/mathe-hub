import { css, shade } from "./pixel-color.js";

const RUNES = [
  [".1.", "111", "1.1", "1.1", "1.1"],
  ["111", "1..", "111", "..1", "111"],
  ["1.1", "1.1", "111", "..1", "..1"],
  ["111", "1.1", "1.1", "1.1", "111"],
  ["1..", "111", "1..", "111", "1.."],
  [".1.", ".1.", "111", ".1.", ".1."],
];

const CREAM = [240, 232, 208];

function between(random, minimum, maximum) {
  return minimum + random() * (maximum - minimum);
}

function whole(random, minimum, maximum) {
  return Math.floor(between(random, minimum, maximum + 1));
}

function key(x, y) {
  return y * 1000 + x;
}

function scaled(base, t, minimum) {
  return Math.max(minimum, Math.round(base * t.amount * t.s * t.s));
}

function spot(t, margin) {
  return {
    x: between(t.random, margin, t.size - margin),
    y: between(t.random, t.minY + margin, t.size - margin),
  };
}

function ellipse(random, centerX, centerY, radiusX, radiusY) {
  const cells = [];
  for (let y = Math.floor(centerY - radiusY - 1); y <= Math.ceil(centerY + radiusY + 1); y += 1) {
    for (let x = Math.floor(centerX - radiusX - 1); x <= Math.ceil(centerX + radiusX + 1); x += 1) {
      const nx = (x - centerX) / radiusX;
      const ny = (y - centerY) / radiusY;
      if (nx * nx + ny * ny <= 1 + (random() - 0.5) * 0.35) cells.push([x, y]);
    }
  }
  return cells;
}

function rotatedRect(centerX, centerY, length, width, angle, taper) {
  const cells = [];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const reach = Math.ceil(length / 2 + width);
  for (let y = Math.floor(centerY - reach); y <= Math.ceil(centerY + reach); y += 1) {
    for (let x = Math.floor(centerX - reach); x <= Math.ceil(centerX + reach); x += 1) {
      const dx = x - centerX;
      const dy = y - centerY;
      const along = dx * cos + dy * sin;
      const across = -dx * sin + dy * cos;
      const factor = 1 - (taper * Math.abs(along)) / (length / 2);
      if (Math.abs(along) <= length / 2 && Math.abs(across) <= (width / 2) * factor) cells.push([x, y]);
    }
  }
  return cells;
}

function shard(centerX, baseY, width, height, lean) {
  const cells = [];
  const half = Math.floor(width / 2);
  const tip = Math.max(2, half + 2);
  for (let row = 0; row < height; row += 1) {
    const remaining = height - row;
    const reach = remaining <= tip ? Math.floor((half * remaining) / tip) : half;
    const shift = Math.round(lean * row);
    for (let offset = -reach; offset <= reach; offset += 1) {
      cells.push([Math.round(centerX) + shift + offset, Math.round(baseY) - row]);
    }
  }
  return cells;
}

function diamond(centerX, centerY, radius) {
  const cells = [];
  const reach = Math.ceil(radius);
  for (let offsetY = -reach; offsetY <= reach; offsetY += 1) {
    for (let offsetX = -reach; offsetX <= reach; offsetX += 1) {
      if (Math.abs(offsetX) + Math.abs(offsetY) <= radius) cells.push([centerX + offsetX, centerY + offsetY]);
    }
  }
  return cells;
}

function drawShape(t, cells, color, mode = "bevel") {
  if (cells.length === 0) return;
  const set = new Set(cells.map(([x, y]) => key(x, y)));
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of cells) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const halfWidth = Math.max(1, (maxX - minX) / 2);
  const halfHeight = Math.max(1, (maxY - minY) / 2);
  const light = shade(color, 0.5);
  const dark = shade(color, -0.38);
  const edge = shade(color, -0.7);
  const small = cells.length < 7;
  for (const [x, y] of cells) {
    const u = (x - centerX) / halfWidth;
    const v = (y - centerY) / halfHeight;
    let fill = color;
    if (mode === "facet") {
      fill = u < -0.2 ? light : u > 0.25 ? dark : color;
      if (v < -0.65 && u < 0.3) fill = shade(color, 0.7);
    } else {
      const lit = -(u + v) / 2;
      fill = lit > 0.3 ? light : lit < -0.3 ? dark : color;
    }
    if (!small) {
      const border =
        !set.has(key(x - 1, y)) || !set.has(key(x + 1, y)) || !set.has(key(x, y - 1)) || !set.has(key(x, y + 1));
      if (border) fill = u + v > 0 ? edge : dark;
    }
    t.put(x, y, fill);
  }
  let target = cells[0];
  let bestDistance = Infinity;
  for (const cell of cells) {
    const distance = Math.hypot(cell[0] - (centerX - halfWidth * 0.35), cell[1] - (centerY - halfHeight * 0.35));
    if (distance < bestDistance) {
      bestDistance = distance;
      target = cell;
    }
  }
  t.put(target[0], target[1], shade(color, 0.85));
}

function flecks(t) {
  const total = scaled(40, t, 8);
  for (let index = 0; index < total; index += 1) {
    const { x, y } = spot(t, 2);
    const radius = between(t.random, 0.9, 1.9) * Math.max(0.8, t.s);
    drawShape(t, ellipse(t.random, x, y, radius, radius * 0.85), t.color);
  }
}

function nuggets(t) {
  const small = scaled(10, t, 4);
  for (let index = 0; index < small; index += 1) {
    const { x, y } = spot(t, 2);
    const radius = between(t.random, 1, 1.7) * Math.max(0.8, t.s);
    drawShape(t, ellipse(t.random, x, y, radius, radius), t.color);
  }
  const total = scaled(9, t, 4);
  for (let index = 0; index < total; index += 1) {
    const { x, y } = spot(t, 4);
    const radius = between(t.random, 2.2, 4) * Math.max(0.5, t.s);
    drawShape(t, ellipse(t.random, x, y, radius, radius * 0.8), t.color);
  }
}

function chunks(t) {
  const total = scaled(8, t, 4);
  for (let index = 0; index < total; index += 1) {
    const { x, y } = spot(t, 5);
    const length = between(t.random, 5.5, 9) * Math.max(0.5, t.s);
    const width = between(t.random, 3.5, 5.5) * Math.max(0.5, t.s);
    drawShape(t, rotatedRect(x, y, length, width, t.random() * Math.PI, 0.3), t.color);
  }
}

function drawVein(t, vertical, start, cross, length, sign, depth, glowing) {
  let current = cross;
  const slope = t.random() < 0.5 ? -1 : 1;
  const light = shade(t.color, 0.5);
  const dark = shade(t.color, -0.38);
  const halo = css(t.color, 0.3);
  for (let step = 0; step < length; step += 1) {
    const along = start + step * sign;
    const roll = t.random();
    if (roll < 0.3) current += slope;
    else if (roll < 0.42) current -= slope;
    const plot = (offset, color) => {
      if (vertical) t.put(current + offset, along, color);
      else t.put(along, current + offset, color);
    };
    if (glowing) {
      plot(-2, halo);
      plot(3, halo);
    }
    plot(2, "rgba(0,0,0,0.35)");
    plot(-1, light);
    plot(0, t.color);
    plot(1, dark);
    if (step % 6 === 0) plot(0, shade(t.color, 0.7));
    if (depth > 0 && step > 3 && t.random() < 0.05) {
      drawVein(t, !vertical, current, along, Math.round(length * 0.45), t.random() < 0.5 ? 1 : -1, depth - 1, glowing);
    }
  }
}

function veins(t, glowing) {
  const count = Math.max(2, Math.round(3 * t.amount));
  for (let index = 0; index < count; index += 1) {
    const vertical = t.random() < 0.3;
    const forward = t.random() < 0.5;
    const low = vertical ? 4 : t.minY + 3;
    const cross = whole(t.random, Math.min(low, t.size - 5), t.size - 5);
    drawVein(t, vertical, forward ? 0 : t.size - 1, cross, t.size, forward ? 1 : -1, 1, glowing);
  }
}

function crystals(t) {
  const clusters = Math.max(3, Math.round(3 * t.amount));
  for (let cluster = 0; cluster < clusters; cluster += 1) {
    const centerX = t.size * (0.2 + (0.6 * cluster) / (clusters - 1)) + between(t.random, -2, 2);
    const baseY = between(t.random, t.size * 0.5, t.size - 3);
    const count = whole(t.random, 2, 3);
    const shards = [];
    for (let index = 0; index < count; index += 1) {
      const width = 2 * Math.max(1, Math.round(between(t.random, 1.2, 2.2) * Math.max(1, t.s))) + 1;
      shards.push({
        width,
        height: Math.max(width + 4, Math.round(between(t.random, 9, 15) * t.s)),
        lean: between(t.random, -0.22, 0.22),
        x: centerX + (index - (count - 1) / 2) * between(t.random, width * 0.7, width * 1.1),
        y: baseY + between(t.random, -2, 2) * t.s,
        tint: between(t.random, -0.1, 0.16),
      });
    }
    shards.sort((a, b) => a.y - b.y);
    for (const item of shards) {
      drawShape(t, shard(item.x, item.y, item.width, item.height, item.lean), shade(t.color, item.tint), "facet");
    }
  }
  const chips = scaled(3, t, 2);
  for (let index = 0; index < chips; index += 1) {
    const { x, y } = spot(t, 4);
    const height = Math.max(5, Math.round(between(t.random, 5, 7) * t.s));
    drawShape(t, shard(x, y + height / 2, 3, height, between(t.random, -0.2, 0.2)), shade(t.color, between(t.random, -0.1, 0.15)), "facet");
  }
}

function gems(t) {
  const total = scaled(9, t, 5);
  for (let index = 0; index < total; index += 1) {
    const point = spot(t, 5);
    const x = Math.round(point.x);
    const y = Math.round(point.y);
    const radius = Math.max(1.6, between(t.random, 2.4, 3.8) * t.s);
    for (const [cellX, cellY] of diamond(x, y, radius + 1.4)) t.put(cellX, cellY, "rgba(0,0,0,0.45)");
    drawShape(t, diamond(x, y, radius), t.color, "facet");
  }
}

function pearls(t) {
  const total = scaled(10, t, 5);
  for (let index = 0; index < total; index += 1) {
    const { x, y } = spot(t, 4);
    const radius = between(t.random, 1.8, 3) * Math.max(0.6, t.s);
    for (const [cellX, cellY] of ellipse(t.random, x, y, radius + 1.3, radius + 1.3)) {
      t.put(cellX, cellY, css(t.color, 0.28));
    }
    drawShape(t, ellipse(t.random, x, y, radius, radius), t.color);
    t.put(x - radius * 0.45, y - radius * 0.45, "rgba(255,255,255,0.9)");
  }
}

function runes(t) {
  const unit = Math.max(1, Math.round(t.size / 16));
  const count = Math.max(3, Math.round(4 * t.amount * t.s));
  for (let index = 0; index < count; index += 1) {
    const glyph = RUNES[whole(t.random, 0, RUNES.length - 1)];
    const width = 3 * unit;
    const height = 5 * unit;
    const x = Math.round(between(t.random, 3 + unit, Math.max(4 + unit, t.size - width - 3 - unit)));
    const y = Math.round(between(t.random, t.minY + 2 + unit, Math.max(t.minY + 3 + unit, t.size - height - 3 - unit)));
    for (let offsetY = -unit; offsetY < height + unit; offsetY += 1) {
      for (let offsetX = -unit; offsetX < width + unit; offsetX += 1) t.put(x + offsetX, y + offsetY, "rgba(0,0,0,0.5)");
    }
    const halo = css(t.color, 0.25);
    glyph.forEach((row, glyphY) => {
      [...row].forEach((cell, glyphX) => {
        if (cell !== "1") return;
        for (let offsetY = -1; offsetY <= unit; offsetY += 1) {
          for (let offsetX = -1; offsetX <= unit; offsetX += 1) {
            t.put(x + glyphX * unit + offsetX, y + glyphY * unit + offsetY, halo);
          }
        }
      });
    });
    glyph.forEach((row, glyphY) => {
      [...row].forEach((cell, glyphX) => {
        if (cell !== "1") return;
        for (let offsetY = 0; offsetY < unit; offsetY += 1) {
          for (let offsetX = 0; offsetX < unit; offsetX += 1) {
            t.put(x + glyphX * unit + offsetX, y + glyphY * unit + offsetY, t.color);
          }
        }
      });
    });
  }
}

function speckles(t) {
  const total = Math.max(10, Math.round(t.size * t.size * 0.11 * t.amount));
  const tones = [t.color, shade(t.color, 0.4), shade(t.color, -0.3)];
  for (let index = 0; index < total; index += 1) {
    const { x, y } = spot(t, 1);
    t.put(x, y, tones[whole(t.random, 0, 2)]);
    if (t.random() < 0.25) t.put(x + 1, y, tones[0]);
  }
  const glints = Math.max(2, Math.round(3 * t.amount * t.s));
  for (let index = 0; index < glints; index += 1) {
    const { x, y } = spot(t, 3);
    t.put(x, y, shade(t.color, 0.9));
    for (const [offsetX, offsetY] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) t.put(x + offsetX, y + offsetY, shade(t.color, 0.45));
  }
}

function layers(t) {
  const bands = Math.max(3, Math.round(4 * t.amount * t.s + 0.5));
  const thickness = Math.max(1, Math.round(1.6 * t.s));
  const light = shade(t.color, 0.45);
  const dark = shade(t.color, -0.38);
  for (let band = 0; band < bands; band += 1) {
    const baseY = between(t.random, t.minY + 2, t.size - 4);
    const phase = t.random() * 6;
    for (let x = 1; x < t.size - 1; x += 1) {
      if (t.random() < 0.16) continue;
      const y = baseY + Math.sin((x / Math.max(0.5, t.s)) * 0.45 + phase) * 1.3 * t.s;
      for (let row = 0; row < thickness; row += 1) t.put(x, y + row, row === 0 ? light : t.color);
      t.put(x, y + thickness, dark);
    }
  }
}

function geode(t) {
  const radius = Math.max(2.5, between(t.random, 5.8, 7.4) * t.s);
  const centerX = between(t.random, radius + 2, Math.max(radius + 3, t.size - radius - 2));
  const centerY = between(t.random, t.minY + radius + 1, Math.max(t.minY + radius + 2, t.size - radius - 2));
  const rim = shade(t.dark, -0.35);
  for (let y = Math.floor(centerY - radius); y <= Math.ceil(centerY + radius); y += 1) {
    for (let x = Math.floor(centerX - radius); x <= Math.ceil(centerX + radius); x += 1) {
      const distance = Math.hypot(x - centerX, y - centerY);
      if (distance > radius) continue;
      let color;
      if (distance > radius - 1.5) {
        color = x - centerX + (y - centerY) < 0 ? shade(t.base, 0.12) : rim;
      } else if (distance > radius - 3.6) {
        const roll = t.random();
        color = roll < 0.35 ? shade(t.color, 0.45) : roll < 0.55 ? shade(t.color, -0.3) : t.color;
      } else {
        color = t.random() < 0.16 ? shade(t.color, 0.7) : shade(t.color, -0.72);
      }
      t.put(x, y, color);
    }
  }
  const splinters = scaled(8, t, 4);
  for (let index = 0; index < splinters; index += 1) {
    const { x, y } = spot(t, 3);
    if (Math.hypot(x - centerX, y - centerY) < radius + 1) continue;
    const size = Math.max(1, between(t.random, 1.2, 2.2) * Math.max(0.8, t.s));
    drawShape(t, diamond(Math.round(x), Math.round(y), size), t.color, "facet");
  }
}

function caps(t) {
  const total = scaled(6, t, 3);
  for (let index = 0; index < total; index += 1) {
    const { x, y } = spot(t, 5);
    const radiusX = between(t.random, 2.8, 4.2) * Math.max(0.6, t.s);
    const radiusY = radiusX * 0.7;
    const stemWidth = Math.max(1, Math.round(1.6 * t.s));
    const stemHeight = Math.max(2, Math.round(3.2 * t.s));
    const stem = [];
    for (let offsetY = 0; offsetY <= stemHeight; offsetY += 1) {
      for (let offsetX = -Math.floor(stemWidth / 2); offsetX <= Math.floor(stemWidth / 2); offsetX += 1) {
        stem.push([Math.round(x) + offsetX, Math.round(y) + offsetY]);
      }
    }
    drawShape(t, stem, CREAM);
    drawShape(t, ellipse(t.random, x, y, radiusX, radiusY).filter((cell) => cell[1] <= y), t.color);
    t.put(x - radiusX * 0.4, y - radiusY * 0.5, shade(t.color, 0.8));
    t.put(x + radiusX * 0.3, y - radiusY * 0.3, shade(t.color, 0.8));
  }
}

export const PATTERNS = {
  flecks,
  nuggets,
  chunks,
  veins: (t) => veins(t, false),
  glow: (t) => veins(t, true),
  crystals,
  gems,
  pearls,
  orbs: pearls,
  runes,
  speckles,
  layers,
  geode,
  caps,
};