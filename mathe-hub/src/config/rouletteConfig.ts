import { VIRTUAL_CURRENCY_NOTICE } from "../legal/casino.js";
import { WHEEL_ORDER, NUMBER_COLOR } from "../services/casino/rouletteRules.js";

/** Vorsichtige Einsatzgrenzen für europäisches Roulette (Spielgeld). */
export const ROULETTE_LIMITS = {
  /** Mindestbetrag pro Wettpunkt */
  minBetPerSpot: 1,
  /** Höchstbetrag pro Wettpunkt */
  maxBetPerSpot: 500,
  /** Maximale Gesamteinsätze einer Runde */
  maxTotalStakePerRound: 2000,
  /** Maximale Anzahl Wetten pro Runde */
  maxBetsPerRound: 40,
} as const;

/** Erlaubte Chip-Nennwerte (Client-Hinweis; Server prüft Beträge, nicht Chip-Typen). */
export const ROULETTE_CHIP_VALUES = [1, 5, 10, 25, 100, 500, 1000] as const;

/**
 * Animationshinweise für den Client (nicht bindend für die Server-Logik).
 * Die Runde ist mit der Play-Antwort bereits abgerechnet.
 */
export const ROULETTE_ANIMATION_NOTES = {
  /** Empfohlene Spin-Dauer in ms, bevor das Ergebnis angezeigt wird */
  suggestedSpinMs: 3500,
  /** Kurzpause nach Ergebnis, bevor neue Einsätze möglich wirken */
  suggestedSettleMs: 800,
  note:
    "Ergebnis und Auszahlung kommen ausschließlich vom Server. Client-Animation ist rein kosmetisch.",
} as const;

/** Öffentliche Config ohne Secrets – für GET /api/casino/roulette/config. */
export function getPublicRouletteConfig() {
  return {
    notice: VIRTUAL_CURRENCY_NOTICE,
    houseEdgePercent: 2.7,
    limits: { ...ROULETTE_LIMITS },
    chipValues: [...ROULETTE_CHIP_VALUES],
    wheelOrder: [...WHEEL_ORDER],
    colors: { ...NUMBER_COLOR },
    animation: { ...ROULETTE_ANIMATION_NOTES },
    payoutMultipliers: {
      plein: 35,
      cheval: 17,
      transversale: 11,
      trio: 11,
      carre: 8,
      basket: 8,
      sixline: 5,
      colonne: 2,
      douzaine: 2,
      rouge: 1,
      noir: 1,
      pair: 1,
      impair: 1,
      manque: 1,
      passe: 1,
    },
  };
}
