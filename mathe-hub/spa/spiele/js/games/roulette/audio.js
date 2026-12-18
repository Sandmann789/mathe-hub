import { assetUrl, resolveAsset, getDefaultManifest, loadAssetManifest } from "./assets.js";

/**
 * Roulette-Audio: lädt erst nach erster Benutzer-Geste.
 * Fehlende Dateien sind unkritisch.
 */
export function createRouletteAudio() {
  let unlocked = false;
  let muted = false;
  let master = 0.7;
  /** @type {Map<string, HTMLAudioElement>} */
  const buffers = new Map();
  const volumes = {
    chipPlace: 0.45,
    spinStart: 0.55,
    ballRoll: 0.4,
    ballDrop: 0.65,
    win: 0.7,
    lose: 0.45,
  };

  async function unlock() {
    if (unlocked) return;
    unlocked = true;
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
    setMuted,
    toggleMute,
    setMasterVolume,
    isMuted,
  };
}
