/**
 * Bisherige Kugelanimation, unverändert als Fallback.
 * Feste 20-ms-Schritte, Start direkt auf der Außenbahn, kein Aufprall.
 */

import {
  BALL_ALIGN_END_S,
  BALL_ALIGN_S,
  BALL_DROP_S,
  BALL_POCKET,
  BALL_SETTLE_S,
  BALL_SPIRAL_S,
  BALL_TRACK,
  DEFAULT_SPEED_DEG,
  FIXED_DT,
  SPIN_DURATION_S,
  ballLocalFactorAt,
  ballRadiusAt,
  pocketLocalAngle,
  pocketLocalRadius,
  speedAt,
  trackBallLocal,
  trackRadius,
} from "./unityWheel.js";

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

/**
 * Rechnet die alte Spur ohne Browser-Schleife.
 * @param {object} options
 */
export function buildLegacyTrace(options) {
  const result = options.result;
  const pocketAngle =
    typeof options.pocketCenter === "function"
      ? options.pocketCenter(result)
      : pocketLocalAngle(result);
  const pocketRadius = pocketLocalRadius(result);
  const track = trackBallLocal();
  const trackAngle = Math.atan2(track.y, track.x);
  const startLocal = options.ballLocalAngle ?? 0;
  const wheelStart = options.wheelStartAngle ?? 0;

  let free = startLocal;
  let tPrep = 0;
  while (tPrep + 1e-9 < BALL_DROP_S) {
    tPrep += FIXED_DT;
    free += speedAt(tPrep) * DEG * FIXED_DT * ballLocalFactorAt(tPrep);
  }
  const alignCorrection = shortestTurn(free + trackAngle, pocketAngle);

  const frames = [];
  let simTime = 0;
  let wheelAngle = wheelStart;
  let freeLocal = startLocal;
  let dropLocal = 0;
  let dropRadius = trackRadius(ballRadiusAt(BALL_DROP_S));
  let fallPrepared = false;

  function pose(settled) {
    if (settled) {
      return {
        t: simTime,
        wheelAngle,
        ballAngle: wheelAngle + pocketAngle,
        ballLocalAngle: pocketAngle - trackAngle,
        ballRadius: pocketRadius,
        ballRadiusT: 0,
        ballScale: BALL_POCKET.worldScale,
        ballHeight: 0,
        ballOmega: DEFAULT_SPEED_DEG * DEG,
        wheelOmega: DEFAULT_SPEED_DEG * DEG,
        phase: "settle",
        settled: true,
        falling: false,
        result,
      };
    }
    return null;
  }

  frames.push({
    t: 0,
    wheelAngle,
    ballAngle: wheelAngle + startLocal + trackAngle,
    ballLocalAngle: startLocal,
    ballRadius: trackRadius(1),
    ballRadiusT: 1,
    ballScale: BALL_TRACK.worldScale,
    ballHeight: 0,
    ballOmega: speedAt(0) * (1 + ballLocalFactorAt(0)) * DEG,
    wheelOmega: speedAt(0) * DEG,
    phase: "track",
    settled: false,
    falling: false,
    result,
  });

  while (simTime + 1e-9 < SPIN_DURATION_S) {
    simTime += FIXED_DT;
    const speed = speedAt(simTime);
    wheelAngle += speed * DEG * FIXED_DT;
    freeLocal += speed * DEG * FIXED_DT * ballLocalFactorAt(simTime);
    let ballLocalAngle;
    let ballRadius;
    let falling = false;
    let settled = false;
    let ballScale = BALL_TRACK.worldScale;
    if (simTime < BALL_DROP_S) {
      ballLocalAngle = freeLocal + alignCorrection * alignProgress(simTime);
      ballRadius = trackRadius(ballRadiusAt(simTime));
    } else if (simTime < BALL_SETTLE_S) {
      if (!fallPrepared) {
        dropLocal = freeLocal + alignCorrection + trackAngle;
        dropRadius = trackRadius(ballRadiusAt(BALL_DROP_S));
        fallPrepared = true;
      }
      const span = Math.max(0.001, BALL_SETTLE_S - BALL_DROP_S);
      const p = simTime + FIXED_DT * 0.5 >= BALL_SETTLE_S ? 1 : smooth((simTime - BALL_DROP_S) / span);
      ballLocalAngle = dropLocal - trackAngle;
      ballRadius = dropRadius + (pocketRadius - dropRadius) * p;
      ballScale = BALL_TRACK.worldScale + (BALL_POCKET.worldScale - BALL_TRACK.worldScale) * p;
      falling = true;
    } else {
      frames.push(pose(true));
      continue;
    }
    const local = ballLocalAngle + trackAngle;
    frames.push({
      t: simTime,
      wheelAngle,
      ballAngle: wheelAngle + local,
      ballLocalAngle,
      ballRadius,
      ballRadiusT: ballRadiusAt(simTime),
      ballScale,
      ballHeight: 0,
      ballOmega: speed * (1 + ballLocalFactorAt(simTime)) * DEG,
      wheelOmega: speed * DEG,
      phase: falling ? "falling" : simTime < BALL_SPIRAL_S ? "track" : "spiral",
      settled,
      falling,
      result,
    });
  }

  const last = frames[frames.length - 1];
  if (!last.settled) frames.push(pose(true));

  return {
    duration: SPIN_DURATION_S,
    legacy: true,
    frames,
    poseAt(timeS) {
      return sampleFrames(frames, timeS);
    },
  };
}

/** Lineare Zwischenwerte zwischen zwei festen Schritten. */
export function sampleFrames(frames, timeS) {
  if (timeS <= frames[0].t) return { ...frames[0] };
  const last = frames[frames.length - 1];
  if (timeS >= last.t) return { ...last };
  let lo = 0;
  let hi = frames.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= timeS) lo = mid;
    else hi = mid;
  }
  const a = frames[lo];
  const b = frames[hi];
  const span = Math.max(1e-9, b.t - a.t);
  const u = (timeS - a.t) / span;
  const lerp = (x, y) => x + (y - x) * u;
  let dAngle = b.ballAngle - a.ballAngle;
  while (dAngle > Math.PI) dAngle -= Math.PI * 2;
  while (dAngle < -Math.PI) dAngle += Math.PI * 2;
  let dWheel = b.wheelAngle - a.wheelAngle;
  return {
    ...b,
    t: timeS,
    wheelAngle: a.wheelAngle + dWheel * u,
    ballAngle: a.ballAngle + dAngle * u,
    ballLocalAngle: lerp(a.ballLocalAngle, b.ballLocalAngle),
    ballRadius: lerp(a.ballRadius, b.ballRadius),
    ballRadiusT: lerp(a.ballRadiusT, b.ballRadiusT),
    ballScale: lerp(a.ballScale, b.ballScale),
    ballHeight: lerp(a.ballHeight ?? 0, b.ballHeight ?? 0),
    ballOmega: lerp(a.ballOmega, b.ballOmega),
    wheelOmega: lerp(a.wheelOmega, b.wheelOmega),
    settled: u >= 1 ? b.settled : a.settled && b.settled,
  };
}
