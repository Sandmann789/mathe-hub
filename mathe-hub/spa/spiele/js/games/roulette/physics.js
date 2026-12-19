/**
 * Rad- und Kugeldrehung.
 *
 * Richtung und 3×-Gegenlauf stammen aus mativallej/casino-roulette-game:
 *   wheel.Rotate(forward * speed * dt)
 *   ball.Rotate(back * speed * 3 * dt)
 *
 * Die Vorlage setzt die Kugel danach direkt ins Pocket. Hier startet sie
 * ganz außen, dreht mit abnehmender Geschwindigkeit nach innen und fällt
 * anschließend in das Server-Pocket.
 */

import {
  BALL_ALIGN_S,
  BALL_DROP_LEAD,
  BALL_DROP_S,
  BALL_POCKET,
  BALL_SETTLE_S,
  BALL_SPEED_FACTOR,
  BALL_SPIRAL_S,
  BALL_TRACK,
  DEFAULT_SPEED_DEG,
  FIXED_DT,
  SPIN_DURATION_S,
  ballRadiusAt,
  pocketLocalAngle,
  pocketLocalRadius,
  speedAt,
  trackBallLocal,
  trackRadius,
} from "./unityWheel.js";

const DEG = Math.PI / 180;

function pocketAngleOf(options, result) {
  const fn = options.pocketCenter || options.pocketAngle;
  if (typeof fn === "function") return fn(result);
  return pocketLocalAngle(result);
}

/** Wie weit `from` noch abnehmen muss, um `to` in Laufrichtung zu erreichen. */
function forwardAmount(from, to) {
  const tau = Math.PI * 2;
  let d = (from - to) % tau;
  if (d < 0) d += tau;
  return d;
}

function smooth(t) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

function poseOf(state) {
  const pocket = state.pocketAngle;
  const trackAngle = state.trackAngle;
  const freeAngle = state.wheelAngle + state.ballLocalAngle + trackAngle;
  const lockedAngle = state.wheelAngle + pocket;
  const ballAngle = state.settled
    ? lockedAngle
    : Number.isFinite(state.ballAngle)
      ? state.ballAngle
      : freeAngle;
  return {
    wheelAngle: state.wheelAngle,
    ballAngle,
    ballLocalAngle: state.ballLocalAngle,
    ballRadiusT: state.settled ? 0 : state.ballRadiusT,
    ballRadius: state.settled ? state.pocketRadius ?? 0 : state.ballRadius,
    ballScale: state.settled ? BALL_POCKET.worldScale : state.ballScale ?? BALL_TRACK.worldScale,
    phase: state.settled ? "settle" : state.falling ? "falling" : state.spinning ? "track" : "idle",
    wheelOmega: state.speed * DEG,
    ballOmega: state.settled
      ? state.speed * DEG
      : (state.speed - state.speed * BALL_SPEED_FACTOR) * DEG,
    settled: state.settled,
    result: state.result,
  };
}

/**
 * Dauerlauf: Rad mit defaultSpeed, Kugel gegenläufig
 * bzw. nach dem Fall fest im Pocket.
 */
export function createIdleChoreography(options = {}) {
  const track = trackBallLocal();
  const state = {
    wheelAngle: options.wheelAngle ?? 0,
    ballLocalAngle: options.ballLocalAngle ?? 0,
    trackAngle: options.trackAngle ?? Math.atan2(track.y, track.x),
    settled: Boolean(options.settled),
    falling: false,
    captureBlend: options.settled ? 1 : 0,
    ballRadiusT: options.settled ? 0 : 1,
    result: options.result ?? null,
    pocketAngle:
      options.pocketAngle ??
      (options.result != null ? pocketLocalAngle(options.result) : 0),
    speed: DEFAULT_SPEED_DEG,
    spinning: false,
  };

  let raf = 0;
  let last = 0;
  let acc = 0;
  let running = false;

  function publish() {
    options.onUpdate?.(poseOf(state));
  }

  function step(dt) {
    const delta = state.speed * DEG * dt;
    state.wheelAngle += delta;
    if (!state.settled) state.ballLocalAngle -= delta * BALL_SPEED_FACTOR;
  }

  function frame(now) {
    if (!running) return;
    if (!last) last = now;
    let dt = (now - last) / 1000;
    last = now;
    dt = Math.min(dt, 0.05);
    acc += dt;
    while (acc >= FIXED_DT) {
      step(FIXED_DT);
      acc -= FIXED_DT;
    }
    publish();
    raf = requestAnimationFrame(frame);
  }

  return {
    start() {
      if (running) return;
      running = true;
      last = 0;
      acc = 0;
      publish();
      raf = requestAnimationFrame(frame);
    },
    cancel() {
      running = false;
      cancelAnimationFrame(raf);
      raf = 0;
    },
    getPose: () => poseOf(state),
  };
}

/**
 * @param {{
 *   result: number,
 *   pocketCenter?: (n: number) => number,
 *   pocketAngle?: (n: number) => number,
 *   wheelStartAngle?: number,
 *   ballStartAngle?: number,
 *   ballLocalAngle?: number,
 *   onUpdate: (pose: object) => void,
 *   onEvent?: (name: string, data?: object) => void,
 *   onDone?: () => void,
 * }} options
 */
export function createSpinPhysics(options) {
  const result = options.result;
  const pocketAngle = pocketAngleOf(options, result);
  const track = trackBallLocal();
  const trackAngle = Math.atan2(track.y, track.x);

  const pocketRadius = pocketLocalRadius(result);
  const startLocal =
    options.ballLocalAngle ??
    (options.ballStartAngle != null
      ? options.ballStartAngle - (options.wheelStartAngle ?? 0) - trackAngle
      : 0);

  const state = {
    wheelAngle: options.wheelStartAngle ?? 0,
    ballLocalAngle: startLocal,
    ballAngle: (options.wheelStartAngle ?? 0) + startLocal + trackAngle,
    trackAngle,
    settled: false,
    falling: false,
    ballRadiusT: 1,
    ballRadius: trackRadius(1),
    ballScale: BALL_TRACK.worldScale,
    pocketRadius,
    result,
    pocketAngle,
    speed: DEFAULT_SPEED_DEG,
    spinning: true,
  };

  let simTime = 0;
  let finished = false;
  let skipped = false;
  let raf = 0;
  let lastFrame = 0;
  let accumulator = 0;
  let doneNotified = false;
  let dropEmitted = false;
  let freeLocal = startLocal;
  let alignCorrection = 0;
  let dropLocal = 0;
  let dropRadius = trackRadius(ballRadiusAt(BALL_DROP_S));
  let fallPrepared = false;

  function emit(name, data) {
    options.onEvent?.(name, data);
  }

  function settleBall() {
    state.settled = true;
    state.falling = false;
    state.ballRadiusT = 0;
    state.ballRadius = pocketRadius;
    state.ballScale = BALL_POCKET.worldScale;
    state.ballLocalAngle = pocketAngle - trackAngle;
    state.ballAngle = state.wheelAngle + pocketAngle;
  }

  function prepareAlignment() {
    let t = 0;
    let local = startLocal;
    while (t + 1e-9 < BALL_DROP_S) {
      t += FIXED_DT;
      local -= speedAt(t) * DEG * FIXED_DT * BALL_SPEED_FACTOR;
    }
    const freeAtDrop = local + trackAngle;
    const desiredAtDrop = pocketAngle + BALL_DROP_LEAD;
    alignCorrection = forwardAmount(freeAtDrop, desiredAtDrop);
  }

  function prepareFall() {
    if (fallPrepared) return;
    fallPrepared = true;
    dropLocal = state.ballLocalAngle + trackAngle;
    dropRadius = trackRadius(ballRadiusAt(BALL_DROP_S));
  }

  function applyTrackPose() {
    const local = state.ballLocalAngle + trackAngle;
    state.ballAngle = state.wheelAngle + local;
    state.ballRadiusT = ballRadiusAt(simTime);
    state.ballRadius = trackRadius(state.ballRadiusT);
    state.ballScale = BALL_TRACK.worldScale;
  }

  function applyFallPose() {
    const span = Math.max(0.001, BALL_SETTLE_S - BALL_DROP_S);
    const p = simTime + FIXED_DT * 0.5 >= BALL_SETTLE_S ? 1 : smooth((simTime - BALL_DROP_S) / span);
    const local = dropLocal - BALL_DROP_LEAD * p;
    state.ballLocalAngle = local - trackAngle;
    state.ballAngle = state.wheelAngle + local;
    state.ballRadius = dropRadius + (pocketRadius - dropRadius) * p;
    state.ballRadiusT = ballRadiusAt(simTime);
    state.ballScale =
      BALL_TRACK.worldScale + (BALL_POCKET.worldScale - BALL_TRACK.worldScale) * p;
  }

  function step(dt) {
    if (skipped) {
      simTime = SPIN_DURATION_S;
      state.speed = DEFAULT_SPEED_DEG;
      settleBall();
      finished = true;
      return;
    }

    simTime += dt;
    state.speed = speedAt(simTime);
    const delta = state.speed * DEG * dt;
    state.wheelAngle += delta;

    freeLocal -= delta * BALL_SPEED_FACTOR;
    if (simTime < BALL_DROP_S) {
      const alignU =
        simTime <= BALL_ALIGN_S
          ? 0
          : smooth((simTime - BALL_ALIGN_S) / (BALL_DROP_S - BALL_ALIGN_S));
      state.ballLocalAngle = freeLocal - alignCorrection * alignU;
      state.falling = false;
      applyTrackPose();
    } else if (simTime < BALL_SETTLE_S) {
      if (!fallPrepared) {
        state.ballLocalAngle = freeLocal - alignCorrection;
        prepareFall();
      }
      state.falling = true;
      applyFallPose();
      emitOnceCapture();
    } else {
      settleBall();
    }

    if (simTime >= BALL_SPIRAL_S && !dropEmitted) {
      dropEmitted = true;
      emit("ballDropStart");
    }

    if (simTime + 1e-9 >= SPIN_DURATION_S) {
      state.speed = DEFAULT_SPEED_DEG;
      settleBall();
      finished = true;
    }
  }

  let captureEmitted = false;
  function emitOnceCapture() {
    if (captureEmitted) return;
    captureEmitted = true;
    emit("ballCapture", { result });
  }

  prepareAlignment();

  function publish() {
    options.onUpdate(poseOf(state));
  }

  function finish() {
    finished = true;
    cancelAnimationFrame(raf);
    raf = 0;
    settleBall();
    state.speed = DEFAULT_SPEED_DEG;
    publish();
    if (doneNotified) return;
    doneNotified = true;
    emit("settled");
    options.onDone?.();
  }

  function frame(now) {
    if (!lastFrame) lastFrame = now;
    let frameDt = (now - lastFrame) / 1000;
    lastFrame = now;
    frameDt = Math.min(frameDt, 0.05);
    accumulator += frameDt;

    let steps = 0;
    while (accumulator >= FIXED_DT && steps < 8) {
      step(FIXED_DT);
      accumulator -= FIXED_DT;
      steps += 1;
      if (finished) break;
    }

    publish();
    if (finished) {
      finish();
      return;
    }
    raf = requestAnimationFrame(frame);
  }

  return {
    start() {
      finished = false;
      skipped = false;
      doneNotified = false;
      dropEmitted = false;
      captureEmitted = false;
      simTime = 0;
      freeLocal = startLocal;
      fallPrepared = false;
      state.wheelAngle = options.wheelStartAngle ?? 0;
      state.ballLocalAngle = startLocal;
      state.settled = false;
      state.falling = false;
      state.ballRadiusT = 1;
      state.ballRadius = trackRadius(1);
      state.ballScale = BALL_TRACK.worldScale;
      state.spinning = true;
      applyTrackPose();
      state.speed = DEFAULT_SPEED_DEG;
      lastFrame = 0;
      accumulator = 0;
      emit("spinStart");
      raf = requestAnimationFrame(frame);
    },
    skip() {
      if (doneNotified) return;
      skipped = true;
      finished = true;
      if (!raf) raf = requestAnimationFrame(frame);
    },
    cancel() {
      finished = true;
      cancelAnimationFrame(raf);
      raf = 0;
    },
    getFinalPose: () =>
      poseOf({
        ...state,
        settled: true,
        falling: false,
        ballRadiusT: 0,
        ballRadius: pocketRadius,
        ballScale: BALL_POCKET.worldScale,
        ballLocalAngle: pocketAngle - trackAngle,
        speed: DEFAULT_SPEED_DEG,
        spinning: false,
      }),
  };
}

export function createSpinChoreography(options) {
  return createSpinPhysics({
    ...options,
    durationHintMs: options.durationMs,
  });
}

export function idlePoseForResult(pocketCenter, wheelTurnsOffset = 0) {
  const pocket =
    typeof pocketCenter === "function" ? pocketCenter(0) : Number(pocketCenter) || 0;
  const wheelAngle = wheelTurnsOffset * Math.PI * 2;
  return {
    wheelAngle,
    ballAngle: wheelAngle + pocket,
    ballLocalAngle: 0,
    ballRadiusT: 0,
    phase: "idle",
    settled: true,
  };
}
