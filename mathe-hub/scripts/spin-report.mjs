/**
 * Wertet den Roulette-Kugelspin für alle 37 Fächer aus.
 * Aufruf: npm run spin:report
 * Optional: npm run spin:report -- --legacy
 */

import { buildLegacyTrace } from "../spa/spiele/js/games/roulette/spinLegacy.js";
import { buildSpinTrace } from "../spa/spiele/js/games/roulette/spinModel.js";
import {
  pocketLocalAngle,
  pocketLocalRadius,
} from "../spa/spiele/js/games/roulette/unityWheel.js";

const LEGACY = process.argv.includes("--legacy");
const RUNS = 4;
const FPS = 60;
const WHEEL_PX = 475;
const UNITS = 3.09;
const PX_PER_UNIT = WHEEL_PX / UNITS;

function ballXY(pose) {
  return {
    x: Math.cos(pose.ballAngle) * pose.ballRadius * PX_PER_UNIT,
    y: Math.sin(pose.ballAngle) * pose.ballRadius * PX_PER_UNIT,
  };
}

function shortest(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function analyze(trace, result) {
  const dt = 1 / FPS;
  const samples = [];
  for (let t = 0; t <= trace.duration + 1e-9; t += dt) {
    samples.push(trace.poseAt(Math.min(t, trace.duration)));
  }
  const end = trace.poseAt(trace.duration);

  // Startsprung: Bewegung der ersten drei Bilder, solange die Kugel das Fach verlässt.
  // Später ist der Schritt bei Bahntempo größer, bleibt aber stetig.
  let startJump = 0;
  const startWindow = Math.min(samples.length - 1, 3);
  for (let i = 1; i <= startWindow; i++) {
    const a = ballXY(samples[i - 1]);
    const b = ballXY(samples[i]);
    startJump = Math.max(startJump, Math.hypot(b.x - a.x, b.y - a.y));
  }
  for (let i = 2; i <= Math.min(samples.length - 1, Math.round(0.8 * FPS)); i++) {
    const a = ballXY(samples[i - 2]);
    const b = ballXY(samples[i - 1]);
    const c = ballXY(samples[i]);
    const step = Math.hypot(c.x - b.x, c.y - b.y);
    const prev = Math.hypot(b.x - a.x, b.y - a.y);
    startJump = Math.max(startJump, Math.abs(step - prev));
  }

  // Starttempo: größte Winkelgeschwindigkeit in der ersten Sekunde nach dem Abwurf.
  let startOmega = 0;
  for (let i = 1; i < samples.length; i++) {
    if (samples[i].t > 1.6) break;
    const omega = Math.abs(shortest(samples[i - 1].ballAngle, samples[i].ballAngle)) / dt;
    if (omega > startOmega) startOmega = omega;
  }

  let travel = 0;
  let prev = samples[0].ballAngle;
  let releaseIndex = samples.length - 1;
  for (let i = 1; i < samples.length; i++) {
    const phase = samples[i].phase;
    if (phase === "drop" || phase === "bounce" || phase === "falling" || phase === "settle") {
      releaseIndex = i;
      break;
    }
    travel += Math.abs(shortest(prev, samples[i].ballAngle));
    prev = samples[i].ballAngle;
  }

  const omegas = [];
  for (let i = 1; i <= releaseIndex; i++) {
    omegas.push(shortest(samples[i - 1].ballAngle, samples[i].ballAngle) / dt);
  }
  const acc = [];
  for (let i = 1; i < omegas.length; i++) acc.push((omegas[i] - omegas[i - 1]) / dt);
  let maxJerk = 0;
  for (let i = 1; i < acc.length; i++) {
    maxJerk = Math.max(maxJerk, Math.abs(acc[i] - acc[i - 1]));
  }

  let bounces = 0;
  let maxBounce = 0;
  let wasAir = false;
  for (const sample of samples) {
    const h = sample.ballHeight ?? 0;
    if (h > 0.012) {
      maxBounce = Math.max(maxBounce, h);
      wasAir = true;
    } else if (wasAir && (sample.phase === "bounce" || sample.phase === "drop")) {
      bounces += 1;
      wasAir = false;
    }
  }

  const pocket = pocketLocalAngle(result);
  const endLocal = shortest(0, end.ballAngle - end.wheelAngle);
  const target = shortest(0, pocket);
  const angleError = Math.abs(shortest(endLocal, target));
  const radiusError = Math.abs((end.ballRadius ?? 0) - pocketLocalRadius(result));
  const endOk = Boolean(end.settled) && end.result === result && angleError < 0.02 && radiusError < 0.02;

  return {
    startJumpPx: startJump,
    startRevPerSec: startOmega / (Math.PI * 2),
    revolutions: travel / (Math.PI * 2),
    maxJerk,
    bounces,
    maxBounceHeight: maxBounce,
    duration: trace.duration,
    endOk,
    endAngle: end.ballAngle,
    pathKey: samples
      .filter((_, i) => i % 12 === 0)
      .map((s) => s.ballAngle.toFixed(3))
      .join(","),
  };
}

function mean(values) {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
}

const rows = [];
let allEndOk = true;
let pathSpreadOk = true;

for (let result = 0; result <= 36; result++) {
  const runs = [];
  for (let run = 0; run < RUNS; run++) {
    const options = {
      result,
      pocketCenter: pocketLocalAngle,
      wheelStartAngle: run * 0.37,
      ballStartAngle: pocketLocalAngle((result + 11) % 37) + run * 0.2,
      ballLocalAngle: 0.15 * run,
      startSettled: true,
      previousResult: (result + 11) % 37,
      seed: 1000 + result * 17 + run * 91,
    };
    const trace = LEGACY ? buildLegacyTrace(options) : buildSpinTrace(options);
    runs.push(analyze(trace, result));
  }
  const endOk = runs.every((run) => run.endOk);
  allEndOk &&= endOk;
  const uniquePaths = new Set(runs.map((run) => run.pathKey)).size;
  if (!LEGACY && uniquePaths < 2) pathSpreadOk = false;
  const row = {
    result,
    startJumpPx: Math.max(...runs.map((run) => run.startJumpPx)),
    startRevPerSec: mean(runs.map((run) => run.startRevPerSec)),
    revolutions: mean(runs.map((run) => run.revolutions)),
    maxJerk: Math.max(...runs.map((run) => run.maxJerk)),
    bounces: mean(runs.map((run) => run.bounces)),
    maxBounceHeight: Math.max(...runs.map((run) => run.maxBounceHeight)),
    duration: mean(runs.map((run) => run.duration)),
    endOk,
    uniquePaths,
  };
  rows.push(row);
  console.log(
    [
      `Fach ${String(result).padStart(2, " ")}`,
      `Startsprung ${row.startJumpPx.toFixed(1)} px`,
      `v0 ${row.startRevPerSec.toFixed(2)} U/s`,
      `Umläufe ${row.revolutions.toFixed(2)}`,
      `Ruck ${row.maxJerk.toFixed(1)}`,
      `Aufpralle ${row.bounces.toFixed(1)}`,
      `Höhe ${row.maxBounceHeight.toFixed(3)}`,
      `Dauer ${row.duration.toFixed(2)} s`,
      `Endfach ${row.endOk ? "true" : "false"}`,
      `Pfade ${row.uniquePaths}`,
    ].join(" | "),
  );
}

console.log("");
console.log(LEGACY ? "Modus: bisherige Animation" : "Modus: realistische Physik");
console.log(`Startsprung max: ${Math.max(...rows.map((r) => r.startJumpPx)).toFixed(1)} px`);
console.log(`Starttempo mittel: ${mean(rows.map((r) => r.startRevPerSec)).toFixed(2)} U/s`);
console.log(`Umläufe mittel: ${mean(rows.map((r) => r.revolutions)).toFixed(2)}`);
console.log(`Ruck max: ${Math.max(...rows.map((r) => r.maxJerk)).toFixed(1)}`);
console.log(`Aufpralle mittel: ${mean(rows.map((r) => r.bounces)).toFixed(2)}`);
console.log(`Sprunghöhe max: ${Math.max(...rows.map((r) => r.maxBounceHeight)).toFixed(3)}`);
console.log(`Dauer mittel: ${mean(rows.map((r) => r.duration)).toFixed(2)} s`);
console.log(`Endfach immer Ziel: ${allEndOk}`);
console.log(`Pfade unterscheiden sich: ${LEGACY ? "nicht gefordert" : pathSpreadOk}`);

if (!allEndOk) process.exitCode = 1;
