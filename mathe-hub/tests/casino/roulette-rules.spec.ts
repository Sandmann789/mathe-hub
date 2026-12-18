import { describe, expect, it } from "vitest";
import {
  ALL_CANONICAL_BETS,
  calculatePayout,
  CANONICAL_BETS,
  NUMBER_COLOR,
  TABLE_COLUMNS,
  TABLE_ROWS,
  validateBet,
  WHEEL_ORDER,
  type ValidatedBet,
} from "../../src/services/casino/rouletteRules.js";

describe("Roulette-Regeln – Rad und Farben", () => {
  it("hat die exakte europäische Radreihenfolge", () => {
    expect([...WHEEL_ORDER]).toEqual([
      0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
      16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
    ]);
    expect(WHEEL_ORDER).toHaveLength(37);
    expect(new Set(WHEEL_ORDER).size).toBe(37);
  });

  it("färbt 0 grün und die klassischen Rot/Schwarz-Zahlen", () => {
    expect(NUMBER_COLOR[0]).toBe("green");
    for (const n of [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]) {
      expect(NUMBER_COLOR[n]).toBe("red");
    }
    for (const n of [2, 4, 6, 8, 10, 11, 13, 15, 17, 20, 22, 24, 26, 28, 29, 31, 33, 35]) {
      expect(NUMBER_COLOR[n]).toBe("black");
    }
  });

  it("hat 12 Zeilen und 3 Spalten", () => {
    expect(TABLE_ROWS).toHaveLength(12);
    expect(TABLE_ROWS[0]).toEqual([1, 2, 3]);
    expect(TABLE_ROWS[11]).toEqual([34, 35, 36]);
    expect(TABLE_COLUMNS[0]).toHaveLength(12);
    expect(TABLE_COLUMNS[0]![0]).toBe(1);
    expect(TABLE_COLUMNS[2]![11]).toBe(36);
  });
});

describe("Roulette-Regeln – kanonische Wetten", () => {
  it("enthält 37 Plein-Wetten", () => {
    const pleins = ALL_CANONICAL_BETS.filter((b) => b.type === "plein");
    expect(pleins).toHaveLength(37);
    expect(pleins.every((b) => b.multiplier === 35)).toBe(true);
  });

  it("lehnt ungültige Kombinationen ab", () => {
    expect(() => validateBet({ type: "plein", numbers: [37], amount: 1 })).toThrow();
    expect(() => validateBet({ type: "plein", numbers: [1, 2], amount: 1 })).toThrow();
    expect(() => validateBet({ type: "cheval", numbers: [1, 3], amount: 1 })).toThrow();
    expect(() => validateBet({ type: "trio", numbers: [0, 1, 3], amount: 1 })).toThrow();
    expect(() => validateBet({ type: "rouge", numbers: [1], amount: 1 })).toThrow();
    expect(() => validateBet({ type: "plein", numbers: [1], amount: 0 })).toThrow();
  });

  it("akzeptiert bekannte Kantenfälle (0-Splits, Basket, Trio)", () => {
    expect(validateBet({ type: "cheval", numbers: [0, 1], amount: 5 }).multiplier).toBe(17);
    expect(validateBet({ type: "trio", numbers: [0, 2, 3], amount: 5 }).multiplier).toBe(11);
    expect(validateBet({ type: "basket", numbers: [0, 1, 2, 3], amount: 5 }).multiplier).toBe(8);
  });
});

describe("Roulette-Regeln – Auszahlungstabelle", () => {
  function asBet(type: string, numbers: number[], amount = 10): ValidatedBet {
    return validateBet({ type, numbers, amount });
  }

  it("zahlt Plein korrekt für alle 37 Ergebnisse", () => {
    for (let result = 0; result <= 36; result += 1) {
      const bet = asBet("plein", [result], 10);
      const payout = calculatePayout([bet], result);
      expect(payout.totalPayout).toBe(10 * 36);
      const miss = calculatePayout([asBet("plein", [(result + 1) % 37], 10)], result);
      expect(miss.totalPayout).toBe(0);
    }
  });

  it("prüft stichprobenartig alle Wetttypen gegen alle Ergebnisse", () => {
    const samples: ValidatedBet[] = [
      asBet("plein", [17]),
      asBet("cheval", [1, 2]),
      asBet("transversale", [1, 2, 3]),
      asBet("trio", [0, 1, 2]),
      asBet("carre", [1, 2, 4, 5]),
      asBet("basket", [0, 1, 2, 3]),
      asBet("sixline", [1, 2, 3, 4, 5, 6]),
      asBet("colonne", [...TABLE_COLUMNS[0]!]),
      asBet("douzaine", Array.from({ length: 12 }, (_, i) => i + 1)),
      asBet("rouge", ALL_CANONICAL_BETS.find((b) => b.type === "rouge")!.numbers),
      asBet("noir", ALL_CANONICAL_BETS.find((b) => b.type === "noir")!.numbers),
      asBet("pair", ALL_CANONICAL_BETS.find((b) => b.type === "pair")!.numbers),
      asBet("impair", ALL_CANONICAL_BETS.find((b) => b.type === "impair")!.numbers),
      asBet("manque", ALL_CANONICAL_BETS.find((b) => b.type === "manque")!.numbers),
      asBet("passe", ALL_CANONICAL_BETS.find((b) => b.type === "passe")!.numbers),
    ];

    for (const bet of samples) {
      for (let result = 0; result <= 36; result += 1) {
        const { totalPayout, details } = calculatePayout([bet], result);
        const covers = bet.numbers.includes(result);
        const evenMoney =
          result === 0 &&
          ["rouge", "noir", "pair", "impair", "manque", "passe"].includes(bet.type);
        const shouldWin = covers && !evenMoney;
        expect(details[0]!.won).toBe(shouldWin);
        expect(totalPayout).toBe(shouldWin ? bet.amount * (bet.multiplier + 1) : 0);
      }
    }
  });

  it("verliert Einfache Chancen bei 0 vollständig", () => {
    const rouge = asBet("rouge", ALL_CANONICAL_BETS.find((b) => b.type === "rouge")!.numbers, 100);
    expect(calculatePayout([rouge], 0).totalPayout).toBe(0);
    expect(calculatePayout([rouge], 1).totalPayout).toBe(200);
  });

  it("hat konsistente kanonische Keys", () => {
    expect(CANONICAL_BETS.get("plein:7")?.multiplier).toBe(35);
    expect(CANONICAL_BETS.has("cheval:1,3")).toBe(false);
    expect(CANONICAL_BETS.has("cheval:1,2")).toBe(true);
  });
});
