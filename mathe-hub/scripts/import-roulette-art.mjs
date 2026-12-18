/**
 * Importiert Roulette-Kunst aus dem Workspace-Assets-Ordner:
 * JPG → WebP (gute Qualität), Checkerboard → echtes Alpha, Zielgrößen, Aliase, assets.json.
 *
 * Aufruf: npm run import:roulette-art
 * Quelle: ../assets (Repo-Root) oder ROULETTE_ART_SRC
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const assetsRoot = join(root, "public", "casino", "roulette", "assets");
const defaultSrc = join(root, "..", "assets");
const cursorSrc = join(
  process.env.USERPROFILE || "",
  ".cursor",
  "projects",
  "c-Users-frede-Documents-mathe-hub",
  "assets",
);
const srcRoot = process.env.ROULETTE_ART_SRC || (existsSync(defaultSrc) ? defaultSrc : cursorSrc);

/** @type {Array<{ key: string, exclude?: RegExp, outs: string[], maxW: number, maxH: number, alpha: boolean, circle?: boolean, format?: 'webp'|'jpeg', quality?: number }>} */
const JOBS = [
  { key: "emerald-felt-seamless-tile", outs: ["textures/felt.webp", "textures/felt-emerald.webp"], maxW: 2048, maxH: 2048, alpha: false },
  { key: "burgundy-leather-rail-strip", outs: ["textures/rail.webp", "textures/leather-rail.webp", "ui/leather-rail.webp"], maxW: 2048, maxH: 256, alpha: false, bandCrop: true },
  { key: "antique-gold-ornament-trim-strip", outs: ["textures/trim_gold.webp", "textures/gold-trim.webp", "ui/gold-trim.webp"], maxW: 2048, maxH: 256, alpha: false, bandCrop: true },
  { key: "private-casino-salon-blurred-backdrop-portrait", outs: ["textures/background_mobile.webp", "ui/salon-backdrop-portrait.webp"], maxW: 1080, maxH: 1920, alpha: false },
  { key: "private-casino-salon-blurred-backdrop", exclude: /backdrop-portrait/i, outs: ["textures/background_desktop.webp", "ui/salon-backdrop.webp"], maxW: 2560, maxH: 1440, alpha: false },
  { key: "roulette-chip-1-ivory", outs: ["chips/chip_1.webp", "chips/chip-1.webp"], maxW: 512, maxH: 512, alpha: true, circle: true },
  { key: "roulette-chip-5-crimson", outs: ["chips/chip_5.webp", "chips/chip-5.webp"], maxW: 512, maxH: 512, alpha: true, circle: true },
  { key: "roulette-chip-10-royal-blue", outs: ["chips/chip_10.webp", "chips/chip-10.webp"], maxW: 512, maxH: 512, alpha: true, circle: true },
  { key: "roulette-chip-25-forest-green", outs: ["chips/chip_25.webp", "chips/chip-25.webp"], maxW: 512, maxH: 512, alpha: true, circle: true },
  { key: "roulette-chip-100-jet-black", outs: ["chips/chip_100.webp", "chips/chip-100.webp"], maxW: 512, maxH: 512, alpha: true, circle: true },
  { key: "roulette-chip-500-deep-purple", outs: ["chips/chip_500.webp", "chips/chip-500.webp"], maxW: 512, maxH: 512, alpha: true, circle: true },
  { key: "roulette-chip-1000-gold-orange", outs: ["chips/chip_1000.webp", "chips/chip-1000.webp"], maxW: 512, maxH: 512, alpha: true, circle: true },
  { key: "casino-chip-edge-white-dark-red-strip", outs: ["chips/chip_side.webp", "ui/chip-edge.webp"], maxW: 2048, maxH: 256, alpha: false, bandCrop: true },
  { key: "dark-mahogany-veneer-seamless-tile", outs: ["wheel/wheel_wood.webp", "textures/mahogany.webp"], maxW: 2048, maxH: 2048, alpha: false },
  { key: "brushed-antique-brass-seamless-tile", outs: ["wheel/wheel_metal.webp", "textures/brass.webp"], maxW: 2048, maxH: 2048, alpha: false },
  { key: "roulette-wheel-central-cone-hub", outs: ["wheel/wheel_center.webp", "wheel/cone-hub.webp"], maxW: 1024, maxH: 1024, alpha: true, circle: true },
  { key: "roulette-ball-ivory-equirect-texture", outs: ["ball/ball.webp", "ball/ball-equirect.webp"], maxW: 1024, maxH: 512, alpha: false },
  { key: "casino-salon-equirect-360-panorama-16x9", outs: ["env/env-16x9.jpg"], maxW: 2560, maxH: 1440, alpha: false, format: "jpeg", quality: 88 },
  { key: "casino-salon-equirect-360-panorama", exclude: /16x9/i, outs: ["env/env.jpg"], maxW: 4096, maxH: 2048, alpha: false, format: "jpeg", quality: 90 },
  { key: "menu-window-frame-antique-gold", outs: ["ui/panel_frame.webp"], maxW: 1024, maxH: 1024, alpha: true },
  { key: "ornamental-golden-banner-ribbon", outs: ["ui/banner_win.webp"], maxW: 1536, maxH: 512, alpha: true },
  { key: "soft-golden-four-point-sparkle", outs: ["ui/sparkle.webp"], maxW: 512, maxH: 512, alpha: true },
  { key: "golden-coin-blank-face", outs: ["ui/coin.webp"], maxW: 512, maxH: 512, alpha: true },
];

const LEGACY_PLACEHOLDERS = [
  "textures/felt-emerald.png",
  "textures/mahogany.png",
  "textures/brass.png",
  "chips/chip-1.png",
  "chips/chip-5.png",
  "chips/chip-10.png",
  "chips/chip-25.png",
  "chips/chip-100.png",
  "chips/chip-500.png",
  "chips/chip-1000.png",
  "chips/chip-1.jpg",
  "chips/chip-5.jpg",
  "chips/chip-10.jpg",
  "chips/chip-25.jpg",
  "chips/chip-100.jpg",
  "chips/chip-500.jpg",
  "chips/chip-1000.jpg",
  "wheel/cone-hub.png",
  "wheel/cone-hub.jpg",
  "ball/ball-equirect.png",
  "ball/ball-equirect.jpg",
  "ui/gold-trim.png",
  "ui/gold-trim.jpg",
  "ui/leather-rail.png",
  "ui/leather-rail.jpg",
  "ui/chip-edge.png",
  "ui/chip-edge.jpg",
  "ui/salon-backdrop.png",
  "ui/salon-backdrop.jpg",
  "ui/salon-backdrop-portrait.png",
  "ui/salon-backdrop-portrait.jpg",
  "textures/felt-emerald.jpg",
  "textures/mahogany.jpg",
  "textures/brass.jpg",
];

function listSourceFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    if (!statSync(abs).isFile()) continue;
    if (!/\.(jpe?g|png|webp)$/i.test(name)) continue;
    out.push({ name, abs });
  }
  return out;
}

function isCleanName(name) {
  return /^[a-z0-9-]+\.(jpe?g|png|webp)$/i.test(name);
}

function pickSource(files, key, exclude) {
  const needle = key.toLowerCase();
  const candidates = files.filter((f) => {
    const n = f.name.toLowerCase();
    if (!n.includes(needle)) return false;
    if (exclude && exclude.test(f.name)) return false;
    return true;
  });
  if (!candidates.length) return null;
  candidates.sort((a, b) => {
    const aClean = isCleanName(a.name) ? 0 : 1;
    const bClean = isCleanName(b.name) ? 0 : 1;
    if (aClean !== bClean) return aClean - bClean;
    return statSync(b.abs).size - statSync(a.abs).size;
  });
  return candidates[0];
}

function colorDist(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function sampleBgPalette(data, w, h) {
  const samples = [];
  const push = (x, y) => {
    const i = (Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))) * 4;
    samples.push([data[i], data[i + 1], data[i + 2]]);
  };
  // Ränder + etwas einwärts (falls Ecken schwarz sind)
  for (let i = 0; i < 40; i += 1) {
    push(i, 0);
    push(0, i);
    push(w - 1 - i, 0);
    push(w - 1, i);
    push(i, h - 1);
    push(0, h - 1 - i);
    push(w - 1 - i, h - 1);
    push(w - 1, h - 1 - i);
    push(Math.floor(w * 0.08) + i, Math.floor(h * 0.08));
    push(Math.floor(w * 0.92) - i, Math.floor(h * 0.08));
    push(Math.floor(w * 0.08) + i, Math.floor(h * 0.92));
    push(Math.floor(w * 0.92) - i, Math.floor(h * 0.92));
  }
  let light = samples[0];
  let dark = samples[0];
  let lightL = -1;
  let darkL = 1e9;
  for (const [r, g, b] of samples) {
    const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (L > lightL) {
      lightL = L;
      light = [r, g, b];
    }
    if (L < darkL) {
      darkL = L;
      dark = [r, g, b];
    }
  }
  return { light, dark, black: [0, 0, 0], spread: lightL - darkL };
}

function estimateTileSize(data, w, h, light, dark) {
  const row = [];
  const y = Math.min(4, h - 1);
  for (let x = 0; x < Math.min(w, 320); x += 1) {
    const i = (y * w + x) * 4;
    const dL = colorDist(data[i], data[i + 1], data[i + 2], light[0], light[1], light[2]);
    const dD = colorDist(data[i], data[i + 1], data[i + 2], dark[0], dark[1], dark[2]);
    row.push(dL <= dD ? 0 : 1);
  }
  let best = 16;
  let bestScore = -1;
  for (let t = 6; t <= 72; t += 1) {
    let score = 0;
    for (let x = t; x < row.length; x += 1) if (row[x] === row[x - t]) score += 1;
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }
  return best;
}

function matchesExpectedChecker(r, g, b, x, y, tile, light, dark, thresh) {
  const cell = (Math.floor(x / tile) + Math.floor(y / tile)) % 2;
  const expected = cell === 0 ? light : dark;
  return colorDist(r, g, b, expected[0], expected[1], expected[2]) < thresh;
}

function estimateCircleRadius(data, w, h, tile, light, dark) {
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  const maxR = Math.min(cx, cy);
  let lastSolid = maxR * 0.55;
  for (let r = 4; r < maxR; r += 1) {
    let bg = 0;
    const samples = 64;
    for (let a = 0; a < samples; a += 1) {
      const ang = (a / samples) * Math.PI * 2;
      const x = Math.round(cx + Math.cos(ang) * r);
      const y = Math.round(cy + Math.sin(ang) * r);
      const i = (y * w + x) * 4;
      if (matchesExpectedChecker(data[i], data[i + 1], data[i + 2], x, y, tile, light, dark, 34)) bg += 1;
    }
    if (bg / samples > 0.5) break;
    lastSolid = r;
  }
  return Math.min(maxR - 1, lastSolid + 1.2);
}

function removeCheckerboard(rgba, w, h, { circle = false } = {}) {
  const { light, dark, spread } = sampleBgPalette(rgba, w, h);
  const out = Buffer.from(rgba);
  const tile = spread > 10 ? estimateTileSize(out, w, h, light, dark) : 16;
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;

  if (circle) {
    const contentR = estimateCircleRadius(out, w, h, tile, light, dark);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = (y * w + x) * 4;
        const dist = Math.hypot(x - cx, y - cy);
        let alpha = 255;
        if (dist > contentR) {
          alpha = 0;
        } else if (dist > contentR - 2.5) {
          alpha = Math.round(255 * ((contentR - dist) / 2.5));
        }
        // Nur am äußeren Saum echte Checker-Zellen killen (nicht Subject-Grau)
        if (alpha > 0 && dist > contentR * 0.88) {
          if (matchesExpectedChecker(out[i], out[i + 1], out[i + 2], x, y, tile, light, dark, 30)) {
            alpha = 0;
          }
        }
        // Schwarze Ecken außerhalb
        if (dist > contentR * 0.98 && out[i] + out[i + 1] + out[i + 2] < 30) alpha = 0;
        out[i + 3] = alpha;
      }
    }
    return out;
  }

  // Global: erwartete Checker-Zelle oder pechschwarzer Rand → BG;
  // Gold/Subject bleibt über Chroma (Sättigung) + Abstand zu BG.
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const r = out[i];
      const g = out[i + 1];
      const b = out[i + 2];
      const sum = r + g + b;
      const maxc = Math.max(r, g, b);
      const minc = Math.min(r, g, b);
      const chroma = maxc - minc;
      const dL = colorDist(r, g, b, light[0], light[1], light[2]);
      const dD = colorDist(r, g, b, dark[0], dark[1], dark[2]);
      const nearBg = Math.min(dL, dD);
      const expected = matchesExpectedChecker(r, g, b, x, y, tile, light, dark, 38);
      const edgeBlack = sum < 28 && (x < 6 || y < 6 || x > w - 7 || y > h - 7);

      let alpha = 255;
      if (expected || edgeBlack) {
        alpha = 0;
      } else if (nearBg < 55 && chroma < 28) {
        // weicher Übergang / JPG-Blur auf Checker
        alpha = Math.round(255 * Math.max(0, Math.min(1, (nearBg - 12) / 40)));
      } else if (nearBg < 40 && chroma < 45) {
        alpha = Math.round(255 * Math.max(0.2, Math.min(1, (nearBg - 8) / 35)));
      }

      // Satte Gold-/Farbpixel (Sparkle, Banner, Frame) behalten
      if (chroma > 40 && nearBg > 18) alpha = Math.max(alpha, 200);
      if (chroma > 55) alpha = 255;

      out[i + 3] = alpha;
      if (alpha > 0 && alpha < 230) {
        const bg = dL < dD ? light : dark;
        const a = Math.max(0.05, alpha / 255);
        out[i] = Math.max(0, Math.min(255, Math.round((r - (1 - a) * bg[0]) / a)));
        out[i + 1] = Math.max(0, Math.min(255, Math.round((g - (1 - a) * bg[1]) / a)));
        out[i + 2] = Math.max(0, Math.min(255, Math.round((b - (1 - a) * bg[2]) / a)));
      }
    }
  }
  return out;
}

/** Extrahiert den inhaltstragenden Horizontalstreifen (Trim/Rail). */
async function cropHorizontalBand(srcAbs) {
  const { data, info } = await sharp(srcAbs).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const rowEnergy = new Float64Array(h);
  for (let y = 0; y < h; y += 1) {
    let sum = 0;
    for (let x = 1; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const j = i - 4;
      sum += Math.abs(data[i] - data[j]) + Math.abs(data[i + 1] - data[j + 1]) + Math.abs(data[i + 2] - data[j + 2]);
    }
    rowEnergy[y] = sum / w;
  }
  const mean = rowEnergy.reduce((a, b) => a + b, 0) / h;
  const thresh = mean * 1.15;
  let top = 0;
  let bottom = h - 1;
  while (top < h && rowEnergy[top] < thresh) top += 1;
  while (bottom > top && rowEnergy[bottom] < thresh) bottom -= 1;
  // etwas Padding
  top = Math.max(0, top - Math.floor(h * 0.02));
  bottom = Math.min(h - 1, bottom + Math.floor(h * 0.02));
  const bandH = Math.max(8, bottom - top + 1);
  // Falls kein klarer Band: mittlere 35 %
  if (bandH > h * 0.75) {
    top = Math.floor(h * 0.32);
    bottom = Math.floor(h * 0.68);
  }
  return sharp(srcAbs).extract({
    left: 0,
    top,
    width: w,
    height: Math.max(8, bottom - top + 1),
  });
}

async function processImage(srcAbs, job) {
  let base = job.bandCrop ? await cropHorizontalBand(srcAbs) : sharp(srcAbs);
  const meta = await base.metadata();
  const w = meta.width || job.maxW;
  const h = meta.height || job.maxH;
  const scale = Math.min(1, job.maxW / w, job.maxH / h);
  const tw = Math.max(1, Math.round(w * scale));
  const th = Math.max(1, Math.round(h * scale));

  let pipeline = base.resize(tw, th, { fit: "inside", withoutEnlargement: true });

  if (job.alpha) {
    const { data, info } = await pipeline.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const keyed = removeCheckerboard(data, info.width, info.height, { circle: Boolean(job.circle) });
    pipeline = sharp(keyed, {
      raw: { width: info.width, height: info.height, channels: 4 },
    });
  }

  const format = job.format || "webp";
  const quality = job.quality ?? (format === "jpeg" ? 88 : 86);
  if (format === "jpeg") {
    return pipeline.jpeg({ quality, mozjpeg: true }).toBuffer();
  }
  return pipeline.webp({ quality, alphaQuality: 95, effort: 5 }).toBuffer();
}

function writeOut(rel, buf) {
  const abs = join(assetsRoot, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, buf);
  return abs;
}

function removeLegacy() {
  for (const rel of LEGACY_PLACEHOLDERS) {
    const abs = join(assetsRoot, rel);
    if (existsSync(abs)) rmSync(abs);
  }
}

function buildManifest(written) {
  const hash = createHash("sha256");
  for (const rel of [...written].sort()) {
    hash.update(rel);
    hash.update(readFileSync(join(assetsRoot, rel)));
  }
  // Audio/model optional mit einbeziehen falls vorhanden
  for (const extra of [
    "audio/chip-place.wav",
    "audio/spin-start.wav",
    "audio/ball-roll.wav",
    "audio/ball-drop.wav",
    "audio/win.wav",
    "audio/lose.wav",
    "models/wheel.glb",
  ]) {
    const abs = join(assetsRoot, extra);
    if (existsSync(abs)) {
      hash.update(extra);
      hash.update(readFileSync(abs));
    }
  }

  return {
    version: 1,
    contentHash: hash.digest("hex").slice(0, 16),
    note: "Importierte Kunst via scripts/import-roulette-art.mjs – nicht mit generate:roulette-placeholders überschreiben.",
    textures: {
      felt: "textures/felt.webp",
      rail: "textures/rail.webp",
      trimGold: "textures/trim_gold.webp",
      backgroundDesktop: "textures/background_desktop.webp",
      backgroundMobile: "textures/background_mobile.webp",
      mahogany: "textures/mahogany.webp",
      brass: "textures/brass.webp",
      feltEmerald: "textures/felt-emerald.webp",
      leatherRail: "textures/leather-rail.webp",
      goldTrim: "textures/gold-trim.webp",
    },
    chips: {
      1: "chips/chip_1.webp",
      5: "chips/chip_5.webp",
      10: "chips/chip_10.webp",
      25: "chips/chip_25.webp",
      100: "chips/chip_100.webp",
      500: "chips/chip_500.webp",
      1000: "chips/chip_1000.webp",
      side: "chips/chip_side.webp",
    },
    wheel: {
      wood: "wheel/wheel_wood.webp",
      metal: "wheel/wheel_metal.webp",
      center: "wheel/wheel_center.webp",
      coneHub: "wheel/wheel_center.webp",
    },
    ball: {
      equirect: "ball/ball.webp",
    },
    ui: {
      goldTrim: "ui/gold-trim.webp",
      leatherRail: "ui/leather-rail.webp",
      chipEdge: "ui/chip-edge.webp",
      salonBackdrop: "ui/salon-backdrop.webp",
      salonBackdropPortrait: "ui/salon-backdrop-portrait.webp",
      panelFrame: "ui/panel_frame.webp",
      bannerWin: "ui/banner_win.webp",
      sparkle: "ui/sparkle.webp",
      coin: "ui/coin.webp",
    },
    audio: {
      chipPlace: "audio/chip-place.wav",
      spinStart: "audio/spin-start.wav",
      ballRoll: "audio/ball-roll.wav",
      ballDrop: "audio/ball-drop.wav",
      win: "audio/win.wav",
      lose: "audio/lose.wav",
    },
    models: {
      wheel: "models/wheel.glb",
    },
    env: {
      equirect: "env/env.jpg",
      equirect16x9: "env/env-16x9.jpg",
      hdr: "env/salon.hdr",
    },
    theme: {
      felt: "#0a5c3a",
      wood: "#5c3018",
      brass: "#c4a35a",
      ink: "#f4efe6",
      danger: "#b01828",
    },
  };
}

async function main() {
  console.log("Quelle:", srcRoot);
  if (!existsSync(srcRoot)) {
    console.error("Quellordner fehlt.");
    process.exit(1);
  }

  const files = listSourceFiles(srcRoot);
  // Auch Cursor-Assets mit einbeziehen falls vorhanden und anders
  if (existsSync(cursorSrc) && cursorSrc !== srcRoot) {
    for (const f of listSourceFiles(cursorSrc)) files.push(f);
  }

  const written = [];
  const report = [];

  for (const job of JOBS) {
    const src = pickSource(files, job.key, job.exclude);
    if (!src) {
      report.push({ match: job.key, status: "FEHLT" });
      continue;
    }
    const buf = await processImage(src.abs, job);
    for (const out of job.outs) {
      writeOut(out, buf);
      written.push(out);
    }
    report.push({
      match: src.name,
      outs: job.outs.join(", "),
      bytes: buf.length,
      status: "ok",
    });
  }

  removeLegacy();

  const manifest = buildManifest(written);
  writeFileSync(join(assetsRoot, "assets.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(
    join(assetsRoot, ".art-imported.json"),
    `${JSON.stringify({ importedAt: new Date().toISOString(), files: written, contentHash: manifest.contentHash }, null, 2)}\n`,
  );

  console.log("\n=== Import-Report ===");
  for (const row of report) {
    if (row.status === "ok") {
      console.log(`  ✓ ${row.match} → ${row.outs} (${(row.bytes / 1024).toFixed(1)} KB)`);
    } else {
      console.log(`  · ${row.match} — fehlt`);
    }
  }
  console.log(`\ncontentHash: ${manifest.contentHash}`);
  console.log(`Dateien geschrieben: ${written.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
