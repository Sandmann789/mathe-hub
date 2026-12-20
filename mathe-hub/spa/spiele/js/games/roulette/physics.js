/**
 * Rad- und Kugeldrehung.
 *
 * Richtung und 3×-Gegenlauf stammen aus mativallej/casino-roulette-game:
 *   wheel.Rotate(forward * speed * dt)
 *   ball.Rotate(back * speed * 3 * dt)
 *
 * Die Vorlage setzt die Kugel danach direkt ins Pocket. Hier startet sie
 * weiter außen auf der Schüssel, wird mit dem Rad immer langsamer, trifft
 * erst am Rand auf das innere Rad, dreht sich dort im Radtempo mit und
 * rollt danach nach innen in das dunkelgrüne Server-Pocket.
 */

import {
  BALL_POCKET,
  BALL_TRACK,
  BALL_SPEED_FACTOR,
  DEFAULT_SPEED_DEG,
  FIXED_DT,
  pocketLocalAngle,
  pocketLocalRadius,
  trackBallLocal,
} from "./unityWheel.js";
import { resolveSpinPreset, SPIN_PRESETS } from "./spinConfig.js";
import { buildLegacyTrace } from "./spinLegacy.js";
import { buildSpinTrace } from "./spinModel.js";

const DEG = Math.PI / 180;

function pocketAngleOf(options, result) {
  const fn = options.pocketCenter || options.pocketAngle;
  if (typeof fn === "function") return fn(result);
  return pocketLocalAngle(result);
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
/** Entwicklungs-Tuning nur auf localhost, nie im ausgelieferten Betrieb. */
export function spinDebugEnabled() {
  if (typeof location === "undefined") return false;
  return location.hostname === "localhost" || location.hostname === "127.0.0.1";
}

function wallDuration(trace, preset, reduced, slowMo) {
  if (reduced || !slowMo || trace.legacy) return trace.duration;
  const finale = preset.slowMoS ?? 0;
  return trace.duration - finale + finale / (preset.slowMoScale || 1);
}

function simTimeFromWall(wall, trace, preset, reduced, slowMo) {
  if (reduced || !slowMo || trace.legacy) return Math.min(trace.duration, wall);
  const finale = preset.slowMoS ?? 0;
  const scale = preset.slowMoScale || 1;
  const simStart = trace.duration - finale;
  if (wall <= simStart) return wall;
  return Math.min(trace.duration, simStart + (wall - simStart) * scale);
}

export function createSpinPhysics(options) {
  const result = options.result;
  const pocketAngle = pocketAngleOf(options, result);
  const pocketRadius = pocketLocalRadius(result);
  const reduced = Boolean(options.reducedMotion);
  const legacy = options.legacy === true || options.preset === "legacy";
  const preset = resolveSpinPreset(legacy ? "legacy" : "realistisch");
  const slowMo = options.slowMo !== false && preset.slowMo !== false && !reduced;
  const traceOptions = {
    ...options,
    result,
    pocketCenter: options.pocketCenter || options.pocketAngle || pocketLocalAngle,
    reducedMotion: reduced,
    preset: legacy ? "legacy" : "realistisch",
  };
  const trace = legacy ? buildLegacyTrace(traceOptions) : buildSpinTrace(traceOptions);
  const playbackS = wallDuration(trace, preset, reduced, slowMo);

  let raf = 0;
  let startMs = 0;
  let finished = false;
  let doneNotified = false;
  let dropEmitted = false;
  let captureEmitted = false;
  let frames = 0;
  let fpsStart = 0;

  function emit(name, data) {
    options.onEvent?.(name, data);
  }

  function publish(simTime) {
    const pose = trace.poseAt(simTime);
    options.onUpdate({
      ...pose,
      result,
      ballVisible: true,
      spinning: !pose.settled,
    });
    if (!dropEmitted && (pose.phase === "drop" || pose.phase === "impact" || pose.phase === "falling" || pose.falling)) {
      dropEmitted = true;
      emit("ballDropStart");
    }
    if (!captureEmitted && (pose.phase === "bounce" || pose.phase === "click" || pose.settled)) {
      captureEmitted = true;
      emit("ballCapture", { result });
    }
  }

  function finish() {
    finished = true;
    cancelAnimationFrame(raf);
    raf = 0;
    publish(trace.duration);
    if (spinDebugEnabled() && frames > 4 && fpsStart) {
      const fps = (frames - 1) / Math.max(0.001, (performance.now() - fpsStart) / 1000);
      window.__rouSpinFps = fps;
    }
    if (doneNotified) return;
    doneNotified = true;
    emit("settled");
    options.onDone?.();
  }

  function frame(now) {
    if (!startMs) {
      startMs = now;
      fpsStart = now;
    }
    frames += 1;
    const wall = (now - startMs) / 1000;
    const simTime = simTimeFromWall(wall, trace, preset, reduced, slowMo);
    publish(simTime);
    if (wall + 1e-4 >= playbackS || simTime + 1e-4 >= trace.duration) {
      finish();
      return;
    }
    raf = requestAnimationFrame(frame);
  }

  if (spinDebugEnabled()) {
    window.__rouSpinTune = SPIN_PRESETS;
  }

  return {
    start() {
      finished = false;
      doneNotified = false;
      dropEmitted = false;
      captureEmitted = false;
      startMs = 0;
      frames = 0;
      fpsStart = 0;
      emit("spinStart");
      publish(0);
      raf = requestAnimationFrame(frame);
    },
    skip() {
      if (doneNotified) return;
      finish();
    },
    cancel() {
      finished = true;
      cancelAnimationFrame(raf);
      raf = 0;
    },
    getFinalPose: () => ({
      wheelAngle: trace.poseAt(trace.duration).wheelAngle,
      ballAngle: trace.poseAt(trace.duration).wheelAngle + pocketAngle,
      ballLocalAngle: pocketAngle,
      ballRadiusT: 0,
      ballRadius: pocketRadius,
      ballScale: BALL_POCKET.worldScale * (legacy ? 1 : 1.3),
      ballHeight: 0,
      phase: "settle",
      settled: true,
      ballVisible: true,
      result,
    }),
    trace,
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
    ballVisible: true,
  };
}
