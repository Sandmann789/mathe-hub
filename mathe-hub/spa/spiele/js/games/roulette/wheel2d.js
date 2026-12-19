/**
 * Realistisches Canvas-2D-Roulette-Rad (europäisch).
 * Geschichtete Materialien: Holzschale, Messing, Balltrack, Taschen, Nabe, Kugel.
 * Rotor und Kugel drehen unabhängig; Ergebnis kommt von außen.
 */

export const DEFAULT_WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16,
  33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

const RED = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

/** Gemeinsames Radius-Modell (Anteil am äußeren Holzradius). */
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

function pocketFill(n) {
  if (n === 0) return { base: "#0a6b3c", deep: "#064a28", gloss: "#1a9a58" };
  if (RED.has(n)) return { base: "#9e1524", deep: "#6e0e18", gloss: "#c92236" };
  return { base: "#121212", deep: "#050505", gloss: "#2a2a2a" };
}

/**
 * ballRadiusT: 1 = äußerer Track, 0 = Settled in Pocket-Mitte.
 * @param {number} t
 * @param {typeof WHEEL_GEOMETRY} geo
 */
export function ballOrbitRadius(t, geo = WHEEL_GEOMETRY) {
  const u = Math.max(0, Math.min(1, t));
  return geo.settle + u * (geo.trackCenter - geo.settle);
}

/**
 * Weltwinkel θ=0 oben (12 Uhr).
 * @returns {{ x: number, y: number }}
 */
export function polarTop(cx, cy, radius, theta) {
  return {
    x: cx + Math.sin(theta) * radius,
    y: cy - Math.cos(theta) * radius,
  };
}

/**
 * @param {HTMLElement} container
 * @param {{ wheelOrder?: number[], coneTextureUrl?: string|null, woodTextureUrl?: string|null }} options
 */
export function createWheel2d(container, options = {}) {
  const wheelOrder = options.wheelOrder?.length ? [...options.wheelOrder] : [...DEFAULT_WHEEL_ORDER];
  const geo = WHEEL_GEOMETRY;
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
  let ballRadiusT = 0.97;
  let highlight = null;
  const slice = (Math.PI * 2) / wheelOrder.length;
  let woodImg = null;
  let woodPattern = null;
  let raf = 0;
  let needsDraw = true;
  let forceDraw = false;

  function loadImg(url, assign) {
    if (!url) return;
    const img = new Image();
    img.onload = () => {
      assign(img);
      needsDraw = true;
    };
    img.src = url;
  }
  // coneTextureUrl bewusst nicht geladen (asymmetrische Weiß-/Grau-Artefakte)
  loadImg(options.woodTextureUrl, (img) => {
    woodImg = img;
    woodPattern = null;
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
    woodPattern = null;
    needsDraw = true;
  }

  function ensureWoodPattern() {
    if (woodPattern || !woodImg || !ctx) return;
    woodPattern = ctx.createPattern(woodImg, "repeat");
  }

  function fillWoodDisk(cx, cy, r) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ensureWoodPattern();
    if (woodPattern) {
      ctx.fillStyle = woodPattern;
      ctx.fill();
      const shade = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.25, r * 0.1, cx, cy, r);
      shade.addColorStop(0, "rgba(80,50,28,0.15)");
      shade.addColorStop(0.55, "rgba(20,10,6,0.25)");
      shade.addColorStop(1, "rgba(8,4,2,0.55)");
      ctx.fillStyle = shade;
      ctx.fill();
    } else {
      const g = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.08, cx, cy, r);
      g.addColorStop(0, "#5a3824");
      g.addColorStop(0.45, "#3a2214");
      g.addColorStop(1, "#1a0e08");
      ctx.fillStyle = g;
      ctx.fill();
    }
  }

  function strokeBrassRing(cx, cy, r, lineW, bright = false) {
    const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    if (bright) {
      g.addColorStop(0, "#f0d878");
      g.addColorStop(0.35, "#c9a45c");
      g.addColorStop(0.65, "#8a6a35");
      g.addColorStop(1, "#e8c878");
    } else {
      g.addColorStop(0, "#d4b56a");
      g.addColorStop(0.4, "#a88440");
      g.addColorStop(0.7, "#6e5228");
      g.addColorStop(1, "#c9a45c");
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = g;
    ctx.lineWidth = lineW;
    ctx.stroke();
  }

  function drawBowl(cx, cy, R) {
    // Äußere Holzschale
    fillWoodDisk(cx, cy, R * geo.woodOuter);

    // Abgeschrägter Holzrinnen-Rand
    ctx.beginPath();
    ctx.arc(cx, cy, R * geo.brassRim, 0, Math.PI * 2);
    const wall = ctx.createRadialGradient(cx, cy, R * 0.7, cx, cy, R * geo.brassRim);
    wall.addColorStop(0, "rgba(0,0,0,0)");
    wall.addColorStop(0.7, "rgba(30,16,8,0.35)");
    wall.addColorStop(1, "rgba(10,5,2,0.65)");
    ctx.fillStyle = wall;
    ctx.fill();

    strokeBrassRing(cx, cy, R * geo.brassRim, Math.max(5, width * 0.016), true);
    strokeBrassRing(cx, cy, R * geo.bowlLip, Math.max(2.5, width * 0.007));

    // Tiefe der Schale (dunkler Innenraum unter dem Track)
    ctx.beginPath();
    ctx.arc(cx, cy, R * geo.trackOuter, 0, Math.PI * 2);
    const bowl = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * geo.trackOuter);
    bowl.addColorStop(0, "#1a100c");
    bowl.addColorStop(0.6, "#0e0a08");
    bowl.addColorStop(1, "#060403");
    ctx.fillStyle = bowl;
    ctx.fill();
  }

  function drawBallTrack(cx, cy, R) {
    const outer = R * geo.trackOuter;
    const inner = R * geo.trackInner;
    const mid = R * geo.trackCenter;

    // Vertiefte Laufrille
    ctx.beginPath();
    ctx.arc(cx, cy, outer, 0, Math.PI * 2);
    ctx.arc(cx, cy, inner, 0, Math.PI * 2, true);
    const track = ctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
    track.addColorStop(0, "#1a100a");
    track.addColorStop(0.35, "#3a2818");
    track.addColorStop(0.5, "#5a4030");
    track.addColorStop(0.65, "#3a2818");
    track.addColorStop(1, "#120c08");
    ctx.fillStyle = track;
    ctx.fill();

    // Rillen-Boden (dunkler)
    ctx.beginPath();
    ctx.arc(cx, cy, mid + (outer - inner) * 0.15, 0, Math.PI * 2);
    ctx.arc(cx, cy, mid - (outer - inner) * 0.15, 0, Math.PI * 2, true);
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fill();

    strokeBrassRing(cx, cy, outer, Math.max(1.8, width * 0.0045));
    strokeBrassRing(cx, cy, inner, Math.max(1.8, width * 0.0045));

    ctx.beginPath();
    ctx.arc(cx, cy, inner, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(0,0,0,0.55)";
    ctx.lineWidth = Math.max(2, width * 0.005);
    ctx.stroke();

    // Specular auf der Laufrille
    ctx.beginPath();
    ctx.arc(cx, cy, mid, -Math.PI * 0.9, -Math.PI * 0.2);
    ctx.strokeStyle = "rgba(255,240,210,0.12)";
    ctx.lineWidth = Math.max(2.5, width * 0.008);
    ctx.stroke();
  }

  function drawPockets(R) {
    const count = wheelOrder.length;
    const outer = R * geo.pocketOuter;
    const inner = R * geo.pocketInner;

    for (let i = 0; i < count; i += 1) {
      const n = wheelOrder[i];
      // Lokal: θ=0 oben → Canvas-Bogen ab −π/2
      const a0 = i * slice - Math.PI / 2;
      const a1 = a0 + slice;
      const colors = pocketFill(n);
      const mid = a0 + slice / 2;

      // Vertiefte Tasche
      ctx.beginPath();
      ctx.arc(0, 0, outer, a0, a1);
      ctx.arc(0, 0, inner, a1, a0, true);
      ctx.closePath();
      const pg = ctx.createRadialGradient(
        Math.cos(mid) * inner * 0.3,
        Math.sin(mid) * inner * 0.3,
        inner * 0.1,
        0,
        0,
        outer,
      );
      pg.addColorStop(0, colors.gloss);
      pg.addColorStop(0.45, colors.base);
      pg.addColorStop(1, colors.deep);
      ctx.fillStyle = pg;
      ctx.fill();

      // Innenrand-Schatten (Recess)
      ctx.save();
      ctx.clip();
      ctx.beginPath();
      ctx.arc(0, 0, outer, a0, a1);
      ctx.arc(0, 0, outer * 0.92, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fill();
      ctx.restore();

      if (highlight === n) {
        ctx.beginPath();
        ctx.arc(0, 0, outer, a0, a1);
        ctx.arc(0, 0, inner, a1, a0, true);
        ctx.closePath();
        ctx.fillStyle = "rgba(232,200,120,0.32)";
        ctx.fill();
        ctx.strokeStyle = "rgba(240,216,120,0.85)";
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Metall-Trennsteg mit Volumen
      const sepW = Math.max(1.6, width * 0.0032);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a0) * inner, Math.sin(a0) * inner);
      ctx.lineTo(Math.cos(a0) * outer, Math.sin(a0) * outer);
      ctx.strokeStyle = "#8a6a35";
      ctx.lineWidth = sepW + 1.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(Math.cos(a0) * inner, Math.sin(a0) * inner);
      ctx.lineTo(Math.cos(a0) * outer, Math.sin(a0) * outer);
      ctx.strokeStyle = "#e8c878";
      ctx.lineWidth = sepW;
      ctx.stroke();

      // Fret / Diamond am äußeren Ende
      const fretR = outer * 0.99;
      const fx = Math.cos(a0) * fretR;
      const fy = Math.sin(a0) * fretR;
      const fr = Math.max(1.6, width * 0.0045);
      ctx.beginPath();
      ctx.moveTo(fx, fy - fr);
      ctx.lineTo(fx + fr * 0.7, fy);
      ctx.lineTo(fx, fy + fr);
      ctx.lineTo(fx - fr * 0.7, fy);
      ctx.closePath();
      ctx.fillStyle = "#d4b56a";
      ctx.fill();
      ctx.strokeStyle = "rgba(40,24,8,0.5)";
      ctx.lineWidth = 0.6;
      ctx.stroke();

      // Zahl
      const tr = (outer + inner) * 0.56;
      ctx.save();
      ctx.translate(Math.cos(mid) * tr, Math.sin(mid) * tr);
      ctx.rotate(mid + Math.PI / 2);
      ctx.fillStyle = "#f7f1e6";
      ctx.font = `700 ${Math.max(11, width * 0.032)}px "Source Sans 3", "Segoe UI", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,0.65)";
      ctx.shadowBlur = 2.5;
      ctx.fillText(String(n), 0, 0);
      ctx.restore();
    }

    // Messingringe um Pocket-Ring
    ctx.beginPath();
    ctx.arc(0, 0, outer, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(201,164,92,0.65)";
    ctx.lineWidth = Math.max(2.2, width * 0.0055);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, inner, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(168,130,60,0.55)";
    ctx.lineWidth = Math.max(2, width * 0.0045);
    ctx.stroke();
  }

  /**
   * Symmetrische Gold-Spindel – ausschließlich konzentrische Kreise um (0,0).
   * Keine Texturen, keine Speichen, keine versetzten Highlights.
   */
  function drawHub(R) {
    const hubR = R * geo.hubOuter;

    function disc(radius, stops) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      for (const [t, c] of stops) g.addColorStop(t, c);
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
    }

    function ring(radius, lineW, color) {
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = lineW;
      ctx.stroke();
    }

    // Schatten unter der Nabe
    ctx.beginPath();
    ctx.arc(0, 0, hubR * 1.03, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fill();

    // Äußerer Bronze-/Goldteller
    disc(hubR, [
      [0, "#c9a45c"],
      [0.45, "#8a6a35"],
      [0.78, "#4a3418"],
      [1, "#1e1408"],
    ]);
    ring(hubR * 0.985, Math.max(2, width * 0.005), "rgba(232,200,120,0.55)");

    // Konzentrische Metallscheiben (alle zentriert)
    disc(hubR * 0.78, [
      [0, "#e0c070"],
      [0.5, "#a88440"],
      [1, "#5c4318"],
    ]);
    ring(hubR * 0.78, Math.max(1.5, width * 0.0035), "rgba(40,24,8,0.45)");

    disc(hubR * 0.58, [
      [0, "#d4b56a"],
      [0.55, "#8a6a35"],
      [1, "#3a2810"],
    ]);
    ring(hubR * 0.58, Math.max(1.2, width * 0.003), "rgba(232,200,120,0.35)");

    disc(hubR * 0.38, [
      [0, "#b89248"],
      [0.6, "#6e5228"],
      [1, "#2a1c0a"],
    ]);
    ring(hubR * 0.38, Math.max(1.2, width * 0.003), "rgba(201,164,92,0.4)");

    // Feine Gravur-Ringe
    for (const f of [0.92, 0.7, 0.5, 0.32]) {
      ring(hubR * f, 1, "rgba(30,20,8,0.35)");
    }

    // Polierte Kappe
    disc(hubR * 0.2, [
      [0, "#f0d878"],
      [0.4, "#c9a45c"],
      [1, "#6e5228"],
    ]);
    ring(hubR * 0.2, Math.max(1.2, width * 0.0025), "rgba(40,24,8,0.5)");

    // Achszapfen
    disc(hubR * 0.07, [
      [0, "#e8c878"],
      [1, "#3a2810"],
    ]);
  }

  function drawPointer(cx, cy, R) {
    const tipY = cy - R * 0.992;
    const w = width * 0.02;
    ctx.beginPath();
    ctx.moveTo(cx, tipY + width * 0.032);
    ctx.lineTo(cx - w, tipY - width * 0.008);
    ctx.lineTo(cx + w, tipY - width * 0.008);
    ctx.closePath();
    const g = ctx.createLinearGradient(cx, tipY - 8, cx, tipY + 24);
    g.addColorStop(0, "#f0d878");
    g.addColorStop(0.5, "#c9a45c");
    g.addColorStop(1, "#6e5228");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.4)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawBall(cx, cy, R) {
    const orbit = ballOrbitRadius(ballRadiusT, geo) * R;
    const { x: bx, y: by } = polarTop(cx, cy, orbit, ballAngle);
    // Etwas kleiner auf dem Track, etwas größer im Pocket (Perspektive)
    const sizeScale = 0.92 + (1 - Math.max(0, Math.min(1, ballRadiusT))) * 0.12;
    const ballSize = Math.max(6.5, width * 0.025) * sizeScale;

    // Kontakt-Schatten (radial nach außen versetzt)
    const shadowOut = 0.12;
    const sx = bx + Math.sin(ballAngle) * ballSize * shadowOut;
    const sy = by - Math.cos(ballAngle) * ballSize * shadowOut + ballSize * 0.35;
    ctx.beginPath();
    ctx.ellipse(sx, sy, ballSize * 0.9, ballSize * 0.38, ballAngle, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.fill();

    const shade = ctx.createRadialGradient(
      bx - ballSize * 0.38,
      by - ballSize * 0.42,
      ballSize * 0.06,
      bx,
      by,
      ballSize,
    );
    shade.addColorStop(0, "#ffffff");
    shade.addColorStop(0.22, "#faf4ec");
    shade.addColorStop(0.55, "#e8dcc8");
    shade.addColorStop(0.85, "#c4b49e");
    shade.addColorStop(1, "#8a7a68");
    ctx.beginPath();
    ctx.arc(bx, by, ballSize, 0, Math.PI * 2);
    ctx.fillStyle = shade;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(bx - ballSize * 0.3, by - ballSize * 0.34, ballSize * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(bx, by, ballSize, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(50,40,30,0.32)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function draw() {
    if (!ctx || width === 0) return;
    const cx = width / 2;
    const cy = width / 2;
    const R = width * 0.475;

    ctx.clearRect(0, 0, width, width);

    // Weicher Bodenschatten
    ctx.beginPath();
    ctx.ellipse(cx, cy + R * 0.08, R * 0.92, R * 0.18, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fill();

    drawBowl(cx, cy, R);
    drawBallTrack(cx, cy, R);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(wheelAngle);
    drawPockets(R);
    drawHub(R);
    ctx.restore();

    drawPointer(cx, cy, R);
    drawBall(cx, cy, R);

    needsDraw = false;
  }

  function loop() {
    if (needsDraw || forceDraw) draw();
    raf = requestAnimationFrame(loop);
  }

  /**
   * @param {{ wheelAngle: number, ballAngle: number, ballRadiusT: number, highlight?: number|null }} state
   */
  function setPose(state) {
    if (Number.isFinite(state.wheelAngle)) wheelAngle = state.wheelAngle;
    if (Number.isFinite(state.ballAngle)) ballAngle = state.ballAngle;
    if (Number.isFinite(state.ballRadiusT)) ballRadiusT = state.ballRadiusT;
    if ("highlight" in state) highlight = state.highlight;
    needsDraw = true;
  }

  function setAnimating(active) {
    forceDraw = Boolean(active);
    needsDraw = true;
  }

  function setHighlight(n) {
    highlight = n;
    needsDraw = true;
  }

  function getWheelAngle() {
    return wheelAngle;
  }

  function getBallAngle() {
    return ballAngle;
  }

  function getPose() {
    return { wheelAngle, ballAngle, ballRadiusT };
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

  /** Pocket-Mittelpunkt in Rotor-Koordinaten (θ=0 = oben). */
  function pocketCenter(result) {
    const index = wheelOrder.indexOf(result);
    if (index < 0) return slice / 2;
    return index * slice + slice / 2;
  }

  /** @deprecated Alias – immer Zentrum, nie Pocket-Kante */
  function pocketAngle(result) {
    return pocketCenter(result);
  }

  /** Ruhende Pose mit Gewinnzahl unter dem Marker. */
  function poseForResult(result) {
    const pc = pocketCenter(result);
    return {
      wheelAngle: -pc,
      ballAngle: 0,
      ballRadiusT: 0.02,
    };
  }

  return {
    canvas,
    setPose,
    setAnimating,
    setHighlight,
    getWheelAngle,
    getBallAngle,
    getPose,
    destroy,
    pocketCenter,
    pocketAngle,
    poseForResult,
    wheelOrder,
    resize,
    geometry: geo,
  };
}
