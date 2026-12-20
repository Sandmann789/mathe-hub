/**
 * Zeitbasierte Kugelphysik für den Roulette-Spin.
 * Die Spur wird mit festem Takt vorberechnet und später nur noch nach der Zeit abgetastet.
 * Das Server-Ergebnis wird nie verändert: die Kugel endet immer im kalibrierten Zielfach.
 */

import { resolveSpinPreset } from "./spinConfig.js";
import { sampleFrames } from "./spinLegacy.js";
import {
  BALL_POCKET,
  BALL_TRACK,
  DEFAULT_SPEED_DEG,
  pocketLocalAngle,
  pocketLocalRadius,
} from "./unityWheel.js";

const STEP = 1 / 240;
const DEG = Math.PI / 180;
const TAU = Math.PI * 2;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smooth(t) {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}

function shortestTurn(from, to) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

/** Kubische Kurve mit vorgegebener Anfangs- und Endgeschwindigkeit. */
function hermite(p0, v0, p1, v1, u, duration) {
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    (2 * u3 - 3 * u2 + 1) * p0 +
    (u3 - 2 * u2 + u) * v0 * duration +
    (-2 * u3 + 3 * u2) * p1 +
    (u3 - u2) * v1 * duration
  );
}

/** Kleiner deterministischer Zufall, damit gleiche Ziele verschiedene Wege nehmen. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(options) {
  const seed = Number.isFinite(options.seed) ? options.seed : 1;
  return (Math.imul(seed | 0, 2654435761) ^ ((options.result | 0) * 97)) >>> 0;
}

function snapshot(state) {
  return {
    t: state.t,
    wheelAngle: state.wheelAngle,
    ballAngle: state.ballAngle,
    ballLocalAngle: state.ballAngle - state.wheelAngle,
    ballRadius: state.radius,
    ballRadiusT: clamp((state.radius - 0.54) / 0.7, 0, 1),
    ballScale: state.scale,
    ballHeight: state.height,
    ballOmega: state.ballOmega,
    wheelOmega: state.wheelOmega,
    phase: state.phase,
    settled: state.settled,
    falling: state.phase === "drop" || state.phase === "bounce",
    result: state.result,
  };
}

function simulate(options, correction) {
  const preset = resolveSpinPreset(options.preset);
  const reduced = Boolean(options.reducedMotion);
  const result = options.result;
  const pocketAngle =
    typeof options.pocketCenter === "function"
      ? options.pocketCenter(result)
      : pocketLocalAngle(result);
  const pocketRadius = pocketLocalRadius(result);
  const rand = mulberry32(hashSeed(options));

  const launchS = reduced ? 0.28 : preset.launchS;
  const duration = reduced ? 2.4 : preset.durationS;
  const trackR = preset.trackRadius;
  const startRev = reduced ? 1.2 : preset.startRevPerSec;
  const bounceCount = reduced
    ? 1
    : preset.bounceMin + Math.floor(rand() * (preset.bounceMax - preset.bounceMin + 1));
  const launchArc = 0.18 + rand() * 0.08;

  const previous = options.previousResult;
  const settledStart = options.startSettled !== false;
  const startRadius = settledStart
    ? pocketLocalRadius(previous ?? result)
      : Number.isFinite(options.startRadius) && options.startRadius > 0.8
        ? options.startRadius
        : trackR;
  const wheelStart = options.wheelStartAngle ?? 0;
  const startBallAngle = Number.isFinite(options.ballStartAngle)
    ? options.ballStartAngle
    : wheelStart + pocketLocalAngle(previous ?? result);

  const launchTargetOmega = -startRev * TAU;
  const launchSpin = launchTargetOmega * launchS * launchArc;
  const wheelPeak = (reduced ? 160 : preset.wheelPeakDeg) * DEG;
  const wheelCruise = (reduced ? 90 : preset.wheelCruiseDeg) * DEG;
  const wheelHoldS = reduced ? 0.35 : preset.wheelHoldS;
  const wheelIdle = DEFAULT_SPEED_DEG * DEG;
  const wheelEaseS = reduced ? 0.4 : 0.9;
  const launchToAngle = startBallAngle + launchSpin;
  const startOmega = settledStart ? DEFAULT_SPEED_DEG * DEG : 0;
  const dropS = reduced ? 0.22 : 0.52;
  const reverseS = reduced ? 0.3 : 1.15;
  const windS = reduced ? 0.24 : 0.78;
  const settleWindow = reduced ? 0.32 : 0.48;
  const postS = dropS + reverseS + windS + settleWindow;
  const releaseBy = duration - postS;
  const correctUntil = Math.max(launchS + 0.35, releaseBy - 0.18);
  const settleStart = duration - settleWindow;
  const rimR = 0.99;
  const lipR = 0.62;

  const state = {
    t: 0,
    result,
    wheelAngle: wheelStart,
    wheelOmega: DEFAULT_SPEED_DEG * DEG,
    ballAngle: startBallAngle,
    ballOmega: startOmega,
    radius: startRadius,
    height: 0,
    scale: BALL_POCKET.worldScale * 1.3,
    phase: "launch",
    settled: false,
    bounceIndex: 0,
    air: false,
    radialVel: 0,
    vertVel: 0,
    released: false,
  };

  const frames = [snapshot(state)];
  let orbitOmega = launchTargetOmega;
  let orbitTravel = 0;

  while (state.t + 1e-9 < duration) {
    const prevT = state.t;
    state.t = Math.min(duration, state.t + STEP);
    const t = state.t;

    if (t <= launchS + 1e-9) {
      state.phase = "launch";
      const u = clamp(t / launchS, 0, 1);
      state.wheelOmega = lerp(wheelIdle, wheelPeak, smooth(Math.min(1, t / 0.14)));
      state.wheelAngle += state.wheelOmega * STEP;
      state.ballAngle = hermite(
        startBallAngle,
        startOmega,
        launchToAngle,
        launchTargetOmega,
        u,
        launchS,
      );
      state.radius = hermite(startRadius, 0, trackR, 0, u, launchS);
      state.height = 0.05 * Math.sin(Math.PI * u);
      state.scale = BALL_TRACK.worldScale * 1.3 * (1 + state.height * 1.6);
      state.ballOmega = lerp(startOmega, launchTargetOmega, smooth(u));
      if (u >= 1) {
        state.ballAngle = launchToAngle;
        state.radius = trackR;
        state.height = 0;
        state.ballOmega = launchTargetOmega;
        orbitOmega = launchTargetOmega;
        state.phase = "orbit";
      }
      frames.push(snapshot(state));
      continue;
    }

    // Das innere Rad startet schnell, bleibt länger zügig und wird erst spät langsamer.
    const held = t - launchS;
    if (held < wheelHoldS) {
      state.wheelOmega = lerp(wheelPeak, wheelPeak * 0.96, held / wheelHoldS);
    } else if (t < duration - wheelEaseS) {
      const brakeU = (held - wheelHoldS) / Math.max(0.2, duration - wheelEaseS - launchS - wheelHoldS);
      // Die Bremse setzt spät ein, damit das Rad nicht früh einbricht.
      state.wheelOmega = lerp(wheelPeak * 0.96, wheelCruise, brakeU * brakeU);
    } else {
      const easeU = smooth((t - (duration - wheelEaseS)) / wheelEaseS);
      state.wheelOmega = lerp(wheelCruise, wheelIdle, easeU);
    }
    state.wheelAngle += state.wheelOmega * STEP;

    if (!state.released) {
      state.phase = "orbit";
      const speed = Math.abs(orbitOmega);
      // Luftwiderstand mit v² plus Rollreibung. Die Bremsung bleibt stetig.
      const decel = preset.rollFriction + preset.airDrag * speed * speed;
      orbitOmega += decel * STEP;
      if (orbitOmega > -0.35) orbitOmega = -0.35;
      const before = orbitTravel;
      // Die Fachkorrektur endet, bevor die Kugel die Außenbahn verlässt.
      orbitTravel = correction * smooth((t - launchS) / Math.max(0.2, correctUntil - launchS));
      state.ballOmega = orbitOmega;
      state.ballAngle += orbitOmega * STEP + (orbitTravel - before);
      state.radius = trackR;
      state.height = 0;
      state.scale = BALL_TRACK.worldScale * 1.3;

      const hold = Math.abs(orbitOmega) * Math.abs(orbitOmega) * trackR;
      const due = Math.abs(orbitOmega) <= preset.releaseOmega || hold < preset.releaseHold;
      if ((due && t >= correctUntil) || t >= releaseBy) {
        state.released = true;
        state.releaseAt = t;
        state.releaseOmega = orbitOmega;
        state.phase = "drop";
      }
      frames.push(snapshot(state));
      continue;
    }

    if (t < settleStart) {
      const since = t - state.releaseAt;
      if (since <= dropS) {
        // Noch gegenläufig: die Kugel läuft von der Außenbahn an den Rand von Asset 2.
        state.phase = "drop";
        const speed = Math.abs(state.ballOmega);
        const decel = preset.rollFriction + preset.airDrag * speed * speed;
        state.ballOmega += decel * STEP;
        if (state.ballOmega > -0.8) state.ballOmega = -0.8;
        state.ballAngle += state.ballOmega * STEP;
        state.radius = lerp(trackR, rimR, smooth(since / dropS));
        state.height = 0;
      } else if (since <= dropS + reverseS) {
        // Am Rand von Asset 2 dreht die Kugel weich in die Radrichtung.
        state.phase = "drop";
        if (state.reverseFrom == null) state.reverseFrom = state.ballOmega;
        const u = smooth((since - dropS) / reverseS);
        state.ballOmega = lerp(state.reverseFrom, state.wheelOmega, u);
        state.ballAngle += state.ballOmega * STEP;
        state.radius = lerp(rimR, rimR - 0.035, u);
        state.height = 0.012 * Math.sin(Math.PI * u);
      } else {
        // Danach läuft die Kugel nur noch mit dem Rad und wandert nach innen.
        state.phase = "bounce";
        state.ballOmega = state.wheelOmega;
        state.ballAngle += state.ballOmega * STEP;
        const windU = smooth((since - dropS - reverseS) / windS);
        state.radius = lerp(rimR - 0.035, lipR, windU);
        if (state.bounceIndex < bounceCount) {
          if (!state.air && state.height <= 0.001) {
            state.air = true;
            const decay = Math.pow(0.62, state.bounceIndex);
            state.vertVel = (reduced ? 0.06 : 0.28) * decay;
            state.bounceIndex += 1;
          }
          if (state.air) {
            state.vertVel -= 2.4 * STEP;
            state.height += state.vertVel * STEP;
            if (state.height <= 0) {
              state.height = 0;
              state.air = false;
              state.vertVel = 0;
            }
          }
        } else {
          state.height = Math.max(0, state.height - STEP * 0.35);
        }
      }
      state.scale = BALL_TRACK.worldScale * 1.3 * (1 + state.height * 1.15);
      frames.push(snapshot(state));
      continue;
    }

    // Letzte Phase: die Kugel bleibt am Rad und gleitet ins Fach.
    const u = smooth((t - settleStart) / settleWindow);
    const target = state.wheelAngle + pocketAngle;
    if (state.settleFrom == null) {
      state.arriveAngle = state.ballAngle;
      state.arriveWheel = state.wheelAngle;
      state.settleFrom = shortestTurn(state.ballAngle, target);
      state.settleRadius = state.radius;
    }
    state.ballAngle = target + state.settleFrom * (1 - u);
    state.ballOmega = state.wheelOmega;
    state.radius = lerp(state.settleRadius, pocketRadius, u);
    state.height = 0;
    state.scale = lerp(BALL_TRACK.worldScale * 1.3, BALL_POCKET.worldScale * 1.3, u);
    state.phase = "bounce";
    frames.push(snapshot(state));
  }

  state.t = duration;
  state.wheelOmega = DEFAULT_SPEED_DEG * DEG;
  state.ballOmega = DEFAULT_SPEED_DEG * DEG;
  state.ballAngle = state.wheelAngle + pocketAngle;
  state.radius = pocketRadius;
  state.height = 0;
  state.scale = BALL_POCKET.worldScale * 1.3;
  state.phase = "settle";
  state.settled = true;
  frames.push(snapshot(state));

  return {
    duration,
    frames,
    bounceCount,
    pocketAngle,
    settleStart,
    arriveAngle: state.arriveAngle,
    arriveWheel: state.arriveWheel,
  };
}

/**
 * Baut die komplette Spur eines Spins.
 * Die Fachkorrektur liegt in der schnellen Bahnphase, damit später kein Extra-Schwung entsteht.
 */
export function buildSpinTrace(options) {
  const preview = simulate(options, 0);
  // Positiv heißt: die Kugel muss in Drehrichtung weiter, damit sie das Fach trifft.
  const correction = shortestTurn(
    preview.arriveAngle,
    preview.arriveWheel + preview.pocketAngle,
  );
  const built = simulate(options, correction);
  return {
    duration: built.duration,
    legacy: false,
    bounceCount: built.bounceCount,
    frames: built.frames,
    poseAt(timeS) {
      return sampleFrames(built.frames, timeS);
    },
  };
}
