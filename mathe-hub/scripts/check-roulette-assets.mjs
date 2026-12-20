/**
 * Prüft Roulette-Assets: Existenz, Format, Dimensionen, Größe, Kachelbarkeit (PNG-Ränder).
 * Aufruf: npm run check-assets
 * Exit 1 nur bei „falschen“ Dateien; fehlende optionale Assets sind ok (Client-Platzhalter).
 */
import { inflateSync } from "node:zlib";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const assetsRoot = join(root, "public", "casino", "roulette", "assets");
const manifestPath = join(assetsRoot, "assets.json");

const JPEG = new Set([".jpg", ".jpeg"]);
const PNG = new Set([".png"]);
const WEBP = new Set([".webp"]);
const MODEL = new Set([".glb", ".gltf"]);
const HDR = new Set([".hdr", ".exr"]);

/** @type {Array<{ path: string, kind: string, minW?: number, minH?: number, maxBytes?: number, tileable?: boolean, optional?: boolean }>} */
const EXPECTED = [
  { path: "textures/felt.webp", kind: "image", minW: 128, minH: 128, maxBytes: 2_500_000, tileable: true },
  { path: "textures/rail.webp", kind: "image", minW: 64, minH: 8, maxBytes: 1_200_000 },
  { path: "textures/trim_gold.webp", kind: "image", minW: 64, minH: 8, maxBytes: 1_200_000 },
  { path: "textures/background_desktop.webp", kind: "image", minW: 320, minH: 180, maxBytes: 3_500_000 },
  { path: "textures/background_mobile.webp", kind: "image", minW: 180, minH: 320, maxBytes: 3_500_000 },
  { path: "textures/mahogany.webp", kind: "image", minW: 128, minH: 128, maxBytes: 2_500_000, tileable: true },
  { path: "textures/brass.webp", kind: "image", minW: 128, minH: 128, maxBytes: 2_500_000, tileable: true },
  { path: "chips/chip_1.webp", kind: "image", minW: 64, minH: 64, maxBytes: 600_000 },
  { path: "chips/chip_5.webp", kind: "image", minW: 64, minH: 64, maxBytes: 600_000 },
  { path: "chips/chip_10.webp", kind: "image", minW: 64, minH: 64, maxBytes: 600_000 },
  { path: "chips/chip_25.webp", kind: "image", minW: 64, minH: 64, maxBytes: 600_000 },
  { path: "chips/chip_100.webp", kind: "image", minW: 64, minH: 64, maxBytes: 600_000 },
  { path: "chips/chip_500.webp", kind: "image", minW: 64, minH: 64, maxBytes: 600_000 },
  { path: "chips/chip_1000.webp", kind: "image", minW: 64, minH: 64, maxBytes: 600_000 },
  { path: "chips/chip_side.webp", kind: "image", minW: 64, minH: 8, maxBytes: 800_000 },
  { path: "wheel/wheel_wood.webp", kind: "image", minW: 128, minH: 128, maxBytes: 2_500_000, tileable: true },
  { path: "wheel/wheel_metal.webp", kind: "image", minW: 128, minH: 128, maxBytes: 2_500_000, tileable: true },
  { path: "wheel/wheel_center.webp", kind: "image", minW: 64, minH: 64, maxBytes: 1_500_000 },
  { path: "ball/ball.webp", kind: "image", minW: 64, minH: 32, maxBytes: 1_500_000 },
  { path: "ui/panel_frame.webp", kind: "image", minW: 64, minH: 64, maxBytes: 1_500_000 },
  { path: "ui/banner_win.webp", kind: "image", minW: 64, minH: 32, maxBytes: 1_500_000 },
  { path: "ui/sparkle.webp", kind: "image", minW: 32, minH: 32, maxBytes: 800_000 },
  { path: "ui/coin.webp", kind: "image", minW: 32, minH: 32, maxBytes: 800_000 },
  { path: "ui/win-disc-red.webp", kind: "image", minW: 256, minH: 256, maxBytes: 800_000 },
  { path: "ui/win-disc-black.webp", kind: "image", minW: 256, minH: 256, maxBytes: 800_000 },
  { path: "ui/win-disc-green.webp", kind: "image", minW: 256, minH: 256, maxBytes: 800_000 },
  { path: "ui/gold-trim.webp", kind: "image", minW: 64, minH: 8, maxBytes: 800_000 },
  { path: "ui/leather-rail.webp", kind: "image", minW: 64, minH: 8, maxBytes: 800_000 },
  { path: "ui/chip-edge.webp", kind: "image", minW: 64, minH: 8, maxBytes: 800_000 },
  { path: "ui/salon-backdrop.webp", kind: "image", minW: 320, minH: 180, maxBytes: 3_500_000 },
  { path: "ui/salon-backdrop-portrait.webp", kind: "image", minW: 180, minH: 320, maxBytes: 3_500_000 },
  { path: "env/env.jpg", kind: "image", minW: 320, minH: 160, maxBytes: 8_000_000 },
  { path: "croupier/idle.webp", kind: "image", minW: 200, minH: 400, maxBytes: 400_000 },
  { path: "croupier/place_bets.webp", kind: "image", minW: 200, minH: 400, maxBytes: 400_000 },
  { path: "croupier/no_more_bets.webp", kind: "image", minW: 200, minH: 400, maxBytes: 400_000 },
  { path: "croupier/suspense.webp", kind: "image", minW: 200, minH: 400, maxBytes: 400_000 },
  { path: "croupier/win_small.webp", kind: "image", minW: 200, minH: 400, maxBytes: 400_000 },
  { path: "croupier/win_big.webp", kind: "image", minW: 200, minH: 400, maxBytes: 400_000 },
  { path: "croupier/loss.webp", kind: "image", minW: 200, minH: 400, maxBytes: 400_000 },
  { path: "croupier/zero.webp", kind: "image", minW: 200, minH: 400, maxBytes: 400_000 },
  { path: "croupier/welcome.webp", kind: "image", minW: 200, minH: 400, maxBytes: 400_000 },
  { path: "croupier/waiting.webp", kind: "image", minW: 200, minH: 400, maxBytes: 400_000 },
  { path: "croupier/spinning.webp", kind: "image", minW: 200, minH: 400, maxBytes: 400_000 },
  { path: "croupier/broke.webp", kind: "image", minW: 200, minH: 400, maxBytes: 400_000 },
  { path: "croupier/break.webp", kind: "image", minW: 200, minH: 400, maxBytes: 400_000 },
  { path: "croupier/rake.webp", kind: "image", minW: 200, minH: 400, maxBytes: 400_000 },
  { path: "models/wheel.glb", kind: "model", maxBytes: 15_000_000, optional: true },
  { path: "env/salon.hdr", kind: "hdr", maxBytes: 20_000_000, optional: true },
];

function readJpegSize(buf) {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) break;
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
    }
    i += 2 + len;
  }
  return null;
}

function readPngSize(buf) {
  if (buf.toString("ascii", 1, 4) !== "PNG") return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function readWebpSize(buf) {
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") return null;
  const chunkType = buf.toString("ascii", 12, 16);
  if (chunkType === "VP8X") {
    return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  }
  if (chunkType === "VP8 ") {
    return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  }
  return null;
}

function readImageSize(filePath, buf) {
  const ext = extname(filePath).toLowerCase();
  if (JPEG.has(ext)) return readJpegSize(buf);
  if (PNG.has(ext)) return readPngSize(buf);
  if (WEBP.has(ext)) return readWebpSize(buf);
  return null;
}

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : c >>> 1;
  }
  return ~c >>> 0;
}

/** Decodiert unkomprimiertes 8-Bit RGBA PNG (ohne Filter außer None). */
function decodePngRgba(buf) {
  if (buf.toString("ascii", 1, 4) !== "PNG") return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf[24];
  const colorType = buf[25];
  if (bitDepth !== 8 || colorType !== 6) return null;

  const parts = [];
  let offset = 8;
  while (offset + 8 <= buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + len);
    const crc = buf.readUInt32BE(offset + 8 + len);
    if (crc32(Buffer.concat([Buffer.from(type), data])) !== crc) return null;
    if (type === "IDAT") parts.push(data);
    if (type === "IEND") break;
    offset += 12 + len;
  }
  const inflated = inflateSync(Buffer.concat(parts));
  const stride = width * 4;
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const filter = inflated[y * (stride + 1)];
    if (filter !== 0) return null;
    inflated.copy(rgba, y * stride, y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
  }
  return { width, height, rgba };
}

function edgeDiff(rgba, width, height, axis) {
  let sum = 0;
  let count = 0;
  if (axis === "x") {
    for (let y = 0; y < height; y += 1) {
      for (let c = 0; c < 3; c += 1) {
        const a = rgba[y * width * 4 + c];
        const b = rgba[y * width * 4 + (width - 1) * 4 + c];
        sum += Math.abs(a - b);
        count += 1;
      }
    }
  } else {
    for (let x = 0; x < width; x += 1) {
      for (let c = 0; c < 3; c += 1) {
        const a = rgba[x * 4 + c];
        const b = rgba[(height - 1) * width * 4 + x * 4 + c];
        sum += Math.abs(a - b);
        count += 1;
      }
    }
  }
  return count ? sum / count : 0;
}

function estimateTileability(filePath, buf) {
  const ext = extname(filePath).toLowerCase();
  if (!PNG.has(ext)) {
    return { ok: null, note: "Kachelung nur für PNG automatisch; JPG/WebP manuell prüfen" };
  }
  const decoded = decodePngRgba(buf);
  if (!decoded) {
    return { ok: null, note: "PNG nicht als ungefiltertes RGBA dekodierbar" };
  }
  const dx = edgeDiff(decoded.rgba, decoded.width, decoded.height, "x");
  const dy = edgeDiff(decoded.rgba, decoded.width, decoded.height, "y");
  const ok = dx < 12 && dy < 12;
  return {
    ok,
    note: ok
      ? `nahtlos (Δx=${dx.toFixed(1)}, Δy=${dy.toFixed(1)})`
      : `Kanten weichen ab (Δx=${dx.toFixed(1)}, Δy=${dy.toFixed(1)})`,
  };
}

function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function runCheck(rootOverride = assetsRoot) {
  const okList = [];
  const missingList = [];
  const wrongList = [];
  const manifest = join(rootOverride, "assets.json");

  if (!existsSync(manifest)) {
    wrongList.push({ path: "assets.json", reason: "Manifest fehlt" });
  } else {
    okList.push({ path: "assets.json", detail: "vorhanden" });
    try {
      JSON.parse(readFileSync(manifest, "utf8"));
    } catch {
      wrongList.push({ path: "assets.json", reason: "ungültiges JSON" });
    }
  }

  for (const spec of EXPECTED) {
    const found = (() => {
      const abs = join(rootOverride, spec.path);
      if (existsSync(abs)) return { abs, path: spec.path };
      // Alias: chip_1 ↔ chip-1, sowie Extension-Fallback
      const candidates = [spec.path];
      if (spec.path.includes("chip_")) candidates.push(spec.path.replace(/chip_/g, "chip-"));
      if (spec.path.includes("chip-")) candidates.push(spec.path.replace(/chip-/g, "chip_"));
      if (spec.path.endsWith("wheel_center.webp")) candidates.push("wheel/cone-hub.webp");
      if (spec.path.endsWith("ball.webp")) candidates.push("ball/ball-equirect.webp");
      for (const cand of candidates) {
        const base = cand.replace(/\.(png|jpg|jpeg|webp|ogg|mp3|wav)$/i, "");
        for (const ext of [".webp", ".jpg", ".jpeg", ".png", ".wav", ".ogg", ".mp3"]) {
          const alt = `${base}${ext}`;
          const altAbs = join(rootOverride, alt);
          if (existsSync(altAbs)) return { abs: altAbs, path: alt };
        }
      }
      return null;
    })();

    if (!found) {
      missingList.push({
        path: spec.path,
        reason: spec.optional ? "optional fehlt" : "fehlt (Client nutzt Platzhalter)",
      });
      continue;
    }

    const st = statSync(found.abs);
    const problems = [];
    const ext = extname(found.path).toLowerCase();

    if (spec.maxBytes && st.size > spec.maxBytes) {
      problems.push(`Datei zu groß (${formatBytes(st.size)} > ${formatBytes(spec.maxBytes)})`);
    }

    if (spec.kind === "image") {
      if (![...JPEG, ...PNG, ...WEBP].includes(ext)) {
        problems.push(`unerwartetes Bildformat ${ext}`);
      } else {
        const buf = readFileSync(found.abs);
        const dim = readImageSize(found.abs, buf);
        if (!dim) {
          problems.push("Dimensionen nicht lesbar");
        } else {
          if (spec.minW && dim.width < spec.minW) problems.push(`Breite ${dim.width} < ${spec.minW}`);
          if (spec.minH && dim.height < spec.minH) problems.push(`Höhe ${dim.height} < ${spec.minH}`);
          let tileNote = "";
          if (spec.tileable) {
            const tile = estimateTileability(found.abs, buf);
            tileNote = `; Kachelung: ${tile.note}`;
            if (tile.ok === false) problems.push(`nicht kachelbar (${tile.note})`);
          }
          if (problems.length) wrongList.push({ path: found.path, reason: problems.join("; ") });
          else {
            okList.push({
              path: found.path,
              detail: `${dim.width}×${dim.height}, ${formatBytes(st.size)}${tileNote}`,
            });
          }
          continue;
        }
      }
    } else if (spec.kind === "model") {
      if (![...MODEL].includes(ext)) problems.push(`unerwartetes Modellformat ${ext}`);
    } else if (spec.kind === "hdr") {
      if (![...HDR].includes(ext)) problems.push(`unerwartetes Env-Format ${ext}`);
    }

    if (problems.length) wrongList.push({ path: found.path, reason: problems.join("; ") });
    else okList.push({ path: found.path, detail: formatBytes(st.size) });
  }

  return { okList, missingList, wrongList };
}

function printReport(result) {
  const { okList, missingList, wrongList } = result;
  console.log("=== Roulette Asset-Check ===\n");
  console.log(`OK (${okList.length})`);
  for (const row of okList) console.log(`  ✓ ${row.path} — ${row.detail}`);
  console.log(`\nFEHLT (${missingList.length})`);
  for (const row of missingList) console.log(`  · ${row.path} — ${row.reason}`);
  console.log(`\nFALSCH (${wrongList.length})`);
  for (const row of wrongList) console.log(`  ✗ ${row.path} — ${row.reason}`);
  console.log(
    `\nZusammenfassung: ${okList.length} ok, ${missingList.length} fehlend, ${wrongList.length} falsch`,
  );
}

/** Selbsttest: fehlend / falsch / ok in temporärem Ordner. */
function selfTest() {
  const tmp = join(root, "tmp-roulette-asset-check");
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });

  // 1) fehlendes Manifest → falsch
  let r = runCheck(tmp);
  if (!r.wrongList.some((x) => x.path === "assets.json")) {
    throw new Error("Selftest: fehlendes Manifest nicht erkannt");
  }

  writeFileSync(join(tmp, "assets.json"), "{bad");
  r = runCheck(tmp);
  if (!r.wrongList.some((x) => x.reason.includes("JSON"))) {
    throw new Error("Selftest: ungültiges JSON nicht erkannt");
  }

  writeFileSync(join(tmp, "assets.json"), '{"version":1}');
  // winzige „falsche“ PNG (1×1) unter Chip-Pfad
  const tiny = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  mkdirSync(join(tmp, "chips"), { recursive: true });
  writeFileSync(join(tmp, "chips/chip_1.webp"), tiny);
  r = runCheck(tmp);
  if (!r.wrongList.some((x) => x.path.includes("chip_1") || x.path.includes("chip-1"))) {
    throw new Error("Selftest: zu kleine Chip-Dimension nicht erkannt");
  }
  if (r.missingList.length < 5) {
    throw new Error("Selftest: fehlende Dateien nicht gelistet");
  }

  rmSync(tmp, { recursive: true, force: true });
  console.log("Selftest check-assets: ok (fehlend/falsch/Manifest)");
}

const isSelfTest = process.argv.includes("--self-test");
if (isSelfTest) {
  selfTest();
  process.exit(0);
}

const result = runCheck(assetsRoot);
printReport(result);
process.exit(result.wrongList.length ? 1 : 0);
