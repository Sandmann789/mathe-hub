import {
  BALL_ALIGN_S,
  BALL_DROP_LEAD,
  BALL_DROP_S,
  BALL_REVERSE_END_S,
  BALL_REVERSE_S,
  BALL_SETTLE_S,
  FIXED_DT,
  ballLocalFactorAt,
  ballTrackRadiusAt,
  pocketLocalAngle,
  speedAt,
} from "./spa/spiele/js/games/roulette/unityWheel.js";

const DEG = Math.PI / 180;

function travelAmount(from, to, sign) {
  const tau = Math.PI * 2;
  if (sign >= 0) {
    let d = (to - from) % tau;
    if (d < 0) d += tau;
    return d;
  }
  let d = (from - to) % tau;
  if (d < 0) d += tau;
  return d;
}

console.log("t  factor  radius  speed  ballWorld");
for (let t = 0; t <= 9.4; t += 0.4) {
  const factor = ballLocalFactorAt(t);
  const speed = speedAt(t);
  const world = speed * (1 + factor);
  console.log(
    t.toFixed(1),
    factor.toFixed(3),
    ballTrackRadiusAt(t).toFixed(3),
    speed.toFixed(1),
    world.toFixed(1),
  );
}

const result = 13;
const pocket = pocketLocalAngle(result);
let local = 0;
let t = 0;
while (t + 1e-9 < BALL_DROP_S) {
  t += FIXED_DT;
  local += speedAt(t) * DEG * FIXED_DT * ballLocalFactorAt(t);
}
const desired = pocket - BALL_DROP_LEAD;
const correction = travelAmount(local, desired, 1);
console.log({
  reverse: [BALL_REVERSE_S, BALL_REVERSE_END_S],
  align: BALL_ALIGN_S,
  drop: BALL_DROP_S,
  settle: BALL_SETTLE_S,
  freeAtDropDeg: ((local * 180) / Math.PI).toFixed(1),
  correctionDeg: ((correction * 180) / Math.PI).toFixed(1),
  factorAtAlign: ballLocalFactorAt(BALL_ALIGN_S).toFixed(3),
  radiusAtDrop: ballTrackRadiusAt(BALL_DROP_S).toFixed(3),
});
