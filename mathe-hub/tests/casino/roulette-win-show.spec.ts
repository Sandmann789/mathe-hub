// @ts-nocheck
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { betWins, winningBetKeys } from "../../spa/spiele/js/games/roulette/winBets.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const rouletteDir = join(root, "spa/spiele/js/games/roulette");

describe("Roulette-Gewinnshow", () => {
  it("erkennt Rot-Gewinn auf der 32 und sperrt Einfache Chancen bei 0", () => {
    const red = { type: "rouge", numbers: [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36] };
    const black = { type: "noir", numbers: [2, 4, 6, 8, 10, 11, 13, 15, 17, 20, 22, 24, 26, 28, 29, 31, 33, 35] };
    const plein = { type: "plein", numbers: [32] };
    expect(betWins(red, 32)).toBe(true);
    expect(betWins(black, 32)).toBe(false);
    expect(betWins(plein, 32)).toBe(true);
    expect(betWins(red, 0)).toBe(false);
    expect(winningBetKeys([red, black, plein], 32)).toEqual([
      "rouge:1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36",
      "plein:32",
    ]);
  });

  it("hält die Show bis zum Aufräumen und gibt den Tisch danach frei", () => {
    const view = readFileSync(join(rouletteDir, "view.js"), "utf8");
    const show = readFileSync(join(rouletteDir, "winShow.js"), "utf8");
    const winStart = view.indexOf("winShow?.start");
    const sweepAt = view.indexOf("await sweepBoardChips()");
    const stopAt = view.indexOf("await winShow?.stop");
    const unlockAt = view.indexOf('setPhase("result")', stopAt);
    expect(winStart).toBeGreaterThan(-1);
    expect(sweepAt).toBeGreaterThan(winStart);
    expect(stopAt).toBeGreaterThan(sweepAt);
    expect(unlockAt).toBeGreaterThan(stopAt);
    expect(view).toContain("const profit = net > 0");
    expect(view).toContain("if (profit) winShow?.start");
    expect(view).toContain("if (!paid)");
    expect(show).toContain("fireConfetti");
    expect(show).toContain("startConfettiRain");
    expect(show).toContain("win-disc-red.webp");
    expect(show).toContain("win-disc-black.webp");
    expect(show).toContain("win-disc-green.webp");
    expect(show).toContain("rou-win-burst-num");
    expect(show).not.toMatch(/AudioContext|new Audio\(|\.mp3|\.ogg|playSound/);
  });

  it("umrandet auf dem Setzfeld nur die gewonnenen eigenen Wetten", () => {
    const board = readFileSync(join(rouletteDir, "board.js"), "utf8");
    expect(board).toContain("wonKeys.has(key)");
    expect(board).toContain("pleinWon && num === n");
    expect(board).not.toContain("outcomeHit");
  });

  it("startet die Gewinnshow nur bei echtem Gewinn, nicht bei Verlust oder Einsatz zurück", () => {
    const view = readFileSync(join(rouletteDir, "view.js"), "utf8");
    expect(view).toContain("const profit = net > 0");
    expect(view).toContain("if (profit) winShow?.start");
    expect(view).toContain("celebrate = win === true && net > 0");
    expect(view).not.toMatch(/if \(!won\)/);
  });
});
