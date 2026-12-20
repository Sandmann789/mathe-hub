/**
 * Layout- und Bewegungskonstanten aus mativallej/casino-roulette-game
 * (RoulleteWheel.prefab, RoulleteRotateDisplay, PlayTurnCmd, GameRoullete).
 * Lizenz der Vorlage: CC BY-SA 4.0, Matias A. Vallejos.
 */

export const UNITY_PPU = 100;

/** defaultSpeed aus GameRoullete.asset – Grad pro Sekunde. */
export const DEFAULT_SPEED_DEG = 30;

/** Europäische Fachfolge, 0 liegt auf dem Zahlenkranz oben. */
export const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16,
  33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

/** Kugel läuft außen gegen das Rad, lokal mit currentSpeed * 3. */
export const BALL_SPEED_FACTOR = 3;
/** Am Rand von Asset 2 ist die Kugel schon langsamer, läuft aber noch gegen das Rad. */
export const BALL_APPROACH_FACTOR = 1.45;
/** Nach dem Richtungswechsel dreht die Kugel mit derselben Geschwindigkeit wie Asset 2. */
export const BALL_INNER_FACTOR = 0;
/** Starttempo der Runde. Danach wird Rad und Kugel nur noch langsamer. */
export const SPIN_START_DEG = 280;

/** Unity FixedUpdate-Takt. */
export const FIXED_DT = 0.02;

/**
 * Kürzere Runde als die 20s-Unity-Timeline, gleiche Drehrichtung:
 * Rad gegen den Uhrzeigersinn, Kugel lokal 3× gegenläufig.
 * Die Kugel startet außen, dreht nach innen und fällt ins Pocket.
 */
export const SPIN_DURATION_S = 9.6;
/** Bis hier rollt die Kugel außen auf der Holzbahn. */
export const BALL_SPIRAL_S = 2.55;
/** Ab hier berührt die Kugel den Rand von Asset 2. */
export const BALL_INNER_S = 5.45;
/** Der Richtungswechsel beginnt erst, wenn die Kugel auf Asset 2 kommt. */
export const BALL_REVERSE_S = 5.45;
export const BALL_REVERSE_END_S = 7.7;
export const BALL_DROP_S = 8.4;
export const BALL_SETTLE_S = 9.3;
/** Die Fachphase wird gelegt, solange die Kugel außen noch schnell läuft. */
export const BALL_ALIGN_S = 0.4;
/** Danach sitzt die Phase, und die Kugel läuft nur noch mit Asset 2. */
export const BALL_ALIGN_END_S = BALL_REVERSE_END_S;

/** Äußere Holzbahn, einen kleinen Tick innerhalb des vorherigen Starts. */
export const TRACK_OUTER_R = 1.24;
/** Rand von Asset 2, an dem die Kugel auf das drehende Rad trifft. */
export const TRACK_RIM_R = 0.99;
/** Fachrand, von dem die Kugel mit dem Radtempo nach innen rollt. */
export const TRACK_DROP_R = 0.605;

/** Bowl Wheel-01.png */
export const BOWL = {
  width: 309,
  height: 301,
  pivotX: 0.48537374,
  pivotY: 0.49499497,
  tint: { r: 0.8773585, g: 0.7826861, b: 0.68284976 },
};

/** Inneres Rad. Die 0 liegt auf dem Asset schon oben, deshalb keine Extra-Drehung. */
export const NUMBERS = {
  width: 252,
  height: 250,
  pivotX: 0.5,
  pivotY: 0.5,
  scale: 1.2,
  rotationDeg: 0,
};

/** wheel_gir-03.png, Scale 0.978, Sortierung über den Zahlen */
export const TURRET = {
  width: 140,
  height: 132,
  pivotX: 0.50311786,
  pivotY: 0.49173275,
  scale: 0.978,
};

/**
 * SphereDefault auf RotatorBall.
 * Parent-Scale 0.014118182, lokale Position der Kugel, Rotator-Offset.
 */
export const BALL_TRACK = {
  rotatorX: -0.001,
  rotatorY: -0.013,
  rotatorScale: 0.014118182,
  localX: -48.661125,
  localY: 64.52711,
  spriteW: 900,
  spriteH: 879,
  pivotX: 0.52932936,
  pivotY: 0.5166834,
  /** Weltgröße = Sprite-Units * Parent-Scale. Kleiner, damit die Kugel in Fach und Bahn passt. */
  worldScale: 0.0114,
};

/** Gesetzte Gewinnkugel (RoulleteBall.prefab InstanceSphere). */
export const BALL_POCKET = {
  spriteW: 900,
  spriteH: 879,
  pivotX: 0.52932936,
  pivotY: 0.5166834,
  worldScale: 0.0114,
};

/**
 * Fachmitten des inneren Rads, lokale XY in Rad-Einheiten.
 * Gemessen an den Stegen der Fächer, 0 liegt oben.
 * @type {Record<number, { x: number, y: number }>}
 */
export const POCKET_HANDLERS = {
  0: { x: 0.004, y: 0.545 },
  1: { x: -0.361, y: -0.394 },
  2: { x: 0.462, y: 0.292 },
  3: { x: -0.174, y: 0.515 },
  4: { x: 0.342, y: 0.427 },
  5: { x: -0.026, y: -0.536 },
  6: { x: 0.542, y: -0.056 },
  7: { x: -0.454, y: 0.290 },
  8: { x: 0.241, y: -0.484 },
  9: { x: -0.530, y: -0.067 },
  10: { x: 0.067, y: -0.535 },
  11: { x: 0.389, y: -0.379 },
  12: { x: -0.332, y: 0.427 },
  13: { x: 0.493, y: -0.231 },
  14: { x: -0.474, y: -0.245 },
  15: { x: 0.183, y: 0.515 },
  16: { x: -0.205, y: -0.495 },
  17: { x: 0.532, y: 0.125 },
  18: { x: -0.522, y: 0.119 },
  19: { x: 0.266, y: 0.477 },
  20: { x: -0.424, y: -0.324 },
  21: { x: 0.408, y: 0.364 },
  22: { x: -0.534, y: 0.026 },
  23: { x: 0.157, y: -0.517 },
  24: { x: -0.117, y: -0.524 },
  25: { x: 0.504, y: 0.211 },
  26: { x: -0.086, y: 0.537 },
  27: { x: 0.525, y: -0.146 },
  28: { x: -0.399, y: 0.364 },
  29: { x: -0.496, y: 0.208 },
  30: { x: 0.319, y: -0.437 },
  31: { x: -0.510, y: -0.159 },
  32: { x: 0.095, y: 0.538 },
  33: { x: -0.287, y: -0.451 },
  34: { x: 0.545, y: 0.035 },
  35: { x: -0.257, y: 0.477 },
  36: { x: 0.447, y: -0.310 },
};

/** Bowl-Durchmesser in Unity-Einheiten (Sprite-Breite / PPU). */
export const BOWL_UNITS = BOWL.width / UNITY_PPU;

export function pocketLocalAngle(result) {
  const h = POCKET_HANDLERS[result] ?? POCKET_HANDLERS[0];
  return Math.atan2(h.y, h.x);
}

export function pocketLocalRadius(result) {
  const h = POCKET_HANDLERS[result] ?? POCKET_HANDLERS[0];
  return Math.hypot(h.x, h.y);
}

export function trackBallLocal() {
  return {
    x: BALL_TRACK.rotatorX + BALL_TRACK.localX * BALL_TRACK.rotatorScale,
    y: BALL_TRACK.rotatorY + BALL_TRACK.localY * BALL_TRACK.rotatorScale,
  };
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smooth(t) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

function smoother(t) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * u * (u * (u * 6 - 15) + 10);
}

/** Radgeschwindigkeit in Grad/s: von Anfang an nur langsamer. */
export function speedAt(timeS) {
  const t = Math.max(0, timeS);
  if (t >= SPIN_DURATION_S) return DEFAULT_SPEED_DEG;
  return lerp(SPIN_START_DEG, DEFAULT_SPEED_DEG, smooth(t / SPIN_DURATION_S));
}

/**
 * Lokale Kugelrichtung relativ zum Rad.
 * Außen gegenläufig und schon auf der Schüssel langsamer.
 * Erst auf Asset 2 dreht die Richtung weich mit dem Rad.
 * Danach bleibt die Kugel bei der Radgeschwindigkeit und wird mit dem Rad langsamer.
 */
export function ballLocalFactorAt(timeS) {
  const t = Math.max(0, timeS);
  if (t < BALL_SPIRAL_S) return -BALL_SPEED_FACTOR;
  if (t < BALL_REVERSE_S) {
    const u = smoother((t - BALL_SPIRAL_S) / (BALL_REVERSE_S - BALL_SPIRAL_S));
    return lerp(-BALL_SPEED_FACTOR, -BALL_APPROACH_FACTOR, u);
  }
  if (t < BALL_REVERSE_END_S) {
    const u = smoother((t - BALL_REVERSE_S) / (BALL_REVERSE_END_S - BALL_REVERSE_S));
    return lerp(-BALL_APPROACH_FACTOR, BALL_INNER_FACTOR, u);
  }
  return BALL_INNER_FACTOR;
}

/** Weltradius der Laufkugel. Sie wandert nach innen und wird dabei langsamer. */
export function ballTrackRadiusAt(timeS) {
  const t = Math.max(0, timeS);
  if (t < BALL_SPIRAL_S) return TRACK_OUTER_R;
  if (t < BALL_INNER_S) {
    const u = smoother((t - BALL_SPIRAL_S) / (BALL_INNER_S - BALL_SPIRAL_S));
    return lerp(TRACK_OUTER_R, TRACK_RIM_R, u);
  }
  if (t < BALL_DROP_S) {
    const u = smoother((t - BALL_INNER_S) / (BALL_DROP_S - BALL_INNER_S));
    return lerp(TRACK_RIM_R, TRACK_DROP_R, u);
  }
  return TRACK_DROP_R;
}

/** 1 = ganz außen auf der Bahn, 0 = am Fachrand vor dem Einfallen. */
export function ballRadiusAt(timeS) {
  const radius = ballTrackRadiusAt(timeS);
  const span = Math.max(0.001, TRACK_OUTER_R - TRACK_DROP_R);
  return Math.max(0, Math.min(1, (radius - TRACK_DROP_R) / span));
}

export function trackRadius(radiusT) {
  const u = Math.max(0, Math.min(1, radiusT));
  return TRACK_DROP_R + (TRACK_OUTER_R - TRACK_DROP_R) * u;
}
