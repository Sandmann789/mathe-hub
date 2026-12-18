/**
 * Server-Ergebnis → 7–10 s Animation (kosmetisch).
 * Phasen: Außenbahn → Spirale → Frets → exakte Pocket.
 * Rad und Kugel drehen gegensinnig. Skip springt zum Ende, ändert nie das Ergebnis.
 */

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function normalizeAngle(a) {
  const tau = Math.PI * 2;
  let x = a % tau;
  if (x < 0) x += tau;
  return x;
}

/**
 * @param {{
 *   result: number,
 *   pocketAngle: (n: number) => number,
 *   durationMs?: number,
 *   onUpdate: (pose: { wheelAngle: number, ballAngle: number, ballRadiusT: number }) => void,
 *   onDone?: () => void,
 * }} options
 */
export function createSpinChoreography(options) {
  // Dauer kommt vom Caller (View clamp 7–10 s); Smoke-Tests dürfen kürzer sein.
  const durationMs = Math.max(50, options.durationMs ?? 8500);
  const pocket = options.pocketAngle(options.result);
  let raf = 0;
  let start = 0;
  let skipped = false;
  let finished = false;

  // Startpose
  const wheelStart = Math.random() * Math.PI * 2;
  const ballStart = Math.random() * Math.PI * 2;
  // Gegensinnig: Rad +, Kugel −
  const wheelTurns = 4 + Math.random() * 2;
  const ballTurns = -(6 + Math.random() * 2);

  // Endwinkel: Kugel sitzt in der Pocket relativ zum Rad
  // Im 2D-Zeichnen: Pocket bei wheelAngle + pocketAngle(result) zeigt nach oben (−π/2 im Canvas)
  // Kugelwinkel ballAngle soll am Ende = wheelAngle + pocket sein (gleiche Phase)
  const wheelEnd = wheelStart + wheelTurns * Math.PI * 2;
  const ballEnd = wheelEnd + pocket;

  function poseAt(t) {
    const u = Math.min(1, Math.max(0, t));
    const wheelAngle = lerp(wheelStart, wheelEnd, easeOutCubic(u));

    // Radius: 1 außen → 0.55 spiral → 0.15 frets → 0 pocket
    let ballRadiusT;
    if (u < 0.35) {
      ballRadiusT = lerp(0.95, 0.78, easeInOutQuad(u / 0.35));
    } else if (u < 0.65) {
      ballRadiusT = lerp(0.78, 0.42, easeInOutQuad((u - 0.35) / 0.3));
    } else if (u < 0.85) {
      ballRadiusT = lerp(0.42, 0.18, easeInOutQuad((u - 0.65) / 0.2));
    } else {
      ballRadiusT = lerp(0.18, 0.02, easeOutCubic((u - 0.85) / 0.15));
    }

    // Kugel dreht schneller, bremst zum Schluss auf exakte Pocket
    let ballAngle;
    if (u < 0.85) {
      const spinU = easeOutCubic(u / 0.85);
      ballAngle = lerp(ballStart, ballStart + ballTurns * Math.PI * 2, spinU);
    } else {
      const settle = easeOutCubic((u - 0.85) / 0.15);
      const pre = ballStart + ballTurns * Math.PI * 2;
      // Kürzesten Weg zur Zielphase wählen
      let delta = normalizeAngle(ballEnd - pre);
      if (delta > Math.PI) delta -= Math.PI * 2;
      ballAngle = pre + delta * settle;
    }

    return { wheelAngle, ballAngle, ballRadiusT };
  }

  function finish() {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    options.onUpdate(poseAt(1));
    options.onDone?.();
  }

  function frame(now) {
    if (finished) return;
    if (!start) start = now;
    const t = skipped ? 1 : (now - start) / durationMs;
    options.onUpdate(poseAt(t));
    if (t >= 1) {
      finish();
      return;
    }
    raf = requestAnimationFrame(frame);
  }

  function startSpin() {
    skipped = false;
    finished = false;
    start = 0;
    raf = requestAnimationFrame(frame);
  }

  /** Sofort Endpose – Ergebnis bleibt unverändert. */
  function skip() {
    if (finished) return;
    skipped = true;
  }

  function cancel() {
    finished = true;
    cancelAnimationFrame(raf);
  }

  return { start: startSpin, skip, cancel, durationMs };
}
