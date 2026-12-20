/**
 * Roulette-Hauptansicht – Premium-Layout + State-Machine.
 * Server-Ergebnis ist einzige Wahrheit; Animation ist rein kosmetisch.
 */

import { createNode } from "../../core/dom.js";
import { navigateTo } from "../../core/router.js";
import { formatAmount } from "../../core/format.js";
import { getPlayer, subscribe, applySession } from "../../state/player-store.js";
import { setCasinoColors } from "../../backgrounds/casino-background.js";
import { CASINO_GAMES } from "../../config/casino-games.js";
import { fetchSession } from "../../auth-session.js";
import {
  createIdempotencyKey,
  fetchLastRound,
  fetchRouletteConfig,
  playRoulette,
} from "./api.js";
import { applyRouletteTheme, describeNumber } from "./theme.js";
import {
  ASSET_BASE,
  loadAssetManifest,
  resolveAsset,
  createFeltPlaceholderDataUrl,
} from "./assets.js";
import { createChipController } from "./chips.js";
import { createRouletteBoard } from "./board.js";
import { createWheel2d } from "./wheel2d.js";
import { createIdleChoreography, createSpinChoreography } from "./choreography.js";
import { flyChipToTarget } from "./chipFlight.js";
import { createCroupier, outcomePose } from "./croupier.js";
import { winningBetKeys } from "./winBets.js";
import { createWinShow } from "./winShow.js";

const GAME_ID = "roulette";
const HISTORY_LIMIT = 20;

/** Neueste Zahl steht vorn links, die älteste hinten rechts. */
function historySlots(rounds) {
  const newestFirst = rounds.slice().reverse();
  const slots = Array(HISTORY_LIMIT).fill(null);
  const start = HISTORY_LIMIT - newestFirst.length;
  for (let i = 0; i < newestFirst.length; i += 1) slots[start + i] = newestFirst[i];
  return slots;
}

/** @typedef {"idle"|"betting"|"spinning"|"result"} GamePhase */

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function animateCount(el, from, to, durationMs = 700) {
  const start = performance.now();
  return new Promise((resolve) => {
    function frame(now) {
      const t = Math.min(1, (now - start) / durationMs);
      el.textContent = formatAmount(Math.round(from + (to - from) * t));
      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}

export function createRouletteView() {
  const game = CASINO_GAMES.find((entry) => entry.id === GAME_ID);
  setCasinoColors(game?.colors ?? { top: "#0a5c3a", bottom: "#050807" });

  const view = createNode("section", "roulette-view");
  applyRouletteTheme(view);

  // --- Header ---
  const backButton = createNode("button", "rou-back layered layered-button", "‹ Zurück");
  backButton.type = "button";
  backButton.addEventListener("click", () => navigateTo("casino"));

  const title = createNode("h1", "rou-title text-outline", game?.name ?? "Roulette");

  const balanceWrap = createNode("div", "rou-balance");
  balanceWrap.append(createNode("span", "rou-balance-label", "Guthaben"));
  const balanceValue = createNode(
    "span",
    "rou-balance-value",
    formatAmount(getPlayer().currencies.coins ?? 0),
  );
  balanceWrap.append(balanceValue);

  const headerActions = createNode("div", "rou-header-actions");
  headerActions.append(balanceWrap);

  const header = createNode("header", "rou-header");
  header.append(backButton, title, headerActions);

  // --- Croupier oben, Rad darunter ---
  const wheelHost = createNode("div", "rou-wheel-host");
  const collectNote = createNode("div", "rou-collect-note");
  collectNote.hidden = true;
  collectNote.setAttribute("role", "status");
  const collectSpinner = createNode("span", "rou-collect-spinner");
  collectSpinner.setAttribute("aria-hidden", "true");
  const collectLabel = createNode("span", "rou-collect-label", "Die Chips wandern zurück.");
  collectNote.append(collectSpinner, collectLabel);

  const historyPanel = createNode("aside", "rou-history");
  historyPanel.setAttribute("aria-live", "polite");
  historyPanel.setAttribute("aria-label", "Letzte Runden");
  const historyCaption = createNode("div", "rou-history-caption", "Letzte Runden");
  const historyRow = createNode("div", "rou-history-row");
  const historySlotsEls = [];
  for (let i = 0; i < HISTORY_LIMIT; i += 1) {
    const slot = createNode("div", "rou-history-slot");
    slot.setAttribute("aria-hidden", "true");
    historyRow.append(slot);
    historySlotsEls.push(slot);
  }
  historyPanel.append(historyCaption, historyRow);

  const croupier = createCroupier();

  const focusDim = createNode("div", "rou-focus-dim");
  focusDim.setAttribute("aria-hidden", "true");
  const wheelSpot = createNode("div", "rou-wheel-spot");
  wheelSpot.setAttribute("aria-hidden", "true");
  const wheelSection = createNode("div", "rou-wheel-section");
  wheelSection.append(croupier.root, focusDim, wheelHost, wheelSpot, historyPanel);

  // --- Status / Banner ---
  const status = createNode("div", "rou-status", "");
  status.setAttribute("role", "status");

  const winBanner = createNode("div", "rou-win-banner");
  winBanner.hidden = true;
  const winBannerText = createNode("span", "rou-win-banner-text");
  const winFx = createNode("div", "rou-win-fx");
  winBanner.append(winBannerText, winFx);

  // --- Tisch + Chip-Tray + Controls ---
  const boardHost = createNode("div", "rou-board-host");
  const chipTraySlot = createNode("div", "rou-chip-tray-slot");
  const actionsRow = createNode("div", "rou-actions-row");
  const stakeInfo = createNode("div", "rou-stake-info", "Noch kein Einsatz");
  const spinBtn = createNode("button", "rou-spin-btn layered layered-button");
  spinBtn.type = "button";
  spinBtn.disabled = true;
  spinBtn.setAttribute("aria-label", "Drehen");
  const spinFace = createNode("img", "rou-spin-face");
  spinFace.alt = "";
  spinFace.draggable = false;
  spinFace.src = `${ASSET_BASE}ui/btn-spin.webp`;
  spinBtn.append(spinFace);

  const footer = createNode("footer", "rou-footer");
  footer.append(collectNote, chipTraySlot, actionsRow);

  const tableSection = createNode("div", "rou-table-section");
  tableSection.append(status, winBanner, boardHost, footer);

  const body = createNode("div", "rou-body");
  body.append(wheelSection, tableSection);

  view.append(header, body);

  // --- Runtime ---
  /** @type {GamePhase} */
  let phase = "idle";
  let config = null;
  let chips = null;
  let board = null;
  let wheel = null;
  let choreography = null;
  let idleMotion = null;
  let winShow = null;
  let displayedBalance = getPlayer().currencies.coins ?? 0;
  let pendingWallet = null;
  /** @type {number|null} */
  let authoritativeResult = null;
  /** @type {number[]} */
  const recentRounds = [];
  let alignFrame = 0;

  const unsubPlayer = subscribe((player) => {
    if (phase === "spinning" || pendingWallet) return;
    displayedBalance = player.currencies.coins ?? 0;
    balanceValue.textContent = formatAmount(displayedBalance);
  });

  function setPhase(next) {
    phase = next;
    view.dataset.phase = next;
    const locked = next === "spinning";
    chips?.setDisabled(locked);
    board?.setDisabled(locked);
    spinBtn.disabled = locked || (chips?.totalStake() ?? 0) <= 0;
  }

  function setStatus(text) {
    status.textContent = text || "";
  }

  function renderHistory() {
    const slots = historySlots(recentRounds);
    const latestIndex = recentRounds.length ? HISTORY_LIMIT - recentRounds.length : -1;
    slots.forEach((n, index) => {
      const slot = historySlotsEls[index];
      slot.classList.toggle("is-filled", n != null);
      slot.classList.toggle("is-latest", index === latestIndex);
      if (n == null) {
        slot.textContent = "";
        delete slot.dataset.color;
        slot.removeAttribute("title");
        return;
      }
      const info = describeNumber(n);
      slot.textContent = String(n);
      slot.dataset.color = info.color;
      slot.title = `${n} · ${info.colorLabel}`;
    });
    historyPanel.dataset.count = String(recentRounds.length);
  }

  function rememberRound(n) {
    recentRounds.push(n);
    if (recentRounds.length > HISTORY_LIMIT) recentRounds.shift();
    renderHistory();
  }

  function baseMaestroHeight() {
    const height = window.innerHeight;
    const width = window.innerWidth;
    if (width <= 560) return 160;
    if (height <= 860) return Math.min(220, Math.max(150, height * 0.22));
    return Math.min(340, Math.max(240, height * 0.3));
  }

  function alignWheel() {
    alignFrame = 0;
    if (window.matchMedia("(max-width: 860px)").matches) {
      wheelSection.style.removeProperty("--rou-stage-scale");
      wheelHost.style.width = "";
      wheelHost.style.height = "";
      wheelHost.style.transform = "";
      historyPanel.style.transform = "";
      historyPanel.style.bottom = "";
      return;
    }
    const boardRect = boardHost.getBoundingClientRect();
    const sectionRect = wheelSection.getBoundingClientRect();
    if (boardRect.height < 80 || sectionRect.height < 80) return;
    const comfortable = Math.max(
      240,
      Math.min(Math.round(boardRect.height), Math.round(sectionRect.height - 96)),
    );
    // Auf dem breiten Tisch sitzt die Radkante etwa 0,62 Maestro-Höhen vom linken Rand.
    const maestroBase = baseMaestroHeight();
    const clearance = maestroBase * 0.62;
    const fitScale = sectionRect.width / (comfortable + clearance * 2);
    const widthScale = (sectionRect.width - 28) / comfortable;
    const scale = Math.min(1, Math.max(0.42, fitScale), Math.max(0.42, widthScale));
    wheelSection.style.setProperty("--rou-stage-scale", scale.toFixed(4));
    const size = Math.max(180, Math.round(comfortable * scale));
    wheelHost.style.width = `${size}px`;
    wheelHost.style.height = `${size}px`;
    wheelHost.style.transform = "translate(-50%, -50%)";
    wheel?.resize?.();
    const canvas = wheelHost.querySelector("canvas");
    if (!canvas) return;
    const canvasRect = canvas.getBoundingClientRect();
    const targetCy = boardRect.top + boardRect.height / 2;
    const dy = targetCy - (canvasRect.top + canvasRect.height / 2);
    const targetCx = sectionRect.left + sectionRect.width / 2;
    const dx = targetCx - (canvasRect.left + canvasRect.width / 2);
    wheelHost.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    historyPanel.style.transform = `translateX(calc(-50% + ${dx}px))`;
    historyPanel.style.bottom = "";
  }

  function scheduleAlign() {
    if (alignFrame) return;
    alignFrame = requestAnimationFrame(() => alignWheel());
  }

  function showResult(
    n,
    { banner = false, win = null, net = 0, payout = 0, record = false, winningKeys = [] } = {},
  ) {
    authoritativeResult = n;
    if (record) rememberRound(n);
    const celebrate = win === true && net > 0;
    wheel?.setHighlight?.(n, celebrate ? 20000 : 1500);
    board?.setWinningNumber?.(n, { celebrate, winningKeys: celebrate ? winningKeys : [] });

    if (!banner) return;
    winBanner.hidden = false;
    winBanner.classList.toggle("is-win", win === true);
    winBanner.classList.toggle("is-lose", win === false);
    if (win === true) {
      winBannerText.textContent =
        net > 0
          ? `Gewinn +${formatAmount(net)} · Zahl ${n}`
          : `Einsatz zurück · Zahl ${n}`;
    } else {
      winBanner.hidden = true;
      winBannerText.textContent = "";
    }
  }

  function setFinaleFocus(active) {
    view.classList.toggle("is-finale", Boolean(active));
  }

  function stopRebetPulse() {
    chips?.getRebetButton?.()?.classList.remove("is-rebet-pulse");
  }

  function pulseRebet() {
    const btn = chips?.getRebetButton?.();
    if (!btn || btn.disabled) return;
    btn.classList.remove("is-rebet-pulse");
    void btn.offsetWidth;
    btn.classList.add("is-rebet-pulse");
  }

  function flyLostPile(pile, index) {
    const rect = pile.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) {
      pile.remove();
      return Promise.resolve();
    }
    const clone = pile.cloneNode(true);
    clone.classList.add("rou-chip-lost-fly", "is-lost-flash");
    clone.style.left = `${rect.left}px`;
    clone.style.top = `${rect.top}px`;
    clone.style.width = `${rect.width}px`;
    clone.style.height = `${rect.height}px`;
    flyLayer.append(clone);
    pile.style.visibility = "hidden";
    const dir = index % 2 === 0 ? -1 : 1;
    const dx = dir * (56 + (index % 5) * 16);
    const dy = 78 + (index % 4) * 18;
    const rot = dir * (18 + (index % 3) * 10);
    const duration = 520;
    return new Promise((resolve) => {
      const start = performance.now();
      function frame(now) {
        const t = Math.min(1, (now - start) / duration);
        const e = t * t;
        clone.style.transform = `translate(${dx * e}px, ${dy * e}px) rotate(${rot * e}deg) scale(${1 - 0.28 * e})`;
        clone.style.opacity = String(1 - e);
        if (t < 1) requestAnimationFrame(frame);
        else {
          clone.remove();
          resolve();
        }
      }
      requestAnimationFrame(frame);
    });
  }

  async function playLossChipExit() {
    const piles = [...boardHost.querySelectorAll(".rou-chip-pile")];
    if (!piles.length) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    piles.forEach((pile) => pile.classList.add("is-lost-flash"));
    await sleep(reduceMotion ? 90 : 240);
    if (reduceMotion) {
      piles.forEach((pile) => pile.classList.add("is-raked"));
      await sleep(80);
      return;
    }
    await Promise.all(piles.map((pile, index) => flyLostPile(pile, index)));
  }

  function updateStakeInfo() {
    const total = chips?.totalStake() ?? 0;
    stakeInfo.textContent = total > 0 ? `Einsatz ${formatAmount(total)}` : "Noch kein Einsatz";
    if (phase !== "spinning") spinBtn.disabled = total <= 0;
  }

  function refreshBoardStacks() {
    board?.refreshStacks(
      (key) => chips.getAmountOnKey(key),
      (amount, opts) => chips.buildStackNode(amount, opts),
    );
  }

  const flyLayer = createNode("div", "rou-fly-layer");
  flyLayer.setAttribute("aria-hidden", "true");
  view.append(flyLayer);

  async function animateChipPlace(spot) {
    const fromBtn = chips.getSelectedChipButton?.();
    const key = spot.key || `${spot.type}:${[...spot.numbers].sort((a, b) => a - b).join(",")}`;
    const toSlot = board.getChipSlot?.(key) || board.getSpotElement?.(key);
    if (!fromBtn || !toSlot) return;
    const value = chips.getSelectedValue();
    await flyChipToTarget({
      fromEl: fromBtn,
      toEl: toSlot,
      textureUrl: chips.getTextureForValue(value),
      valueLabel: formatAmount(value),
      chipTone: chips.getChipTone(value),
      layer: flyLayer,
      durationMs: 280,
    });
  }

  function stopIdleMotion() {
    idleMotion?.cancel?.();
    idleMotion = null;
  }

  function startIdleMotion() {
    stopIdleMotion();
    if (!wheel) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
    const pose = wheel.getPose?.() ?? {};
    idleMotion = createIdleChoreography({
      wheelAngle: pose.wheelAngle ?? 0,
      ballLocalAngle: pose.ballLocalAngle ?? 0,
      settled: Boolean(pose.settled),
      result: pose.result ?? authoritativeResult,
      pocketAngle:
        pose.result != null || authoritativeResult != null
          ? wheel.pocketCenter(pose.result ?? authoritativeResult)
          : 0,
      onUpdate: (next) =>
        wheel.setPose({
          ...next,
          ballVisible: Boolean(pose.settled || pose.result != null || authoritativeResult != null),
        }),
    });
    idleMotion.start();
  }

  function easeInOut(t) {
    return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
  }

  function chipSweepStops() {
    const chipsOnBoard = [...boardHost.querySelectorAll(".rou-chip-pile")];
    const points = chipsOnBoard.map((el) => {
      const rect = el.getBoundingClientRect();
      return { el, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    });
    points.sort((a, b) => a.y - b.y || a.x - b.x);
    const rows = [];
    for (const point of points) {
      const row = rows.find((entry) => Math.abs(entry.y - point.y) < 34);
      if (row) row.points.push(point);
      else rows.push({ y: point.y, points: [point] });
    }
    const stops = [];
    rows.forEach((row, index) => {
      row.points.sort((a, b) => a.x - b.x);
      if (index % 2 === 1) row.points.reverse();
      stops.push(...row.points);
    });
    return stops;
  }

  function moveWalker(walker, from, to) {
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const duration = Math.max(220, Math.min(520, distance * 0.82));
    const faceLeft = to.x < from.x - 2;
    const fromH = from.h;
    const toH = to.h;
    walker.classList.toggle("is-facing-left", faceLeft);
    walker.classList.add("is-walking");
    return new Promise((resolve) => {
      const start = performance.now();
      function frame(now) {
        const t = Math.min(1, (now - start) / duration);
        const e = easeInOut(t);
        const x = from.x + (to.x - from.x) * e;
        const y = from.y + (to.y - from.y) * e;
        const h = fromH + (toH - fromH) * e;
        walker.style.left = `${x}px`;
        walker.style.top = `${y}px`;
        walker.style.height = `${h}px`;
        if (t < 1) requestAnimationFrame(frame);
        else {
          walker.classList.remove("is-walking");
          resolve({ x: to.x, y: to.y, h: to.h });
        }
      }
      requestAnimationFrame(frame);
    });
  }

  async function sweepBoardChips() {
    const stops = chipSweepStops();
    const homeFigure = croupier.root.querySelector(".rou-maestro-figure");
    const homeRect = homeFigure?.getBoundingClientRect();
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (!stops.length || !homeRect || reduceMotion) {
      await sleep(reduceMotion ? 180 : 420);
      return;
    }

    const walker = createNode("img", "rou-maestro-walker");
    walker.alt = "";
    walker.draggable = false;
    walker.src = homeFigure?.src || croupier.figureSrc();
    walker.style.height = `${homeRect.height}px`;
    flyLayer.append(walker);
    if (typeof walker.decode === "function") {
      try {
        await walker.decode();
      } catch {
        /* Die Figur bleibt trotzdem sichtbar. */
      }
    }
    const liveRect = homeFigure.getBoundingClientRect();
    const home = {
      x: liveRect.left + liveRect.width / 2,
      y: liveRect.top + liveRect.height * 0.62,
      h: liveRect.height,
    };
    const tableHeight = Math.min(home.h, Math.max(124, Math.round(home.h * 0.5)));
    walker.style.height = `${home.h}px`;
    walker.style.left = `${home.x}px`;
    walker.style.top = `${home.y}px`;
    croupier.root.classList.add("is-collecting");

    let cursor = home;
    const entry = {
      x: stops[0].x,
      y: stops[0].y,
      h: tableHeight,
    };
    cursor = await moveWalker(walker, cursor, entry);
    for (const stop of stops) {
      const target = { x: stop.x, y: stop.y, h: tableHeight };
      if (Math.hypot(stop.x - cursor.x, stop.y - cursor.y) > 8) {
        cursor = await moveWalker(walker, cursor, target);
      }
      stop.el.classList.add("is-raked");
      await sleep(150);
      stop.el.remove();
    }
    await moveWalker(walker, cursor, home);
    walker.remove();
    croupier.root.classList.remove("is-collecting");
  }

  async function initWheel() {
    stopIdleMotion();
    if (wheel?.destroy) wheel.destroy();
    wheel = null;
    wheelHost.replaceChildren();
    const assets = config?._assets;
    const [bowl, numbers, turret, ball] = await Promise.all([
      resolveAsset([assets?.wheel?.unityBowl, "wheel/unity/bowl.png"]),
      resolveAsset([assets?.wheel?.unityNumbers, "wheel/unity/numbers.png"]),
      resolveAsset([assets?.wheel?.unityTurret, "wheel/unity/turret.png"]),
      resolveAsset([assets?.ball?.unity, "ball/unity_ball.png"]),
    ]);
    wheel = createWheel2d(wheelHost, {
      wheelOrder: config?.wheelOrder,
      sprites: { bowl, numbers, turret, ball },
    });
    wheel.setPose({ ballVisible: false, settled: false });
    winShow?.attach?.();
    startIdleMotion();
  }

  async function boot() {
    setStatus("Tisch wird vorbereitet …");
    try {
      const [cfg, manifest] = await Promise.all([fetchRouletteConfig(), loadAssetManifest()]);
      config = cfg;
      config._assets = manifest;
      croupier.setManifest(manifest);
      croupier.welcome();

      const feltUrl = (await resolveAsset(manifest.textures?.felt)) || createFeltPlaceholderDataUrl();
      view.style.setProperty("--rou-felt-image", `url("${feltUrl}")`);

      chips = createChipController({
        chipValues: cfg.chipValues,
        limits: cfg.limits,
        onChange: () => {
          if (phase === "idle" || phase === "betting" || phase === "result") {
            const hasStake = chips.totalStake() > 0;
            setPhase(hasStake ? "betting" : "idle");
            if (hasStake) croupier.betting();
            else croupier.idle();
          }
          updateStakeInfo();
          refreshBoardStacks();
          if (chips.totalStake() > 0) stopRebetPulse();
        },
      });
      chipTraySlot.replaceChildren(chips.trayPanel);
      actionsRow.replaceChildren(chips.actions, stakeInfo, spinBtn);

      board = createRouletteBoard({
        multipliers: cfg.payoutMultipliers,
        onPlace: (spot) => {
          if (phase === "spinning") return;
          const result = chips.placeOnSpot(spot.type, spot.numbers);
          if (!result.ok) {
            if (result.reason === "spot_max") setStatus("Maximaler Einsatz auf diesem Feld.");
            else if (result.reason === "round_max") setStatus("Maximaler Gesamteinsatz erreicht.");
            else setStatus("Einsatz nicht möglich.");
            return;
          }
          setStatus("");
          setPhase("betting");
          croupier.betting();
          refreshBoardStacks();
          void animateChipPlace(spot);
        },
      });
      boardHost.replaceChildren(board.root);

      winShow = createWinShow({ view, wheelHost });
      await initWheel();

      try {
        const payload = await fetchLastRound();
        const last = payload?.round ?? payload;
        if (last?.result != null && wheel) {
          // Beim frischen Öffnen liegt die Kugel in keinem Fach.
          wheel.setPose({ ballVisible: false, settled: false, result: null });
          if (last.wallet) {
            applySession({ user: { username: getPlayer().name }, wallet: last.wallet });
            displayedBalance = last.wallet.coins ?? displayedBalance;
            balanceValue.textContent = formatAmount(displayedBalance);
          }
        }
      } catch {
        /* optional */
      }

      setStatus("");
      setPhase("idle");
      updateStakeInfo();
      scheduleAlign();
    } catch (error) {
      setStatus(error.message || "Roulette konnte nicht geladen werden.");
      spinBtn.disabled = true;
    }
  }

  async function runSpin() {
    if (phase === "spinning" || !chips || !wheel || !config) return;
    const bets = chips.getBetsArray();
    if (bets.length === 0) return;

    const balance = getPlayer().currencies.coins ?? 0;
    const stake = chips.totalStake();
    if (stake > balance) {
      setStatus("Nicht genug Guthaben.");
      return;
    }

    setPhase("spinning");
    stopRebetPulse();
    setFinaleFocus(false);
    void winShow?.stop?.();
    croupier.closed();
    const closedAt = Date.now();
    authoritativeResult = null;
    winBanner.hidden = true;
    winBanner.classList.remove("is-win", "is-lose");
    winBannerText.textContent = "";
    board.clearWinningNumber();
    wheel.setHighlight(null);
    setStatus("");

    displayedBalance = balance - stake;
    balanceValue.textContent = formatAmount(displayedBalance);

    let round;
    try {
      round = await playRoulette({
        bets,
        idempotencyKey: createIdempotencyKey(),
      });
    } catch (error) {
      setPhase("idle");
      croupier.idle();
      updateStakeInfo();
      try {
        const session = await fetchSession();
        applySession(session);
        displayedBalance = session.wallet?.coins ?? getPlayer().currencies.coins;
        balanceValue.textContent = formatAmount(displayedBalance);
      } catch {
        displayedBalance = getPlayer().currencies.coins ?? 0;
        balanceValue.textContent = formatAmount(displayedBalance);
      }
      setStatus(error.message || "Drehen fehlgeschlagen.");
      return;
    }

    // Eine Wahrheit
    authoritativeResult = round.result;
    pendingWallet = round.wallet;
    chips.rememberRound(bets);
    setStatus("");

    const durationMs = Math.min(11000, Math.max(8500, (config.animation?.suggestedSpinMs ?? 3500) + 5200));
    const closeHold = 800 - (Date.now() - closedAt);
    if (closeHold > 0) await sleep(closeHold);
    croupier.spinning();

    wheel.setAnimating?.(true);
    stopIdleMotion();
    try {
      await new Promise((resolve) => {
        const startPose = wheel.getPose?.() ?? {
          wheelAngle: wheel.getWheelAngle?.() ?? 0,
          ballAngle: wheel.getBallAngle?.() ?? 0,
          ballLocalAngle: wheel.getBallLocalAngle?.() ?? 0,
        };
        const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
        choreography = createSpinChoreography({
          result: authoritativeResult,
          pocketCenter: (n) => wheel.pocketCenter(n),
          durationMs,
          wheelStartAngle: startPose.wheelAngle,
          ballStartAngle: startPose.ballAngle,
          ballLocalAngle: startPose.ballLocalAngle,
          startSettled: Boolean(startPose.settled && startPose.ballVisible),
          previousResult: startPose.ballVisible ? startPose.result : null,
          startRadius: startPose.ballVisible ? startPose.ballRadius : undefined,
          reducedMotion: Boolean(reduceMotion),
          slowMo: !reduceMotion,
          seed: (Date.now() ^ Math.floor((startPose.wheelAngle || 0) * 1000)) >>> 0,
          onUpdate: (pose) => {
            wheel.setPose({ ...pose, result: authoritativeResult });
            const finale =
              pose.phase === "drop" ||
              pose.phase === "impact" ||
              pose.phase === "click" ||
              pose.phase === "bounce" ||
              pose.falling;
            setFinaleFocus(finale && !pose.settled);
          },
          onDone: resolve,
        });
        choreography.start();
      });
    } finally {
      wheel.setAnimating?.(false);
      choreography = null;
      setFinaleFocus(false);
      startIdleMotion();
    }

    const net = round.totalPayout - round.totalStake;
    const paid = round.totalPayout > 0;
    const profit = net > 0;
    const wonKeys = profit ? winningBetKeys(bets, authoritativeResult) : [];
    showResult(authoritativeResult, {
      banner: paid,
      win: paid,
      net,
      payout: round.totalPayout,
      record: true,
      winningKeys: wonKeys,
    });

    const targetCoins = pendingWallet?.coins ?? displayedBalance;
    const minChip = Math.min(...(config.chipValues || [1]));
    const nextPose = outcomePose({
      result: authoritativeResult,
      payout: round.totalPayout,
      net,
      stake: round.totalStake,
      balance: targetCoins,
      minChip,
    });

    if (!paid) {
      croupier.react(nextPose);
      await Promise.all([
        playLossChipExit(),
        animateCount(balanceValue, displayedBalance, targetCoins, 750),
      ]);
      displayedBalance = targetCoins;
      applySession({ user: { username: getPlayer().name }, wallet: pendingWallet });
      pendingWallet = null;
      chips.resetBets();
      refreshBoardStacks();
      setPhase("result");
      updateStakeInfo();
      pulseRebet();
      await sleep(900);
      croupier.ready();
      return;
    }

    const bigWin = profit && nextPose === "win_big";
    if (profit) winShow?.start?.({ number: authoritativeResult, big: bigWin });

    await animateCount(balanceValue, displayedBalance, targetCoins, 750);
    displayedBalance = targetCoins;
    applySession({ user: { username: getPlayer().name }, wallet: pendingWallet });
    pendingWallet = null;

    await sleep(config.animation?.suggestedSettleMs ?? 700);

    croupier.react(nextPose);
    await sleep(2400);

    croupier.collect();
    collectNote.hidden = false;
    const boardBox = boardHost.getBoundingClientRect();
    const footerBox = footer.getBoundingClientRect();
    collectNote.style.top = `${Math.round(boardBox.bottom - footerBox.top + 4)}px`;
    collectNote.style.bottom = "auto";
    try {
      await sweepBoardChips();
      chips.resetBets();
      refreshBoardStacks();
      await winShow?.stop?.();
      board.clearWinningNumber();
      wheel.setHighlight(null);
      winBanner.hidden = true;
      winBanner.classList.remove("is-win", "is-lose");
      winBannerText.textContent = "";
      setPhase("result");
      updateStakeInfo();
      croupier.ready();
    } finally {
      collectNote.hidden = true;
    }
  }

  spinBtn.addEventListener("click", () => {
    void runSpin();
  });

  renderHistory();
  const layoutObserver = new ResizeObserver(() => scheduleAlign());
  layoutObserver.observe(wheelSection);
  layoutObserver.observe(boardHost);
  window.addEventListener("resize", scheduleAlign);

  void boot();

  const observer = new MutationObserver(() => {
    if (!document.body.contains(view)) {
      observer.disconnect();
      layoutObserver.disconnect();
      window.removeEventListener("resize", scheduleAlign);
      if (alignFrame) cancelAnimationFrame(alignFrame);
      unsubPlayer();
      wheel?.destroy?.();
      choreography?.cancel?.();
      stopIdleMotion();
      winShow?.destroy?.();
      croupier.destroy();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  return view;
}
