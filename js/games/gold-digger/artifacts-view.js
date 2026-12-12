import { createNode } from "../../core/dom.js";
import { createBar, createStripeBack, setBarFill } from "./bar.js";
import { formatBonus } from "./bonus-text.js";
import { ARTIFACTS, ARTIFACT_BY_ID, ARTIFACT_SETTINGS, RARITY_BY_ID, iconPath } from "./config.js";
import { createIconFromPath } from "./icon.js";
import { getArtifactCardsNeeded } from "./logic.js";
import { toPixels } from "./scale.js";
import {
  equipArtifact,
  getArtifactData,
  getArtifactSlots,
  getEquippedCount,
  isArtifactEquipped,
  unequipArtifact,
} from "./state.js";

const SMALL_FIND_POOL = 4;

const FIND_FRAMES = [
  { opacity: 0, transform: "translate(-50%, -50%) scale(0.3)" },
  { opacity: 1, transform: "translate(-50%, -50%) scale(1.15)", offset: 0.1 },
  { opacity: 1, transform: "translate(-50%, -50%) scale(1)", offset: 0.18 },
  { opacity: 1, transform: "translate(-50%, -50%) scale(1)", offset: 0.85 },
  { opacity: 0, transform: "translate(-50%, -50%) scale(1)" },
];

function createDeniedFrames() {
  const amount = toPixels(1.2);
  return [
    { transform: "translateX(0)" },
    { transform: `translateX(${-amount}px)` },
    { transform: `translateX(${amount}px)` },
    { transform: `translateX(${-amount / 2}px)` },
    { transform: "translateX(0)" },
  ];
}

function createFindNode(className) {
  const node = createNode("div", className);
  const detail = createNode("span", "gd-find-detail text-outline");
  const stage = createNode("div", "gd-find-stage");
  const name = createNode("span", "gd-find-name text-outline");
  node.append(detail, stage, name);
  return { node, detail, stage, name };
}

export function createFindBanner() {
  const big = createFindNode("gd-find is-new");
  const smalls = Array.from({ length: SMALL_FIND_POOL }, () => createFindNode("gd-find"));
  let nextSmall = 0;

  function show(drop) {
    const artifact = ARTIFACT_BY_ID.get(drop.id);
    const rarity = RARITY_BY_ID.get(artifact.rarity);
    let text = "+1";
    if (drop.isNew) text = "NEUES ARTEFAKT!";
    else if (drop.leveledUp) text = `Stufe ${drop.level}!`;
    else if (drop.maxed) text = "MAX";
    let entry = big;
    let left = "50%";
    let top = "50%";
    if (!drop.isNew) {
      entry = smalls[nextSmall];
      nextSmall = (nextSmall + 1) % SMALL_FIND_POOL;
      left = `${(28 + Math.random() * 44).toFixed(1)}%`;
      top = `${(30 + Math.random() * 40).toFixed(1)}%`;
    }
    entry.node.style.setProperty("--rarity", rarity.color);
    entry.node.style.left = left;
    entry.node.style.top = top;
    entry.detail.textContent = text;
    entry.name.textContent = artifact.name;
    entry.stage.replaceChildren(
      createNode("div", "gd-find-rays gd-find-rays-b"),
      createNode("div", "gd-find-rays"),
      createIconFromPath(iconPath("artifacts", artifact.id), "gd-icon gd-find-art"),
    );
    for (const animation of entry.node.getAnimations()) animation.cancel();
    entry.node.animate(FIND_FRAMES, {
      duration: drop.isNew ? ARTIFACT_SETTINGS.newFindDuration : ARTIFACT_SETTINGS.findDuration,
    });
    return rarity.color;
  }

  return { nodes: [big.node, ...smalls.map((entry) => entry.node)], show };
}

export function createArtifactsView(onChange) {
  const node = createNode("div", "gd-artifact-view");
  const headTitle = createNode("span", "gd-artifact-head-title text-outline");
  const headHint = createNode(
    "span",
    "gd-artifact-head-hint text-outline",
    "Tippen zum Ausrüsten oder Ablegen.",
  );
  const head = createNode("div", "gd-artifact-head");
  head.append(headTitle, headHint);
  const grid = createNode("div", "gd-artifacts");

  const entries = ARTIFACTS.map((artifact) => {
    const rarity = RARITY_BY_ID.get(artifact.rarity);
    const back = createStripeBack("gd-artifact-back");
    const tag = createNode("span", "gd-artifact-tag text-outline", rarity.name);
    const equippedTag = createNode("span", "gd-artifact-equipped text-outline", "Ausgerüstet");
    const top = createNode("div", "gd-artifact-top");
    top.append(tag, equippedTag);
    const slot = createNode("span", "gd-artifact-slot");
    slot.append(createIconFromPath(iconPath("artifacts", artifact.id), "gd-icon gd-artifact-art"));
    const name = createNode("span", "gd-artifact-name text-outline", artifact.name);
    const level = createNode("span", "gd-artifact-level text-outline");
    const effect = createNode("span", "gd-artifact-effect text-outline");
    const bar = createBar("gd-artifact-bar");

    const card = createNode("button", "gd-artifact");
    card.type = "button";
    card.style.setProperty("--rarity", rarity.color);
    card.append(back, top, slot, name, level, effect, bar.node);

    card.addEventListener("click", () => {
      if (!getArtifactData(artifact.id)) return;
      if (isArtifactEquipped(artifact.id)) {
        unequipArtifact(artifact.id);
        onChange();
        return;
      }
      if (!equipArtifact(artifact.id)) {
        card.animate(createDeniedFrames(), { duration: 260 });
        return;
      }
      onChange();
    });

    grid.append(card);
    return { artifact, card, equippedTag, level, effect, bar };
  });

  function refresh() {
    headTitle.textContent = `Ausgerüstet: ${getEquippedCount()} / ${getArtifactSlots()}`;
    for (const entry of entries) {
      const { artifact, card, equippedTag, level, effect, bar } = entry;
      const data = getArtifactData(artifact.id);
      const owned = data !== null;
      const equipped = owned && isArtifactEquipped(artifact.id);
      card.classList.toggle("is-locked", !owned);
      card.classList.toggle("is-equipped", equipped);
      equippedTag.hidden = !equipped;
      bar.node.hidden = !owned;
      if (!owned) {
        level.textContent = "Nicht gefunden";
        effect.textContent = `${formatBonus(artifact.format, artifact.perLevel)} ${artifact.label} pro Stufe`;
        continue;
      }
      level.textContent = `Stufe ${data.level}`;
      effect.textContent = `${formatBonus(artifact.format, artifact.perLevel * data.level)} ${artifact.label}`;
      if (data.level >= ARTIFACT_SETTINGS.maxLevel) {
        setBarFill(bar, 1);
        bar.text.textContent = "MAX";
        continue;
      }
      const needed = getArtifactCardsNeeded(data.level);
      setBarFill(bar, data.cards / needed);
      bar.text.textContent = `${data.cards} / ${needed}`;
    }
  }

  node.append(head, grid);
  refresh();
  return { node, refresh };
}