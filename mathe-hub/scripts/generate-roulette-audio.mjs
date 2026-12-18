/**
 * Erzeugt kurze, lizenzfreie Roulette-SFX als WAV (PCM 16-bit mono).
 * Aufruf: npm run generate:roulette-audio
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const audioRoot = join(root, "public", "casino", "roulette", "assets", "audio");
const manifestPath = join(root, "public", "casino", "roulette", "assets", "assets.json");
const SR = 44100;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function writeWav(relName, samples) {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i += 1) {
    const s = clamp(Math.round(samples[i] * 32767), -32768, 32767);
    buf.writeInt16LE(s, 44 + i * 2);
  }
  mkdirSync(audioRoot, { recursive: true });
  const abs = join(audioRoot, relName);
  writeFileSync(abs, buf);
  return { abs, bytes: buf.length };
}

function envelope(t, attack, sustain, release, dur) {
  if (t < attack) return t / Math.max(1e-6, attack);
  if (t > dur - release) return Math.max(0, (dur - t) / Math.max(1e-6, release));
  return sustain;
}

function noise() {
  return Math.random() * 2 - 1;
}

function render(seconds, fn) {
  const n = Math.floor(SR * seconds);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const t = i / SR;
    out[i] = fn(t, i);
  }
  // soft peak normalize
  let peak = 1e-6;
  for (let i = 0; i < n; i += 1) peak = Math.max(peak, Math.abs(out[i]));
  const gain = 0.9 / peak;
  for (let i = 0; i < n; i += 1) out[i] *= gain;
  return out;
}

function chipPlace() {
  return render(0.12, (t) => {
    const env = envelope(t, 0.002, 1, 0.08, 0.12);
    const click = Math.sin(2 * Math.PI * (1800 - t * 6000) * t) * env;
    const thud = Math.sin(2 * Math.PI * 220 * t) * Math.exp(-t * 40) * 0.5;
    return (click * 0.55 + thud + noise() * Math.exp(-t * 60) * 0.15) * 0.8;
  });
}

function spinStart() {
  return render(0.55, (t) => {
    const env = envelope(t, 0.02, 1, 0.2, 0.55);
    const whoosh = noise() * Math.exp(-t * 3) * env;
    const tone = Math.sin(2 * Math.PI * (120 + t * 40) * t) * env * 0.35;
    const rumble = Math.sin(2 * Math.PI * 55 * t) * env * 0.4;
    return whoosh * 0.45 + tone + rumble;
  });
}

function ballRoll() {
  return render(1.8, (t) => {
    const env = envelope(t, 0.05, 0.85, 0.35, 1.8) * (0.55 + 0.45 * Math.sin(2 * Math.PI * 6 * t));
    const tickRate = 18 + t * 8;
    const ticks = Math.sin(2 * Math.PI * tickRate * t) > 0.92 ? 1 : 0;
    const wooden = noise() * 0.25 + Math.sin(2 * Math.PI * 900 * t) * ticks * 0.4;
    const scrape = noise() * 0.15 * env;
    return (wooden + scrape) * env;
  });
}

function ballDrop() {
  return render(0.28, (t) => {
    const env = envelope(t, 0.001, 1, 0.18, 0.28);
    const hit = Math.sin(2 * Math.PI * (700 - t * 1800) * t) * Math.exp(-t * 18);
    const clack = noise() * Math.exp(-t * 50) * 0.5;
    const ring = Math.sin(2 * Math.PI * 1400 * t) * Math.exp(-t * 12) * 0.25;
    return (hit + clack + ring) * env;
  });
}

function win() {
  return render(0.9, (t) => {
    const env = envelope(t, 0.01, 1, 0.25, 0.9);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    let s = 0;
    for (let n = 0; n < notes.length; n += 1) {
      const start = n * 0.12;
      if (t < start) continue;
      const local = t - start;
      const e = Math.exp(-local * 4) * envelope(local, 0.005, 1, 0.4, 0.7);
      s += Math.sin(2 * Math.PI * notes[n] * local) * e;
      s += Math.sin(2 * Math.PI * notes[n] * 2 * local) * e * 0.2;
    }
    return s * env * 0.55;
  });
}

function lose() {
  return render(0.55, (t) => {
    const env = envelope(t, 0.01, 1, 0.2, 0.55);
    const a = Math.sin(2 * Math.PI * 220 * t) * Math.exp(-t * 3);
    const b = Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t * 2.2);
    const c = Math.sin(2 * Math.PI * 140 * t) * Math.exp(-t * 1.8) * 0.7;
    return (a + b + c) * env * 0.45;
  });
}

const SOUNDS = [
  ["chip-place.wav", chipPlace],
  ["spin-start.wav", spinStart],
  ["ball-roll.wav", ballRoll],
  ["ball-drop.wav", ballDrop],
  ["win.wav", win],
  ["lose.wav", lose],
];

function refreshManifestHash() {
  if (!existsSync(manifestPath)) return;
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  manifest.audio = {
    chipPlace: "audio/chip-place.wav",
    spinStart: "audio/spin-start.wav",
    ballRoll: "audio/ball-roll.wav",
    ballDrop: "audio/ball-drop.wav",
    win: "audio/win.wav",
    lose: "audio/lose.wav",
  };
  const hash = createHash("sha256");
  hash.update(JSON.stringify(manifest.textures || {}));
  hash.update(JSON.stringify(manifest.chips || {}));
  hash.update(JSON.stringify(manifest.ui || {}));
  for (const [name] of SOUNDS) {
    const abs = join(audioRoot, name);
    if (existsSync(abs)) {
      hash.update(name);
      hash.update(readFileSync(abs));
    }
  }
  manifest.contentHash = hash.digest("hex").slice(0, 16);
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}

const written = [];
for (const [name, fn] of SOUNDS) {
  const { bytes } = writeWav(name, fn());
  written.push({ name, bytes });
  console.log(`  ✓ audio/${name} (${(bytes / 1024).toFixed(1)} KB)`);
}
refreshManifestHash();
console.log(`Roulette-Audio: ${written.length} Dateien nach ${audioRoot}`);
