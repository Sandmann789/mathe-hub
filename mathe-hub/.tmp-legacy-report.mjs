import { buildLegacyTrace } from "./spa/spiele/js/games/roulette/spinLegacy.js";
import { pocketLocalAngle, pocketLocalRadius } from "./spa/spiele/js/games/roulette/unityWheel.js";

const FPS = 60;
const PX = 475 / 3.09;

function xy(pose) {
  return {
    x: Math.cos(pose.ballAngle) * pose.ballRadius * PX,
    y: Math.sin(pose.ballAngle) * pose.ballRadius * PX,
  };
}
function shortest(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

const trace = buildLegacyTrace({
  result: 17,
  pocketCenter: pocketLocalAngle,
  wheelStartAngle: 0.2,
  ballLocalAngle: 0,
});

// Sichtbarer Startsprung: Ruhepose im Fach gegen erste Spin-Pose.
const pocketR = pocketLocalRadius(17);
const idle = { ballAngle: 0.4, ballRadius: pocketR };
const first = trace.poseAt(0);
const jump = Math.hypot(
  Math.cos(first.ballAngle) * first.ballRadius * PX - Math.cos(idle.ballAngle) * idle.ballRadius * PX,
  Math.sin(first.ballAngle) * first.ballRadius * PX - Math.sin(idle.ballAngle) * idle.ballRadius * PX,
);

const dt = 1 / FPS;
let travel = 0;
let prev = trace.poseAt(0).ballAngle;
let startOmega = 0;
const omegas = [];
for (let t = dt; t <= 8.4; t += dt) {
  const pose = trace.poseAt(t);
  const step = shortest(prev, pose.ballAngle);
  travel += Math.abs(step);
  const omega = step / dt;
  omegas.push(omega);
  if (t <= 1) startOmega = Math.max(startOmega, Math.abs(omega));
  prev = pose.ballAngle;
}
let dropR = 0;
let minR = 99;
let maxR = 0;
for (let t = 6.2; t <= 7.8; t += dt) {
  const r = trace.poseAt(t).ballRadius * PX;
  minR = Math.min(minR, r);
  maxR = Math.max(maxR, r);
  dropR = maxR - minR;
}
const loss = 1 - Math.abs(omegas[Math.round(2.6 * FPS)]) / Math.abs(omegas[2]);
console.log(JSON.stringify({
  startJumpFromPocketPx: jump,
  firstRadiusPx: first.ballRadius * PX,
  pocketRadiusPx: pocketR * PX,
  startRevPerSec: startOmega / (Math.PI * 2),
  startDegPerSec: startOmega * 180 / Math.PI,
  lossFirst2_6s: loss,
  revolutionsUntilDrop: travel / (Math.PI * 2),
  radialSpanDuringLateSpinPx: dropR,
  duration: trace.duration,
  omegaAt0: Math.abs(omegas[0]) * 180 / Math.PI,
  omegaAt2_6: Math.abs(omegas[Math.round(2.6 * FPS)]) * 180 / Math.PI,
  omegaAt6: Math.abs(omegas[Math.round(6 * FPS)]) * 180 / Math.PI,
}, null, 2));
