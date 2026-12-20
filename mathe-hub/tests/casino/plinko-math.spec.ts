import { describe, expect, it } from "vitest";
import {
  plinkoMultipliers,
  plinkoPayout,
  plinkoRisk,
  plinkoRows,
} from "../../src/services/casino/plinkoMath.js";

describe("Plinko-Mathe", () => {
  it("klemmt Risiko und Reihen wie vorgegeben", () => {
    expect(plinkoRisk("low")).toBe("low");
    expect(plinkoRisk("high")).toBe("high");
    expect(plinkoRisk("wild")).toBe("med");
    expect(plinkoRows(12)).toBe(12);
    expect(plinkoRows(7)).toBe(12);
    expect(plinkoRows(15.9)).toBe(15);
    expect(plinkoRows(16.9)).toBe(12);
    expect(plinkoRows(Number.NaN)).toBe(12);
  });

  it("liefert die mittlere 12-Reihen-Tabelle", () => {
    expect(plinkoMultipliers("med", 12)).toEqual([
      3.07, 1.97, 1.36, 1.07, 0.97, 0.94, 0.94, 0.94, 0.97, 1.07, 1.36, 1.97, 3.07,
    ]);
  });

  it("zahlt 16 Reihen Hoch am Rand mit 10.13", () => {
    const table = plinkoMultipliers("high", 16);
    expect(table[0]).toBe(10.13);
    expect(table[16]).toBe(10.13);
    expect(plinkoPayout(100, 10.13)).toBe(1013);
  });

  it("rundet 10 × 0.94 auf 9", () => {
    expect(plinkoPayout(10, 0.94)).toBe(9);
    expect(plinkoPayout(0, 3)).toBe(0);
    expect(plinkoPayout(10, 0)).toBe(0);
  });
});
