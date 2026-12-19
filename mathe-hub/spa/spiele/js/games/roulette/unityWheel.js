/**
 * Layout- und Bewegungskonstanten aus mativallej/casino-roulette-game
 * (RoulleteWheel.prefab, RoulleteRotateDisplay, PlayTurnCmd, GameRoullete).
 * Lizenz der Vorlage: CC BY-SA 4.0, Matias A. Vallejos.
 */

export const UNITY_PPU = 100;

/** defaultSpeed aus GameRoullete.asset – Grad pro Sekunde. */
export const DEFAULT_SPEED_DEG = 30;

/** Kugel-Rotator dreht lokal mit currentSpeed * 3, entgegengesetzt zum Rad. */
export const BALL_SPEED_FACTOR = 3;

/** Unity FixedUpdate-Takt. */
export const FIXED_DT = 0.02;

/**
 * Kürzere Runde als die 20s-Unity-Timeline, gleiche Drehrichtung:
 * Rad gegen den Uhrzeigersinn, Kugel lokal 3× gegenläufig.
 * Die Kugel startet außen, dreht nach innen und fällt ins Pocket.
 */
export const SPIN_DURATION_S = 8.6;
export const BALL_SPIRAL_S = 4.15;
export const BALL_DROP_S = 6.55;
export const BALL_SETTLE_S = 7.55;
/** Ab hier wird die Phase sanft so gelegt, dass das Ergebnisfach vor der Kugel liegt. */
export const BALL_ALIGN_S = 1.7;
/** Abstand vor dem Fach, aus dem die Kugel beim Fall noch vorwärts hineinläuft. */
export const BALL_DROP_LEAD = 0.22;

/** Äußerste Holzbahn, knapp innerhalb des Schalenrands. */
export const TRACK_OUTER_R = 1.34;
/** Radius, auf dem die Kugel vor dem Fall über den Fächern läuft. */
export const TRACK_INNER_R = 0.9;

/** Bowl Wheel-01.png */
export const BOWL = {
  width: 309,
  height: 301,
  pivotX: 0.48537374,
  pivotY: 0.49499497,
  tint: { r: 0.8773585, g: 0.7826861, b: 0.68284976 },
};

/** wheel_numbers-02-02.png, lokal um ~19.414° gedreht, Scale 0.978 */
export const NUMBERS = {
  width: 252,
  height: 250,
  pivotX: 0.5,
  pivotY: 0.5,
  scale: 0.978,
  rotationDeg: 19.41449281114825,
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
  /** Weltgröße = Sprite-Units * Parent-Scale (SphereDefault scale 1). */
  worldScale: 0.014118182,
};

/** Gesetzte Gewinnkugel (RoulleteBall.prefab InstanceSphere). */
export const BALL_POCKET = {
  spriteW: 900,
  spriteH: 879,
  pivotX: 0.52932936,
  pivotY: 0.5166834,
  worldScale: 0.016940001,
};

/**
 * Pocket-Handler aus RoulleteWheel.prefab, lokale XY in Rad-Einheiten.
 * @type {Record<number, { x: number, y: number }>}
 */
export const POCKET_HANDLERS = {
  0: { x: -0.212, y: 0.606 },
  1: { x: -0.259, y: -0.628 },
  2: { x: 0.438, y: 0.519 },
  3: { x: -0.392, y: 0.483 },
  4: { x: 0.24, y: 0.592 },
  5: { x: 0.172, y: -0.683 },
  6: { x: 0.674, y: 0.117 },
  7: { x: -0.617, y: 0.126 },
  8: { x: 0.497, y: -0.526 },
  9: { x: -0.587, y: -0.329 },
  10: { x: 0.28, y: -0.622 },
  11: { x: 0.611, y: -0.312 },
  12: { x: -0.544, y: 0.324 },
  13: { x: 0.703, y: -0.109 },
  14: { x: -0.444, y: -0.505 },
  15: { x: 0.015, y: 0.635 },
  16: { x: -0.033, y: -0.7 },
  17: { x: 0.587, y: 0.332 },
  18: { x: -0.646, y: -0.112 },
  19: { x: 0.134, y: 0.639 },
  20: { x: -0.367, y: -0.59 },
  21: { x: 0.344, y: 0.572 },
  22: { x: -0.629, y: -0.217 },
  23: { x: 0.4, y: -0.582 },
  24: { x: 0.076, y: -0.702 },
  25: { x: 0.51, y: 0.417 },
  26: { x: -0.313, y: 0.57 },
  27: { x: 0.693, y: 0.021 },
  28: { x: -0.617, y: 0.226 },
  29: { x: -0.675, y: 0.014 },
  30: { x: 0.595, y: -0.435 },
  31: { x: -0.534, y: -0.435 },
  32: { x: -0.099, y: 0.621 },
  33: { x: -0.148, y: -0.686 },
  34: { x: 0.647, y: 0.216 },
  35: { x: -0.506, y: 0.432 },
  36: { x: 0.658, y: -0.206 },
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

/** Radgeschwindigkeit in Grad/s: anziehen, halten, dann gemeinsam mit der Kugel abbremsen. */
export function speedAt(timeS) {
  const t = Math.max(0, timeS);
  if (t < 0.55) return lerp(DEFAULT_SPEED_DEG, 120, smooth(t / 0.55));
  if (t < 1.7) return lerp(120, 255, smooth((t - 0.55) / 1.15));
  if (t < BALL_SPIRAL_S) return 255;
  if (t < BALL_DROP_S) return lerp(255, 92, smooth((t - BALL_SPIRAL_S) / (BALL_DROP_S - BALL_SPIRAL_S)));
  if (t < BALL_SETTLE_S) return lerp(92, 48, smooth((t - BALL_DROP_S) / (BALL_SETTLE_S - BALL_DROP_S)));
  if (t < SPIN_DURATION_S) return lerp(48, DEFAULT_SPEED_DEG, smooth((t - BALL_SETTLE_S) / (SPIN_DURATION_S - BALL_SETTLE_S)));
  return DEFAULT_SPEED_DEG;
}

/** 1 = ganz außen auf der Bahn, 0 = im Pocket. */
export function ballRadiusAt(timeS) {
  const t = Math.max(0, timeS);
  if (t < BALL_SPIRAL_S) return 1;
  if (t < BALL_DROP_S) {
    return lerp(1, 0.28, smooth((t - BALL_SPIRAL_S) / (BALL_DROP_S - BALL_SPIRAL_S)));
  }
  if (t < BALL_SETTLE_S) {
    return lerp(0.28, 0, smooth((t - BALL_DROP_S) / (BALL_SETTLE_S - BALL_DROP_S)));
  }
  return 0;
}

export function trackRadius(radiusT) {
  const u = Math.max(0, Math.min(1, radiusT));
  return TRACK_INNER_R + (TRACK_OUTER_R - TRACK_INNER_R) * u;
}
