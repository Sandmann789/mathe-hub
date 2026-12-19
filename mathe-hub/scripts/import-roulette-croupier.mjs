/**
 * Stellt die Maestro-Posen frei und schreibt WebP mit Alpha.
 * Aufruf: node scripts/import-roulette-croupier.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = "C:/Users/frede/.cursor/projects/c-Users-frede-Documents-mathe-hub/assets";
const outDir = join(root, "public", "casino", "roulette", "assets", "croupier");
const previewDir = join(root, ".tmp-croupier-preview");

const POSES = [
  { id: "idle", file: "image-51d16cd7-202f-4d29-af35-09cef659dc8e.png", knockout: null },
  { id: "place_bets", file: "image-6220b15c-ee9b-4bd7-803d-300659628fa1.png", knockout: null },
  { id: "no_more_bets", file: "image-089a1766-986f-45a2-9f35-fe1b97d2f9a1.png", knockout: null },
  { id: "suspense", file: "image-12ee7450-c28d-4331-9f06-c3308e686e61.png", knockout: null },
  { id: "win_small", file: "image-9173caff-db52-4859-aaa6-019b60757ecc.png", knockout: null },
  { id: "win_big", file: "image-9a54ee90-e3e1-47d9-adc5-d45d0f28afab.png", knockout: null },
  { id: "loss", file: "image-95beacbc-c2da-415a-9dda-3f88b42699cf.png", knockout: null },
  { id: "zero", file: "image-382b8233-5c05-419c-835e-8227434026b0.png", knockout: "white" },
  { id: "welcome", file: "image-d4aec2d7-5aeb-42bf-b04f-c2dd7e5a5ca5.png", knockout: null },
  { id: "waiting", file: "image-e73b6cf9-30bc-4f45-9b36-bac56e210aed.png", knockout: null },
  { id: "spinning", file: "image-1dffda68-65eb-46a7-a529-a20ad67869e7.png", knockout: "black" },
  { id: "broke", file: "image-11033865-4ad8-47cf-ba86-4bf11dc6842b.png", knockout: "black" },
  { id: "break", file: "image-ec902b3c-0c4d-440a-9200-2edf0acdefee.png", knockout: "black" },
  { id: "rake", file: "image-b5b61226-6b86-497d-afd5-ae8791e66c23.png", knockout: "black" },
];

function idx(x, y, w) {
  return (y * w + x) * 4;
}

function lum(r, g, b) {
  return (r + g + b) / 3;
}

function isBlackBg(r, g, b, loose = false) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (loose) return max <= 38 && max - min <= 18;
  return max <= 26 && max - min <= 14;
}

function isWhiteBg(r, g, b, loose = false) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (loose) return min >= 228 && max - min <= 22;
  return min >= 242 && max - min <= 14;
}

function floodBackground(data, w, h, mode) {
  const bg = new Uint8Array(w * h);
  const queue = [];
  const match = mode === "white" ? isWhiteBg : isBlackBg;

  const tryPush = (x, y, loose) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = y * w + x;
    if (bg[p]) return;
    const i = p * 4;
    if (!match(data[i], data[i + 1], data[i + 2], loose)) return;
    bg[p] = 1;
    queue.push(p);
  };

  for (let x = 0; x < w; x++) {
    tryPush(x, 0, false);
    tryPush(x, h - 1, false);
  }
  for (let y = 0; y < h; y++) {
    tryPush(0, y, false);
    tryPush(w - 1, y, false);
  }

  while (queue.length) {
    const p = queue.pop();
    const x = p % w;
    const y = (p - x) / w;
    tryPush(x + 1, y, true);
    tryPush(x - 1, y, true);
    tryPush(x, y + 1, true);
    tryPush(x, y - 1, true);
  }

  return bg;
}

function dilateMask(mask, w, h, radius) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          if (dx * dx + dy * dy > radius * radius) continue;
          out[ny * w + nx] = 1;
        }
      }
    }
  }
  return out;
}

function erodeMask(mask, w, h, radius) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let keep = 1;
      for (let dy = -radius; dy <= radius && keep; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx * dx + dy * dy > radius * radius) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || !mask[ny * w + nx]) {
            keep = 0;
            break;
          }
        }
      }
      out[y * w + x] = keep;
    }
  }
  return out;
}

function silhouetteBackground(data, w, h) {
  const edge = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      const max = Math.max(data[i], data[i + 1], data[i + 2]);
      if (max > 46) {
        edge[y * w + x] = 1;
        continue;
      }
      let contrast = 0;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const j = ((y + dy) * w + (x + dx)) * 4;
        contrast = Math.max(
          contrast,
          Math.abs(data[i] - data[j]) + Math.abs(data[i + 1] - data[j + 1]) + Math.abs(data[i + 2] - data[j + 2]),
        );
      }
      if (contrast > 16) edge[y * w + x] = 1;
    }
  }

  const closed = erodeMask(dilateMask(edge, w, h, 4), w, h, 3);
  const outside = new Uint8Array(w * h);
  const queue = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = y * w + x;
    if (outside[p] || closed[p]) return;
    outside[p] = 1;
    queue.push(p);
  };
  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }
  while (queue.length) {
    const p = queue.pop();
    const x = p % w;
    const y = (p - x) / w;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }

  const bg = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    const max = Math.max(data[i], data[i + 1], data[i + 2]);
    // Außenbereich bleibt Hintergrund. Helle Details wie Dampf oder Bewegungslinien bleiben.
    bg[p] = outside[p] && max <= 46 ? 1 : 0;
  }
  return bg;
}

function refineBlackMatte(data, bg, w, h) {
  const foreground = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) foreground[p] = bg[p] ? 0 : 1;
  const core = erodeMask(foreground, w, h, 2);
  const halo = dilateMask(core, w, h, 3);
  const out = Buffer.alloc(data.length);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const max = Math.max(r, g, b);

      if (core[p]) {
        out[i] = r;
        out[i + 1] = g;
        out[i + 2] = b;
        out[i + 3] = 255;
        continue;
      }

      if (!halo[p] || max <= 8) {
        out[i + 3] = 0;
        continue;
      }

      const alpha = Math.round(Math.min(1, Math.max(0, (max - 8) / 42)) * 255);
      out[i + 3] = alpha;
      if (alpha > 0) {
        const t = Math.max(alpha / 255, 0.4);
        out[i] = Math.min(255, Math.round(r / t));
        out[i + 1] = Math.min(255, Math.round(g / t));
        out[i + 2] = Math.min(255, Math.round(b / t));
      }
    }
  }
  return out;
}

function knockout(data, w, h, mode) {
  if (mode === "black") {
    return refineBlackMatte(data, silhouetteBackground(data, w, h), w, h);
  }
  const bg = floodBackground(data, w, h, mode);
  const out = Buffer.from(data);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      if (bg[p]) {
        out[i + 3] = 0;
        continue;
      }

      let near = false;
      for (let dy = -2; dy <= 2 && !near; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          if (bg[ny * w + nx]) {
            near = true;
            break;
          }
        }
      }
      if (!near) {
        out[i + 3] = 255;
        continue;
      }

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      let alpha = 255;
      if (mode === "black") {
        const darkness = Math.max(r, g, b);
        alpha = Math.round(Math.min(1, Math.max(0, (darkness - 10) / 46)) * 255);
      } else {
        const whiteness = Math.min(r, g, b);
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        const fade = Math.min(1, Math.max(0, (252 - whiteness) / 28 + sat / 40));
        alpha = Math.round(fade * 255);
      }
      out[i + 3] = alpha;
      if (alpha > 0 && alpha < 250) {
        // Farbsaum Richtung Motiv ziehen, damit kein heller/dunkler Rand bleibt.
        const t = alpha / 255;
        if (mode === "black") {
          out[i] = Math.min(255, Math.round(r / Math.max(t, 0.35)));
          out[i + 1] = Math.min(255, Math.round(g / Math.max(t, 0.35)));
          out[i + 2] = Math.min(255, Math.round(b / Math.max(t, 0.35)));
        } else {
          out[i] = Math.max(0, Math.round((r - 255 * (1 - t)) / Math.max(t, 0.35)));
          out[i + 1] = Math.max(0, Math.round((g - 255 * (1 - t)) / Math.max(t, 0.35)));
          out[i + 2] = Math.max(0, Math.round((b - 255 * (1 - t)) / Math.max(t, 0.35)));
        }
      }
    }
  }

  return out;
}

function defringeAlpha(data, w, h) {
  const out = Buffer.from(data);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = idx(x, y, w);
      const a = data[i + 3];
      if (a === 0) continue;
      let transparentNeighbors = 0;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        if (data[idx(x + dx, y + dy, w) + 3] < 12) transparentNeighbors++;
      }
      if (!transparentNeighbors) continue;
      const darkness = Math.max(data[i], data[i + 1], data[i + 2]);
      if (a < 240 && darkness < 40) {
        out[i + 3] = Math.round(a * (darkness / 40));
      }
    }
  }
  return out;
}

function contentBounds(data, w, h, pad = 8) {
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[idx(x, y, w) + 3] < 16) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX) return { left: 0, top: 0, width: w, height: h };
  const left = Math.max(0, minX - pad);
  const top = Math.max(0, minY - pad);
  const right = Math.min(w - 1, maxX + pad);
  const bottom = Math.min(h - 1, maxY + pad);
  return { left, top, width: right - left + 1, height: bottom - top + 1 };
}

async function writePreview(name, rgba, w, h) {
  const bg = Buffer.alloc(w * h * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
    const a = rgba[i + 3] / 255;
    bg[j] = Math.round(rgba[i] * a + 40 * (1 - a));
    bg[j + 1] = Math.round(rgba[i + 1] * a + 180 * (1 - a));
    bg[j + 2] = Math.round(rgba[i + 2] * a + 90 * (1 - a));
  }
  await sharp(bg, { raw: { width: w, height: h, channels: 3 } })
    .resize({ height: 480 })
    .png()
    .toFile(join(previewDir, `${name}-clean.png`));
}

mkdirSync(outDir, { recursive: true });
mkdirSync(previewDir, { recursive: true });

const report = [];

for (const pose of POSES) {
  const input = join(srcDir, pose.file);
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let rgba = Buffer.from(data);
  if (pose.knockout) rgba = knockout(rgba, info.width, info.height, pose.knockout);
  else rgba = defringeAlpha(rgba, info.width, info.height);

  const bounds = contentBounds(rgba, info.width, info.height, 10);
  const cropped = await sharp(rgba, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .extract(bounds)
    .resize({ height: 900, withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const cleaned = pose.knockout
    ? cropped.data
    : defringeAlpha(cropped.data, cropped.info.width, cropped.info.height);

  await writePreview(pose.id, cleaned, cropped.info.width, cropped.info.height);

  const webp = await sharp(cleaned, {
    raw: { width: cropped.info.width, height: cropped.info.height, channels: 4 },
  })
    .webp({ quality: 86, alphaQuality: 90, effort: 5 })
    .toBuffer();

  writeFileSync(join(outDir, `${pose.id}.webp`), webp);

  let opaque = 0;
  let transparent = 0;
  let edgeOpaque = 0;
  const cw = cropped.info.width;
  const ch = cropped.info.height;
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const a = cleaned[idx(x, y, cw) + 3];
      if (a < 8) transparent++;
      else opaque++;
      if ((x === 0 || y === 0 || x === cw - 1 || y === ch - 1) && a > 20) edgeOpaque++;
    }
  }

  report.push({
    id: pose.id,
    knockout: pose.knockout || "alpha",
    size: `${cw}x${ch}`,
    bytes: webp.length,
    transparentPct: Math.round((transparent / (cw * ch)) * 100),
    edgeOpaque,
  });
}

console.log(JSON.stringify(report, null, 2));
