/**
 * Grafikqualität: High (3D) / Medium / Low (2D).
 * Auto: kein WebGL oder reduced-motion → 2D; sonst High mit Fallback.
 */

export const QUALITY = {
  HIGH: "high",
  MEDIUM: "medium",
  LOW: "low",
};

const STORAGE_KEY = "mathehub-roulette-quality";

function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
}

function hasWebGl() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl2") ||
        canvas.getContext("webgl") ||
        canvas.getContext("experimental-webgl"),
    );
  } catch {
    return false;
  }
}

export function detectAutoQuality() {
  if (prefersReducedMotion() || !hasWebGl()) return QUALITY.LOW;
  return QUALITY.HIGH;
}

export function loadStoredQuality() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (value === QUALITY.HIGH || value === QUALITY.MEDIUM || value === QUALITY.LOW) {
      return value;
    }
  } catch {
    /* private mode */
  }
  return "auto";
}

export function storeQuality(value) {
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    /* ignore */
  }
}

/**
 * Löst gespeicherte Einstellung (inkl. auto) zu einer konkreten Stufe auf.
 * @param {"auto"|"high"|"medium"|"low"} preference
 */
export function resolveQuality(preference = loadStoredQuality()) {
  if (preference === "auto" || !preference) return detectAutoQuality();
  if (preference === QUALITY.HIGH && (prefersReducedMotion() || !hasWebGl())) {
    return QUALITY.LOW;
  }
  return preference;
}

/**
 * Versucht 3D-Rad zu laden; bei Fehler null.
 * Dynamischer Import, damit ungebündelte SPA ohne three nicht bricht.
 */
export async function tryCreateWheel3d(container, options) {
  if (resolveQuality() !== QUALITY.HIGH) return null;
  if (!hasWebGl() || prefersReducedMotion()) return null;
  try {
    const mod = await import("./wheel3d.js");
    return await mod.createWheel3d(container, options);
  } catch {
    return null;
  }
}
