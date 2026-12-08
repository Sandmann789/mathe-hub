/**
 * Absolute Pfade unter /app/, damit Bilder auch ohne trailing slash
 * in der URL (z. B. /app#games) korrekt laden.
 */
const APP_BASE = "/app/";

export function asset(path) {
  const clean = String(path ?? "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/^app\//, "");
  return `${APP_BASE}${clean}`;
}

/** Stellt sicher, dass die Dokument-URL auf /app/ endet (Hash bleibt erhalten). */
export function ensureAppTrailingSlash() {
  if (location.pathname === "/app") {
    history.replaceState(null, "", `/app/${location.search}${location.hash}`);
  }
}
