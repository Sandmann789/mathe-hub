import { createNode } from "../../core/dom.js";
import { navigateTo } from "../../core/router.js";
import { formatAmount } from "../../core/format.js";
import { createAmountNode } from "./amount.js";
import { createArtifactSlots } from "./artifact-slots.js";
import { createArtifactsView, createFindBanner } from "./artifacts-view.js";
import { createBar, createStripeBack, setBarFill } from "./bar.js";
import { drawBlockCracks } from "./block-cracks.js";
import { createBuffsView } from "./buffs-view.js";
import {
  BACKDROP,
  BANNER,
  BIOMES,
  BLOCKS_PER_ORE,
  BOSS,
  CURRENCIES,
  DAMAGE_POPUP,
  DESIGN,
  GRID_SIZE,
  HIT,
  HUD_PLATES,
  PANEL_TABS,
  PARTICLES,
  STRIPES,
  WORKER_LOOP,
} from "./config.js";
import { createDepthMeter } from "./depth-meter.js";
import { createIcon } from "./icon.js";
import { ORES, getBlockHp, getBossCrystals, getCrackStage } from "./logic.js";
import { createSidePanel } from "./panel.js";
import { createParticleBurst } from "./particles.js";
import { drawBlockTexture } from "./pixel-block.js";
import { createPrestigeFx } from "./prestige-fx.js";
import { createPrestigeButton, createPrestigeMenu } from "./prestige-menu.js";
import { createPrestigeTree } from "./prestige-tree.js";
import { observeScale, toPixels } from "./scale.js";
import { createUpgradesView } from "./upgrades-view.js";
import { createWorkersView } from "./workers-view.js";
import {
  buyBiome,
  cancelBoss,
  gameState,
  getNextBiomeCost,
  getPrestigeInfo,
  getStat,
  hit,
  isBossAvailable,
  prestige,
  startBoss,
  tickBoss,
  tickWorkers,
} from "./state.js";

const BREAK_FRAMES = [{ transform: "scale(1.14)" }, { transform: "scale(1)" }];
const SHOCK_FRAMES = [
  { opacity: 0.9, transform: "scale(0.7)" },
  { opacity: 0, transform: "scale(1.5)" },
];
const POP_FRAMES = [{ transform: "scale(1)" }, { transform: "scale(1.1)" }, { transform: "scale(1)" }];

const backdropRatios = new Map();

function loadBackdropRatio(url) {
  if (backdropRatios.has(url)) return Promise.resolve(backdropRatios.get(url));
  return new Promise((resolve) => {
    const image = new Image();
    image.addEventListener("load", () => {
      const ratio = image.naturalWidth / image.naturalHeight;
      backdropRatios.set(url, ratio);
      resolve(ratio);
    });
    image.addEventListener("error", () => resolve(0));
    image.src = url;
  });
}

function randomBetween(minimum, maximum) {
  return minimum + Math.random() * (maximum - minimum);
}

function createCycle(nodes) {
  let index = 0;
  return () => {
    const node = nodes[index];
    index = (index + 1) % nodes.length;
    return node;
  };
}

function cancelAnimations(node) {
  for (const animation of node.getAnimations()) animation.cancel();
}

function shake(node) {
  const amount = toPixels(HIT.barShake);
  node.animate(
    [
      { transform: "translateX(0)" },
      { transform: `translateX(${-amount}px)` },
      { transform: `translateX(${amount}px)` },
      { transform: `translateX(${amount * 0.4}px)` },
      { transform: "translateX(0)" },
    ],
    { duration: 140 },
  );
}

function createCanvas(className, size) {
  const canvas = createNode("canvas", className);
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function createPlate(currencyId) {
  const currency = CURRENCIES[currencyId];
  const node = createNode("div", "gd-card gd-plate");
  node.style.setProperty("--accent", currency.accent);
  const value = createNode("span", "gd-plate-value text-outline", "0");
  const text = createNode("div", "gd-plate-text");
  text.append(createNode("span", "gd-plate-label text-outline", currency.name), value);
  node.append(createIcon(currencyId, "gd-icon gd-plate-icon"), text);
  return { node, value, id: currencyId, last: 0 };
}

function createActionButton(className, iconName) {
  const node = createNode("button", `gd-btn gd-action ${className}`);
  node.type = "button";
  const label = createNode("span", "gd-action-label text-outline");
  const sub = createNode("span", "gd-action-sub text-outline");
  const text = createNode("span", "gd-action-text");
  text.append(label, sub);
  node.append(createStripeBack());
  if (iconName) node.append(createIcon(iconName, "gd-icon gd-action-icon"));
  node.append(text);
  return { node, label, sub };
}

export function createGoldDiggerView() {
  const view = createNode("section", "gold-digger");
  view.style.setProperty("--design-width", String(DESIGN.width));
  view.style.setProperty("--design-height", String(DESIGN.height));
  view.style.setProperty("--stripe-height", `calc(var(--u) * ${STRIPES.height})`);
  view.style.setProperty("--stripe-speed", `${STRIPES.speed}s`);
  view.style.setProperty("--stripe-opacity", String(STRIPES.opacity));
  view.style.setProperty("--dim-top", String(BACKDROP.dimTop));
  view.style.setProperty("--dim-bottom", String(BACKDROP.dimBottom));

  const stripeImage = new Image();
  stripeImage.addEventListener("load", () => {
    view.style.setProperty("--stripe-ratio", String(stripeImage.naturalWidth / stripeImage.naturalHeight));
  });
  stripeImage.src = STRIPES.image;

  const backdropImage = createNode("div", "gd-backdrop-image");
  const backdrop = createNode("div", "gd-backdrop");
  backdrop.append(backdropImage, createNode("div", "gd-backdrop-dim"));

  const backButton = createNode("button", "gd-btn gd-back");
  backButton.type = "button";
  backButton.append(createNode("span", "gd-back-label text-outline", "‹ Zurück"));
  backButton.addEventListener("click", () => navigateTo("games"));
  const depth = createDepthMeter();
  const side = createNode("div", "gd-side");
  side.append(backButton, depth.node);

  const plates = HUD_PLATES.map(createPlate);
  const hud = createNode("div", "gd-hud");
  hud.append(...plates.map((plate) => plate.node));
  const prestigeButton = createPrestigeButton(() => prestigeMenu.open());
  const hudRow = createNode("div", "gd-hud-row");
  hudRow.append(hud, prestigeButton.node);

  const oreName = createNode("h2", "gd-ore-name text-outline");

  const textureCanvas = createCanvas("gd-canvas", GRID_SIZE);
  const crackCanvas = createCanvas("gd-canvas", GRID_SIZE);
  const textureContext = textureCanvas.getContext("2d");
  const crackContext = crackCanvas.getContext("2d");
  const flash = createNode("div", "gd-flash");
  const burst = createParticleBurst(PARTICLES.poolSize);
  const popups = Array.from({ length: DAMAGE_POPUP.poolSize }, () => createNode("span", "gd-popup"));
  const popupLayer = createNode("div", "gd-layer");
  popupLayer.append(...popups);
  const block = createNode("div", "gd-block");
  block.append(textureCanvas, crackCanvas, flash, burst.layer, popupLayer);
  const glow = createNode("div", "gd-glow");
  const shock = createNode("div", "gd-shock");
  const banner = createNode("div", "gd-banner text-outline");
  const findBanner = createFindBanner();
  const artifactSlots = createArtifactSlots(() => renderAll());
  const blockWrap = createNode("div", "gd-block-wrap");
  blockWrap.append(glow, block, shock, banner, ...findBanner.nodes, artifactSlots.floatRow);

  const hp = createBar("gd-hp", true);
  const progress = createBar("gd-progress");
  const progressWrap = createNode("div", "gd-progress-wrap");
  progressWrap.append(progress.node);
  const bossBadge = createNode("div", "gd-boss-badge");
  bossBadge.append(createIcon("boss", "gd-icon gd-boss-icon"), createNode("span", "gd-boss-badge-text text-outline", "BOSS"));
  const progressRow = createNode("div", "gd-progress-row");
  progressRow.append(progressWrap, bossBadge);
  const timer = createBar("gd-timer");
  timer.node.hidden = true;
  const statusSlot = createNode("div", "gd-status-slot");
  statusSlot.append(progressRow, timer.node);

  const bossButton = createActionButton("gd-boss", "boss");
  const biomeButton = createActionButton("gd-biome-buy", null);
  const gateNote = createNode("p", "gd-gate-note text-outline", "Alle Biome geschafft. Mehr kommt bald.");
  const controls = createNode("div", "gd-controls");
  controls.append(bossButton.node, biomeButton.node, gateNote);

  const scene = createNode("section", "gd-scene");
  scene.append(hudRow, oreName, blockWrap, hp.node, statusSlot, controls);

  const panel = createSidePanel();
  const tabViews = [];
  for (const tab of PANEL_TABS) {
    const body = panel.getBody(tab.id);
    const onChange = () => renderAll();
    const tabView =
      tab.id === "workers"
        ? createWorkersView(onChange)
        : tab.id === "crystals"
          ? createBuffsView(onChange)
          : tab.id === "artifacts"
            ? createArtifactsView(onChange)
            : createUpgradesView(tab.id, onChange);
    if (tabView) {
      body.append(tabView.node);
      tabViews.push(tabView);
    } else {
      body.append(createNode("p", "gd-panel-note", tab.placeholder));
    }
  }

  const prestigeTree = createPrestigeTree(() => renderAll());
  const prestigeFx = createPrestigeFx(() => plates.find((plate) => plate.id === "stars").node);
  const prestigeMenu = createPrestigeMenu(runPrestige, () => prestigeTree.open());

  async function runPrestige() {
    const gained = getPrestigeInfo().stars;
    await prestigeFx.play({
      gained,
      apply: () => {
        prestige();
        pendingCash = 0;
        renderDirty = false;
        sinceRender = 0;
        sinceEffect = 0;
        renderAll();
      },
    });
    prestigeTree.open();
  }

  const root = createNode("div", "gd-root");
  root.append(side, scene, panel.node, artifactSlots.strip);
  const stage = createNode("div", "gd-stage");
  stage.append(root);
  view.append(backdrop, stage, prestigeMenu.node, prestigeTree.node, prestigeFx.node);
  observeScale(stage);

  function syncSlotStrip() {
    const tabs = [...panel.node.querySelectorAll(".gd-tab")];
    const active = tabs.findIndex((tab) => tab.classList.contains("is-active"));
    artifactSlots.strip.hidden = PANEL_TABS[active]?.id !== "artifacts";
  }

  new MutationObserver(syncSlotStrip).observe(panel.node.querySelector(".gd-tabs") ?? panel.node, {
    attributes: true,
    attributeFilter: ["class"],
    subtree: true,
  });
  syncSlotStrip();

  const nextPopup = createCycle(popups);

  let renderedBiome = -1;
  let textureSeed = -1;
  let crackStage = -1;
  let lastTime = 0;
  let backdropRatio = 0;
  let pendingCash = 0;
  let renderDirty = false;
  let sinceRender = 0;
  let sinceEffect = 0;

  function layoutBackdrop() {
    const width = view.clientWidth;
    const height = view.clientHeight;
    if (!backdropRatio || !width || !height) {
      backdropImage.style.backgroundSize = "cover";
      return;
    }
    let coverWidth = height * backdropRatio;
    let coverHeight = height;
    if (width / height > backdropRatio) {
      coverWidth = width;
      coverHeight = width / backdropRatio;
    }
    const finalWidth = coverWidth + (width - coverWidth) * BACKDROP.stretch;
    const finalHeight = coverHeight + (height - coverHeight) * BACKDROP.stretch;
    backdropImage.style.backgroundSize = `${finalWidth.toFixed(1)}px ${finalHeight.toFixed(1)}px`;
  }

  new ResizeObserver(layoutBackdrop).observe(view);

  function applyBiome(biomeIndex) {
    const biome = BIOMES[biomeIndex];
    view.style.setProperty("--biome-top", biome.background.top);
    view.style.setProperty("--biome-bottom", biome.background.bottom);
    backdropImage.style.backgroundImage = biome.backdrop ? `url("${biome.backdrop}")` : "none";
    renderedBiome = biomeIndex;
    backdropRatio = 0;
    layoutBackdrop();
    if (!biome.backdrop) return;
    loadBackdropRatio(biome.backdrop).then((ratio) => {
      if (renderedBiome !== biomeIndex) return;
      backdropRatio = ratio;
      layoutBackdrop();
    });
  }

  function showPopup(content, xPercent, yPercent, kind) {
    const node = nextPopup();
    node.className = `gd-popup gd-popup-${kind} text-outline`;
    node.replaceChildren(content);
    node.style.left = `${xPercent.toFixed(1)}%`;
    node.style.top = `${yPercent.toFixed(1)}%`;
    const tilt = (kind === "cash" ? 0 : randomBetween(-10, 10)).toFixed(1);
    const rise = toPixels(DAMAGE_POPUP.rise);
    cancelAnimations(node);
    node.animate(
      [
        { opacity: 1, transform: `translate(-50%, -50%) scale(0.6) rotate(${tilt}deg)` },
        { opacity: 1, transform: `translate(-50%, ${-rise * 0.4}px) scale(1.25) rotate(${tilt}deg)`, offset: 0.25 },
        { opacity: 0, transform: `translate(-50%, ${-rise}px) scale(1) rotate(${tilt}deg)` },
      ],
      { duration: DAMAGE_POPUP.duration, easing: "ease-out" },
    );
  }

  function spawnParticles(count, xPercent, yPercent) {
    const ore = ORES[gameState.oreIndex];
    burst.spawn(PARTICLES, count, xPercent, yPercent, [ore.base, ore.dark, ore.light, ore.fleck]);
  }

  function showBanner(...parts) {
    banner.replaceChildren(...parts);
    cancelAnimations(banner);
    banner.animate(
      [
        { opacity: 0, transform: "translate(-50%, -50%) scale(0.8)" },
        { opacity: 1, transform: "translate(-50%, -50%) scale(1)", offset: 0.15 },
        { opacity: 1, transform: "translate(-50%, -50%) scale(1)", offset: 0.8 },
        { opacity: 0, transform: `translate(-50%, calc(-50% - ${toPixels(2)}px)) scale(1)` },
      ],
      { duration: BANNER.duration },
    );
  }

  function renderHud() {
    for (const plate of plates) {
      const value = gameState[plate.id];
      plate.value.textContent = formatAmount(value);
      if (value !== plate.last) plate.node.animate(POP_FRAMES, { duration: 220 });
      plate.last = value;
    }
  }

  function renderStatus() {
    const ore = ORES[gameState.oreIndex];
    if (ore.biomeIndex !== renderedBiome) applyBiome(ore.biomeIndex);
    depth.render();
    const boss = gameState.boss;
    const ready = isBossAvailable();
    oreName.textContent = boss ? `${ore.name}-Boss` : ore.name;
    blockWrap.classList.toggle("is-boss", Boolean(boss));
    progressWrap.classList.toggle("is-ready", ready);
    bossBadge.classList.toggle("is-ready", ready);
    bossBadge.classList.toggle("is-active", Boolean(boss));
    bossBadge.classList.toggle("is-done", gameState.gate !== null);
  }

  function renderBlock() {
    const boss = gameState.boss;
    const oreIndex = gameState.oreIndex;
    const seed = boss ? boss.seed : gameState.blockSeed;
    if (seed !== textureSeed) {
      drawBlockTexture(textureContext, ORES[oreIndex], seed, Boolean(boss));
      view.style.setProperty("--ore-glow", ORES[oreIndex].fleck);
      textureSeed = seed;
      crackStage = -1;
    }
    const currentHp = boss ? boss.hp : gameState.blockHp;
    const maxHp = boss ? boss.maxHp : getBlockHp(oreIndex, gameState.blockNumber);
    const stageIndex = getCrackStage(currentHp, maxHp);
    if (stageIndex !== crackStage) {
      drawBlockCracks(crackContext, stageIndex, seed);
      crackStage = stageIndex;
    }
    view.classList.toggle("is-boss-fight", Boolean(boss));
    setBarFill(hp, currentHp / maxHp);
    hp.text.textContent = `${formatAmount(Math.ceil(Math.max(0, currentHp)))} / ${formatAmount(maxHp)}`;
    if (boss) return;
    const ready = gameState.blockNumber >= BLOCKS_PER_ORE;
    setBarFill(progress, ready ? 1 : (gameState.blockNumber - currentHp / maxHp) / BLOCKS_PER_ORE);
    progress.text.textContent = ready ? "Boss bereit!" : `Block ${gameState.blockNumber} / ${BLOCKS_PER_ORE}`;
  }

  function renderTimer() {
    const boss = gameState.boss;
    if (!boss) return;
    setBarFill(timer, boss.timeLeft / boss.maxTime);
    timer.node.classList.toggle("is-urgent", boss.timeLeft <= BOSS.urgentTime);
    const text = `${Math.ceil(boss.timeLeft)} s`;
    if (text !== timer.text.textContent) timer.text.textContent = text;
  }

  function renderControls() {
    const boss = gameState.boss;
    const gate = gameState.gate;
    bossButton.node.hidden = gate !== null;
    bossButton.node.disabled = !isBossAvailable();
    if (boss) {
      bossButton.label.textContent = "Boss läuft";
      bossButton.sub.replaceChildren();
    } else if (isBossAvailable()) {
      const reward = Math.max(1, Math.floor(getBossCrystals(gameState.oreIndex) * getStat("crystalGain")));
      bossButton.label.textContent = "Boss starten";
      bossButton.sub.replaceChildren(createAmountNode("crystals", reward, { sign: "+", plain: true }));
    } else {
      bossButton.label.textContent = `Boss ab Block ${BLOCKS_PER_ORE}`;
      bossButton.sub.replaceChildren();
    }
    progressRow.hidden = Boolean(boss);
    timer.node.hidden = !boss;
    if (boss) renderTimer();
    biomeButton.node.hidden = gate !== "biome";
    gateNote.hidden = gate !== "end";
    if (gate === "biome") {
      const cost = getNextBiomeCost();
      biomeButton.label.textContent = `${BIOMES[gameState.unlockedBiomes].name} freischalten`;
      biomeButton.sub.replaceChildren(createAmountNode("cash", cost, { plain: true }));
      biomeButton.node.disabled = gameState.cash < cost;
    }
  }

  function renderAll() {
    renderHud();
    renderStatus();
    renderBlock();
    renderControls();
    artifactSlots.refresh();
    for (const tabView of tabViews) tabView.refresh();
    prestigeButton.refresh();
    if (!prestigeMenu.node.hidden) prestigeMenu.refresh();
  }

  function announceDrop(drop) {
    const color = findBanner.show(drop);
    if (!drop.isNew) return;
    burst.spawn(PARTICLES, PARTICLES.perBreak * 2, 50, 50, [color, "#ffe58a", "#ffffff"]);
    flash.animate([{ opacity: 0.6 }, { opacity: 0 }], { duration: 300 });
    shock.animate(SHOCK_FRAMES, { duration: 600, easing: "ease-out" });
  }

  function playBreak(result, xPercent, yPercent) {
    block.style.transformOrigin = "50% 50%";
    block.animate(BREAK_FRAMES, { duration: 200 });
    shock.animate(SHOCK_FRAMES, { duration: 380, easing: "ease-out" });
    spawnParticles(PARTICLES.perBreak, xPercent, yPercent);
    if (result.type === "block-broken") {
      showPopup(createAmountNode("cash", result.cash, { sign: "+" }), 50, 8, "cash");
      if (result.drop) announceDrop(result.drop);
    } else {
      showBanner(createAmountNode("crystals", result.crystals, { sign: "+" }));
    }
  }

  function playWorkerBreak() {
    block.style.transformOrigin = "50% 50%";
    block.animate(BREAK_FRAMES, { duration: 200 });
    shock.animate(SHOCK_FRAMES, { duration: 380, easing: "ease-out" });
    spawnParticles(PARTICLES.perBreak, randomBetween(25, 75), randomBetween(25, 75));
    showPopup(createAmountNode("cash", pendingCash, { sign: "+" }), 50, 8, "cash");
    pendingCash = 0;
  }

  function applyWork(result, seconds) {
    if (result.type === "boss-won") {
      playBreak(result, 50, 50);
      pendingCash = 0;
      renderDirty = false;
      sinceRender = 0;
      sinceEffect = 0;
      renderAll();
      return;
    }
    if (result.type === "block-broken") {
      pendingCash += result.cash;
      if (result.drop) announceDrop(result.drop);
      renderDirty = true;
    }
    sinceRender += seconds;
    sinceEffect += seconds;
    if (pendingCash > 0 && sinceEffect >= WORKER_LOOP.effectInterval) {
      sinceEffect = 0;
      playWorkerBreak();
    }
    if (sinceRender >= WORKER_LOOP.renderInterval) {
      sinceRender = 0;
      if (renderDirty) renderAll();
      else renderBlock();
      renderDirty = false;
    }
  }

  function runLoop(time) {
    if (!view.isConnected) {
      cancelBoss();
      return;
    }
    let seconds = lastTime ? (time - lastTime) / 1000 : 0;
    lastTime = time;
    if (!prestigeTree.node.hidden || prestigeFx.isPlaying()) {
      requestAnimationFrame(runLoop);
      return;
    }
    if (seconds > WORKER_LOOP.maxStep) seconds = 0;
    const outcome = tickBoss(seconds);
    if (outcome === "running") {
      renderTimer();
    } else if (outcome === "failed") {
      showBanner("Zeit abgelaufen!");
      renderAll();
    }
    const work = tickWorkers(seconds);
    if (work) applyWork(work, seconds);
    requestAnimationFrame(runLoop);
  }

  const attachObserver = new ResizeObserver(() => {
    attachObserver.disconnect();
    lastTime = 0;
    requestAnimationFrame(runLoop);
  });
  attachObserver.observe(view);

  block.addEventListener("pointerdown", (event) => {
    const result = hit();
    if (result.type === "limited") return;
    const xPercent = Math.min(100, Math.max(0, (event.offsetX / block.clientWidth) * 100));
    const yPercent = Math.min(100, Math.max(0, (event.offsetY / block.clientHeight) * 100));
    showPopup(formatAmount(Math.round(result.damage)), xPercent, yPercent, result.crit ? "crit" : "damage");
    flash.animate([{ opacity: result.crit ? HIT.critFlashOpacity : HIT.flashOpacity }, { opacity: 0 }], {
      duration: HIT.flashDuration,
    });
    shake(hp.node);
    if (result.type === "hit") {
      const tilt = randomBetween(-HIT.tilt, HIT.tilt).toFixed(2);
      block.style.transformOrigin = `${xPercent.toFixed(1)}% ${yPercent.toFixed(1)}%`;
      block.animate(
        [
          { transform: "scale(1) rotate(0deg)" },
          { transform: `scale(${HIT.squish}) rotate(${tilt}deg)` },
          { transform: "scale(1) rotate(0deg)" },
        ],
        { duration: 100 },
      );
      spawnParticles(PARTICLES.perHit, xPercent, yPercent);
      renderBlock();
      return;
    }
    playBreak(result, xPercent, yPercent);
    renderAll();
  });

  bossButton.node.addEventListener("click", () => {
    if (!startBoss()) return;
    renderAll();
  });

  biomeButton.node.addEventListener("click", () => {
    if (!buyBiome()) return;
    renderAll();
    showBanner(`${BIOMES[gameState.unlockedBiomes - 1].name} freigeschaltet!`);
  });

  renderAll();
  return view;
}