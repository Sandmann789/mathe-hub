import { createNode } from "../../core/dom.js";
import { navigateTo } from "../../core/router.js";
import { formatAmount } from "../../core/format.js";
import { createBar, setBarFill } from "./bar.js";
import { drawBlockCracks } from "./block-cracks.js";
import {
  BACKDROP,
  BANNER,
  BIOMES,
  BLOCKS_PER_ORE,
  BOSS,
  CRACKS,
  DAMAGE_POPUP,
  GRID_SIZE,
  HIT,
  HUD_PLATES,
  PANEL_TABS,
  PARTICLES,
  STRIPES,
} from "./config.js";
import { createDepthMeter } from "./depth-meter.js";
import { createIcon } from "./icon.js";
import { BIOME_OFFSETS, ORES, getBlockHp, getBossShards, getCrackStage } from "./logic.js";
import { createSidePanel } from "./panel.js";
import { drawBlockTexture } from "./pixel-block.js";
import { createUpgradesView } from "./upgrades-view.js";
import {
  buyBiome,
  cancelBoss,
  gameState,
  getNextBiomeCost,
  hit,
  isBossAvailable,
  startBoss,
  tickBoss,
} from "./state.js";

const BREAK_FRAMES = [{ transform: "scale(1.14)" }, { transform: "scale(1)" }];
const SHOCK_FRAMES = [
  { opacity: 0.9, transform: "scale(0.7)" },
  { opacity: 0, transform: "scale(1.5)" },
];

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

function createCanvas(className, size) {
  const canvas = createNode("canvas", className);
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function createPlate(plate) {
  const node = createNode("div", "gd-card gd-plate");
  node.style.setProperty("--accent", plate.accent);
  const value = createNode("span", "gd-plate-value text-outline", "0");
  const text = createNode("div", "gd-plate-text");
  text.append(createNode("span", "gd-plate-label text-outline", plate.label), value);
  node.append(createIcon(plate.icon, "gd-icon gd-plate-icon"), text);
  return { node, value, id: plate.id };
}

function createActionButton(className, iconName) {
  const node = createNode("button", `gd-btn gd-action ${className}`);
  node.type = "button";
  const label = createNode("span", "gd-action-label text-outline");
  const sub = createNode("span", "gd-action-sub text-outline");
  const text = createNode("span", "gd-action-text");
  text.append(label, sub);
  if (iconName) node.append(createIcon(iconName, "gd-icon gd-action-icon"));
  node.append(text);
  return { node, label, sub };
}

export function createGoldDiggerView() {
  const view = createNode("section", "gold-digger");
  view.style.setProperty("--particle-size", `calc(var(--u) * ${PARTICLES.size})`);
  view.style.setProperty("--stripe-height", `calc(var(--u) * ${STRIPES.height})`);
  view.style.setProperty("--stripe-speed", `${STRIPES.speed}s`);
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

  const backButton = createNode("button", "gd-btn gd-back text-outline", "‹ Zurück");
  backButton.type = "button";
  backButton.addEventListener("click", () => navigateTo("games"));
  const depth = createDepthMeter();
  const side = createNode("div", "gd-side");
  side.append(backButton, depth.node);

  const plates = HUD_PLATES.map(createPlate);
  const hud = createNode("div", "gd-hud");
  hud.append(...plates.map((plate) => plate.node));

  const caption = createNode("span", "gd-caption text-outline");
  const oreName = createNode("h2", "gd-ore-name text-outline");
  const titleBox = createNode("div", "gd-title-box");
  titleBox.append(caption, oreName);

  const textureCanvas = createCanvas("gd-canvas", GRID_SIZE);
  const crackCanvas = createCanvas("gd-canvas", CRACKS.resolution);
  const textureContext = textureCanvas.getContext("2d");
  const crackContext = crackCanvas.getContext("2d");
  const flash = createNode("div", "gd-flash");
  const particles = Array.from({ length: PARTICLES.poolSize }, () => createNode("span", "gd-particle"));
  const particleLayer = createNode("div", "gd-layer");
  particleLayer.append(...particles);
  const popups = Array.from({ length: DAMAGE_POPUP.poolSize }, () => createNode("span", "gd-popup"));
  const popupLayer = createNode("div", "gd-layer");
  popupLayer.append(...popups);
  const block = createNode("div", "gd-block");
  block.append(textureCanvas, crackCanvas, flash, particleLayer, popupLayer);
  const glow = createNode("div", "gd-glow");
  const shock = createNode("div", "gd-shock");
  const blockWrap = createNode("div", "gd-block-wrap");
  blockWrap.append(glow, block, shock);

  const hp = createBar("gd-hp");
  const progress = createBar("gd-progress");
  const progressWrap = createNode("div", "gd-progress-wrap");
  progressWrap.append(progress.node);
  const bossBadge = createNode("div", "gd-boss-badge");
  bossBadge.append(createIcon("boss", "gd-icon gd-boss-icon"), createNode("span", "gd-boss-badge-text text-outline", "BOSS"));
  const progressRow = createNode("div", "gd-progress-row");
  progressRow.append(progressWrap, bossBadge);
  const timer = createBar("gd-timer");
  timer.node.hidden = true;

  const bossButton = createActionButton("gd-boss", "boss");
  const biomeButton = createActionButton("gd-biome-buy", null);
  const gateNote = createNode("p", "gd-gate-note text-outline", "Alle Biome geschafft. Mehr kommt bald.");
  const controls = createNode("div", "gd-controls");
  controls.append(bossButton.node, biomeButton.node, gateNote);

  const scene = createNode("section", "gd-scene");
  scene.append(hud, titleBox, blockWrap, hp.node, progressRow, timer.node, controls);

  const panel = createSidePanel();
  const upgradeViews = [];
  for (const tab of PANEL_TABS) {
    const body = panel.getBody(tab.id);
    const upgradesView = createUpgradesView(tab.id, () => renderAll());
    if (upgradesView) {
      body.append(upgradesView.node);
      upgradeViews.push(upgradesView);
    } else {
      body.append(createNode("p", "gd-panel-note", tab.placeholder));
    }
  }

  const root = createNode("div", "gd-root");
  root.append(side, scene, panel.node);
  const banner = createNode("div", "gd-banner text-outline");
  view.append(backdrop, root, banner);

  const nextPopup = createCycle(popups);
  const nextParticle = createCycle(particles);

  let renderedBiome = -1;
  let textureSeed = -1;
  let crackStage = -1;
  let frameId = null;
  let lastTime = 0;

  function applyBiome(biomeIndex) {
    const biome = BIOMES[biomeIndex];
    view.style.setProperty("--biome-top", biome.background.top);
    view.style.setProperty("--biome-bottom", biome.background.bottom);
    backdropImage.style.backgroundImage = biome.backdrop ? `url("${biome.backdrop}")` : "none";
    renderedBiome = biomeIndex;
  }

  function showPopup(text, xPercent, yPercent, isCash) {
    const node = nextPopup();
    node.textContent = text;
    node.className = isCash ? "gd-popup gd-popup-cash text-outline" : "gd-popup text-outline";
    node.style.left = `${xPercent.toFixed(1)}%`;
    node.style.top = `${yPercent.toFixed(1)}%`;
    const tilt = (isCash ? 0 : randomBetween(-10, 10)).toFixed(1);
    const rise = DAMAGE_POPUP.rise;
    cancelAnimations(node);
    node.animate(
      [
        { opacity: 1, transform: `translate(-50%, -50%) scale(0.6) rotate(${tilt}deg)` },
        { opacity: 1, transform: `translate(-50%, -${rise * 0.4}cqmin) scale(1.25) rotate(${tilt}deg)`, offset: 0.25 },
        { opacity: 0, transform: `translate(-50%, -${rise}cqmin) scale(1) rotate(${tilt}deg)` },
      ],
      { duration: DAMAGE_POPUP.duration, easing: "ease-out" },
    );
  }

  function spawnParticles(count, xPercent, yPercent) {
    const ore = ORES[gameState.oreIndex];
    const colors = [ore.base, ore.dark, ore.light, ore.fleck];
    for (let index = 0; index < count; index += 1) {
      const node = nextParticle();
      node.style.left = `${xPercent.toFixed(1)}%`;
      node.style.top = `${yPercent.toFixed(1)}%`;
      node.style.background = colors[Math.floor(Math.random() * colors.length)];
      const dx = randomBetween(-PARTICLES.spread, PARTICLES.spread);
      const rise = randomBetween(PARTICLES.rise * 0.4, PARTICLES.rise);
      const fall = randomBetween(rise, PARTICLES.fall);
      const spin = randomBetween(-240, 240);
      cancelAnimations(node);
      node.animate(
        [
          { opacity: 1, transform: "translate(0, 0) rotate(0deg)" },
          { opacity: 1, transform: `translate(${dx * 0.6}cqmin, -${rise}cqmin) rotate(${spin / 2}deg)`, offset: 0.4 },
          { opacity: 0, transform: `translate(${dx}cqmin, ${fall}cqmin) rotate(${spin}deg)` },
        ],
        { duration: PARTICLES.duration, easing: "ease-in" },
      );
    }
  }

  function showBanner(text) {
    banner.textContent = text;
    cancelAnimations(banner);
    banner.animate(
      [
        { opacity: 0, transform: "translate(-50%, 0) scale(0.8)" },
        { opacity: 1, transform: "translate(-50%, 0) scale(1)", offset: 0.15 },
        { opacity: 1, transform: "translate(-50%, 0) scale(1)", offset: 0.8 },
        { opacity: 0, transform: "translate(-50%, -2cqmin) scale(1)" },
      ],
      { duration: BANNER.duration },
    );
  }

  function renderHud() {
    for (const plate of plates) plate.value.textContent = formatAmount(gameState[plate.id]);
  }

  function renderStatus() {
    const ore = ORES[gameState.oreIndex];
    if (ore.biomeIndex !== renderedBiome) applyBiome(ore.biomeIndex);
    depth.render();
    const biome = BIOMES[ore.biomeIndex];
    const localIndex = gameState.oreIndex - BIOME_OFFSETS[ore.biomeIndex];
    const boss = gameState.boss;
    const ready = isBossAvailable();
    caption.textContent =
      gameState.gate !== null
        ? `${biome.name} · geschafft`
        : `${biome.name} · Erz ${localIndex + 1} / ${biome.ores.length}`;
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
    const seed = oreIndex * 1000 + (boss ? 999 : gameState.blockNumber);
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
    hp.text.textContent = `${formatAmount(Math.max(0, currentHp))} / ${formatAmount(maxHp)}`;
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
    bossButton.node.disabled = !isBossAvailable();
    if (boss) {
      bossButton.label.textContent = "Boss läuft";
      bossButton.sub.textContent = "";
    } else if (gate !== null) {
      bossButton.label.textContent = "Boss besiegt";
      bossButton.sub.textContent = "";
    } else if (isBossAvailable()) {
      bossButton.label.textContent = "Boss starten";
      bossButton.sub.textContent = `+${formatAmount(getBossShards(gameState.oreIndex))} Splitter`;
    } else {
      bossButton.label.textContent = `Boss ab Block ${BLOCKS_PER_ORE}`;
      bossButton.sub.textContent = "";
    }
    progressRow.hidden = Boolean(boss);
    timer.node.hidden = !boss;
    if (boss) renderTimer();
    biomeButton.node.hidden = gate !== "biome";
    gateNote.hidden = gate !== "end";
    if (gate === "biome") {
      const cost = getNextBiomeCost();
      biomeButton.label.textContent = `${BIOMES[gameState.unlockedBiomes].name} freischalten`;
      biomeButton.sub.textContent = `${formatAmount(cost)} Cash`;
      biomeButton.node.disabled = gameState.cash < cost;
    }
  }

  function renderAll() {
    renderHud();
    renderStatus();
    renderBlock();
    renderControls();
    for (const upgradesView of upgradeViews) upgradesView.refresh();
  }

  function runLoop(time) {
    if (!view.isConnected) {
      cancelBoss();
      frameId = null;
      return;
    }
    const seconds = lastTime ? (time - lastTime) / 1000 : 0;
    lastTime = time;
    const outcome = tickBoss(seconds);
    if (outcome === "running") {
      renderTimer();
      frameId = requestAnimationFrame(runLoop);
      return;
    }
    frameId = null;
    if (outcome === "failed") {
      showBanner("Zeit abgelaufen!");
      renderAll();
    }
  }

  function startLoop() {
    if (frameId !== null) cancelAnimationFrame(frameId);
    lastTime = 0;
    frameId = requestAnimationFrame(runLoop);
  }

  block.addEventListener("pointerdown", (event) => {
    const xPercent = Math.min(100, Math.max(0, (event.offsetX / block.clientWidth) * 100));
    const yPercent = Math.min(100, Math.max(0, (event.offsetY / block.clientHeight) * 100));
    const result = hit();
    showPopup(formatAmount(result.damage), xPercent, yPercent, false);
    flash.animate([{ opacity: HIT.flashOpacity }, { opacity: 0 }], { duration: HIT.flashDuration });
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
    block.style.transformOrigin = "50% 50%";
    block.animate(BREAK_FRAMES, { duration: 200 });
    shock.animate(SHOCK_FRAMES, { duration: 380, easing: "ease-out" });
    spawnParticles(PARTICLES.perBreak, xPercent, yPercent);
    if (result.type === "block-broken") {
      showPopup(`+${formatAmount(result.cash)}`, 50, 8, true);
    } else {
      showBanner(`Boss besiegt! +${formatAmount(result.shards)} Splitter`);
    }
    renderAll();
  });

  bossButton.node.addEventListener("click", () => {
    if (!startBoss()) return;
    renderAll();
    startLoop();
  });

  biomeButton.node.addEventListener("click", () => {
    if (!buyBiome()) return;
    renderAll();
    showBanner(`${BIOMES[gameState.unlockedBiomes - 1].name} freigeschaltet!`);
  });

  renderAll();
  return view;
}