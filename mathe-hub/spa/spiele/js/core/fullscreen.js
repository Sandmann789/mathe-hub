/**
 * Einfacher Vollbild-Schalter für Casino-/Spielansichten.
 * Nutzt die Fullscreen-API auf dem übergebenen Element (meist die Spiel-Root).
 */

export function isFullscreenActive() {
  return Boolean(document.fullscreenElement);
}

/**
 * @param {HTMLElement} target
 * @returns {Promise<boolean>} true wenn Vollbild aktiv
 */
export async function toggleFullscreen(target) {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return false;
    }
    const el = target || document.documentElement;
    if (el.requestFullscreen) {
      await el.requestFullscreen();
      return true;
    }
  } catch {
    /* Browser blockiert oder nicht unterstützt */
  }
  return isFullscreenActive();
}

/**
 * Erzeugt einen deutsch beschrifteten Vollbild-Button.
 * @param {HTMLElement} target Element, das in Vollbild geht
 */
export function createFullscreenButton(target) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "game-fullscreen-btn layered layered-button";
  button.setAttribute("aria-label", "Vollbild");
  button.textContent = "Vollbild";

  const sync = () => {
    const on = document.fullscreenElement === target || document.fullscreenElement === document.documentElement;
    button.textContent = on ? "Fenster" : "Vollbild";
    button.setAttribute("aria-pressed", on ? "true" : "false");
  };

  button.addEventListener("click", async () => {
    await toggleFullscreen(target);
    sync();
  });
  document.addEventListener("fullscreenchange", sync);
  sync();

  return button;
}
