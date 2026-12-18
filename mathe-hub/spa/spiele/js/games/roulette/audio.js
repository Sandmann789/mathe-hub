import { assetUrl, resolveAsset, getDefaultManifest, loadAssetManifest } from "./assets.js";

/**
 * Roulette-Audio: Dateien + synthetischer Chip-Klick (Casino-Feeling).
 */
export function createRouletteAudio() {
  let unlocked = false;
  let muted = false;
  let master = 0.7;
  /** @type {Map<string, HTMLAudioElement>} */
  const buffers = new Map();
  /** @type {AudioContext|null} */
  let ctx = null;
  let lastChipAt = 0;

  const volumes = {
    chipPlace: 0.42,
    chipStack: 0.48,
    chipRemove: 0.28,
    spinStart: 0.55,
    ballRoll: 0.4,
    ballDrop: 0.65,
    win: 0.7,
    lose: 0.45,
  };

  function getCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    return ctx;
  }

  async function unlock() {
    if (unlocked) return;
    unlocked = true;
    const ac = getCtx();
    if (ac?.state === "suspended") {
      try {
        await ac.resume();
      } catch {
        /* ignore */
      }
    }
    const manifest = await loadAssetManifest();
    const entries = Object.entries(manifest.audio ?? getDefaultManifest().audio);
    await Promise.all(
      entries.map(async ([key, rel]) => {
        const href = (await resolveAsset(rel)) || assetUrl(rel);
        const audio = new Audio();
        audio.preload = "auto";
        audio.src = href;
        audio.addEventListener("error", () => {
          buffers.delete(key);
        });
        buffers.set(key, audio);
      }),
    );
  }

  function play(key) {
    if (muted || !unlocked) return;
    const base = buffers.get(key);
    if (!base) return;
    try {
      const node = base.cloneNode(true);
      node.volume = Math.max(0, Math.min(1, master * (volumes[key] ?? 0.5)));
      void node.play().catch(() => {});
    } catch {
      /* still OK */
    }
  }

  /**
   * Kurzer keramischer Chip-Klick via Web Audio (Fallback: chip-place.wav).
   * @param {{ stacked?: boolean, remove?: boolean }} [opts]
   */
  function playChip(opts = {}) {
    if (muted || !unlocked) return;
    const now = performance.now();
    // Schnelle Mehrfachklicks dämpfen, aber nicht blockieren
    const gap = now - lastChipAt;
    lastChipAt = now;
    const duck = gap < 70 ? 0.55 : gap < 120 ? 0.75 : 1;

    const ac = getCtx();
    if (!ac) {
      play("chipPlace");
      return;
    }
    if (ac.state === "suspended") void ac.resume();

    const stacked = Boolean(opts.stacked);
    const remove = Boolean(opts.remove);
    const t0 = ac.currentTime;

    // Variationen
    const pitch = 0.92 + Math.random() * 0.18;
    const vol =
      master *
      duck *
      (remove ? volumes.chipRemove : stacked ? volumes.chipStack : volumes.chipPlace) *
      (0.85 + Math.random() * 0.25);

    // 1) Kurzer Noise-Burst (Keramik/Filz-Kontakt)
    const noiseDur = stacked ? 0.045 : 0.055;
    const noiseBuf = ac.createBuffer(1, Math.ceil(ac.sampleRate * noiseDur), ac.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      const env = 1 - i / data.length;
      data[i] = (Math.random() * 2 - 1) * env * env;
    }
    const noise = ac.createBufferSource();
    noise.buffer = noiseBuf;
    const noiseFilter = ac.createBiquadFilter();
    noiseFilter.type = stacked ? "bandpass" : "highpass";
    noiseFilter.frequency.value = (stacked ? 2200 : 1400) * pitch;
    noiseFilter.Q.value = stacked ? 1.2 : 0.7;
    const noiseGain = ac.createGain();
    noiseGain.gain.setValueAtTime(vol * (stacked ? 0.55 : 0.4), t0);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t0 + noiseDur);
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(ac.destination);
    noise.start(t0);
    noise.stop(t0 + noiseDur + 0.01);

    // 2) Kurzer tonaler „Clack“ (Chip-Körper)
    const osc = ac.createOscillator();
    osc.type = "triangle";
    const baseFreq = remove ? 380 : stacked ? 920 : 640;
    osc.frequency.setValueAtTime(baseFreq * pitch, t0);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * pitch * 0.55, t0 + 0.04);
    const oscGain = ac.createGain();
    oscGain.gain.setValueAtTime(vol * (stacked ? 0.35 : 0.22), t0);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t0 + (stacked ? 0.07 : 0.05));
    const oscFilter = ac.createBiquadFilter();
    oscFilter.type = "lowpass";
    oscFilter.frequency.value = 3500 * pitch;
    osc.connect(oscFilter);
    oscFilter.connect(oscGain);
    oscGain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + 0.09);

    // Leiser Sample-Unterton, falls vorhanden (Textur)
    const sample = buffers.get("chipPlace");
    if (sample && !remove) {
      try {
        const node = sample.cloneNode(true);
        node.volume = Math.max(0, Math.min(1, vol * 0.22));
        node.playbackRate = 0.95 + Math.random() * 0.12;
        void node.play().catch(() => {});
      } catch {
        /* ignore */
      }
    }
  }

  function setMuted(value) {
    muted = Boolean(value);
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  function setMasterVolume(value) {
    master = Math.max(0, Math.min(1, Number(value) || 0));
  }

  function isMuted() {
    return muted;
  }

  return {
    unlock,
    play,
    playChip,
    setMuted,
    toggleMute,
    setMasterVolume,
    isMuted,
  };
}
