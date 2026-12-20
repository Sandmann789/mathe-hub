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
  WHEEL_ORDER,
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

/** Letzte Fächer: zuerst noch zügig, die letzten Zahlen deutlich langsamer. */
function finaleEase(t) {
  const u = clamp(t, 0, 1);
  return 0.42 * u + 0.58 * (1 - (1 - u) ** 2.35);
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

function clickStartLocal(result, pockets) {
  const index = WHEEL_ORDER.indexOf(result);
  const startIndex = (index - pockets + WHEEL_ORDER.length) % WHEEL_ORDER.length;
  return pocketLocalAngle(WHEEL_ORDER[startIndex] ?? result);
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
    falling:
      state.phase === "drop" ||
      state.phase === "impact" ||
      state.phase === "click" ||
      state.phase === "bounce",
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
  const clickPockets = reduced ? 2 : preset.clickPockets ?? 5;
  const clickFromTarget = clickStartLocal(result, clickPockets);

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
  const wheelFinale = (reduced ? 70 : preset.wheelFinaleDeg ?? 44) * DEG;
  const wheelHoldS = reduced ? 0.35 : preset.wheelHoldS;
  const wheelIdle = DEFAULT_SPEED_DEG * DEG;
  const launchToAngle = startBallAngle + launchSpin;
  const startOmega = settledStart ? DEFAULT_SPEED_DEG * DEG : 0;
  const dropS = reduced ? 0.22 : preset.dropS ?? 0.46;
  const impactS = reduced ? 0.18 : preset.impactS ?? 0.52;
  const rattleS = reduced ? 0.28 : preset.rattleS ?? 1.28;
  const clickS = reduced ? 0.36 : preset.clickS ?? 2.15;
  const settleWindow = reduced ? 0.32 : 0.4;
  const postS = dropS + impactS + rattleS + clickS + settleWindow;
  const releaseBy = duration - postS;
  const correctUntil = Math.max(launchS + 0.35, releaseBy - 0.18);
  const impactAt = releaseBy + dropS;
  const rattleAt = impactAt + impactS;
  const clickStartAt = duration - settleWindow - clickS;
  const settleStart = duration - settleWindow;
  const brakeStart = reduced ? launchS + wheelHoldS : rattleAt;
  const impactGrip = reduced ? 5.2 : preset.impactGrip ?? 4.4;
  const rattleGrip = reduced ? 2.8 : preset.rattleGrip ?? 2.1;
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
      state.wheelOmega = lerp(wheelIdle, wheelPeak, smooth(Math.min(1, t / 0.12)));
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

    // Der Rotor bleibt schnell, bis die Kugel auf den Zahlenkranz trifft.
    if (t < brakeStart) {
      const holdU = (t - launchS) / Math.max(0.2, brakeStart - launchS);
      state.wheelOmega = lerp(wheelPeak, wheelPeak * 0.97, holdU);
    } else if (t < clickStartAt) {
      const brakeU = smooth((t - brakeStart) / Math.max(0.2, clickStartAt - brakeStart));
      state.wheelOmega = lerp(wheelPeak * 0.97, wheelCruise, brakeU);
    } else if (t < settleStart) {
      const finaleU = smooth((t - clickStartAt) / Math.max(0.2, clickS));
      state.wheelOmega = lerp(wheelCruise, wheelFinale, finaleU);
    } else {
      const easeU = smooth((t - settleStart) / Math.max(0.2, settleWindow));
      state.wheelOmega = lerp(wheelFinale, wheelIdle, easeU);
    }
    state.wheelAngle += state.wheelOmega * STEP;

    if (!state.released) {
      state.phase = "orbit";
      const speed = Math.abs(orbitOmega);
      const decel = preset.rollFriction + preset.airDrag * speed * speed;
      orbitOmega += decel * STEP;
      if (orbitOmega > -0.35) orbitOmega = -0.35;
      const before = orbitTravel;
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

    if (t < clickStartAt) {
      const since = t - state.releaseAt;
      if (since <= dropS) {
        // Noch gegenläufig und schnell: die Kugel fällt auf den Rotor zu.
        state.phase = "drop";
        const speed = Math.abs(state.ballOmega);
        const decel = preset.rollFriction + preset.airDrag * speed * speed;
        state.ballOmega += decel * STEP;
        if (state.ballOmega > -1.15) state.ballOmega = -1.15;
        state.ballAngle += state.ballOmega * STEP;
        const u = smooth(since / dropS);
        state.radius = lerp(trackR, rimR, u);
        state.height = 0.018 * Math.sin(Math.PI * u);
      } else if (since <= dropS + impactS) {
        // Aufprall: hohe Relativgeschwindigkeit, starke Gleitreibung, Rotor reißt mit.
        state.phase = "impact";
        if (!state.impacted) {
          state.impacted = true;
          state.air = true;
          state.vertVel = reduced ? 0.08 : 0.4;
          state.lastFret = Math.round((state.ballAngle - state.wheelAngle) / (TAU / 37));
        }
        const rel = state.ballOmega - state.wheelOmega;
        state.ballOmega -= rel * (1 - Math.exp(-impactGrip * STEP));
        if (state.ballOmega > state.wheelOmega) state.ballOmega = state.wheelOmega;
        state.ballAngle += state.ballOmega * STEP;
        const u = clamp((since - dropS) / impactS, 0, 1);
        state.radius = lerp(rimR, rimR - 0.045, smooth(u));
        if (state.air) {
          state.vertVel -= 3.4 * STEP;
          state.height += state.vertVel * STEP;
          if (state.height <= 0) {
            state.height = 0;
            state.air = false;
            state.vertVel = 0;
          }
        }
      } else {
        // Stege und Fachwände nehmen weitere Energie, bis die Kugel mit dem Rotor läuft.
        state.phase = "bounce";
        const u = clamp((since - dropS - impactS) / rattleS, 0, 1);
        // Die Kugel bleibt hinter dem Rotor, der Schlupf wird mit jedem Steg kleiner.
        if (state.rattleFrom == null) state.rattleFrom = state.ballOmega;
        const slip = lerp(reduced ? 1.4 : 2.4, reduced ? 0.7 : 0.9, smooth(u));
        const desired = state.wheelOmega - slip;
        const blend = smooth(Math.min(1, (since - dropS - impactS) / 0.16));
        state.ballOmega = lerp(state.rattleFrom, desired, blend);
        state.ballAngle += state.ballOmega * STEP;
        state.radius = lerp(rimR - 0.045, rimR - 0.08, smooth(u));
        const local = state.ballAngle - state.wheelAngle;
        const fret = Math.round(local / (TAU / 37));
        if (fret !== state.lastFret && state.height <= 0.008) {
          state.lastFret = fret;
          state.air = true;
          const slip = Math.min(1, Math.abs(state.ballOmega - state.wheelOmega) / 8);
          state.vertVel = (reduced ? 0.05 : 0.26) * (0.62 + slip * 0.45);
          state.bounceIndex += 1;
        } else if (fret !== state.lastFret) {
          state.lastFret = fret;
        }
        if (state.air) {
          state.vertVel -= 3.0 * STEP;
          state.height += state.vertVel * STEP;
          if (state.height <= 0) {
            state.height = 0;
            state.air = false;
            state.vertVel = 0;
          }
        } else {
          state.height = Math.max(0, state.height - STEP * 0.35);
        }
        state.height = Math.min(state.height, reduced ? 0.03 : 0.048);
      }
      state.scale = BALL_TRACK.worldScale * 1.3 * (1 + state.height * 1.15);
      frames.push(snapshot(state));
      continue;
    }

    if (t < settleStart) {
      if (state.clickFrom == null) {
        state.clickFrom = shortestTurn(0, state.ballAngle - state.wheelAngle);
        state.clickTravel = shortestTurn(state.clickFrom, pocketAngle);
        state.clickRadius = state.radius;
        state.lastClickPocket = Math.round(state.clickFrom / (TAU / 37));
      }
      state.phase = "click";
      const u = finaleEase((t - clickStartAt) / Math.max(0.2, clickS));
      const prevLocal = state.ballAngle - state.wheelAngle;
      const local = state.clickFrom + state.clickTravel * u;
      state.ballAngle = state.wheelAngle + local;
      const dt = Math.max(STEP, t - prevT);
      state.ballOmega = state.wheelOmega + shortestTurn(prevLocal, local) / dt;
      state.radius = lerp(state.clickRadius, lipR, smooth(u));
      const pocketTick = Math.round(local / (TAU / 37));
      if (pocketTick !== state.lastClickPocket) {
        state.lastClickPocket = pocketTick;
        state.air = true;
        const remain = 1 - u;
        state.vertVel = (reduced ? 0.05 : 0.36) * (0.72 + remain * 0.38);
        state.bounceIndex += 1;
      }
      if (state.air) {
        state.vertVel -= 2.6 * STEP;
        state.height += state.vertVel * STEP;
        if (state.height <= 0) {
          state.height = 0;
          state.air = false;
          state.vertVel = 0;
        }
      } else {
        state.height = Math.max(0, state.height - STEP * 0.4);
      }
      state.scale = BALL_TRACK.worldScale * 1.3 * (1 + state.height * 1.15);
      frames.push(snapshot(state));
      continue;
    }

    const u = smooth((t - settleStart) / settleWindow);
    const target = state.wheelAngle + pocketAngle;
    if (state.settleFrom == null) {
      state.arriveAngle = state.ballAngle;
      state.arriveWheel = state.wheelAngle;
      state.arriveLocal = shortestTurn(0, state.ballAngle - state.wheelAngle);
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
    clickStartAt,
    clickFromTarget,
    arriveAngle: state.arriveAngle,
    arriveWheel: state.arriveWheel,
    arriveLocal: state.arriveLocal ?? state.ballAngle - state.wheelAngle,
    clickLocal: state.clickFrom,
  };
}

/**
 * Baut die komplette Spur eines Spins.
 * Die Fachkorrektur liegt in der schnellen Bahnphase, damit später kein Extra-Schwung entsteht.
 */
export function buildSpinTrace(options) {
  const preview = simulate(options, 0);
  const result = options.result;
  const pockets = options.reducedMotion ? 2 : resolveSpinPreset(options.preset).clickPockets ?? 5;
  const desiredLocal =
    typeof options.pocketCenter === "function" && options.pocketCenter !== pocketLocalAngle
      ? preview.pocketAngle + shortestTurn(preview.pocketAngle, clickStartLocal(result, pockets))
      : clickStartLocal(result, pockets);
  const correction = shortestTurn(preview.clickLocal ?? preview.arriveLocal, desiredLocal);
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
