import {
  BALL_ALIGN_END_S,
  BALL_ALIGN_S,
  BALL_DROP_S,
  BALL_REVERSE_END_S,
  BALL_SETTLE_S,
  FIXED_DT,
  ballLocalFactorAt,
  pocketLocalAngle,
  speedAt,
} from "./spa/spiele/js/games/roulette/unityWheel.js";

const DEG = Math.PI / 180;

function shortestTurn(from, to) {
  const tau = Math.PI * 2;
  let d = (to - from) % tau;
  if (d > Math.PI) d -= tau;
  if (d < -Math.PI) d += tau;
  return d;
}
function smooth(t) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}
function alignProgress(timeS) {
  if (timeS <= BALL_ALIGN_S) return 0;
  if (timeS >= BALL_ALIGN_END_S) return 1;
  return smooth((timeS - BALL_ALIGN_S) / (BALL_ALIGN_END_S - BALL_ALIGN_S));
}

const result = 7;
const pocket = pocketLocalAngle(result);
let free = 0;
let t = 0;
while (t + 1e-9 < BALL_DROP_S) {
  t += FIXED_DT;
  free += speedAt(t) * DEG * FIXED_DT * ballLocalFactorAt(t);
}
const correction = shortestTurn(free, pocket);

let local = 0;
let time = 0;
let prev = null;
let maxRel = 0;
free = 0;
while (time + 1e-9 < BALL_SETTLE_S) {
  time += FIXED_DT;
  free += speedAt(time) * DEG * FIXED_DT * ballLocalFactorAt(time);
  if (time < BALL_DROP_S) local = free + correction * alignProgress(time);
  else local = free + correction;
  if (time >= BALL_REVERSE_END_S && prev != null) {
    const rel = Math.abs(shortestTurn(prev, local)) / FIXED_DT / DEG;
    if (rel > maxRel) maxRel = rel;
  }
  prev = local;
}
const endLocal = time >= BALL_DROP_S ? free + correction : local;
console.log({
  correctionDeg: ((correction * 180) / Math.PI).toFixed(1),
  settleErrorDeg: ((shortestTurn(endLocal, pocket) * 180) / Math.PI).toFixed(3),
  maxRelativeDegPerSAfterLock: maxRel.toFixed(3),
  wheelAtLock: speedAt(BALL_REVERSE_END_S).toFixed(1),
  wheelAtDrop: speedAt(BALL_DROP_S).toFixed(1),
  wheelAtSettle: speedAt(BALL_SETTLE_S).toFixed(1),
});
