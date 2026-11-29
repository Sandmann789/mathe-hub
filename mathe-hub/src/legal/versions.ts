import { env } from "../config/env.js";

/**
 * Versionsstände der Rechtstexte.
 * Bei inhaltlicher Änderung Version erhöhen – Spieler müssen erneut zustimmen.
 */
export const TERMS_VERSION = "3.0.0";
export const PRIVACY_VERSION = "3.0.0";

export const LEGAL_MIN_AGE_PLACEHOLDER =
  "kein Mindestalter (Zielgruppe ab Lebensbeginn)";

export const CASINO_FEATURE = {
  enabled: env.CASINO_ENABLED,
  minAgeGroup: env.CASINO_MIN_AGE > 0 ? env.CASINO_MIN_AGE : null,
  voluntaryDailyLimitMinutes: env.CASINO_DAILY_LIMIT_MINUTES,
  pauseHintAfterMinutes: env.CASINO_PAUSE_HINT_MINUTES,
};

/** Admin-Übersicht: aktuelle Betriebsangaben (keine offenen Entwurfsmarker). */
export const LEGAL_PLACEHOLDERS = [
  "Kontakt: school.mathe.hub@protonmail.com",
  "Hoster: Google Firebase",
  "Casino: freigeschaltet, ausschließlich Spielgeld ohne Echtgeldwert",
  "Mindestalter: keines",
  "Anschrift: nicht veröffentlicht",
  "Telefon: keines",
];
