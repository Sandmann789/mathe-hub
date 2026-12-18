import { describe, expect, it } from "vitest";
import {
  ALL_CANONICAL_BETS,
  calculatePayout,
  rollResult,
  validateBet,
  type ValidatedBet,
} from "../../src/services/casino/rouletteRules.js";

/**
 * Reine Monte-Carlo-Simulation (ohne DB): roll + payout.
 * Erwartete Rückzahlung europäisches Roulette ≈ 97,3 %.
 */
describe("Roulette-Simulation", () => {
  it(
    "liefert bei >= 1_000_000 Runden erwartete Return-Rate ~97.3%",
    () => {
      const rounds = 1_000_000;
      const stakePerRound = 1;

      // Ein Satz: je eine Wette pro Typ (gleicher Einsatz) – House Edge bleibt ~2.7%
      const bets: ValidatedBet[] = [
        validateBet({ type: "plein", numbers: [17], amount: stakePerRound }),
        validateBet({ type: "cheval", numbers: [1, 2], amount: stakePerRound }),
        validateBet({ type: "transversale", numbers: [1, 2, 3], amount: stakePerRound }),
        validateBet({ type: "trio", numbers: [0, 1, 2], amount: stakePerRound }),
        validateBet({ type: "carre", numbers: [1, 2, 4, 5], amount: stakePerRound }),
        validateBet({ type: "basket", numbers: [0, 1, 2, 3], amount: stakePerRound }),
        validateBet({
          type: "sixline",
          numbers: [1, 2, 3, 4, 5, 6],
          amount: stakePerRound,
        }),
        validateBet({
          type: "colonne",
          numbers: ALL_CANONICAL_BETS.find((b) => b.type === "colonne")!.numbers,
          amount: stakePerRound,
        }),
        validateBet({
          type: "douzaine",
          numbers: Array.from({ length: 12 }, (_, i) => i + 1),
          amount: stakePerRound,
        }),
        validateBet({
          type: "rouge",
          numbers: ALL_CANONICAL_BETS.find((b) => b.type === "rouge")!.numbers,
          amount: stakePerRound,
        }),
        validateBet({
          type: "noir",
          numbers: ALL_CANONICAL_BETS.find((b) => b.type === "noir")!.numbers,
          amount: stakePerRound,
        }),
        validateBet({
          type: "pair",
          numbers: ALL_CANONICAL_BETS.find((b) => b.type === "pair")!.numbers,
          amount: stakePerRound,
        }),
        validateBet({
          type: "impair",
          numbers: ALL_CANONICAL_BETS.find((b) => b.type === "impair")!.numbers,
          amount: stakePerRound,
        }),
        validateBet({
          type: "manque",
          numbers: ALL_CANONICAL_BETS.find((b) => b.type === "manque")!.numbers,
          amount: stakePerRound,
        }),
        validateBet({
          type: "passe",
          numbers: ALL_CANONICAL_BETS.find((b) => b.type === "passe")!.numbers,
          amount: stakePerRound,
        }),
      ];

      let totalStake = 0;
      let totalPayout = 0;
      const counts = new Array(37).fill(0);

      for (let i = 0; i < rounds; i += 1) {
        const result = rollResult();
        counts[result] += 1;
        const payout = calculatePayout(bets, result);
        totalStake += payout.totalStake;
        totalPayout += payout.totalPayout;
      }

      const returnRate = totalPayout / totalStake;
      // Toleranz großzügig wegen Varianz bei gemischten Wetten
      expect(returnRate).toBeGreaterThan(0.96);
      expect(returnRate).toBeLessThan(0.985);

      // Verteilungs-Check: jede Zahl sollte grob 1/37 der Würfe treffen
      const expected = rounds / 37;
      for (let n = 0; n <= 36; n += 1) {
        const ratio = counts[n]! / expected;
        expect(ratio).toBeGreaterThan(0.85);
        expect(ratio).toBeLessThan(1.15);
      }
    },
    120_000,
  );

  it("einzelne Plein-Wette hat theoretisch exakt 36/37 Rückzahlung", () => {
    // Exakte Enumeration über alle 37 Ergebnisse (kein Zufall)
    const bet = validateBet({ type: "plein", numbers: [5], amount: 100 });
    let stake = 0;
    let payout = 0;
    for (let r = 0; r <= 36; r += 1) {
      const p = calculatePayout([bet], r);
      stake += p.totalStake;
      payout += p.totalPayout;
    }
    expect(payout / stake).toBeCloseTo(36 / 37, 10);
  });
});
