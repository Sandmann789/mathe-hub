import { randomInt } from "node:crypto";
import { env } from "../config/env.js";

/**
 * Zentraler Hinweis für alle Zufalls-/Casino-Oberflächen.
 * Dauerhaft sichtbar, sobald solche Spiele existieren.
 */
export const VIRTUAL_CURRENCY_NOTICE =
  "Spielgeld – kein Echtgeld, keine Gewinne mit Geldwert.";

/** Ob Casino-Spiele grundsätzlich erlaubt sind (Feature-Flag, live aus env). */
export function isCasinoEnabled(): boolean {
  return env.CASINO_ENABLED;
}

/**
 * Casino-Zugang: Feature an, Nutzer-Objekt vorhanden, Status aktiv.
 * Kein Alters-Gate – das bleibt separat über CASINO_MIN_AGE / UI-Hinweise.
 */
export function canAccessCasino(
  user: { id: string; status: string } | null | undefined,
): boolean {
  if (!isCasinoEnabled()) {
    return false;
  }
  if (!user?.id) {
    return false;
  }
  return user.status === "active";
}

/**
 * Serverseitiger, kryptographisch sicherer Zufall.
 * Nie clientseitig nachbauen.
 */
export function secureGameRoll(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive < 1) {
    throw new Error("Ungueltiger Zufallsbereich.");
  }

  return randomInt(0, maxExclusive);
}

/** HTML-Banner für Lobby/Spiele. */
export function casinoNoticeHtml(): string {
  return `<p class="warning-box" role="status">${VIRTUAL_CURRENCY_NOTICE}</p>`;
}
