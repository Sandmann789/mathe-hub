/** Plinko-Tabellen und Geometrie – dieselben Zahlen wie der Server. */

export const PLINKO_TABLES = {
  low: {
    8: [1.09, 1.03, 1, 0.99, 0.99, 0.99, 1, 1.03, 1.09],
    9: [1.11, 1.04, 1.01, 0.99, 0.99, 0.99, 0.99, 1.01, 1.04, 1.11],
    10: [1.13, 1.06, 1.02, 1, 0.99, 0.99, 0.99, 1, 1.02, 1.06, 1.13],
    11: [1.15, 1.07, 1.03, 1, 0.99, 0.99, 0.99, 0.99, 1, 1.03, 1.07, 1.15],
    12: [1.17, 1.09, 1.04, 1.01, 1, 0.99, 0.99, 0.99, 1, 1.01, 1.04, 1.09, 1.17],
    13: [1.2, 1.11, 1.05, 1.02, 1, 0.99, 0.99, 0.99, 0.99, 1, 1.02, 1.05, 1.11, 1.2],
    14: [1.22, 1.13, 1.07, 1.03, 1.01, 0.99, 0.99, 0.99, 0.99, 0.99, 1.01, 1.03, 1.07, 1.13, 1.22],
    15: [1.25, 1.16, 1.09, 1.04, 1.01, 1, 0.99, 0.99, 0.99, 0.99, 1, 1.01, 1.04, 1.09, 1.16, 1.25],
    16: [1.28, 1.18, 1.11, 1.05, 1.02, 1, 0.99, 0.99, 0.99, 0.99, 0.99, 1, 1.02, 1.05, 1.11, 1.18, 1.28],
  },
  med: {
    8: [1.92, 1.25, 1, 0.94, 0.94, 0.94, 1, 1.25, 1.92],
    9: [2.16, 1.39, 1.06, 0.96, 0.94, 0.94, 0.96, 1.06, 1.39, 2.16],
    10: [2.44, 1.55, 1.13, 0.98, 0.94, 0.94, 0.94, 0.98, 1.13, 1.55, 2.44],
    11: [2.74, 1.75, 1.24, 1.02, 0.95, 0.94, 0.94, 0.95, 1.02, 1.24, 1.75, 2.74],
    12: [3.07, 1.97, 1.36, 1.07, 0.97, 0.94, 0.94, 0.94, 0.97, 1.07, 1.36, 1.97, 3.07],
    13: [3.43, 2.22, 1.51, 1.15, 0.99, 0.95, 0.94, 0.94, 0.95, 0.99, 1.15, 1.51, 2.22, 3.43],
    14: [3.82, 2.5, 1.69, 1.25, 1.04, 0.96, 0.94, 0.94, 0.94, 0.96, 1.04, 1.25, 1.69, 2.5, 3.82],
    15: [4.24, 2.8, 1.89, 1.37, 1.1, 0.98, 0.95, 0.94, 0.94, 0.95, 0.98, 1.1, 1.37, 1.89, 2.8, 4.24],
    16: [4.68, 3.13, 2.12, 1.51, 1.17, 1.01, 0.95, 0.94, 0.94, 0.94, 0.95, 1.01, 1.17, 1.51, 2.12, 3.13, 4.68],
  },
  high: {
    8: [4.63, 2.56, 1.31, 0.73, 0.6, 0.73, 1.31, 2.56, 4.63],
    9: [5.27, 3.09, 1.68, 0.9, 0.62, 0.62, 0.9, 1.68, 3.09, 5.27],
    10: [5.91, 3.64, 2.08, 1.14, 0.7, 0.6, 0.7, 1.14, 2.08, 3.64, 5.91],
    11: [6.59, 4.23, 2.54, 1.43, 0.83, 0.61, 0.61, 0.83, 1.43, 2.54, 4.23, 6.59],
    12: [7.26, 4.82, 3.02, 1.78, 1.03, 0.68, 0.6, 0.68, 1.03, 1.78, 3.02, 4.82, 7.26],
    13: [7.97, 5.45, 3.54, 2.17, 1.28, 0.79, 0.61, 0.61, 0.79, 1.28, 2.17, 3.54, 5.45, 7.97],
    14: [8.67, 6.09, 4.08, 2.59, 1.57, 0.95, 0.66, 0.6, 0.66, 0.95, 1.57, 2.59, 4.08, 6.09, 8.67],
    15: [9.4, 6.76, 4.65, 3.05, 1.91, 1.16, 0.76, 0.61, 0.61, 0.76, 1.16, 1.91, 3.05, 4.65, 6.76, 9.4],
    16: [10.13, 7.42, 5.24, 3.54, 2.28, 1.42, 0.9, 0.65, 0.6, 0.65, 0.9, 1.42, 2.28, 3.54, 5.24, 7.42, 10.13],
  },
};

export function plinkoRisk(risk) {
  return risk === "low" || risk === "high" ? risk : "med";
}

export function plinkoRows(rows) {
  return rows >= 8 && rows <= 16 ? Math.floor(rows) : 12;
}

export function plinkoMultipliers(risk, rows) {
  const safeRisk = plinkoRisk(risk);
  const safeRows = plinkoRows(rows);
  const table = PLINKO_TABLES[safeRisk][safeRows] ?? PLINKO_TABLES.med[12];
  return [...table];
}

export function plinkoPayout(stake, mult) {
  if (!Number.isFinite(stake) || !Number.isFinite(mult) || stake <= 0 || mult <= 0) return 0;
  return Math.max(0, Math.round(stake * mult));
}

export const TOP = 1.95;
export const ROW_H = 0.92;
export const PEG_R = 0.09;
export const BALL_R = 0.24;
export const START_Y = TOP - ROW_H - 0.32;
export const DROP_TIME = 0.34;
export const SEG_TIME = 0.2;

export const pegY = (r) => TOP + r * ROW_H;
export const bucketY = (rows) => TOP + (rows - 1) * ROW_H + 0.75;
export const boardUnitsH = (rows) => bucketY(rows) + 1.22;

export function bucketHue(k, rows) {
  const d = Math.abs(k - rows / 2) / (rows / 2);
  return (190 - d * 215 + 360) % 360;
}

export function bucketColor(k, rows, l = 58) {
  return `hsl(${bucketHue(k, rows)} 95% ${l}%)`;
}

export function buildBall(id, betAmount, rows, risk, path, wagerId) {
  const bits = Array.from({ length: rows }, (_, i) => (Number(path[i]) >= 1 ? 1 : 0));
  const mults = plinkoMultipliers(risk, rows);
  const pts = [{ x: 0, y: START_Y }];
  const pegs = [];
  let k = 0;
  for (let r = 0; r < rows; r++) {
    pts.push({ x: k - r / 2, y: pegY(r) - PEG_R - BALL_R });
    pegs.push([r, k + 1]);
    k += bits[r] ?? 0;
  }
  const bucket = Math.max(0, Math.min(rows, k));
  const mult = mults[bucket] ?? 0;
  pts.push({ x: bucket - rows / 2, y: bucketY(rows) + 0.35 });
  return {
    id,
    bet: betAmount,
    rows,
    bucket,
    mult,
    payout: plinkoPayout(betAmount, mult),
    wagerId,
    pts,
    pegs,
    seg: 0,
    t: 0,
    settled: false,
  };
}

export function ballPos(ball) {
  const p0 = ball.pts[ball.seg];
  const p1 = ball.pts[Math.min(ball.seg + 1, ball.pts.length - 1)];
  const t = ball.t;
  if (ball.seg === 0) return { x: p0.x + (p1.x - p0.x) * t, y: p0.y + (p1.y - p0.y) * t * t };
  const isLast = ball.seg === ball.pts.length - 2;
  const h = isLast ? 0.25 : 0.42;
  return {
    x: p0.x + (p1.x - p0.x) * (1 - (1 - t) * (1 - t) * 0.6 - 0.4 * (1 - t)),
    y: p0.y + (p1.y - p0.y) * t * t - h * 4 * t * (1 - t) * (1 - t * 0.4),
  };
}

export function fmtMult(m) {
  if (!Number.isFinite(m)) return "0";
  const rounded = Math.round(m * 100) / 100;
  return rounded.toLocaleString("de-DE", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}
