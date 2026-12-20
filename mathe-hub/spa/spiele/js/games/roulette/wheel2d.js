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

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const light = (max + min) / 2;
  if (max === min) return [0, 0, light];
  const delta = max - min;
  const sat = light > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let hue = 0;
  if (max === r) hue = ((g - b) / delta + (g < b ? 6 : 0)) / 6;
  else if (max === g) hue = ((b - r) / delta + 2) / 6;
  else hue = ((r - g) / delta + 4) / 6;
  return [hue * 360, sat, light];
}

function hueToRgb(p, q, t) {
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  if (s <= 0) {
    const v = Math.max(0, Math.min(255, Math.round(l * 255)));
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.max(0, Math.min(255, Math.round(hueToRgb(p, q, h + 1 / 3) * 255))),
    Math.max(0, Math.min(255, Math.round(hueToRgb(p, q, h) * 255))),
    Math.max(0, Math.min(255, Math.round(hueToRgb(p, q, h - 1 / 3) * 255))),
  ];
}

/** Nur die Farben Richtung Cartoon, Form und Schattierung bleiben. */
function cartoonPixel(r, g, b, a) {
  if (a === 0) return [r, g, b, a];
  let [h, s, l] = rgbToHsl(r, g, b);
  if (l < 0.08) return [r, g, b, a];
  if (s < 0.14) {
    if (l > 0.62) {
      l = Math.min(0.96, l * 1.03 + 0.02);
      return [...hslToRgb(0, 0, l), a];
    }
    return [r, g, b, a];
  }
  if (h < 16 || h >= 345) {
    h = 354;
    s = Math.min(1, Math.max(s, 0.72) * 1.05);
    l = Math.min(0.58, l * 1.04 + 0.03);
  } else if (h >= 68 && h <= 165) {
    h = 132;
    s = Math.min(1, Math.max(s, 0.55) * 1.08);
    l = Math.min(0.52, l * 1.1 + 0.04);
  } else if (h >= 36 && h <= 62 && l >= 0.46) {
    h = 43;
    s = Math.min(1, Math.max(s, 0.62) * 1.06);
    l = Math.min(0.74, l * 1.06 + 0.03);
  } else if (h >= 10 && h <= 40) {
    h = 26;
    s = Math.min(1, Math.max(s, 0.55) * 1.08);
    l = Math.min(0.58, l * 1.04 + 0.015);
  } else {
    s = Math.min(1, s * 1.12);
  }
  return [...hslToRgb(h, s, l), a];
}

function cartoonize(img) {
  if (!img) return null;
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  if (!canvas.width || !canvas.height) return img;
  const c = canvas.getContext("2d");
  c.drawImage(img, 0, 0);
  const image = c.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const next = cartoonPixel(data[i], data[i + 1], data[i + 2], data[i + 3]);
    data[i] = next[0];
    data[i + 1] = next[1];
    data[i + 2] = next[2];
    data[i + 3] = next[3];
  }
  c.putImageData(image, 0, 0);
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
  let ballScale = BALL_TRACK.worldScale * 1.3;
  let ballHeight = 0;
  let ballOmega = 0;
  let settled = false;
  let ballVisible = false;
  let result = null;
  let highlight = null;
  let highlightUntil = 0;
  let prevBall = null;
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
    sprites.ball = cartoonize(ball) || ball;
    sprites.bowlTinted = bowl;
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

  function ballPixelSize(unitsPx, scale) {
    const drawn = specDiameter(scale) * unitsPx;
    // Auf schmalen Rädern bleibt die Kugel groß genug zum Erkennen.
    return Math.max(drawn, width < 420 ? 16 : 12);
  }

  function specDiameter(scale) {
    return (BALL_TRACK.spriteW / UNITY_PPU) * scale;
  }

  function drawBallAt(unitsPx, localX, localY, spec) {
    const img = sprites.ball;
    if (!img) return;
    const x = localX * unitsPx;
    const groundY = -localY * unitsPx;
    const lift = ballHeight * unitsPx * 0.9;
    const y = groundY - lift;
    const diameter = ballPixelSize(unitsPx, spec.worldScale);
    const scale = diameter / Math.max(1, specDiameter(BALL_TRACK.worldScale) * unitsPx) * BALL_TRACK.worldScale;

    // Weicher Schatten, Versatz und Größe folgen der Höhe.
    ctx.save();
    ctx.translate(x + lift * 0.35, groundY + lift * 0.55);
    ctx.scale(1, 0.62);
    ctx.fillStyle = `rgba(20, 10, 6, ${0.34 - Math.min(0.18, ballHeight * 1.4)})`;
    ctx.beginPath();
    ctx.arc(0, 0, diameter * (0.42 + ballHeight * 1.1), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Bewegungsunschärfe als Strich von der letzten zur aktuellen Lage.
    if (prevBall && !settled) {
      const speed = Math.hypot(x - prevBall.x, y - prevBall.y);
      const blur = Math.min(1, Math.abs(ballOmega) / 14) * Math.min(1, speed / 8);
      if (blur > 0.04) {
        ctx.save();
        ctx.strokeStyle = `rgba(236, 232, 220, ${0.18 + blur * 0.28})`;
        ctx.lineWidth = diameter * 0.55;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(prevBall.x, prevBall.y);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.restore();
      }
    }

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
      scale * (1 + ballHeight * 0.8),
    );
    // Glanzpunkt und leichter Verlauf auf der Kugel.
    const glow = ctx.createRadialGradient(-diameter * 0.16, -diameter * 0.18, 1, 0, 0, diameter * 0.48);
    glow.addColorStop(0, "rgba(255,255,255,0.72)");
    glow.addColorStop(0.35, "rgba(255,255,255,0.12)");
    glow.addColorStop(1, "rgba(80,70,60,0.16)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, diameter * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    prevBall = { x, y };
  }

  function drawPocketGlow(unitsPx) {
    if (highlight == null || performance.now() > highlightUntil) return;
    const handler = POCKET_HANDLERS[highlight];
    if (!handler) return;
    const fade = Math.max(0, (highlightUntil - performance.now()) / 1500);
    const pulse = 0.45 + 0.55 * fade;
    ctx.save();
    ctx.translate(handler.x * unitsPx, -handler.y * unitsPx);
    ctx.fillStyle = `rgba(255, 214, 120, ${0.28 * pulse})`;
    ctx.beginPath();
    ctx.arc(0, 0, 0.07 * unitsPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const angle = Math.atan2(handler.y, handler.x);
    const nx = Math.cos(angle) * 0.74 * unitsPx;
    const ny = -Math.sin(angle) * 0.74 * unitsPx;
    ctx.save();
    ctx.fillStyle = `rgba(255, 232, 170, ${0.22 * pulse})`;
    ctx.beginPath();
    ctx.arc(nx, ny, 0.08 * unitsPx, 0, Math.PI * 2);
    ctx.fill();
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
    drawPocketGlow(u);

    if (ballVisible && settled && result != null && POCKET_HANDLERS[result]) {
      const h = POCKET_HANDLERS[result];
      drawBallAt(u, h.x, h.y, { ...BALL_POCKET, worldScale: BALL_POCKET.worldScale * 1.3 });
    } else if (ballVisible) {
      // ballAngle ist Weltwinkel; die Zeichnung sitzt schon im gedrehten Rad.
      const local = ballAngle - wheelAngle;
      const radius = Number.isFinite(ballRadius) ? ballRadius : trackRadius(ballRadiusT);
      drawBallAt(u, Math.cos(local) * radius, Math.sin(local) * radius, {
        ...BALL_TRACK,
        worldScale: ballScale,
      });
    }

    ctx.restore();
    needsDraw = false;
  }

  function loop() {
    if (needsDraw || forceDraw || performance.now() < highlightUntil) draw();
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
    if (Number.isFinite(state.ballHeight)) ballHeight = state.ballHeight;
    else if (state.settled) ballHeight = 0;
    if (Number.isFinite(state.ballOmega)) ballOmega = state.ballOmega;
    if ("ballVisible" in state) ballVisible = Boolean(state.ballVisible);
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
    highlightUntil = n == null ? 0 : performance.now() + 1500;
    if (n != null) {
      result = n;
      settled = true;
      ballVisible = true;
      ballRadiusT = 0;
      ballRadius = 0;
      ballHeight = 0;
    }
    needsDraw = true;
  }

  function pocketCenter(n) {
    return pocketLocalAngle(n);
  }

  function poseForResult(n) {
    result = n;
    settled = true;
    ballVisible = true;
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
      ballVisible: true,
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

  const api = {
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
      ballHeight,
      settled,
      ballVisible,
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
  if (location.hostname === "localhost" || location.hostname === "127.0.0.1") {
    window.__rouWheel = api;
  }
  return api;
}
