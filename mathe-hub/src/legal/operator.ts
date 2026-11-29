/**
 * Stammdaten der Anbieter für die Rechtstexte.
 */
export const OPERATORS = [
  { name: "Elias Kaiser" },
  { name: "Reto Sonnemann" },
] as const;

export const OPERATOR_NAMES = OPERATORS.map((o) => o.name).join(" und ");

/** Keine telefonische Erreichbarkeit. */
export const OPERATOR_PHONE = null;

/** Elektronische Kontaktadresse. */
export const OPERATOR_EMAIL = "school.mathe.hub@protonmail.com";

/** Anschrift wird nicht veröffentlicht. */
export const OPERATOR_ADDRESS_PUBLISHED = false;

/** Kein Mindestalter; Zielgruppe ab Lebensbeginn. */
export const TARGET_AGE_DESCRIPTION =
  "Kinder und Jugendliche ab Lebensbeginn; es gilt kein Mindestalter";

/** Betroffenenanfragen bearbeitet der Administrator. */
export const PRIVACY_REQUESTS_HANDLED_BY = "den Administrator des Dienstes";

/** Hosting / Datenbank. */
export const HOSTER_NAME = "Google Firebase (Google Ireland Limited / Google LLC)";
