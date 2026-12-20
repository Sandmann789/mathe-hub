/**
 * Plinko – Cartoon-Casino.
 * Pfad und Auszahlung kommen vom Server. Die Kugel folgt nur dem Bit-Pfad.
 */

import { asset } from "../../core/assets.js";
import { createNode } from "../../core/dom.js";
import { navigateTo } from "../../core/router.js";
import { formatAmount } from "../../core/format.js";
import { getPlayer, subscribe, applySession } from "../../state/player-store.js";
import { setCasinoColors } from "../../backgrounds/casino-background.js";
import { CASINO_GAMES } from "../../config/casino-games.js";
import {
  BALL_R,
  DROP_TIME,
  PEG_R,
  SEG_TIME,
  ballPos,
  boardUnitsH,
  bucketColor,
  bucketY,
  buildBall,
  fmtMult,
  START_Y,
  pegY,
  plinkoMultipliers,
  plinkoRisk,
  plinkoRows,
} from "./math.js";
import {
  createIdempotencyKey,
  dealPlinko,
  fetchOpenPlinkoWagers,
  fetchPlinkoConfig,
  settlePlinko,
} from "./api.js";

const GAME_ID = "plinko";
const plinkoAsset = (file) => asset(`assets/games/plinko/${file}`);

function loadArt(file) {
  const image = new Image();
  image.decoding = "async";
  image.src = `${plinkoAsset(file)}?v=drop3`;
  return image;
}

const ART = {
  peg: loadArt("peg.png"),
  pegHit: loadArt("peg-hit.png"),
  shelf: loadArt("shelf.png"),
  pink: loadArt("bucket-pink.png"),
  orange: loadArt("bucket-orange.png"),
  yellow: loadArt("bucket-yellow.png"),
  green: loadArt("bucket-green.png"),
  cyan: loadArt("bucket-cyan.png"),
};

function artReady(image) {
  return Boolean(image?.complete && image.naturalWidth);
}

function bucketArt(k, rows) {
  const d = Math.abs(k - rows / 2) / Math.max(1, rows / 2);
  if (d > 0.82) return ART.pink;
  if (d > 0.62) return ART.orange;
  if (d > 0.4) return ART.yellow;
  if (d > 0.18) return ART.green;
  return ART.cyan;
}

const SETTINGS_KEY = "mathehub:plinko:settings";
const PRESETS = [10, 25, 50, 100, 250, 500];
const AUTO_COUNTS = [10, 25, 50];
const RISKS = [
  { id: "low", label: "Niedrig" },
  { id: "med", label: "Mittel" },
  { id: "high", label: "Hoch" },
];

function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
    if (raw && typeof raw === "object") {
      return {
        bet: Math.max(1, Math.floor(Number(raw.bet) || 10)),
        risk: plinkoRisk(String(raw.risk || "med")),
        rows: Math.min(16, Math.max(8, Math.floor(Number(raw.rows) || 12))),
      };
    }
  } catch {
    /* Default unten */
  }
  return { bet: 10, risk: "med", rows: 12 };
}

function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function coinDelta(payout, bet) {
  const delta = Math.round(payout - bet);
  return `${delta >= 0 ? "+" : "−"}${formatAmount(Math.abs(delta))}`;
}

export function createPlinkoView() {
  const game = CASINO_GAMES.find((entry) => entry.id === GAME_ID);
  setCasinoColors(game?.colors ?? { top: "#6d2ad4", bottom: "#2c0f6e" });

  const view = createNode("section", "plinko-view");

  const backButton = createNode("button", "plinko-back layered layered-button", "‹ Zurück");
  backButton.type = "button";
  backButton.addEventListener("click", () => navigateTo("casino"));

  const title = createNode("h1", "plinko-title text-outline", game?.name ?? "Plinko");

  const balanceWrap = createNode("div", "plinko-balance");
  balanceWrap.append(createNode("span", "plinko-balance-label", "Guthaben"));
  const balanceValue = createNode(
    "span",
    "plinko-balance-value",
    formatAmount(getPlayer().currencies.coins ?? 0),
  );
  balanceWrap.append(balanceValue);

  const header = createNode("header", "plinko-header");
  header.append(backButton, title, balanceWrap);

  const leftPanel = createNode("aside", "plinko-panel plinko-panel-left");
  const betLabel = createNode("div", "plinko-label", "Einsatz");
  const betWarn = createNode("span", "plinko-warn", "");
  const betHead = createNode("div", "plinko-label-row");
  betHead.append(betLabel, betWarn);

  const betInput = createNode("input", "plinko-bet-input");
  betInput.type = "number";
  betInput.inputMode = "numeric";
  betInput.min = "1";
  betInput.max = "500";

  const halfBtn = miniBtn("½");
  const doubleBtn = miniBtn("×2");
  const maxBtn = miniBtn("MAX");
  const betRow = createNode("div", "plinko-bet-row");
  betRow.append(betInput, halfBtn, doubleBtn, maxBtn);

  const presetRow = createNode("div", "plinko-presets");
  const presetButtons = PRESETS.map((value) => {
    const button = miniBtn(String(value));
    button.dataset.preset = String(value);
    presetRow.append(button);
    return button;
  });

  const riskLabel = createNode("div", "plinko-label", "Risiko");
  const riskRow = createNode("div", "plinko-risks");
  const riskButtons = RISKS.map((risk) => {
    const button = createNode("button", `plinko-risk is-${risk.id}`, risk.label);
    button.type = "button";
    button.dataset.risk = risk.id;
    button.setAttribute("aria-label", `Risiko ${risk.label}`);
    riskRow.append(button);
    return button;
  });

  const lastFormula = createNode("p", "plinko-formula", "");

  leftPanel.append(betHead, betRow, presetRow, riskLabel, riskRow, lastFormula);

  const rightPanel = createNode("aside", "plinko-panel plinko-panel-right");
  const rowsHead = createNode("div", "plinko-label-row");
  const rowsValue = createNode("strong", "plinko-rows-value", "12");
  rowsHead.append(createNode("div", "plinko-label", "Reihen"), rowsValue);

  const shifter = createNode("div", "plinko-shifter");
  shifter.tabIndex = 0;
  shifter.setAttribute("role", "slider");
  shifter.setAttribute("aria-label", "Anzahl Reihen");
  shifter.setAttribute("aria-valuemin", "8");
  shifter.setAttribute("aria-valuemax", "16");
  shifter.setAttribute("aria-orientation", "vertical");
  const shifterTicks = createNode("div", "plinko-shifter-ticks");
  const shifterMarks = [];
  for (let rows = 8; rows <= 16; rows += 1) {
    const mark = createNode("span", "plinko-shifter-mark", String(rows));
    mark.dataset.rows = String(rows);
    shifterTicks.append(mark);
    shifterMarks.push(mark);
  }
  const shifterGate = createNode("div", "plinko-shifter-gate");
  const shifterSlot = createNode("div", "plinko-shifter-slot");
  const shifterKnob = createNode("div", "plinko-shifter-knob");
  shifterKnob.setAttribute("aria-hidden", "true");
  shifterSlot.append(shifterKnob);
  shifterGate.append(shifterSlot);
  shifter.append(shifterTicks, shifterGate);

  const lockHint = createNode("p", "plinko-lock-hint", "Reihen und Risiko sind gesperrt, solange Kugeln fallen.");
  lockHint.hidden = true;

  const dropBtn = createNode("button", "plinko-drop");
  dropBtn.type = "button";
  dropBtn.setAttribute("aria-label", "Play");
  const dropLabel = createNode("span", "plinko-drop-label", "Zu wenig");
  dropLabel.hidden = true;
  dropBtn.append(dropLabel);

  const autoLabel = createNode("div", "plinko-label", "Auto");
  const autoRow = createNode("div", "plinko-auto");
  const autoButtons = AUTO_COUNTS.map((count) => {
    const button = miniBtn(`${count}×`);
    button.dataset.auto = String(count);
    autoRow.append(button);
    return button;
  });
  const stopBtn = createNode("button", "plinko-stop layered layered-button", "Stopp");
  stopBtn.type = "button";
  stopBtn.hidden = true;

  rightPanel.append(rowsHead, shifter, lockHint, dropBtn, autoLabel, autoRow, stopBtn);

  const boardFrame = createNode("div", "plinko-board");
  const wrap = createNode("div", "plinko-canvas-wrap");
  const canvas = createNode("canvas", "plinko-canvas");
  wrap.append(canvas);
  boardFrame.append(wrap);

  const toast = createNode("div", "plinko-toast");
  toast.hidden = true;
  toast.setAttribute("role", "status");

  const status = createNode("div", "plinko-status", "");
  status.setAttribute("role", "status");

  const body = createNode("div", "plinko-body");
  body.append(leftPanel, boardFrame, rightPanel);

  view.append(header, status, body, toast);

  let settings = loadSettings();
  let coins = getPlayer().currencies.coins ?? 0;
  let inFlight = 0;
  let pending = 0;
  let autoLeft = 0;
  let autoTimer = 0;
  let width = 560;
  let alive = true;
  let shifterDragging = false;
  let nextId = 1;
  let raf = 0;
  let lastFrame = performance.now();
  let settleQueue = [];
  let settleTimer = 0;
  let apiChain = Promise.resolve();

  const balls = [];
  const pegFlash = new Map();
  const bucketFlash = new Map();
  const pendingWagers = new Set();

  const unsub = subscribe((player) => {
    if (pending > 0 || balls.length > 0) return;
    coins = player.currencies.coins ?? 0;
    balanceValue.textContent = formatAmount(coins);
    refreshControls();
  });

  function enqueue(task) {
    const run = apiChain.then(task, task);
    apiChain = run.catch(() => {});
    return run;
  }

  function locked() {
    return inFlight > 0 || autoLeft > 0 || pending > 0;
  }

  function persist() {
    saveSettings(settings);
  }

  function setBet(next) {
    settings.bet = Math.max(1, Math.min(500, Math.floor(next) || 1));
    persist();
    refreshControls();
  }

  function refreshControls() {
    const rows = plinkoRows(settings.rows);
    const risk = plinkoRisk(settings.risk);
    settings.rows = rows;
    settings.risk = risk;
    betInput.value = String(settings.bet);
    rowsValue.textContent = String(rows);
    const tooPoor = settings.bet > coins;
    betWarn.textContent = tooPoor ? "Zu wenig Coins!" : "";
    const canDrop = settings.bet >= 1 && settings.bet <= coins;
    dropBtn.disabled = !canDrop || autoLeft > 0;
    dropBtn.classList.toggle("is-poor", !canDrop);
    dropLabel.hidden = canDrop;
    dropBtn.setAttribute("aria-label", canDrop ? "Play" : "Zu wenig Coins");
    const isLocked = locked();
    shifter.classList.toggle("is-locked", isLocked);
    shifter.setAttribute("aria-disabled", isLocked ? "true" : "false");
    shifter.setAttribute("aria-valuenow", String(rows));
    shifter.setAttribute("aria-valuetext", `${rows} Reihen`);
    if (!shifterDragging) setShifterKnob(rows);
    for (const mark of shifterMarks) {
      mark.classList.toggle("is-active", Number(mark.dataset.rows) === rows);
    }
    for (const button of riskButtons) {
      button.disabled = isLocked;
      button.classList.toggle("is-active", button.dataset.risk === risk);
    }
    for (const button of autoButtons) button.disabled = !canDrop || autoLeft > 0;
    for (const button of presetButtons) {
      button.classList.toggle("is-active", Number(button.dataset.preset) === settings.bet);
    }
    lockHint.hidden = !isLocked;
    autoRow.hidden = autoLeft > 0;
    stopBtn.hidden = autoLeft <= 0;
    stopBtn.textContent = `Stopp (${autoLeft} übrig)`;
  }

  function showToast(text) {
    toast.hidden = false;
    toast.textContent = text;
    toast.classList.remove("is-pop");
    void toast.offsetWidth;
    toast.classList.add("is-pop");
    window.setTimeout(() => {
      if (toast.textContent === text) toast.hidden = true;
    }, 2200);
  }

  function applyWallet(wallet) {
    if (!wallet) return;
    coins = wallet.coins ?? coins;
    balanceValue.textContent = formatAmount(coins);
    applySession({ user: { username: getPlayer().name }, wallet });
  }

  function syncFlight() {
    inFlight = balls.length + pending;
    refreshControls();
  }

  function queueSettle(wagerId) {
    if (!wagerId || settleQueue.includes(wagerId)) return;
    settleQueue.push(wagerId);
    if (!settleTimer) {
      settleTimer = window.setTimeout(() => {
        settleTimer = 0;
        void flushSettles(false);
      }, 80);
    }
  }

  async function flushSettles(keepalive) {
    const ids = settleQueue.splice(0, settleQueue.length);
    if (ids.length === 0) return null;
    try {
      const result = await enqueue(() => settlePlinko(ids, { keepalive }));
      for (const id of ids) pendingWagers.delete(id);
      applyWallet(result.wallet);
      return result;
    } catch (error) {
      settleQueue.unshift(...ids);
      status.textContent = error.message || "Abrechnung fehlgeschlagen.";
      return null;
    }
  }

  function land(ball) {
    if (ball.settled) return;
    ball.settled = true;
    queueSettle(ball.wagerId);
    bucketFlash.set(ball.bucket, performance.now());
    lastFormula.textContent = `${formatAmount(ball.bet)} × ${fmtMult(ball.mult)} = ${formatAmount(ball.payout)} zurück (${coinDelta(ball.payout, ball.bet)})`;
    lastFormula.classList.toggle("is-plus", ball.payout >= ball.bet);
    refreshControls();
    if (ball.mult >= 3 && ball.payout > ball.bet) {
      showToast(`×${fmtMult(ball.mult)} · ${coinDelta(ball.payout, ball.bet)}`);
    }
  }

  async function dropBall() {
    const amount = Math.max(1, Math.min(500, Math.floor(settings.bet)));
    const frozenRows = plinkoRows(settings.rows);
    const frozenRisk = plinkoRisk(settings.risk);
    pending += 1;
    syncFlight();
    try {
      const spun = await enqueue(() =>
        dealPlinko({
          stake: amount,
          risk: frozenRisk,
          rows: frozenRows,
          idempotencyKey: createIdempotencyKey(),
        }),
      );
      if (!alive) {
        pendingWagers.add(spun.wagerId);
        queueSettle(spun.wagerId);
        return false;
      }
      if (!spun?.wagerId || typeof spun.payout !== "number") return false;
      applyWallet(spun.wallet);
      const ball = buildBall(
        nextId++,
        amount,
        frozenRows,
        frozenRisk,
        Array.isArray(spun.path) ? spun.path : [],
        spun.wagerId,
      );
      const paidBucket = Number.isInteger(spun.bucket) ? Number(spun.bucket) : ball.bucket;
      ball.bucket = Math.max(0, Math.min(frozenRows, paidBucket));
      if (typeof spun.mult === "number" && Number.isFinite(spun.mult)) ball.mult = spun.mult;
      ball.payout = Math.max(0, Math.round(spun.payout));
      ball.pts[ball.pts.length - 1] = { x: ball.bucket - frozenRows / 2, y: bucketY(frozenRows) + 0.35 };
      balls.push(ball);
      pendingWagers.add(spun.wagerId);
      status.textContent = "";
      return true;
    } catch (error) {
      status.textContent = error.message || "Kugel konnte nicht starten.";
      return false;
    } finally {
      pending = Math.max(0, pending - 1);
      syncFlight();
    }
  }

  function startAuto(count) {
    autoLeft = count;
    refreshControls();
    const tick = async () => {
      if (!alive || autoLeft <= 0) {
        autoLeft = 0;
        refreshControls();
        return;
      }
      const ok = await dropBall();
      if (!ok) {
        autoLeft = 0;
        refreshControls();
        return;
      }
      autoLeft -= 1;
      refreshControls();
      if (autoLeft > 0) autoTimer = window.setTimeout(tick, 240);
    };
    void tick();
  }

  function stopAuto() {
    autoLeft = 0;
    window.clearTimeout(autoTimer);
    refreshControls();
  }

  function draw(now) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rows = balls[0]?.rows ?? plinkoRows(settings.rows);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const maxW = width;
    const stacked = window.matchMedia("(max-width: 980px)").matches;
    const maxH = stacked
      ? boardUnitsH(rows) * (maxW / (rows + 2))
      : Math.max(220, Math.floor(wrap.clientHeight || boardUnitsH(rows) * (maxW / (rows + 2))));
    const s = Math.min(maxW / (rows + 2), maxH / boardUnitsH(rows));
    const W = Math.round(s * (rows + 2));
    const H = Math.round(boardUnitsH(rows) * s);
    boardFrame.style.width = `${Math.min(maxW, W) + 18}px`;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const X = (x) => W / 2 + x * s;
    const Y = (y) => y * s;

    const pr = Math.max(3.2, PEG_R * s);

    for (let r = 0; r < rows; r++) {
      const count = r + 3;
      for (let j = 0; j < count; j++) {
        const x = X(j - (r + 2) / 2);
        const y = Y(pegY(r));
        const age = now - (pegFlash.get(`${r}:${j}`) ?? -1e9);
        const f = age < 300 ? 1 - age / 300 : 0;
        const radius = pr * (1 + f * 0.55);
        const pegImg = f > 0.2 ? ART.pegHit : ART.peg;
        const pegH = radius * 2.55;
        const pegW = artReady(pegImg) ? pegH * (pegImg.naturalWidth / pegImg.naturalHeight) : pegH;
        if (artReady(pegImg)) {
          ctx.drawImage(pegImg, x - pegW / 2, y - pegH / 2, pegW, pegH);
        } else {
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fillStyle = f > 0 ? "#ffe27a" : "#f3d27a";
          ctx.fill();
        }
      }
    }

    const mults = plinkoMultipliers(plinkoRisk(settings.risk), rows);
    const by = Y(bucketY(rows));
    const bw = s * 0.9;
    const bh = Math.min(s * 0.98, bw * 1.02);
    const fontSize = Math.max(9, Math.min(15, s * 0.32));
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${fontSize}px ${getComputedStyle(document.body).fontFamily || "system-ui"}`;
    const shelfY = by + bh - s * 0.04;
    if (artReady(ART.shelf)) {
      const shelfH = Math.max(8, s * 0.18);
      ctx.drawImage(ART.shelf, s * 0.2, shelfY, W - s * 0.4, shelfH);
    }
    for (let k = 0; k <= rows; k++) {
      const cx = X(k - rows / 2);
      const age = now - (bucketFlash.get(k) ?? -1e9);
      const f = age < 450 ? 1 - age / 450 : 0;
      const bounce = f > 0 ? Math.sin((1 - f) * Math.PI) * s * 0.16 : 0;
      const scale = 1 + f * 0.08;
      const w = bw * scale;
      const h = bh * scale;
      const x0 = cx - w / 2;
      const y0 = by + bounce - (h - bh);
      const pot = bucketArt(k, rows);
      if (artReady(pot)) {
        if (f > 0) {
          ctx.save();
          ctx.shadowColor = bucketColor(k, rows);
          ctx.shadowBlur = 18 * f;
          ctx.drawImage(pot, x0, y0, w, h);
          ctx.restore();
        } else {
          ctx.drawImage(pot, x0, y0, w, h);
        }
      } else {
        ctx.fillStyle = bucketColor(k, rows);
        roundRect(ctx, x0, y0, w, h, 8);
        ctx.fill();
      }
      const label = w >= 46 ? `${fmtMult(mults[k])}×` : fmtMult(mults[k]);
      const labelSize = Math.max(10, Math.min(15, w * 0.4));
      const plateH = Math.max(13, h * 0.36);
      const plateY = y0 + h * 0.5;
      ctx.fillStyle = "rgba(18, 6, 28, 0.78)";
      roundRect(ctx, x0 + 2, plateY, w - 4, plateH, 5);
      ctx.fill();
      ctx.font = `800 ${labelSize}px ${getComputedStyle(document.body).fontFamily || "system-ui"}`;
      ctx.fillStyle = "#fff8e8";
      ctx.fillText(label, cx, plateY + plateH / 2 + 0.5, w - 6);
    }

    const br = Math.max(7, BALL_R * s * 1.18);
    for (const ball of balls) {
      drawTrail(ctx, ball.particles, X, Y, s);
      const p = ballPos(ball);
      drawBall(ctx, X(p.x), Y(p.y), br);
    }

    if (balls.length === 0) {
      drawBall(ctx, W / 2, Y(START_Y), br);
    }
  }

  function loop(now) {
    if (!alive) return;
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    let landed = false;
    for (const ball of balls) {
      const dur = ball.seg === 0 ? DROP_TIME : SEG_TIME;
      ball.t += dt / dur;
      const pos = ballPos(ball);
      emitTrail(ball, ball.lastPos ?? pos, pos, dt);
      ball.lastPos = pos;
      while (ball.t >= 1 && ball.seg < ball.pts.length - 1) {
        ball.t -= 1;
        const peg = ball.pegs[ball.seg];
        ball.seg += 1;
        if (peg) {
          pegFlash.set(`${peg[0]}:${peg[1]}`, now);
        }
        if (ball.seg >= ball.pts.length - 1) {
          land(ball);
          landed = true;
          break;
        }
      }
    }
    if (landed) {
      for (let i = balls.length - 1; i >= 0; i--) {
        if (balls[i].settled) balls.splice(i, 1);
      }
      syncFlight();
    }
    draw(now);
    raf = requestAnimationFrame(loop);
  }

  async function settleEverything(keepalive) {
    stopAuto();
    for (const ball of balls) {
      if (!ball.settled) {
        ball.settled = true;
        pendingWagers.add(ball.wagerId);
        if (!settleQueue.includes(ball.wagerId)) settleQueue.push(ball.wagerId);
      }
    }
    balls.length = 0;
    for (const id of pendingWagers) {
      if (!settleQueue.includes(id)) settleQueue.push(id);
    }
    await flushSettles(keepalive);
  }

  function onLeave() {
    void settleEverything(true);
  }

  function onHashChange() {
    const hash = (location.hash || "").replace(/^#/, "");
    if (hash !== "plinko") {
      alive = false;
      void settleEverything(true);
    }
  }

  betInput.addEventListener("change", () => setBet(Number(betInput.value)));
  halfBtn.addEventListener("click", () => setBet(settings.bet / 2));
  doubleBtn.addEventListener("click", () => setBet(settings.bet * 2));
  maxBtn.addEventListener("click", () => setBet(Math.max(1, Math.min(500, coins))));
  for (const button of presetButtons) {
    button.addEventListener("click", () => setBet(Number(button.dataset.preset)));
  }
  for (const button of riskButtons) {
    button.addEventListener("click", () => {
      if (locked()) return;
      settings.risk = plinkoRisk(button.dataset.risk);
      persist();
      refreshControls();
    });
  }
  bindShifter();
  dropBtn.addEventListener("click", () => {
    void dropBall();
  });

  function setShifterKnob(rows, ratio = null) {
    const t = ratio == null ? (plinkoRows(rows) - 8) / 8 : Math.min(1, Math.max(0, ratio));
    shifterKnob.style.top = `${t * 100}%`;
  }

  function rowsFromClientY(clientY) {
    const rect = shifterSlot.getBoundingClientRect();
    const t = rect.height <= 0 ? 0 : (clientY - rect.top) / rect.height;
    return { rows: plinkoRows(8 + Math.round(Math.min(1, Math.max(0, t)) * 8)), ratio: Math.min(1, Math.max(0, t)) };
  }

  function hapticTick() {
    try {
      navigator.vibrate?.(16);
    } catch {
      /* Vibration ist optional */
    }
  }

  function applyRows(next, feedback) {
    const rows = plinkoRows(next);
    if (rows === settings.rows) {
      if (!shifterDragging) setShifterKnob(rows);
      return;
    }
    settings.rows = rows;
    persist();
    refreshControls();
    if (feedback) {
      hapticTick();
    }
  }

  function bindShifter() {
    const finishDrag = (event) => {
      if (!shifterDragging) return;
      shifterDragging = false;
      shifter.classList.remove("is-dragging");
      if (event?.pointerId != null && shifter.hasPointerCapture?.(event.pointerId)) {
        shifter.releasePointerCapture(event.pointerId);
      }
      applyRows(settings.rows, false);
      setShifterKnob(settings.rows);
    };

    shifter.addEventListener("pointerdown", (event) => {
      if (locked() || event.button) return;
      event.preventDefault();
      shifterDragging = true;
      shifter.classList.add("is-dragging");
      try {
        shifter.setPointerCapture(event.pointerId);
      } catch {
        /* Capture ist optional */
      }
      shifter.focus();
      const hit = rowsFromClientY(event.clientY);
      setShifterKnob(hit.rows, hit.ratio);
      applyRows(hit.rows, true);
    });

    shifter.addEventListener("pointermove", (event) => {
      if (!shifterDragging || locked()) return;
      const hit = rowsFromClientY(event.clientY);
      setShifterKnob(hit.rows, hit.ratio);
      applyRows(hit.rows, true);
    });

    shifter.addEventListener("pointerup", finishDrag);
    shifter.addEventListener("pointercancel", finishDrag);

    shifter.addEventListener("keydown", (event) => {
      if (locked()) return;
      const current = plinkoRows(settings.rows);
      let next = current;
      if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = current - 1;
      else if (event.key === "ArrowDown" || event.key === "ArrowRight") next = current + 1;
      else if (event.key === "Home") next = 8;
      else if (event.key === "End") next = 16;
      else return;
      event.preventDefault();
      applyRows(next, true);
    });
  }
  for (const button of autoButtons) {
    button.addEventListener("click", () => startAuto(Number(button.dataset.auto)));
  }
  stopBtn.addEventListener("click", stopAuto);

  const measureBoardWidth = () => {
    const stacked = window.matchMedia("(max-width: 980px)").matches;
    const gap = 12;
    const available = stacked
      ? body.clientWidth
      : body.clientWidth - leftPanel.offsetWidth - rightPanel.offsetWidth - gap * 2;
    width = Math.max(260, Math.floor(available - 8));
  };
  const observer = new ResizeObserver(() => {
    measureBoardWidth();
  });
  observer.observe(body);
  observer.observe(leftPanel);
  observer.observe(rightPanel);
  observer.observe(wrap);
  measureBoardWidth();

  window.addEventListener("pagehide", onLeave);
  window.addEventListener("hashchange", onHashChange);

  refreshControls();
  raf = requestAnimationFrame(loop);

  void (async () => {
    try {
      await fetchPlinkoConfig();
      const open = await fetchOpenPlinkoWagers();
      const ids = (open.wagers || []).map((wager) => wager.wagerId);
      if (ids.length > 0) {
        const settled = await settlePlinko(ids);
        applyWallet(settled.wallet);
        status.textContent = "Offene Kugeln wurden gutgeschrieben.";
      }
    } catch (error) {
      status.textContent = error.message || "Plinko konnte nicht geladen werden.";
    }
  })();

  const destroyWatch = new MutationObserver(() => {
    if (!view.isConnected) {
      alive = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
      unsub();
      window.removeEventListener("pagehide", onLeave);
      window.removeEventListener("hashchange", onHashChange);
      destroyWatch.disconnect();
      void settleEverything(true);
    }
  });
  destroyWatch.observe(document.getElementById("page-container"), { childList: true });

  return view;
}

function miniBtn(label) {
  const button = createNode("button", "plinko-mini layered layered-button", label);
  button.type = "button";
  return button;
}

function emitTrail(ball, from, to, dt) {
  ball.particles ??= [];
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const dirX = dist > 1e-6 ? dx / dist : 0;
  const dirY = dist > 1e-6 ? dy / dist : 1;
  const emitCount = Math.min(7, 3 + Math.floor(dist * 22));
  for (let i = 0; i < emitCount; i += 1) {
    const t = emitCount === 1 ? 1 : i / (emitCount - 1);
    const spark = Math.random() < 0.32;
    const life = spark ? 0.2 + Math.random() * 0.26 : 0.3 + Math.random() * 0.36;
    ball.particles.push({
      x: from.x + dx * t + (Math.random() - 0.5) * 0.05,
      y: from.y + dy * t + (Math.random() - 0.5) * 0.05,
      vx: -dirX * (0.06 + Math.random() * 0.16) + (Math.random() - 0.5) * 0.42,
      vy: -dirY * (0.03 + Math.random() * 0.1) + (Math.random() - 0.5) * 0.28 + 0.1,
      life,
      maxLife: life,
      size: spark ? 0.016 + Math.random() * 0.018 : 0.024 + Math.random() * 0.034,
      spark,
    });
  }
  for (const particle of ball.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 0.9;
    particle.vy *= 0.9;
  }
  ball.particles = ball.particles.filter((particle) => particle.life > 0);
  if (ball.particles.length > 120) {
    ball.particles.splice(0, ball.particles.length - 120);
  }
}

function drawTrail(ctx, particles, X, Y, s) {
  if (!particles || particles.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const particle of particles) {
    const fade = Math.max(0, particle.life / particle.maxLife);
    const x = X(particle.x);
    const y = Y(particle.y);
    const radius = Math.max(0.7, particle.size * s * (0.35 + fade * 0.75));
    ctx.beginPath();
    ctx.arc(x, y, radius * 2.1, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 70, 190, ${0.16 * fade})`;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = particle.spark
      ? `rgba(255, 248, 255, ${0.9 * fade})`
      : `rgba(255, 150, 226, ${0.78 * fade})`;
    ctx.fill();
    if (particle.spark && fade > 0.35) {
      const arm = radius * (1.6 + fade);
      ctx.strokeStyle = `rgba(255, 240, 255, ${0.55 * fade})`;
      ctx.lineWidth = Math.max(0.6, radius * 0.28);
      ctx.beginPath();
      ctx.moveTo(x - arm, y);
      ctx.lineTo(x + arm, y);
      ctx.moveTo(x, y - arm);
      ctx.lineTo(x, y + arm);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBall(ctx, x, y, br) {
  ctx.save();
  ctx.shadowColor = "#ff3ec8";
  ctx.shadowBlur = br * 2.4;
  const glow = ctx.createRadialGradient(x, y, br * 0.2, x, y, br * 2.1);
  glow.addColorStop(0, "rgba(255, 120, 220, 0.55)");
  glow.addColorStop(1, "rgba(255, 40, 170, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, br * 2.1, 0, Math.PI * 2);
  ctx.fill();

  const body = ctx.createRadialGradient(x - br * 0.32, y - br * 0.36, br * 0.08, x, y, br);
  body.addColorStop(0, "#fff7fd");
  body.addColorStop(0.22, "#ff9ae6");
  body.addColorStop(0.58, "#ff2fbe");
  body.addColorStop(1, "#d10086");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, br, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.beginPath();
  ctx.arc(x - br * 0.3, y - br * 0.32, br * 0.26, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + br * 0.18, y + br * 0.16, br * 0.12, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 190, 240, 0.45)";
  ctx.fill();
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
