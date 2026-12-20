import {
  BALL_ALIGN_END_S,
  BALL_ALIGN_S,
  BALL_DROP_LEAD,
  BALL_DROP_S,
  BALL_REVERSE_END_S,
  FIXED_DT,
  ballLocalFactorAt,
  ballTrackRadiusAt,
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

let free = 0;
let t = 0;
const samples = [];
while (t + 1e-9 < BALL_DROP_S) {
  t += FIXED_DT;
  free += speedAt(t) * DEG * FIXED_DT * ballLocalFactorAt(t);
  if (Math.abs(t * 10 - Math.round(t * 10)) < 1e-6 && Math.round(t * 10) % 4 === 0) {
    samples.push(t);
  }
}

const result = 19;
const desired = pocketLocalAngle(result) - BALL_DROP_LEAD;
const correction = shortestTurn(free, desired);

console.log("t factor radius wheel ballWorld localDeg");
let prevLocal = 0;
let prevT = 0;
let freeNow = 0;
let time = 0;
let maxInnerRel = 0;
while (time + 1e-9 < BALL_DROP_S) {
  time += FIXED_DT;
  freeNow += speedAt(time) * DEG * FIXED_DT * ballLocalFactorAt(time);
  const local = freeNow + correction * alignProgress(time);
  if (time >= BALL_REVERSE_END_S) {
    const rel = Math.abs((local - prevLocal) / FIXED_DT) / DEG;
    if (rel > maxInnerRel) maxInnerRel = rel;
  }
  prevLocal = local;
  prevT = time;
  if (samples.some((s) => Math.abs(s - time) < FIXED_DT / 2)) {
    const world = speedAt(time) * (1 + ballLocalFactorAt(time));
    console.log(
      time.toFixed(1),
      ballLocalFactorAt(time).toFixed(3),
      ballTrackRadiusAt(time).toFixed(3),
      speedAt(time).toFixed(1),
      world.toFixed(1),
      ((local / DEG) % 360).toFixed(1),
    );
  }
}

const dropLocal = freeNow + correction * alignProgress(BALL_DROP_S);
console.log({
  correctionDeg: ((correction * 180) / Math.PI).toFixed(1),
  dropErrorDeg: ((shortestTurn(dropLocal, desired) * 180) / Math.PI).toFixed(2),
  maxInnerRelativeDegPerS: maxInnerRel.toFixed(2),
  outer: ballTrackRadiusAt(0),
});
