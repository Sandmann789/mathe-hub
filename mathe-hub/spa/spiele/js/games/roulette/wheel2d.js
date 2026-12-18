/**
 * Canvas-2D-Rad mit Kugel. Zahlenreihenfolge kommt aus der Config.
 * Texturen optional; sonst programmatische Farben.
 */

const DEFAULT_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16,
  33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

const RED = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

function pocketColor(n) {
  if (n === 0) return "#0d7a45";
  return RED.has(n) ? "#b01828" : "#151515";
}

/**
 * @param {HTMLElement} container
 * @param {{ wheelOrder?: number[], coneTextureUrl?: string|null, woodTextureUrl?: string|null }} options
 */
export function createWheel2d(container, options = {}) {
  const wheelOrder = options.wheelOrder?.length ? [...options.wheelOrder] : [...DEFAULT_ORDER];
  const canvas = document.createElement("canvas");
  canvas.className = "rou-wheel-canvas";
  canvas.setAttribute("aria-hidden", "true");
  container.append(canvas);

  const ctx = canvas.getContext("2d");
  let width = 0;
  let height = 0;
  let dpr = 1;
  let wheelAngle = 0;
  let ballAngle = 0;
  let ballRadiusT = 0.92; // 1 = außen, 0 = Pocket
  let highlight = null;
  let coneImg = null;
  let woodPattern = null;
  let raf = 0;
  let needsDraw = true;

  if (options.coneTextureUrl) {
    const img = new Image();
    img.onload = () => {
      coneImg = img;
      needsDraw = true;
    };
    img.src = options.coneTextureUrl;
  }
  if (options.woodTextureUrl) {
    const img = new Image();
    img.onload = () => {
      try {
        woodPattern = ctx.createPattern(img, "repeat");
      } catch {
        woodPattern = null;
      }
      needsDraw = true;
    };
    img.src = options.woodTextureUrl;
  }

  function resize() {
    const size = Math.max(120, Math.floor(Math.min(container.clientWidth, container.clientHeight) || 280));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = size;
    height = size;
    canvas.width = Math.floor(size * dpr);
    canvas.height = Math.floor(size * dpr);
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    needsDraw = true;
  }

  function draw() {
    if (!ctx || width === 0) return;
    const cx = width / 2;
    const cy = height / 2;
    const r = width * 0.48;
    const pocketCount = wheelOrder.length;
    const slice = (Math.PI * 2) / pocketCount;

    ctx.clearRect(0, 0, width, height);

    // Außenring (Holztextur optional)
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = woodPattern || "#3a1c12";
    ctx.fill();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(wheelAngle);

    for (let i = 0; i < pocketCount; i += 1) {
      const n = wheelOrder[i];
      const a0 = i * slice - Math.PI / 2;
      const a1 = a0 + slice;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r * 0.92, a0, a1);
      ctx.closePath();
      ctx.fillStyle = pocketColor(n);
      ctx.fill();

      if (highlight === n) {
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = "#e6c97a";
        ctx.fill();
        ctx.restore();
      }

      ctx.strokeStyle = "rgba(196,163,90,0.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a0) * r * 0.92, Math.sin(a0) * r * 0.92);
      ctx.stroke();

      const mid = a0 + slice / 2;
      const tr = r * 0.72;
      ctx.save();
      ctx.translate(Math.cos(mid) * tr, Math.sin(mid) * tr);
      ctx.rotate(mid + Math.PI / 2);
      ctx.fillStyle = "#f3e6d0";
      ctx.font = `bold ${Math.max(9, width * 0.035)}px "Source Sans 3", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(n), 0, 0);
      ctx.restore();
    }

    // Innenkegel
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
    if (coneImg) {
      ctx.save();
      ctx.clip();
      ctx.drawImage(coneImg, -r * 0.28, -r * 0.28, r * 0.56, r * 0.56);
      ctx.restore();
    } else {
      const g = ctx.createRadialGradient(0, 0, r * 0.05, 0, 0, r * 0.28);
      g.addColorStop(0, "#e6c97a");
      g.addColorStop(1, "#8a6a2e");
      ctx.fillStyle = g;
      ctx.fill();
    }

    ctx.restore();

    // Frets-Ring
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(196,163,90,0.4)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Kugel
    const br = r * (0.38 + ballRadiusT * 0.5);
    const bx = cx + Math.cos(ballAngle - Math.PI / 2) * br;
    const by = cy + Math.sin(ballAngle - Math.PI / 2) * br;
    ctx.beginPath();
    ctx.arc(bx, by, Math.max(3, width * 0.018), 0, Math.PI * 2);
    ctx.fillStyle = "#f5f0e6";
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.25)";
    ctx.stroke();

    needsDraw = false;
  }

  function loop() {
    if (needsDraw) draw();
    raf = requestAnimationFrame(loop);
  }

  /**
   * Setzt Rad-/Kugelpose (Choreographie treibt die Werte).
   * @param {{ wheelAngle: number, ballAngle: number, ballRadiusT: number, highlight?: number|null }} state
   */
  function setPose(state) {
    wheelAngle = state.wheelAngle;
    ballAngle = state.ballAngle;
    ballRadiusT = state.ballRadiusT;
    if ("highlight" in state) highlight = state.highlight;
    needsDraw = true;
  }

  function setHighlight(n) {
    highlight = n;
    needsDraw = true;
  }

  function destroy() {
    cancelAnimationFrame(raf);
    canvas.remove();
    resizeObserver.disconnect();
  }

  const resizeObserver = new ResizeObserver(() => {
    resize();
    draw();
  });
  resizeObserver.observe(container);
  resize();
  draw();
  raf = requestAnimationFrame(loop);

  /** Index eines Ergebnisses auf dem Rad. */
  function indexOfResult(result) {
    return wheelOrder.indexOf(result);
  }

  /**
   * Winkel der Pocket-Mitte (0 = oben, im Canvas-System vor wheelAngle).
   */
  function pocketAngle(result) {
    const index = indexOfResult(result);
    const slice = (Math.PI * 2) / wheelOrder.length;
    return index * slice;
  }

  return {
    canvas,
    setPose,
    setHighlight,
    destroy,
    pocketAngle,
    wheelOrder,
    resize,
  };
}
