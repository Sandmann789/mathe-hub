import { randomInt } from "node:crypto";
import { CASINO_FEATURE } from "./versions.js";

/**
 * Zentraler Hinweis für alle (späteren) Zufalls-/Casino-Oberflächen.
 * Dauerhaft sichtbar, sobald solche Spiele existieren.
 */
export const VIRTUAL_CURRENCY_NOTICE =
  "Spielgeld – kein Echtgeld, keine Gewinne mit Geldwert.";

/** Ob Casino-Spiele grundsätzlich erlaubt sind (Feature-Flag). */
export function isCasinoEnabled(): boolean {
  return CASINO_FEATURE.enabled;
}

/** Altersprüfung für Casino – bei konfigurierter Mindestalter-Gruppe. */
export function canAccessCasino(ageConfirmedMinYears: number | null): boolean {
  if (!isCasinoEnabled()) {
    return false;
  }

  if (CASINO_FEATURE.minAgeGroup != null) {
    if (ageConfirmedMinYears == null || ageConfirmedMinYears < CASINO_FEATURE.minAgeGroup) {
      return false;
    }
  }

  return true;
}

/**
 * Serverseitiger, kryptographisch sicherer Zufall für künftige Spiele.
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
