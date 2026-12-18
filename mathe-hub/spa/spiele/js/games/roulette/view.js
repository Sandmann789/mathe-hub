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
import { applyRouletteTheme } from "./theme.js";
import {
  loadAssetManifest,
  resolveAsset,
  createFeltPlaceholderDataUrl,
  pickBackdropPath,
} from "./assets.js";
import { createChipController } from "./chips.js";
import { createRouletteBoard } from "./board.js";
import { createWheel2d } from "./wheel2d.js";
import { createSpinChoreography } from "./choreography.js";
import { createRouletteAudio } from "./audio.js";
import {
  QUALITY,
  loadStoredQuality,
  resolveQuality,
  storeQuality,
  tryCreateWheel3d,
} from "./graphics-quality.js";

const GAME_ID = "roulette";
const NOTICE = "Spielgeld – kein Echtgeld, keine Gewinne mit Geldwert";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function animateCount(el, from, to, durationMs = 700) {
  const start = performance.now();
  return new Promise((resolve) => {
    function frame(now) {
      const t = Math.min(1, (now - start) / durationMs);
      const value = Math.round(from + (to - from) * t);
      el.textContent = formatAmount(value);
      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}

/** Roulette-Hauptansicht (SPA-Seite). */
export function createRouletteView() {
  const game = CASINO_GAMES.find((entry) => entry.id === GAME_ID);
  setCasinoColors(game?.colors ?? { top: "#0a5c3a", bottom: "#2a2410" });

  const view = createNode("section", "roulette-view");
  applyRouletteTheme(view);

  const backButton = createNode("button", "rou-back layered layered-button", "‹ Zurück");
  backButton.type = "button";
  backButton.addEventListener("click", () => navigateTo("casino"));

  const title = createNode("h1", "rou-title", game?.name ?? "Roulette");
  const notice = createNode("p", "rou-notice", NOTICE);
  notice.setAttribute("role", "note");

  const balanceWrap = createNode("div", "rou-balance");
  balanceWrap.append(createNode("span", "rou-balance-label", "Guthaben"));
  const balanceValue = createNode("span", "rou-balance-value", formatAmount(getPlayer().currencies.coins ?? 0));
  balanceWrap.append(balanceValue);

  const header = createNode("header", "rou-header");
  header.append(backButton, title, balanceWrap);

  const status = createNode("div", "rou-status", "");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  const winBanner = createNode("div", "rou-win-banner");
  winBanner.hidden = true;
  const winBannerText = createNode("span", "rou-win-banner-text");
  const winFx = createNode("div", "rou-win-fx");
  winBanner.append(winBannerText, winFx);

  const wheelHost = createNode("div", "rou-wheel-host");
  const skipBtn = createNode("button", "rou-skip-btn", "Überspringen");
  skipBtn.type = "button";
  skipBtn.hidden = true;

  const qualitySelect = createNode("select", "rou-quality");
  qualitySelect.setAttribute("aria-label", "Grafikqualität");
  for (const [value, label] of [
    ["auto", "Auto"],
    [QUALITY.HIGH, "Hoch (3D)"],
    [QUALITY.MEDIUM, "Mittel"],
    [QUALITY.LOW, "Niedrig (2D)"],
  ]) {
    const opt = createNode("option", "", label);
    opt.value = value;
    qualitySelect.append(opt);
  }
  qualitySelect.value = loadStoredQuality();

  const muteBtn = createNode("button", "rou-mute-btn", "Ton");
  muteBtn.type = "button";
  muteBtn.setAttribute("aria-pressed", "false");

  const controlsTop = createNode("div", "rou-controls-top");
  controlsTop.append(qualitySelect, muteBtn, skipBtn);

  const boardHost = createNode("div", "rou-board-host");
  const chipHost = createNode("div", "rou-chip-host");

  const spinBtn = createNode("button", "rou-spin-btn layered layered-button", "Drehen");
  spinBtn.type = "button";
  spinBtn.disabled = true;

  const stakeInfo = createNode("div", "rou-stake-info", "Einsatz: 0");

  const footer = createNode("footer", "rou-footer");
  footer.append(chipHost, stakeInfo, spinBtn);

  const body = createNode("div", "rou-body");
  body.append(controlsTop, wheelHost, status, winBanner, boardHost);

  view.append(notice, header, body, footer);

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

  let config = null;
  let chips = null;
  let board = null;
  let wheel = null;
  let spinning = false;
  let choreography = null;
  let displayedBalance = getPlayer().currencies.coins ?? 0;
  let pendingWallet = null;

  const unsubPlayer = subscribe((player) => {
    // Während Spin: Balance erst nach Animation aktualisieren
    if (spinning || pendingWallet) return;
    displayedBalance = player.currencies.coins ?? 0;
    balanceValue.textContent = formatAmount(displayedBalance);
  });

  function setStatus(text) {
    status.textContent = text || "";
  }

  function updateStakeInfo() {
    const total = chips?.totalStake() ?? 0;
    stakeInfo.textContent = `Einsatz: ${formatAmount(total)}`;
    spinBtn.disabled = spinning || total <= 0;
  }

  function refreshBoardStacks() {
    board?.refreshStacks(
      (key) => chips.getAmountOnKey(key),
      (amount) => chips.buildStackNode(amount),
    );
  }

  async function initWheel() {
    if (wheel?.destroy) wheel.destroy();
    wheel = null;
    wheelHost.replaceChildren();

    const quality = resolveQuality(qualitySelect.value);
    const assets = config?._assets;
    const coneUrl = assets
      ? await resolveAsset([
          assets.wheel?.center,
          assets.wheel?.coneHub,
          "wheel/wheel_center.webp",
          "wheel/cone-hub.webp",
        ])
      : null;
    const woodUrl = assets
      ? await resolveAsset([assets.wheel?.wood, assets.textures?.mahogany, "wheel/wheel_wood.webp"])
      : null;

    if (quality === QUALITY.HIGH) {
      wheel = await tryCreateWheel3d(wheelHost, { wheelOrder: config?.wheelOrder });
    }
    if (!wheel) {
      wheel = createWheel2d(wheelHost, {
        wheelOrder: config?.wheelOrder,
        coneTextureUrl: coneUrl,
        woodTextureUrl: woodUrl,
      });
    }
  }

  qualitySelect.addEventListener("change", () => {
    storeQuality(qualitySelect.value);
    if (!spinning) void initWheel();
  });

  skipBtn.addEventListener("click", () => {
    choreography?.skip();
  });

  async function boot() {
    setStatus("Lade Tisch …");
    try {
      const [cfg, manifest] = await Promise.all([fetchRouletteConfig(), loadAssetManifest()]);
      config = cfg;
      config._assets = manifest;

      const feltUrl = (await resolveAsset(manifest.textures?.felt)) || createFeltPlaceholderDataUrl();
      view.style.setProperty("--rou-felt-image", `url("${feltUrl}")`);

      const applyBackdrop = async () => {
        const portrait = window.matchMedia("(max-width: 720px), (orientation: portrait)").matches;
        const backdropRel = pickBackdropPath(manifest, portrait);
        const salon = await resolveAsset([
          backdropRel,
          portrait ? manifest.ui?.salonBackdropPortrait : manifest.ui?.salonBackdrop,
        ]);
        if (salon) view.style.setProperty("--rou-backdrop", `url("${salon}")`);
      };
      await applyBackdrop();
      const mq = window.matchMedia("(max-width: 720px), (orientation: portrait)");
      mq.addEventListener?.("change", () => {
        void applyBackdrop();
      });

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

      const panelUrl = await resolveAsset([manifest.ui?.panelFrame, "ui/panel_frame.webp"]);
      if (panelUrl) view.style.setProperty("--rou-panel-frame", `url("${panelUrl}")`);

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
          updateStakeInfo();
          refreshBoardStacks();
        },
      });
      chipHost.replaceChildren(chips.tray, chips.actions);

      board = createRouletteBoard({
        multipliers: cfg.payoutMultipliers,
        onPlace: (spot) => {
          void audio.unlock();
          const result = chips.placeOnSpot(spot.type, spot.numbers);
          if (!result.ok) {
            if (result.reason === "spot_max") setStatus("Maximaler Einsatz auf diesem Feld erreicht.");
            else if (result.reason === "round_max") setStatus("Maximaler Gesamteinsatz erreicht.");
            else setStatus("Einsatz nicht möglich.");
            return;
          }
          audio.play("chipPlace");
          setStatus("");
          refreshBoardStacks();
        },
      });
      boardHost.replaceChildren(board.root);

      await initWheel();

      // Letzte Runde nach Reload anzeigen – ohne neue Auslosung/Animation
      try {
        const payload = await fetchLastRound();
        const last = payload?.round ?? payload;
        if (last?.result != null) {
          wheel.setPose?.({
            wheelRotation: 0,
            ballRotation: wheel.pocketAngle?.(last.result) ?? 0,
            ballRadius: 0.42,
          });
          wheel.setHighlight?.(last.result);
          board.setWinningNumber(last.result);
          winBanner.hidden = false;
          winBanner.classList.remove("is-win");
          winBannerText.textContent = `Letzte Zahl: ${last.result}`;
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
      updateStakeInfo();
    } catch (error) {
      setStatus(error.message || "Roulette konnte nicht geladen werden.");
      spinBtn.disabled = true;
    }
  }

  async function runSpin() {
    if (spinning || !chips || !wheel || !config) return;
    const bets = chips.getBetsArray();
    if (bets.length === 0) return;

    const balance = getPlayer().currencies.coins ?? 0;
    const stake = chips.totalStake();
    if (stake > balance) {
      setStatus("Nicht genug Guthaben.");
      return;
    }

    spinning = true;
    winBanner.hidden = true;
    winBanner.textContent = "";
    board.clearWinningNumber();
    chips.setDisabled(true);
    board.setDisabled(true);
    spinBtn.disabled = true;
    skipBtn.hidden = false;
    setStatus("Runde wird abgerechnet …");
    audio.play("spinStart");

    // Sofort optisch Einsatz abziehen (Server bestätigt gleich)
    displayedBalance = balance - stake;
    balanceValue.textContent = formatAmount(displayedBalance);

    let round;
    try {
      round = await playRoulette({
        bets,
        idempotencyKey: createIdempotencyKey(),
      });
    } catch (error) {
      spinning = false;
      chips.setDisabled(false);
      board.setDisabled(false);
      skipBtn.hidden = true;
      updateStakeInfo();
      // Balance neu vom Server
      try {
        const session = await fetchSession();
        applySession(session);
        displayedBalance = session.wallet?.coins ?? getPlayer().currencies.coins;
        balanceValue.textContent = formatAmount(displayedBalance);
      } catch {
        displayedBalance = getPlayer().currencies.coins ?? 0;
        balanceValue.textContent = formatAmount(displayedBalance);
      }
      setStatus(error.message || "Spin fehlgeschlagen.");
      return;
    }

    pendingWallet = round.wallet;
    chips.rememberRound(bets);
    // Chips einsammeln (optisch), ohne Undo-History
    chips.resetBets();
    refreshBoardStacks();
    setStatus("");

    const durationMs = Math.min(
      10000,
      Math.max(7000, (config.animation?.suggestedSpinMs ?? 3500) + 4500),
    );

    audio.play("spinStart");
    audio.play("ballRoll");
    await new Promise((resolve) => {
      choreography = createSpinChoreography({
        result: round.result,
        pocketAngle: (n) => wheel.pocketAngle(n),
        durationMs,
        onUpdate: (pose) => wheel.setPose(pose),
        onDone: resolve,
      });
      choreography.start();
    });
    choreography = null;
    skipBtn.hidden = true;
    audio.play("ballDrop");

    wheel.setHighlight?.(round.result);
    board.setWinningNumber(round.result);

    const net = round.totalPayout - round.totalStake;
    if (round.totalPayout > 0) {
      audio.play("win");
      winBanner.hidden = false;
      winBannerText.textContent =
        net > 0
          ? `Gewinn +${formatAmount(round.totalPayout)} (Zahl ${round.result})`
          : `Einsatz zurück · Zahl ${round.result}`;
      winBanner.classList.add("is-win");
    } else {
      audio.play("lose");
      winBanner.hidden = false;
      winBannerText.textContent = `Keine Treffer · Zahl ${round.result}`;
      winBanner.classList.remove("is-win");
    }

    // Balance-Count-up erst nach Animation
    const targetCoins = pendingWallet?.coins ?? displayedBalance;
    await animateCount(balanceValue, displayedBalance, targetCoins, 800);
    displayedBalance = targetCoins;
    applySession({ user: { username: getPlayer().name }, wallet: pendingWallet });
    pendingWallet = null;

    await sleep(config.animation?.suggestedSettleMs ?? 800);

    spinning = false;
    chips.setDisabled(false);
    board.setDisabled(false);
    updateStakeInfo();
  }

  spinBtn.addEventListener("click", () => {
    void runSpin();
  });

  void boot();

  // Cleanup-Hook: wenn die Seite ersetzt wird, Listener lösen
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
