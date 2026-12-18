/**
 * Asset-Manifest + programmatische Platzhalter, falls Dateien fehlen.
 * Basis-URL: /casino/roulette/assets/ (public/).
 */

export const ASSET_BASE = "/casino/roulette/assets/";

/** Fallback-Farben für Chip-Nennwerte. */
export const CHIP_PLACEHOLDER_COLORS = {
  1: { face: "#f2e6d4", rim: "#c4a35a", ink: "#2a1a10" },
  5: { face: "#b01828", rim: "#f2e6d4", ink: "#fff8f0" },
  10: { face: "#1e4d9c", rim: "#f2e6d4", ink: "#fff8f0" },
  25: { face: "#1a6b3c", rim: "#f2e6d4", ink: "#fff8f0" },
  100: { face: "#1a1a1a", rim: "#c4a35a", ink: "#f2e6d4" },
  500: { face: "#4a2068", rim: "#c4a35a", ink: "#f2e6d4" },
  1000: { face: "#d47820", rim: "#f2e6d4", ink: "#2a1a10" },
};

const DEFAULT_MANIFEST = {
  version: 1,
  contentHash: "placeholders",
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
};

let cachedManifest = null;
const presenceCache = new Map();

function cacheSuffix() {
  const hash = cachedManifest?.contentHash || DEFAULT_MANIFEST.contentHash || "1";
  return `?v=${encodeURIComponent(hash)}`;
}

function urlOf(relative, { versioned = true } = {}) {
  const base = `${ASSET_BASE}${String(relative).replace(/^\/+/, "")}`;
  return versioned ? `${base}${cacheSuffix()}` : base;
}

/** Prüft, ob eine Asset-URL erreichbar ist (HEAD, Fallback GET). */
export async function assetExists(relativePath) {
  const href = urlOf(relativePath);
  if (presenceCache.has(href)) return presenceCache.get(href);
  const promise = (async () => {
    try {
      const head = await fetch(href, { method: "HEAD", credentials: "same-origin" });
      if (head.ok) return true;
      if (head.status === 405 || head.status === 501) {
        const get = await fetch(href, { method: "GET", credentials: "same-origin" });
        return get.ok;
      }
      return false;
    } catch {
      return false;
    }
  })();
  presenceCache.set(href, promise);
  return promise;
}

/** Lädt assets.json; bei Fehler Default-Manifest. */
export async function loadAssetManifest() {
  if (cachedManifest) return cachedManifest;
  try {
    const response = await fetch(urlOf("assets.json", { versioned: false }), {
      credentials: "same-origin",
      cache: "no-cache",
    });
    if (response.ok) {
      cachedManifest = { ...DEFAULT_MANIFEST, ...(await response.json()) };
      return cachedManifest;
    }
  } catch {
    /* Platzhalter reichen */
  }
  cachedManifest = DEFAULT_MANIFEST;
  return cachedManifest;
}

/**
 * Löst ein Asset auf: vorhandene Datei oder null (Caller nutzt Placeholder).
 * Akzeptiert String oder Liste von Kandidaten (erster Treffer gewinnt).
 * @returns {Promise<string|null>} absolute URL oder null
 */
export async function resolveAsset(relativePath) {
  if (!relativePath) return null;
  const candidates = Array.isArray(relativePath) ? relativePath : [relativePath];
  for (const rel of candidates) {
    if (!rel) continue;
    const ok = await assetExists(rel);
    if (ok) return urlOf(rel);
  }
  return null;
}

/** Chip-Bild-URL oder null (inkl. Alias chip-N.webp). */
export async function resolveChipTexture(value, manifest = cachedManifest ?? DEFAULT_MANIFEST) {
  const key = String(value);
  const primary = manifest.chips?.[key] ?? manifest.chips?.[value];
  const alias = `chips/chip-${key}.webp`;
  const underscore = `chips/chip_${key}.webp`;
  return resolveAsset([primary, underscore, alias].filter(Boolean));
}

/** Zeichnet einen runden Chip-Platzhalter auf ein Canvas → data-URL. */
export function createChipPlaceholderDataUrl(value, size = 128) {
  const colors = CHIP_PLACEHOLDER_COLORS[value] ?? CHIP_PLACEHOLDER_COLORS[1];
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.46;

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = colors.face;
  ctx.fill();

  ctx.lineWidth = size * 0.08;
  ctx.strokeStyle = colors.rim;
  ctx.stroke();

  ctx.lineWidth = size * 0.02;
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  const notches = 8;
  for (let i = 0; i < notches; i += 1) {
    const a = (i / notches) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.fillStyle = colors.rim;
    ctx.fillRect(r * 0.78, -size * 0.04, size * 0.1, size * 0.08);
    ctx.restore();
  }

  ctx.fillStyle = colors.ink;
  ctx.font = `bold ${Math.round(size * 0.28)}px "Source Sans 3", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(value), cx, cy + 1);

  return canvas.toDataURL("image/png");
}

/** Einfaches Filz-/Holz-Muster als data-URL. */
export function createFeltPlaceholderDataUrl(width = 256, height = 256) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, width, height);
  g.addColorStop(0, "#0b5c38");
  g.addColorStop(0.5, "#0a4e30");
  g.addColorStop(1, "#063824");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < 1200; i += 1) {
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`;
    ctx.fillRect(Math.random() * width, Math.random() * height, 1, 1);
  }
  return canvas.toDataURL("image/png");
}

/** Desktop- vs. Mobile-Backdrop aus Manifest. */
export function pickBackdropPath(manifest, isPortrait = false) {
  const ui = manifest?.ui ?? {};
  const tex = manifest?.textures ?? {};
  if (isPortrait) {
    return (
      tex.backgroundMobile ||
      ui.salonBackdropPortrait ||
      "textures/background_mobile.webp"
    );
  }
  return (
    tex.backgroundDesktop ||
    ui.salonBackdrop ||
    "textures/background_desktop.webp"
  );
}

export function getDefaultManifest() {
  return DEFAULT_MANIFEST;
}

export { urlOf as assetUrl };
