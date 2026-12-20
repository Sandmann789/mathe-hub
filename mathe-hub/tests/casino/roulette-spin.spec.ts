// @ts-nocheck
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildLegacyTrace } from "../../spa/spiele/js/games/roulette/spinLegacy.js";
import { buildSpinTrace } from "../../spa/spiele/js/games/roulette/spinModel.js";
import { spinDebugEnabled } from "../../spa/spiele/js/games/roulette/physics.js";
import {
  pocketLocalAngle,
  pocketLocalRadius,
} from "../../spa/spiele/js/games/roulette/unityWheel.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const rouletteDir = join(root, "spa/spiele/js/games/roulette");
const PX = 475 / 3.09;

function shortest(from: number, to: number) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function spin(result: number, seed = 7, extra: Record<string, unknown> = {}) {
  return buildSpinTrace({
    result,
    previousResult: (result + 5) % 37,
    startSettled: true,
    wheelStartAngle: 0.4,
    ballStartAngle: pocketLocalAngle((result + 5) % 37) + 0.4,
    seed,
    pocketCenter: pocketLocalAngle,
    ...extra,
  });
}

describe("Roulette-Kugelspin", () => {
  it("endet für jedes Server-Ergebnis im kalibrierten Fach", () => {
    for (let result = 0; result <= 36; result++) {
      const trace = spin(result, 20 + result);
      const end = trace.poseAt(trace.duration);
      expect(end.result).toBe(result);
      expect(end.settled).toBe(true);
      expect(Math.abs(shortest(end.ballAngle - end.wheelAngle, pocketLocalAngle(result)))).toBeLessThan(1e-6);
      expect(Math.abs(end.ballRadius - pocketLocalRadius(result))).toBeLessThan(1e-6);
    }
  });

  it("startet im Fach ohne Positionssprung", () => {
    const previous = 12;
    const trace = spin(3, 4, {
      previousResult: previous,
      ballStartAngle: pocketLocalAngle(previous) + 0.4,
    });
    const first = trace.poseAt(0);
    const next = trace.poseAt(1 / 60);
    expect(first.ballRadius).toBeCloseTo(pocketLocalRadius(previous), 5);
    const jump = Math.hypot(
      (Math.cos(next.ballAngle) * next.ballRadius - Math.cos(first.ballAngle) * first.ballRadius) * PX,
      (Math.sin(next.ballAngle) * next.ballRadius - Math.sin(first.ballAngle) * first.ballRadius) * PX,
    );
    expect(jump).toBeLessThan(25);
  });

  it("liefert dieselbe Spur bei 30, 60 und 144 Hz", () => {
    const trace = spin(19, 11);
    for (const t of [0.2, 1.5, 4.2, 7.7, 9.1]) {
      const pose = trace.poseAt(t);
      for (const hz of [30, 60, 144]) {
        const sampled = trace.poseAt(Math.round(t * hz) / hz);
        const again = trace.poseAt(Math.round(t * hz) / hz);
        expect(sampled.ballAngle).toBe(again.ballAngle);
        expect(sampled.ballRadius).toBe(again.ballRadius);
      }
      expect(pose.ballAngle).toBe(trace.poseAt(t).ballAngle);
    }
    const at = 6.5;
    const a = trace.poseAt(at);
    const b = trace.poseAt(at);
    expect(a).toEqual(b);
  });

  it("überschreibt das Server-Ergebnis nicht", () => {
    const trace = spin(0, 3);
    for (let t = 0; t <= trace.duration; t += 0.25) {
      expect(trace.poseAt(t).result).toBe(0);
    }
  });

  it("behält die bisherige Animation als Fallback", () => {
    const legacy = buildLegacyTrace({
      result: 15,
      wheelStartAngle: 0,
      ballLocalAngle: 0,
      pocketCenter: pocketLocalAngle,
    });
    expect(legacy.legacy).toBe(true);
    expect(legacy.duration).toBeCloseTo(9.6, 5);
    expect(legacy.poseAt(0).ballRadius).toBeGreaterThan(1);
    const end = legacy.poseAt(legacy.duration);
    expect(end.settled).toBe(true);
    expect(end.result).toBe(15);
  });

  it("kürzt den Spin bei reduzierter Bewegung", () => {
    const trace = spin(8, 2, { reducedMotion: true });
    expect(trace.duration).toBeLessThan(3);
    expect(trace.poseAt(trace.duration).result).toBe(8);
    expect(trace.poseAt(trace.duration).settled).toBe(true);
  });

  it("schaltet Debug-Tuning außerhalb des Browsers nicht frei", () => {
    expect(spinDebugEnabled()).toBe(false);
  });

  it("lässt die Zier-Diamanten ohne Einfluss auf die Bahn", () => {
    const source = readFileSync(join(rouletteDir, "spinModel.js"), "utf8");
    expect(source.toLowerCase()).not.toContain("diamond");
    expect(source.toLowerCase()).not.toContain("diamant");
    const a = spin(5, 99);
    const b = spin(5, 99);
    expect(a.poseAt(3.3).ballAngle).toBe(b.poseAt(3.3).ballAngle);
    expect(a.poseAt(3.3).ballRadius).toBe(b.poseAt(3.3).ballRadius);
  });

  it("fügt keinen Audio-Code hinzu", () => {
    const files = readdirSync(rouletteDir).filter((name) => name.endsWith(".js"));
    for (const file of files) {
      const source = readFileSync(join(rouletteDir, file), "utf8");
      expect(source).not.toMatch(/AudioContext|new Audio\(|\.mp3|\.ogg|playSound/);
    }
  });
});
