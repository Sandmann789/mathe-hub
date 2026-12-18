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
  loadAssetManifest,
  resolveAsset,
  createFeltPlaceholderDataUrl,
  pickBackdropPath,
} from "./assets.js";
import { createChipController } from "./chips.js";
import { createRouletteBoard } from "./board.js";
import { createWheel2d } from "./wheel2d.js";
import { createSpinChoreography, idlePoseForResult } from "./choreography.js";
import { flyChipToTarget } from "./chipFlight.js";
import { createRouletteAudio } from "./audio.js";
import { createFullscreenButton } from "../../core/fullscreen.js";

const GAME_ID = "roulette";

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

  const title = createNode("h1", "rou-title", "ROULETTE");

  const balanceWrap = createNode("div", "rou-balance");
  balanceWrap.append(createNode("span", "rou-balance-label", "Guthaben"));
  const balanceValue = createNode(
    "span",
    "rou-balance-value",
    formatAmount(getPlayer().currencies.coins ?? 0),
  );
  balanceWrap.append(balanceValue);

  const muteBtn = createNode("button", "rou-icon-btn", "Ton");
  muteBtn.type = "button";
  muteBtn.setAttribute("aria-label", "Ton ein/aus");
  muteBtn.setAttribute("aria-pressed", "false");

  const fullscreenBtn = createFullscreenButton(view);
  fullscreenBtn.classList.add("rou-icon-btn");

  const headerActions = createNode("div", "rou-header-actions");
  headerActions.append(muteBtn, fullscreenBtn, balanceWrap);

  const header = createNode("header", "rou-header");
  header.append(backButton, title, headerActions);

  // --- Rad + Ergebnis darunter ---
  const wheelHost = createNode("div", "rou-wheel-host");
  const skipBtn = createNode("button", "rou-skip-btn", "Überspringen");
  skipBtn.type = "button";
  skipBtn.hidden = true;

  const resultPanel = createNode("aside", "rou-result-panel");
  resultPanel.setAttribute("aria-live", "polite");
  const resultLabel = createNode("div", "rou-result-label", "Letzte Zahl");
  const resultNumber = createNode("div", "rou-result-number", "–");
  const resultMeta = createNode("div", "rou-result-meta", "Noch keine Runde");
  resultPanel.append(resultLabel, resultNumber, resultMeta);

  const wheelSection = createNode("div", "rou-wheel-section");
  wheelSection.append(wheelHost, resultPanel, skipBtn);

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
  const spinBtn = createNode("button", "rou-spin-btn layered layered-button", "DREHEN");
  spinBtn.type = "button";
  spinBtn.disabled = true;

  const footer = createNode("footer", "rou-footer");
  footer.append(chipTraySlot, actionsRow);

  const tableSection = createNode("div", "rou-table-section");
  tableSection.append(status, winBanner, boardHost, footer);

  const body = createNode("div", "rou-body");
  body.append(wheelSection, tableSection);

  view.append(header, body);

  // --- Runtime ---
  const audio = createRouletteAudio();
  const unlockAudio = () => {
    void audio.unlock();
    view.removeEventListener("pointerdown", unlockAudio);
  };
  view.addEventListener("pointerdown", unlockAudio);

  muteBtn.addEventListener("click", () => {
    const muted = audio.toggleMute();
    muteBtn.textContent = muted ? "Stumm" : "Ton";
    muteBtn.setAttribute("aria-pressed", muted ? "true" : "false");
  });

  /** @type {GamePhase} */
  let phase = "idle";
  let config = null;
  let chips = null;
  let board = null;
  let wheel = null;
  let choreography = null;
  let displayedBalance = getPlayer().currencies.coins ?? 0;
  let pendingWallet = null;
  /** @type {number|null} */
  let authoritativeResult = null;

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
    skipBtn.hidden = !locked;
  }

  function setStatus(text) {
    status.textContent = text || "";
  }

  function showResult(n, { banner = false, win = null, net = 0, payout = 0 } = {}) {
    authoritativeResult = n;
    const info = describeNumber(n);
    resultNumber.textContent = String(n);
    resultNumber.dataset.color = info.color;
    resultMeta.textContent = `${info.colorLabel} · ${info.parity} · ${info.range}`;
    wheel?.setHighlight?.(n);
    board?.setWinningNumber?.(n);

    if (!banner) return;
    winBanner.hidden = false;
    winBanner.classList.toggle("is-win", win === true);
    winBanner.classList.toggle("is-lose", win === false);
    if (win === true) {
      winBannerText.textContent =
        net > 0
          ? `Gewinn +${formatAmount(net)} · Zahl ${n}`
          : `Einsatz zurück · Zahl ${n}`;
    } else if (win === false) {
      winBannerText.textContent = `Kein Treffer · Zahl ${n}`;
    } else {
      winBannerText.textContent = `Zahl ${n}`;
    }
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

  let lastDeflectSound = 0;
  async function animateChipPlace(spot, { stacked = false } = {}) {
    const fromBtn = chips.getSelectedChipButton?.();
    const key = spot.key || `${spot.type}:${[...spot.numbers].sort((a, b) => a - b).join(",")}`;
    const toSlot = board.getChipSlot?.(key) || board.getSpotElement?.(key);
    if (!fromBtn || !toSlot) {
      audio.playChip?.({ stacked });
      return;
    }
    const value = chips.getSelectedValue();
    await flyChipToTarget({
      fromEl: fromBtn,
      toEl: toSlot,
      textureUrl: chips.getTextureForValue(value),
      valueLabel: formatAmount(value),
      chipTone: chips.getChipTone(value),
      layer: flyLayer,
      durationMs: 280,
      onLand: () => audio.playChip?.({ stacked }),
    });
  }

  async function initWheel() {
    if (wheel?.destroy) wheel.destroy();
    wheel = null;
    wheelHost.replaceChildren();
    const assets = config?._assets;
    // Kein Center-/Cone-Asset: Texturen sind asymmetrisch (weiß/grau) und wirken schief.
    // Die Spindel wird rein prozedural, konzentrisch gezeichnet.
    const woodUrl = assets
      ? await resolveAsset([assets.wheel?.wood, assets.textures?.mahogany, "wheel/wheel_wood.webp"])
      : null;
    wheel = createWheel2d(wheelHost, {
      wheelOrder: config?.wheelOrder,
      woodTextureUrl: woodUrl,
    });
  }

  skipBtn.addEventListener("click", () => choreography?.skip());

  async function boot() {
    setStatus("Tisch wird vorbereitet …");
    try {
      const [cfg, manifest] = await Promise.all([fetchRouletteConfig(), loadAssetManifest()]);
      config = cfg;
      config._assets = manifest;

      const feltUrl = (await resolveAsset(manifest.textures?.felt)) || createFeltPlaceholderDataUrl();
      view.style.setProperty("--rou-felt-image", `url("${feltUrl}")`);

      const applyBackdrop = async () => {
        const portrait = window.matchMedia("(max-width: 820px), (orientation: portrait)").matches;
        const backdropRel = pickBackdropPath(manifest, portrait);
        const salon = await resolveAsset([
          backdropRel,
          portrait ? manifest.ui?.salonBackdropPortrait : manifest.ui?.salonBackdrop,
        ]);
        if (salon) view.style.setProperty("--rou-backdrop", `url("${salon}")`);
      };
      await applyBackdrop();
      window
        .matchMedia("(max-width: 820px), (orientation: portrait)")
        .addEventListener?.("change", () => void applyBackdrop());

      const railUrl = await resolveAsset([
        manifest.textures?.rail,
        manifest.ui?.leatherRail,
        "textures/rail.webp",
      ]);
      if (railUrl) view.style.setProperty("--rou-rail-image", `url("${railUrl}")`);

      const trimUrl = await resolveAsset([
        manifest.textures?.trimGold,
        manifest.ui?.goldTrim,
        "textures/trim_gold.webp",
      ]);
      if (trimUrl) view.style.setProperty("--rou-trim-image", `url("${trimUrl}")`);

      const bannerUrl = await resolveAsset([manifest.ui?.bannerWin, "ui/banner_win.webp"]);
      if (bannerUrl) view.style.setProperty("--rou-banner-image", `url("${bannerUrl}")`);

      const sparkleUrl = await resolveAsset([manifest.ui?.sparkle, "ui/sparkle.webp"]);
      if (sparkleUrl) view.style.setProperty("--rou-sparkle-image", `url("${sparkleUrl}")`);

      const coinUrl = await resolveAsset([manifest.ui?.coin, "ui/coin.webp"]);
      if (coinUrl) view.style.setProperty("--rou-coin-image", `url("${coinUrl}")`);

      chips = createChipController({
        chipValues: cfg.chipValues,
        limits: cfg.limits,
        onChange: () => {
          if (phase === "idle" || phase === "betting" || phase === "result") {
            setPhase(chips.totalStake() > 0 ? "betting" : "idle");
          }
          updateStakeInfo();
          refreshBoardStacks();
        },
      });
      chipTraySlot.replaceChildren(chips.trayPanel);
      actionsRow.replaceChildren(chips.actions, stakeInfo, spinBtn);

      board = createRouletteBoard({
        multipliers: cfg.payoutMultipliers,
        onPlace: (spot) => {
          if (phase === "spinning") return;
          void audio.unlock();
          const key =
            spot.key || `${spot.type}:${[...spot.numbers].sort((a, b) => a - b).join(",")}`;
          const hadChips = (chips.getAmountOnKey(key) || 0) > 0;
          const result = chips.placeOnSpot(spot.type, spot.numbers);
          if (!result.ok) {
            if (result.reason === "spot_max") setStatus("Maximaler Einsatz auf diesem Feld.");
            else if (result.reason === "round_max") setStatus("Maximaler Gesamteinsatz erreicht.");
            else setStatus("Einsatz nicht möglich.");
            return;
          }
          setStatus("");
          setPhase("betting");
          // Sofort Stack (Autorität), Flug + Sound beim Landen
          refreshBoardStacks();
          void animateChipPlace(spot, { stacked: hadChips });
        },
      });

      // Chip-Actions: weichere Sounds bei Undo/Clear
      chips.actions?.querySelectorAll?.(".rou-action-btn")?.forEach((btn) => {
        btn.addEventListener(
          "click",
          () => {
            const label = (btn.textContent || "").toLowerCase();
            if (label.includes("rückgängig") || label.includes("löschen")) {
              audio.playChip?.({ remove: true });
            }
          },
          { capture: true },
        );
      });
      boardHost.replaceChildren(board.root);

      await initWheel();

      try {
        const payload = await fetchLastRound();
        const last = payload?.round ?? payload;
        if (last?.result != null && wheel) {
          const pose =
            wheel.poseForResult?.(last.result) ??
            idlePoseForResult(wheel.pocketCenter(last.result));
          wheel.setPose(pose);
          showResult(last.result);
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
    authoritativeResult = null;
    winBanner.hidden = true;
    winBanner.classList.remove("is-win", "is-lose");
    winBannerText.textContent = "";
    board.clearWinningNumber();
    wheel.setHighlight(null);
    setStatus("Runde wird abgerechnet …");
    audio.play("spinStart");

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
    chips.resetBets();
    refreshBoardStacks();
    setStatus("");

    const durationMs = Math.min(9500, Math.max(7500, (config.animation?.suggestedSpinMs ?? 3500) + 4200));
    audio.play("ballRoll");

    wheel.setAnimating?.(true);
    try {
      await new Promise((resolve) => {
        const startPose = wheel.getPose?.() ?? {
          wheelAngle: wheel.getWheelAngle?.() ?? 0,
          ballAngle: wheel.getBallAngle?.() ?? 0,
        };
        choreography = createSpinChoreography({
          result: authoritativeResult,
          pocketCenter: (n) => wheel.pocketCenter(n),
          durationMs,
          wheelStartAngle: startPose.wheelAngle,
          ballStartAngle: startPose.ballAngle,
          onUpdate: (pose) => wheel.setPose(pose),
          onEvent: (name) => {
            if (name === "deflect") {
              const now = performance.now();
              if (now - lastDeflectSound > 90) {
                lastDeflectSound = now;
                audio.play("ballDrop");
              }
            } else if (name === "ballDropStart") {
              audio.play("ballDrop");
            } else if (name === "settled") {
              audio.play("ballDrop");
            }
          },
          onDone: resolve,
        });
        choreography.start();
      });
    } finally {
      wheel.setAnimating?.(false);
      choreography = null;
    }

    const net = round.totalPayout - round.totalStake;
    const won = round.totalPayout > 0;
    showResult(authoritativeResult, { banner: true, win: won, net, payout: round.totalPayout });
    if (won) audio.play("win");
    else audio.play("lose");

    const targetCoins = pendingWallet?.coins ?? displayedBalance;
    await animateCount(balanceValue, displayedBalance, targetCoins, 750);
    displayedBalance = targetCoins;
    applySession({ user: { username: getPlayer().name }, wallet: pendingWallet });
    pendingWallet = null;

    await sleep(config.animation?.suggestedSettleMs ?? 700);
    setPhase("result");
    updateStakeInfo();
  }

  spinBtn.addEventListener("click", () => {
    void runSpin();
  });

  void boot();

  const observer = new MutationObserver(() => {
    if (!document.body.contains(view)) {
      observer.disconnect();
      unsubPlayer();
      wheel?.destroy?.();
      choreography?.cancel?.();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  return view;
}
