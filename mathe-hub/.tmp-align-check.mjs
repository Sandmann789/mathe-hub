import { buildSpinTrace } from "./spa/spiele/js/games/roulette/spinModel.js";
import { pocketLocalAngle } from "./spa/spiele/js/games/roulette/unityWheel.js";

function shortest(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

const trace = buildSpinTrace({
  result: 22,
  previousResult: 8,
  startSettled: true,
  wheelStartAngle: 0.3,
  ballStartAngle: pocketLocalAngle(8) + 0.3,
    seed: 1,
    pocketCenter: pocketLocalAngle,
  });

for (const t of [7.2, 7.3, 8.0, 8.9, 9.2, 9.7, 9.8]) {
  const p = trace.poseAt(t);
  const err = shortest(p.ballAngle - p.wheelAngle, pocketLocalAngle(22));
  console.log(t, p.phase, "localErrDeg", ((err * 180) / Math.PI).toFixed(1), "omega", p.ballOmega.toFixed(2), "wheel", p.wheelOmega.toFixed(2));
}
