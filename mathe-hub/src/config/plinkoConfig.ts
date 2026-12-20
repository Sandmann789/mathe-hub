import { VIRTUAL_CURRENCY_NOTICE } from "../legal/casino.js";
import { PLINKO_TABLES } from "../services/casino/plinkoMath.js";

/** Einsatzgrenzen für Plinko (Spielgeld), abgestimmt auf die Casino-Ökonomie. */
export const PLINKO_LIMITS = {
  minBet: 1,
  maxBet: 500,
  maxOpenWagers: 40,
} as const;

export const PLINKO_PRESETS = [10, 25, 50, 100, 250, 500] as const;
export const PLINKO_AUTO_COUNTS = [10, 25, 50] as const;

/** Öffentliche Config ohne Secrets – für GET /api/casino/plinko/config. */
export function getPublicPlinkoConfig() {
  return {
    notice: VIRTUAL_CURRENCY_NOTICE,
    limits: { ...PLINKO_LIMITS },
    presets: [...PLINKO_PRESETS],
    autoCounts: [...PLINKO_AUTO_COUNTS],
    rows: { min: 8, max: 16, fallback: 12 },
    risks: ["low", "med", "high"] as const,
    tables: PLINKO_TABLES,
    animation: {
      dropTime: 0.32,
      segTime: 0.15,
      autoIntervalMs: 240,
      note: "Pfad und Auszahlung kommen ausschließlich vom Server. Die Kugel folgt nur dem gespeicherten Bit-Pfad.",
    },
  };
}
