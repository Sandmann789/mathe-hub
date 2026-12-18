/**
 * Erzeugt neutrale PNG-Platzhalter NUR für fehlende Pfade.
 * Importierte Kunst (.art-imported.json / vorhandene WebP) wird NIEMALS überschrieben.
 * Manifest wird nur geschrieben, wenn kein Import-Marker existiert.
 *
 * Aufruf: npm run generate:roulette-placeholders
 * Force (gefährlich): npm run generate:roulette-placeholders -- --force
 */
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const assetsRoot = join(root, "public", "casino", "roulette", "assets");
const artMarker = join(assetsRoot, ".art-imported.json");
const force = process.argv.includes("--force");

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : c >>> 1;
    }
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgbaFn) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a = 255] = rgbaFn(x, y, width, height);
      const i = rowStart + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function artExists(relBase) {
  for (const ext of [".webp", ".jpg", ".jpeg", ".png"]) {
    if (existsSync(join(assetsRoot, `${relBase}${ext}`))) return true;
  }
  return false;
}

function writePngIfMissing(relPath, width, height, rgbaFn) {
  const abs = join(assetsRoot, relPath);
  const base = relPath.replace(/\.png$/i, "");
  if (!force && (existsSync(abs) || artExists(base))) {
    console.log(`  · skip ${relPath} (Kunst/Datei vorhanden)`);
    return false;
  }
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, encodePng(width, height, rgbaFn));
  console.log(`  ✓ ${relPath}`);
  return true;
}

function solid(r, g, b, noise = 0) {
  return (x, y) => {
    const n = noise ? ((x * 17 + y * 31) % 7) - 3 : 0;
    return [
      Math.max(0, Math.min(255, r + n * noise)),
      Math.max(0, Math.min(255, g + n * noise)),
      Math.max(0, Math.min(255, b + n * noise)),
      255,
    ];
  };
}

function feltTile(size, r, g, b) {
  return (x, y) => {
    const nx = x % size;
    const ny = y % size;
    const n = ((nx * 13 + ny * 29) % 9) - 4;
    return [r + n, g + n, b + n, 255];
  };
}

function chipFace(face, rim) {
  return (x, y, w, h) => {
    const cx = (w - 1) / 2;
    const cy = (h - 1) / 2;
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const radius = Math.min(cx, cy) - 1;
    if (dist > radius) return [0, 0, 0, 0];
    if (dist > radius * 0.82) return [...rim, 255];
    const ang = Math.atan2(dy, dx);
    const sector = Math.round(((ang + Math.PI) / (Math.PI * 2)) * 8) % 8;
    if (dist > radius * 0.7 && sector % 2 === 0) return [60, 60, 60, 255];
    return [...face, 255];
  };
}

const CHIP_COLORS = {
  1: { face: [242, 230, 212], rim: [196, 163, 90] },
  5: { face: [176, 24, 40], rim: [242, 230, 212] },
  10: { face: [30, 77, 156], rim: [242, 230, 212] },
  25: { face: [26, 107, 60], rim: [242, 230, 212] },
  100: { face: [26, 26, 26], rim: [196, 163, 90] },
  500: { face: [74, 32, 104], rim: [196, 163, 90] },
  1000: { face: [212, 120, 32], rim: [242, 230, 212] },
};

if (existsSync(artMarker) && !force) {
  console.log("Import-Marker gefunden (.art-imported.json) – echte Kunst bleibt unangetastet.");
  console.log("Nur fehlende optionale Neutrale würden angelegt; kanonische WebPs sind vorhanden → nichts zu tun.");
  console.log("Force: npm run generate:roulette-placeholders -- --force");
  process.exit(0);
}

console.log("Platzhalter (fehlende Pfade):");

function ensurePngAlias(canonicalWebp, w, h, fn) {
  const png = canonicalWebp.replace(/\.webp$/i, ".png");
  return writePngIfMissing(png, w, h, fn);
}

ensurePngAlias("textures/felt.webp", 256, 256, feltTile(256, 18, 92, 58));
ensurePngAlias("textures/rail.webp", 512, 64, solid(62, 38, 28, 1));
ensurePngAlias("textures/trim_gold.webp", 512, 64, solid(196, 163, 90, 1));
ensurePngAlias("textures/background_desktop.webp", 960, 540, solid(28, 36, 32, 2));
ensurePngAlias("textures/background_mobile.webp", 540, 960, solid(28, 36, 32, 2));
ensurePngAlias("textures/mahogany.webp", 256, 256, feltTile(256, 92, 48, 28));
ensurePngAlias("textures/brass.webp", 256, 256, feltTile(256, 176, 140, 64));

for (const [value, colors] of Object.entries(CHIP_COLORS)) {
  ensurePngAlias(`chips/chip_${value}.webp`, 256, 256, chipFace(colors.face, colors.rim));
}
ensurePngAlias("chips/chip_side.webp", 512, 64, solid(90, 90, 90, 1));
ensurePngAlias("wheel/wheel_wood.webp", 256, 256, feltTile(256, 92, 48, 28));
ensurePngAlias("wheel/wheel_metal.webp", 256, 256, feltTile(256, 176, 140, 64));
ensurePngAlias("wheel/wheel_center.webp", 256, 256, (x, y, w, h) => {
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2) / cx;
  const shade = Math.max(40, Math.min(200, 180 - dist * 120));
  return [shade, shade - 20, 40, dist > 0.98 ? 0 : 255];
});
ensurePngAlias("ball/ball.webp", 512, 256, (x, y, w, h) => {
  const v = 220 - Math.floor((y / h) * 40);
  return [v, v - 8, v - 16, 255];
});
ensurePngAlias("ui/panel_frame.webp", 256, 256, solid(40, 28, 16, 1));
ensurePngAlias("ui/banner_win.webp", 512, 128, solid(160, 120, 50, 1));
ensurePngAlias("ui/sparkle.webp", 128, 128, (x, y, w, h) => {
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  const d = Math.hypot(x - cx, y - cy) / (w * 0.45);
  if (d > 1) return [0, 0, 0, 0];
  return [230, 200, 100, Math.round(255 * (1 - d))];
});
ensurePngAlias("ui/coin.webp", 128, 128, chipFace([212, 175, 55], [160, 120, 40]));

if (!existsSync(artMarker) || force) {
  const manifest = {
    version: 1,
    contentHash: createHash("sha256")
      .update(`placeholders-${Date.now()}`)
      .digest("hex")
      .slice(0, 16),
    note: "Neutrale Platzhalter – Kunst bitte via npm run import:roulette-art einspielen.",
    textures: {
      felt: "textures/felt.webp",
      rail: "textures/rail.webp",
      trimGold: "textures/trim_gold.webp",
      backgroundDesktop: "textures/background_desktop.webp",
      backgroundMobile: "textures/background_mobile.webp",
      mahogany: "textures/mahogany.webp",
      brass: "textures/brass.webp",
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
    ball: { equirect: "ball/ball.webp" },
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
    models: { wheel: "models/wheel.glb" },
    env: { equirect: "env/env.jpg", equirect16x9: "env/env-16x9.jpg", hdr: "env/salon.hdr" },
    theme: {
      felt: "#0a5c3a",
      wood: "#5c3018",
      brass: "#c4a35a",
      ink: "#f4efe6",
      danger: "#b01828",
    },
  };

  // Wenn Kunst-WebPs existieren, Manifest-Pfade auf webp belassen; PNG-Fallback nur wenn webp fehlt
  const prefer = (webp, png) => (existsSync(join(assetsRoot, webp)) ? webp : existsSync(join(assetsRoot, png)) ? png : webp);
  manifest.textures.felt = prefer("textures/felt.webp", "textures/felt.png");
  writeFileSync(join(assetsRoot, "assets.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log("assets.json aktualisiert (kein Import-Marker / --force).");
} else {
  console.log("assets.json unverändert (Import-Marker).");
}

// Marker-Inhalt nur lesen falls vorhanden (Lint-freundlich)
if (existsSync(artMarker)) {
  try {
    const meta = JSON.parse(readFileSync(artMarker, "utf8"));
    console.log(`Kunst-Import: ${meta.importedAt || "?"} · hash ${meta.contentHash || "?"}`);
  } catch {
    /* ignore */
  }
}
