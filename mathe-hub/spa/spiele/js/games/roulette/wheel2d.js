/**
 * Roulette-Rad 1:1 aus den Unity-Sprites von mativallej/casino-roulette-game.
 * Bowl steht, Rotor (Zahlen + Turret) dreht, Laufkugel sitzt auf dem Ball-Rotator.
 */

import {
  BALL_POCKET,
  BALL_TRACK,
  BOWL,
  BOWL_UNITS,
  NUMBERS,
  POCKET_HANDLERS,
  TURRET,
  UNITY_PPU,
  pocketLocalAngle,
  trackRadius,
} from "./unityWheel.js";

export const DEFAULT_WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16,
  33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

export const WHEEL_GEOMETRY = {
  woodOuter: 1,
  brassRim: 0.97,
  bowlLip: 0.938,
  trackOuter: 0.922,
  trackCenter: 0.886,
  trackInner: 0.842,
  pocketOuter: 0.824,
  pocketInner: 0.48,
  hubOuter: 0.455,
  settle: 0.64,
};

export function ballOrbitRadius(t, geo = WHEEL_GEOMETRY) {
  const u = Math.max(0, Math.min(1, t));
  return geo.settle + u * (geo.trackCenter - geo.settle);
}

export function polarTop(cx, cy, radius, theta) {
  return {
    x: cx + Math.sin(theta) * radius,
    y: cy - Math.cos(theta) * radius,
  };
}

const DEFAULT_SPRITES = {
  bowl: "/casino/roulette/assets/wheel/unity/bowl.png",
  numbers: "/casino/roulette/assets/wheel/unity/numbers.png",
  turret: "/casino/roulette/assets/wheel/unity/turret.png",
  ball: "/casino/roulette/assets/ball/unity_ball.png",
};

function loadImage(url) {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Zeichnet ein Unity-Sprite mit Pivot. Canvas-Y zeigt nach unten,
 * Unity-Pivot-Y von unten – deshalb 1 - pivotY.
 */
function drawSprite(ctx, img, spec, unitsToPx, extraScale = 1) {
  if (!img) return;
  const w = (spec.width / UNITY_PPU) * unitsToPx * extraScale;
  const h = (spec.height / UNITY_PPU) * unitsToPx * extraScale;
  const px = spec.pivotX * w;
  const py = (1 - spec.pivotY) * h;
  ctx.drawImage(img, -px, -py, w, h);
}

function tintedBowl(img) {
  if (!img) return null;
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const c = canvas.getContext("2d");
  c.drawImage(img, 0, 0);
  c.globalCompositeOperation = "multiply";
  const { r, g, b } = BOWL.tint;
  c.fillStyle = `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.globalCompositeOperation = "destination-in";
  c.drawImage(img, 0, 0);
  return canvas;
}

/**
 * @param {HTMLElement} container
 * @param {{ wheelOrder?: number[], sprites?: { bowl?: string, numbers?: string, turret?: string, ball?: string } }} options
 */
export function createWheel2d(container, options = {}) {
  const wheelOrder = options.wheelOrder?.length ? [...options.wheelOrder] : [...DEFAULT_WHEEL_ORDER];
  const canvas = document.createElement("canvas");
  canvas.className = "rou-wheel-canvas";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Roulette-Rad");
  container.append(canvas);

  const ctx = canvas.getContext("2d");
  let width = 0;
  let dpr = 1;
  let wheelAngle = 0;
  let ballAngle = 0;
  let ballLocalAngle = 0;
  let ballRadiusT = 1;
  let ballRadius = trackRadius(1);
  let ballScale = BALL_TRACK.worldScale;
  let settled = false;
  let result = null;
  let highlight = null;
  let raf = 0;
  let needsDraw = true;
  let forceDraw = false;

  const sprites = {
    bowl: null,
    numbers: null,
    turret: null,
    ball: null,
    bowlTinted: null,
  };

  const urls = { ...DEFAULT_SPRITES };
  for (const [key, value] of Object.entries(options.sprites || {})) {
    if (value) urls[key] = value;
  }
  Promise.all([
    loadImage(urls.bowl),
    loadImage(urls.numbers),
    loadImage(urls.turret),
    loadImage(urls.ball),
  ]).then(([bowl, numbers, turret, ball]) => {
    sprites.bowl = bowl;
    sprites.numbers = numbers;
    sprites.turret = turret;
    sprites.ball = ball;
    sprites.bowlTinted = tintedBowl(bowl);
    needsDraw = true;
  });

  function resize() {
    const size = Math.max(
      180,
      Math.floor(Math.min(container.clientWidth || 0, container.clientHeight || 0) || 580),
    );
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    width = size;
    canvas.width = Math.floor(size * dpr);
    canvas.height = Math.floor(size * dpr);
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    needsDraw = true;
  }

  function unitsToPx() {
    return (width * 0.98) / BOWL_UNITS;
  }

  function drawBallAt(unitsPx, localX, localY, spec) {
    const img = sprites.ball;
    if (!img) return;
    const x = localX * unitsPx;
    const y = -localY * unitsPx;
    ctx.save();
    ctx.translate(x, y);
    drawSprite(
      ctx,
      img,
      {
        width: spec.spriteW,
        height: spec.spriteH,
        pivotX: spec.pivotX,
        pivotY: spec.pivotY,
      },
      unitsPx,
      spec.worldScale,
    );
    ctx.restore();
  }

  function draw() {
    if (!ctx || width === 0) return;
    const cx = width / 2;
    const cy = width / 2;
    const u = unitsToPx();

    ctx.clearRect(0, 0, width, width);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    ctx.save();
    ctx.translate(cx, cy);
    drawSprite(ctx, sprites.bowlTinted || sprites.bowl, BOWL, u, 1);
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    // Unity +Z ist CCW; Canvas +rotate ist CW.
    ctx.rotate(-wheelAngle);

    ctx.save();
    ctx.rotate(-(NUMBERS.rotationDeg * Math.PI) / 180);
    drawSprite(ctx, sprites.numbers, NUMBERS, u, NUMBERS.scale);
    ctx.restore();

    drawSprite(ctx, sprites.turret, TURRET, u, TURRET.scale);

    if (settled && result != null && POCKET_HANDLERS[result]) {
      const h = POCKET_HANDLERS[result];
      drawBallAt(u, h.x, h.y, BALL_POCKET);
    } else {
      // ballAngle ist Weltwinkel; die Zeichnung sitzt schon im gedrehten Rad.
      const local = ballAngle - wheelAngle;
      const radius = Number.isFinite(ballRadius) ? ballRadius : trackRadius(ballRadiusT);
      const spec = ballScale === BALL_POCKET.worldScale
        ? BALL_POCKET
        : { ...BALL_TRACK, worldScale: ballScale };
      drawBallAt(u, Math.cos(local) * radius, Math.sin(local) * radius, spec);
    }

    ctx.restore();
    needsDraw = false;
  }

  function loop() {
    if (needsDraw || forceDraw) draw();
    raf = requestAnimationFrame(loop);
  }

  function setPose(state) {
    if (Number.isFinite(state.wheelAngle)) wheelAngle = state.wheelAngle;
    if (Number.isFinite(state.ballAngle)) ballAngle = state.ballAngle;
    if (Number.isFinite(state.ballLocalAngle)) ballLocalAngle = state.ballLocalAngle;
    if (Number.isFinite(state.ballRadiusT)) ballRadiusT = state.ballRadiusT;
    if (Number.isFinite(state.ballRadius)) ballRadius = state.ballRadius;
    else if (Number.isFinite(state.ballRadiusT)) ballRadius = trackRadius(state.ballRadiusT);
    if (Number.isFinite(state.ballScale)) ballScale = state.ballScale;
    if ("settled" in state) settled = Boolean(state.settled);
    else settled = ballRadiusT < 0.5;
    if ("result" in state && state.result != null) result = state.result;
    if ("highlight" in state) highlight = state.highlight;
    if (highlight != null && settled) result = highlight;
    needsDraw = true;
  }

  function setAnimating(active) {
    forceDraw = Boolean(active);
    needsDraw = true;
  }

  function setHighlight(n) {
    highlight = n;
    if (n != null) {
      result = n;
      settled = true;
      ballRadiusT = 0;
      ballRadius = 0;
    }
    needsDraw = true;
  }

  function pocketCenter(n) {
    return pocketLocalAngle(n);
  }

  function poseForResult(n) {
    result = n;
    settled = true;
    ballRadiusT = 0;
    ballRadius = 0;
    highlight = n;
    return {
      wheelAngle,
      ballAngle: wheelAngle + pocketLocalAngle(n),
      ballLocalAngle,
      ballRadiusT: 0,
      ballRadius: 0,
      settled: true,
      result: n,
    };
  }

  function destroy() {
    cancelAnimationFrame(raf);
    resizeObserver.disconnect();
    canvas.remove();
  }

  const resizeObserver = new ResizeObserver(() => {
    resize();
    draw();
  });
  resizeObserver.observe(container);
  resize();
  draw();
  raf = requestAnimationFrame(loop);

  return {
    canvas,
    setPose,
    setAnimating,
    setHighlight,
    getWheelAngle: () => wheelAngle,
    getBallAngle: () => ballAngle,
    getBallLocalAngle: () => ballLocalAngle,
    getPose: () => ({
      wheelAngle,
      ballAngle,
      ballLocalAngle,
      ballRadiusT,
      ballRadius,
      settled,
      result,
    }),
    destroy,
    pocketCenter,
    pocketAngle: pocketCenter,
    poseForResult,
    wheelOrder,
    resize,
    geometry: WHEEL_GEOMETRY,
  };
}
