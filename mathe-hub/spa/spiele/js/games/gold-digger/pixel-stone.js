import { mix, parseHex, shade } from "./pixel-color.js";

const MOSS = [
  [79, 122, 53],
  [111, 160, 72],
  [51, 86, 31],
];
const FROST = [
  [234, 246, 255],
  [191, 224, 245],
];

function toneColor(t, value) {
  if (value < 0.3) return mix(t.base, t.dark, 0.55);
  if (value > 0.72) return mix(t.base, t.light, 0.55);
  return t.base;
}

function jitter(t, color) {
  const roll = t.random();
  if (roll < 0.05) return shade(color, 0.14);
  if (roll < 0.1) return shade(color, -0.14);
  return color;
}

function fillNoise(t) {
  for (let y = 0; y < t.size; y += 1) {
    for (let x = 0; x < t.size; x += 1) {
      const noise = t.random();
      t.raw(x, y, noise < 0.16 ? t.dark : noise > 0.88 ? t.light : t.base);
    }
  }
}

function fillCells(t, options) {
  const count = Math.max(4, Math.round(options.count * t.s * t.s));
  const points = Array.from({ length: count }, () => ({
    x: t.random() * t.size,
    y: t.random() * t.size,
    tone: t.random(),
  }));
  const gap = Math.max(0.7, options.gap * t.s);
  const glow = options.glow ? parseHex(options.glow) : null;
  const gapColor = glow ?? shade(t.dark, -0.4);
  for (let y = 0; y < t.size; y += 1) {
    for (let x = 0; x < t.size; x += 1) {
      let best = Infinity;
      let second = Infinity;
      let nearest = points[0];
      for (const point of points) {
        const dx = x - point.x;
        const dy = y - point.y;
        const distance = options.angular
          ? Math.max(Math.abs(dx * 0.9 + dy * 0.4), Math.abs(dy * 0.9 - dx * 0.4))
          : Math.hypot(dx, dy);
        if (distance < best) {
          second = best;
          best = distance;
          nearest = point;
        } else if (distance < second) {
          second = distance;
        }
      }
      const edge = second - best;
      if (edge < gap) {
        t.raw(x, y, gapColor);
        continue;
      }
      let color = jitter(t, toneColor(t, nearest.tone));
      if (glow && edge < gap + 1.2) color = mix(color, glow, 0.35);
      else if (!glow && edge < gap + 1.4) {
        color = x - nearest.x + (y - nearest.y) < 0 ? shade(color, 0.18) : shade(color, -0.22);
      }
      t.raw(x, y, color);
    }
  }
}

function fillStrata(t, options) {
  const period = t.size / options.bands;
  const phase = t.random() * 6;
  const tones = Array.from({ length: options.bands + 3 }, () => t.random());
  const scale = Math.max(0.5, t.s);
  for (let y = 0; y < t.size; y += 1) {
    for (let x = 0; x < t.size; x += 1) {
      const wave = Math.sin((x / scale) * 0.35 + phase) * 1.4 * t.s + Math.sin((x / scale) * 0.9) * 0.5 * t.s;
      const shifted = y + wave;
      const band = Math.floor(shifted / period);
      const within = shifted - band * period;
      const tone = tones[((band % tones.length) + tones.length) % tones.length];
      let color = toneColor(t, tone);
      if (within < 1) color = shade(color, -0.25);
      else if (within < 2) color = shade(color, 0.12);
      t.raw(x, y, jitter(t, color));
    }
  }
}

function fillBricks(t, options) {
  const rowHeight = Math.max(3, Math.round(t.size / options.rows));
  const brickWidth = Math.round(rowHeight * 2.4);
  const mortar = Math.max(1, Math.round(t.s));
  const mortarColor = shade(t.dark, -0.4);
  const tones = new Map();
  for (let y = 0; y < t.size; y += 1) {
    for (let x = 0; x < t.size; x += 1) {
      const row = Math.floor(y / rowHeight);
      const rowY = y - row * rowHeight;
      const shift = row % 2 === 0 ? 0 : Math.round(brickWidth / 2);
      const shiftedX = x + shift;
      const column = Math.floor(shiftedX / brickWidth);
      const brickX = shiftedX - column * brickWidth;
      if (rowY < mortar || brickX < mortar) {
        t.raw(x, y, mortarColor);
        continue;
      }
      const key = row * 100 + column;
      if (!tones.has(key)) tones.set(key, t.random());
      let color = toneColor(t, tones.get(key));
      if (rowY < mortar + 1) color = shade(color, 0.2);
      else if (rowY >= rowHeight - 1) color = shade(color, -0.2);
      if (brickX < mortar + 1) color = shade(color, 0.1);
      t.raw(x, y, jitter(t, color));
    }
  }
}

function fillSmooth(t) {
  const period = Math.round(t.size * 0.7);
  for (let y = 0; y < t.size; y += 1) {
    for (let x = 0; x < t.size; x += 1) {
      const depth = y / t.size;
      let color = mix(t.light, t.base, Math.min(1, depth * 1.4));
      color = mix(color, t.dark, depth * 0.2);
      const streak = (x + y) % period;
      if (streak < 2.2 * t.s) color = shade(color, 0.22);
      else if (streak < 3.4 * t.s) color = shade(color, 0.08);
      if ((x + y + Math.round(period / 2)) % period < 1.2 * t.s) color = shade(color, 0.12);
      if (t.random() < 0.03) color = shade(color, -0.2);
      t.raw(x, y, color);
    }
  }
}

function fillPorous(t) {
  fillNoise(t);
  const holes = Math.max(2, Math.round(9 * t.s * t.s));
  const size = Math.max(1, Math.round(t.s * 1.5));
  for (let index = 0; index < holes; index += 1) {
    const x = Math.floor(t.random() * (t.size - size - 2)) + 1;
    const y = Math.floor(t.random() * (t.size - size - 2)) + 1;
    for (let offsetY = 0; offsetY < size; offsetY += 1) {
      for (let offsetX = 0; offsetX < size; offsetX += 1) t.raw(x + offsetX, y + offsetY, shade(t.dark, -0.45));
    }
    for (let offsetX = 0; offsetX <= size; offsetX += 1) t.raw(x + offsetX, y + size, shade(t.light, 0.1));
  }
}

const KINDS = {
  noise: fillNoise,
  cells: fillCells,
  strata: fillStrata,
  bricks: fillBricks,
  smooth: fillSmooth,
  porous: fillPorous,
};

function overlayMoss(t) {
  const blobs = Math.max(2, Math.round(7 * t.s * t.s));
  for (let index = 0; index < blobs; index += 1) {
    const centerX = t.random() * t.size;
    const centerY = t.random() < 0.6 ? t.random() * t.size * 0.4 : t.random() * t.size;
    const radius = (1.8 + t.random() * 2.4) * Math.max(0.5, t.s);
    for (let y = Math.floor(centerY - radius - 1); y <= Math.ceil(centerY + radius + 1); y += 1) {
      for (let x = Math.floor(centerX - radius - 1); x <= Math.ceil(centerX + radius + 1); x += 1) {
        if (Math.hypot(x - centerX, y - centerY) > radius + (t.random() - 0.5)) continue;
        const roll = t.random();
        t.put(x, y, MOSS[roll < 0.2 ? 1 : roll < 0.35 ? 2 : 0]);
      }
    }
  }
}

function overlayFrost(t) {
  for (let x = 1; x < t.size - 1; x += 1) {
    const depth = 1 + Math.floor(t.random() * 3 * Math.max(1, t.s));
    for (let y = 1; y <= depth; y += 1) t.put(x, y, FROST[y === 1 ? 0 : 1]);
  }
}

function overlaySoot(t) {
  for (let y = 1; y < t.size - 1; y += 1) {
    const alpha = (y / t.size - 0.5) * 0.3;
    if (alpha <= 0) continue;
    for (let x = 1; x < t.size - 1; x += 1) {
      if (t.random() < 0.75) t.put(x, y, `rgba(0,0,0,${alpha.toFixed(2)})`);
    }
  }
}

function overlayCracks(t) {
  const lines = Math.max(1, Math.round(2 * t.s));
  for (let line = 0; line < lines; line += 1) {
    let x = t.random() * t.size;
    let y = t.random() * t.size * 0.3;
    for (let step = 0; step < t.size * 0.8; step += 1) {
      y += 1;
      const roll = t.random();
      x += roll < 0.4 ? -1 : roll < 0.8 ? 0 : 1;
      t.put(x, y, "rgba(0,0,0,0.5)");
      t.put(x + 1, y, "rgba(255,255,255,0.1)");
    }
  }
}

const OVERLAYS = {
  moss: overlayMoss,
  frost: overlayFrost,
  soot: overlaySoot,
  cracks: overlayCracks,
};

export function drawStone(t, stone) {
  KINDS[stone.kind](t, stone);
  for (const name of stone.overlays ?? []) OVERLAYS[name](t);
}