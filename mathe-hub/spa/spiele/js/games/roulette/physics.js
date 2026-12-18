/**
 * Fixed-timestep Roulette-Physik (Rad + Kugel).
 *
 * θ = 0 oben; θ > 0 gegen den Uhrzeigersinn.
 * Ergebnis kommt vom Server – Simulation visualisiert nur und endet exakt im Ziel-Pocket.
 *
 * Integration: Semi-implizites Euler, DT = 1/120, Render-Interpolation.
 */

const DT = 1 / 120;
const TAU = Math.PI * 2;

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function wrapDelta(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

/** Deterministische Variation aus Ergebnis + Salt (keine zweite Zufallszahl für den Gewinn). */
function spinSeed(result, salt = 0) {
  let h = (Math.imul(result + 1, 2654435761) ^ Math.imul(salt + 17, 1597334677)) >>> 0;
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return (h >>> 0) / 4294967296;
  };
}

/**
 * @param {{
 *   result: number,
 *   pocketCenter: (n: number) => number,
 *   wheelStartAngle?: number,
 *   ballStartAngle?: number,
 *   durationHintMs?: number,
 *   onUpdate: (pose: {
 *     wheelAngle: number,
 *     ballAngle: number,
 *     ballRadiusT: number,
 *     phase: string,
 *     wheelOmega?: number,
 *     ballOmega?: number,
 *   }) => void,
 *   onEvent?: (name: string, data?: object) => void,
 *   onDone?: () => void,
 * }} options
 */
export function createSpinPhysics(options) {
  const pocketCenter = options.pocketCenter(options.result);
  const rand = spinSeed(options.result, Math.floor(performance.now()) % 10007);

  const wheelStart = options.wheelStartAngle ?? 0;
  const ballStartIn = options.ballStartAngle;

  // Ziel: Gewinn-Pocket unter Marker; mehrere volle Umdrehungen
  const wheelTurns = 6.2 + rand() * 1.6;
  let wheelTarget = -pocketCenter + wheelTurns * TAU;
  while (wheelTarget < wheelStart + 5.5 * TAU) wheelTarget += TAU;

  // Anfangsgeschwindigkeiten (Rad CCW +, Kugel CW −)
  const wheelOmega0 = 9.5 + rand() * 2.8; // rad/s
  const ballOmega0 = -(14.5 + rand() * 3.5);

  // Reibung / Trägheit
  const wheelFriction = 0.42 + rand() * 0.12; // 1/s
  const ballTrackFriction = 0.55 + rand() * 0.18;
  const ballAirFriction = 0.75 + rand() * 0.2;

  // Radien (ballRadiusT: 1 = Track, 0 = Pocket)
  const R_TRACK = 0.975;
  const R_LIP = 0.72;
  const R_DEFLECT = 0.48;
  const R_POCKET = 0.05;

  // Deflektoren in Weltwinkel (feste Schalen-Positionen)
  const deflectors = Array.from({ length: 8 }, (_, i) => (i / 8) * TAU + 0.11);

  let wheelθ = wheelStart;
  let wheelω = wheelOmega0;
  let ballθ =
    ballStartIn != null && Number.isFinite(ballStartIn)
      ? ballStartIn
      : wheelStart + pocketCenter + (8 + rand() * 4) * TAU;
  let ballω = ballOmega0;
  let ballR = R_TRACK;
  let ballVr = 0;

  /** @type {"track"|"falling"|"deflect"|"capture"|"settle"} */
  let phase = "track";
  let simTime = 0;
  let captureBlend = 0;
  let settleT = 0;
  let lastDeflectHit = -1;
  let deflectCooldown = 0;

  let finished = false;
  let skipped = false;
  let raf = 0;
  let lastFrame = 0;
  let accumulator = 0;

  // Vorheriger Zustand für Interpolation
  let prev = snapshot();
  let curr = snapshot();

  function snapshot() {
    return {
      wheelθ,
      ballθ,
      ballR,
      phase,
      wheelω,
      ballω,
    };
  }

  function emit(name, data) {
    options.onEvent?.(name, data);
  }

  function step(dt) {
    if (skipped) {
      // Sofort Endzustand
      wheelθ = wheelTarget;
      wheelω = 0;
      ballθ = wheelTarget + pocketCenter;
      ballω = 0;
      ballR = R_POCKET;
      ballVr = 0;
      phase = "settle";
      settleT = 1;
      return;
    }

    simTime += dt;
    deflectCooldown = Math.max(0, deflectCooldown - dt);

    // --- Rad: Trägheit + Reibung, später weiches Lenken zum Ziel ---
    const wheelRemain = wheelTarget - wheelθ;
    if (phase === "settle" || settleT > 0) {
      // Finales Einbremsen zum exakten Ziel
      const k = 4.5;
      wheelω = lerp(wheelω, wheelRemain * k, clamp(dt * 6, 0, 1));
      wheelθ += wheelω * dt;
      if (Math.abs(wheelTarget - wheelθ) < 0.002 && Math.abs(wheelω) < 0.05) {
        wheelθ = wheelTarget;
        wheelω = 0;
      }
    } else {
      wheelω *= Math.exp(-wheelFriction * dt);
      // Leichte Korrektur, damit wir das Ziel nicht verfehlen (weiche Führung)
      const progress = 1 - Math.exp(-wheelFriction * simTime);
      const guided = lerp(wheelStart, wheelTarget, Math.min(0.92, progress * 1.05));
      const guidePull = (guided - wheelθ) * 0.35;
      wheelω += guidePull * dt;
      wheelθ += wheelω * dt;
    }

    // --- Kugel ---
    if (phase === "track") {
      ballω *= Math.exp(-ballTrackFriction * dt);
      // Mikro-Variation
      ballω += Math.sin(simTime * 7.3 + ballθ) * 0.15 * dt;
      ballθ += ballω * dt;
      ballR = R_TRACK + Math.sin(simTime * 11) * 0.004;
      ballVr = 0;

      // Drop, wenn langsam genug oder genug Zeit
      if (Math.abs(ballω) < 5.2 || simTime > 5.8 + rand() * 0.8) {
        phase = "falling";
        ballVr = -0.55 - rand() * 0.25;
        emit("ballDropStart");
      }
    } else if (phase === "falling" || phase === "deflect") {
      ballω *= Math.exp(-ballAirFriction * dt);
      ballθ += ballω * dt;

      // Nach innen fallen
      ballVr += -1.8 * dt; // „Schwerkraft“ radial
      ballVr *= Math.exp(-1.2 * dt);
      ballR += ballVr * dt;

      // Deflektor-Kollisionen
      if (ballR < R_LIP && ballR > R_DEFLECT - 0.08 && deflectCooldown <= 0) {
        let hit = -1;
        let best = 0.12;
        for (let i = 0; i < deflectors.length; i += 1) {
          const d = Math.abs(wrapDelta(ballθ, deflectors[i]));
          if (d < best) {
            best = d;
            hit = i;
          }
        }
        if (hit >= 0 && hit !== lastDeflectHit) {
          phase = "deflect";
          lastDeflectHit = hit;
          deflectCooldown = 0.09 + rand() * 0.05;
          // Bounce: Winkelgeschwindigkeit und Radius stoßen
          const sign = ballω >= 0 ? 1 : -1;
          ballω += -sign * (2.8 + rand() * 3.2);
          ballVr = Math.abs(ballVr) * (0.35 + rand() * 0.45) + 0.4 + rand() * 0.35;
          ballR = Math.min(R_LIP + 0.05, ballR + 0.04 + rand() * 0.05);
          emit("deflect", { index: hit });
        }
      }

      if (ballR <= R_DEFLECT + 0.06) {
        phase = "capture";
        captureBlend = 0;
        emit("ballCapture");
      }
      ballR = clamp(ballR, R_POCKET, R_TRACK);
    } else if (phase === "capture" || phase === "settle") {
      // Einfangen: Kugel → exakt wheelθ + pocketCenter (kontinuierlich, kein Sprung)
      captureBlend = Math.min(1, captureBlend + dt * (0.9 + rand() * 0.15));
      settleT = Math.min(1, settleT + dt * 0.75);

      const delta = wheelθ + pocketCenter - ballθ;
      const nearest = delta - Math.round(delta / TAU) * TAU;
      const desired = ballθ + nearest;

      const pull = lerp(1.2, 9.5, captureBlend * captureBlend);
      ballω = lerp(ballω, (desired - ballθ) * pull + wheelω, clamp(dt * 5.5, 0, 1));
      ballθ += ballω * dt;

      // Radius: abklingende Bounces → Pocket
      const bounce =
        Math.sin(settleT * Math.PI * 4.5) * (1 - settleT) * (1 - settleT) * 0.075;
      const rTarget = lerp(Math.max(ballR, 0.18), R_POCKET, easeOut(settleT));
      ballR = clamp(rTarget + Math.abs(bounce) * (1 - captureBlend), R_POCKET, R_LIP);
      ballVr = 0;

      if (captureBlend > 0.5) phase = "settle";

      if (
        settleT >= 0.97 &&
        Math.abs(nearest) < 0.035 &&
        Math.abs(wheelTarget - wheelθ) < 0.05 &&
        Math.abs(ballR - R_POCKET) < 0.045
      ) {
        wheelθ = wheelTarget;
        wheelω = 0;
        ballθ = wheelTarget + pocketCenter;
        ballω = 0;
        ballR = R_POCKET;
        finished = true;
      }
    }

    // Sicherheits-Timeout
    if (simTime > 14) {
      wheelθ = wheelTarget;
      ballθ = wheelTarget + pocketCenter;
      ballR = R_POCKET;
      wheelω = 0;
      ballω = 0;
      phase = "settle";
      finished = true;
    }
  }

  function easeOut(t) {
    const u = clamp(t, 0, 1);
    return 1 - (1 - u) ** 3;
  }

  function publish(alpha) {
    const a = clamp(alpha, 0, 1);
    options.onUpdate({
      wheelAngle: lerp(prev.wheelθ, curr.wheelθ, a),
      ballAngle: lerp(prev.ballθ, curr.ballθ, a),
      ballRadiusT: lerp(prev.ballR, curr.ballR, a),
      phase: curr.phase,
      wheelOmega: curr.wheelω,
      ballOmega: curr.ballω,
    });
  }

  let doneNotified = false;
  function finish() {
    finished = true;
    cancelAnimationFrame(raf);
    raf = 0;
    options.onUpdate({
      wheelAngle: wheelTarget,
      ballAngle: wheelTarget + pocketCenter,
      ballRadiusT: R_POCKET,
      phase: "settle",
      wheelOmega: 0,
      ballOmega: 0,
    });
    if (doneNotified) return;
    doneNotified = true;
    emit("settled");
    options.onDone?.();
  }

  function frame(now) {
    if (!lastFrame) lastFrame = now;
    let frameDt = (now - lastFrame) / 1000;
    lastFrame = now;
    // Clamp, damit Tab-Wechsel keinen Riesenschritt macht
    frameDt = Math.min(frameDt, 0.05);
    accumulator += frameDt;

    let steps = 0;
    while (accumulator >= DT && steps < 10) {
      prev = snapshot();
      step(DT);
      curr = snapshot();
      accumulator -= DT;
      steps += 1;
      if (finished) break;
    }

    const alpha = finished ? 1 : accumulator / DT;
    publish(alpha);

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
      lastFrame = 0;
      accumulator = 0;
      prev = snapshot();
      curr = snapshot();
      emit("spinStart");
      raf = requestAnimationFrame(frame);
    },
    skip() {
      if (doneNotified) return;
      skipped = true;
      finished = true;
      // Nächsten Frame erzwingen, falls wir mitten im Warten sind
      if (!raf) raf = requestAnimationFrame(frame);
    },
    cancel() {
      finished = true;
      cancelAnimationFrame(raf);
      raf = 0;
    },
    getFinalPose: () => ({
      wheelAngle: wheelTarget,
      ballAngle: wheelTarget + pocketCenter,
      ballRadiusT: R_POCKET,
      phase: "settle",
    }),
  };
}

/** Kompatibilität: gleicher Einstieg wie frühere Choreografie. */
export function createSpinChoreography(options) {
  return createSpinPhysics({
    ...options,
    durationHintMs: options.durationMs,
  });
}

export function idlePoseForResult(pocketCenter, wheelTurnsOffset = 0) {
  const wheelAngle = -pocketCenter + wheelTurnsOffset * TAU;
  return {
    wheelAngle,
    ballAngle: wheelAngle + pocketCenter,
    ballRadiusT: 0.05,
    phase: "idle",
  };
}
