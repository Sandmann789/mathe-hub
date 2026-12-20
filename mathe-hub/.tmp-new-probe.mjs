import { buildSpinTrace } from "./spa/spiele/js/games/roulette/spinModel.js";
import { pocketLocalAngle, pocketLocalRadius } from "./spa/spiele/js/games/roulette/unityWheel.js";

const trace = buildSpinTrace({
  result: 17,
  previousResult: 4,
  startSettled: true,
  wheelStartAngle: 0.2,
  ballStartAngle: pocketLocalAngle(4) + 0.2,
  seed: 42,
  pocketCenter: pocketLocalAngle,
});

const dt = 1 / 60;
let prev = trace.poseAt(0);
let maxLaunchStep = 0;
let maxOmega = 0;
let travel = 0;
let releaseT = null;
let bounces = 0;
let air = false;
let maxH = 0;
for (let t = dt; t <= trace.duration; t += dt) {
  const pose = trace.poseAt(t);
  const dx = (Math.cos(pose.ballAngle) * pose.ballRadius - Math.cos(prev.ballAngle) * prev.ballRadius) * (475 / 3.09);
  const dy = (Math.sin(pose.ballAngle) * pose.ballRadius - Math.sin(prev.ballAngle) * prev.ballRadius) * (475 / 3.09);
  const step = Math.hypot(dx, dy);
  if (t <= 0.8) maxLaunchStep = Math.max(maxLaunchStep, step);
  let d = pose.ballAngle - prev.ballAngle;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  const omega = Math.abs(d) / dt;
  if (t <= 1.4) maxOmega = Math.max(maxOmega, omega);
  if (!releaseT && (pose.phase === "drop" || pose.phase === "bounce")) releaseT = t;
  if (!releaseT) travel += Math.abs(d);
  const h = pose.ballHeight || 0;
  maxH = Math.max(maxH, h);
  if (h > 0.012) air = true;
  else if (air) {
    bounces += 1;
    air = false;
  }
  if (Math.abs(t - 0.66) < dt || Math.abs(t - 2) < dt || Math.abs(t - 4) < dt || Math.abs(t - 6) < dt || Math.abs(t - 8) < dt) {
    console.log(t.toFixed(2), pose.phase, "r", pose.ballRadius.toFixed(3), "w", (d / dt).toFixed(2), "h", h.toFixed(3));
  }
  prev = pose;
}
const end = trace.poseAt(trace.duration);
const local = end.ballAngle - end.wheelAngle;
let err = local - pocketLocalAngle(17);
while (err > Math.PI) err -= Math.PI * 2;
while (err < -Math.PI) err += Math.PI * 2;
console.log({
  duration: trace.duration,
  maxLaunchStepPx: maxLaunchStep,
  startRev: maxOmega / (Math.PI * 2),
  revolutions: travel / (Math.PI * 2),
  releaseT,
  bounces,
  maxH,
  endPhase: end.phase,
  settled: end.settled,
  angleErr: err,
  radiusErr: end.ballRadius - pocketLocalRadius(17),
  startRadius: trace.poseAt(0).ballRadius,
});
