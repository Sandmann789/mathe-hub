import { createNode } from "../../core/dom.js";
import { formatAmount } from "../../core/format.js";
import { createBar, createStripeBack, setBarFill } from "./bar.js";
import { BIOMES, PRESTIGE } from "./config.js";
import { createIcon } from "./icon.js";
import { getPrestigeInfo } from "./state.js";

const SPARKLES = [
  { x: 6, y: 10, size: 5, duration: 2.6, delay: 0 },
  { x: 88, y: 8, size: 4.2, duration: 3.1, delay: 0.7 },
  { x: 16, y: 40, size: 3.4, duration: 2.2, delay: 1.3 },
  { x: 80, y: 36, size: 5.4, duration: 2.9, delay: 0.3 },
  { x: 93, y: 56, size: 3.2, duration: 2.4, delay: 1.7 },
  { x: 3, y: 60, size: 4, duration: 3.3, delay: 1 },
  { x: 42, y: 5, size: 3.2, duration: 2.7, delay: 1.9 },
  { x: 60, y: 50, size: 3.8, duration: 2.3, delay: 0.5 },
  { x: 30, y: 78, size: 3.6, duration: 3, delay: 0.9 },
  { x: 72, y: 82, size: 4.4, duration: 2.5, delay: 1.5 },
];

function createChip(label) {
  const node = createNode("div", "gd-prestige-chip");
  const name = createNode("span", "gd-prestige-chip-label text-outline", label);
  const value = createNode("span", "gd-prestige-chip-value text-outline");
  node.append(name, value);
  return { node, value };
}

function createList(title, items, kind) {
  const node = createNode("div", `gd-prestige-list is-${kind}`);
  const pills = createNode("div", "gd-prestige-pills");
  for (const item of items) pills.append(createNode("span", "gd-prestige-item text-outline", item));
  node.append(createNode("span", "gd-prestige-list-title text-outline", title), pills);
  return node;
}

function createButton(label, className, withStripes = false) {
  const button = createNode("button", `gd-prestige-btn ${className}`);
  button.type = "button";
  if (withStripes) button.append(createStripeBack("gd-prestige-back"));
  button.append(createNode("span", "gd-prestige-btn-label text-outline", label));
  return button;
}

export function createPrestigeButton(onOpen) {
  const node = createNode("button", "gd-prestige-button");
  node.type = "button";
  node.append(
    createIcon("stars", "gd-icon gd-prestige-button-icon"),
    createNode("span", "gd-prestige-button-label text-outline", PRESTIGE.openLabel),
  );
  node.addEventListener("click", onOpen);

  function refresh() {
    node.classList.toggle("is-ready", getPrestigeInfo().available);
  }

  refresh();
  return { node, refresh };
}

export function createPrestigeMenu(onConfirm, onViewTree) {
  const overlay = createNode("div", "gd-prestige");
  overlay.hidden = true;
  const card = createNode("section", "gd-prestige-card");

  const sparkles = SPARKLES.map((entry) => {
    const spark = createNode("span", "gd-prestige-spark");
    spark.style.setProperty("--x", `${entry.x}%`);
    spark.style.setProperty("--y", `${entry.y}%`);
    spark.style.setProperty("--size", entry.size);
    spark.style.setProperty("--duration", `${entry.duration}s`);
    spark.style.setProperty("--delay", `${entry.delay}s`);
    return spark;
  });

  const title = createNode("span", "gd-prestige-title text-outline", PRESTIGE.title);
  const subtitle = createNode("span", "gd-prestige-subtitle text-outline", PRESTIGE.subtitle);

  const starWrap = createNode("div", "gd-prestige-star-wrap");
  starWrap.append(createNode("div", "gd-prestige-rays"), createIcon("stars", "gd-icon gd-prestige-star"));
  const gain = createNode("span", "gd-prestige-gain text-outline");
  const gainBox = createNode("div", "gd-prestige-gain-box");
  gainBox.append(gain, createNode("span", "gd-prestige-gain-label text-outline", PRESTIGE.gainLabel));
  const hero = createNode("div", "gd-prestige-hero");
  hero.append(starWrap, gainBox);

  const chips = createNode("div", "gd-prestige-chips");
  const starsChip = createChip("Sterne gesamt");
  const countChip = createChip("Prestiges");
  const depthChip = createChip("Tiefste Tiefe");
  chips.append(starsChip.node, countChip.node, depthChip.node);

  const need = createNode("div", "gd-prestige-need");
  const needText = createNode("span", "gd-prestige-need-text text-outline");
  const needBar = createBar("gd-prestige-bar");
  need.append(needText, needBar.node);

  const lists = createNode("div", "gd-prestige-lists");
  lists.append(
    createList(PRESTIGE.resetTitle, PRESTIGE.resets, "reset"),
    createList(PRESTIGE.keepTitle, PRESTIGE.keeps, "keep"),
  );

  const closeButton = createButton(PRESTIGE.closeLabel, "is-close");
  const treeButton = createButton(PRESTIGE.treeLabel, "is-close");
  const doButton = createButton(PRESTIGE.doLabel, "is-main", true);
  const actions = createNode("div", "gd-prestige-actions");
  actions.append(closeButton, treeButton, doButton);

  const question = createNode("span", "gd-prestige-question text-outline", PRESTIGE.confirmQuestion);
  const noButton = createButton(PRESTIGE.confirmNo, "is-close");
  const yesButton = createButton(PRESTIGE.confirmYes, "is-main", true);
  const confirmButtons = createNode("div", "gd-prestige-actions");
  confirmButtons.append(noButton, yesButton);
  const confirm = createNode("div", "gd-prestige-confirm");
  confirm.hidden = true;
  confirm.append(question, confirmButtons);

  card.append(...sparkles, title, subtitle, hero, chips, need, lists, actions, confirm);
  overlay.append(card);

  function showConfirm(visible) {
    confirm.hidden = !visible;
    actions.hidden = visible;
  }

  function refresh() {
    const info = getPrestigeInfo();
    gain.textContent = `+${formatAmount(info.stars)}`;
    starsChip.value.textContent = formatAmount(info.totalStars);
    countChip.value.textContent = formatAmount(info.count);
    depthChip.value.textContent = `${formatAmount(info.depth)} m`;
    need.hidden = info.available;
    if (!info.available) {
      needText.textContent = `Erreiche ${BIOMES[PRESTIGE.minBiome].name} (Tiefe ${formatAmount(PRESTIGE.minDepth)} m)`;
      setBarFill(needBar, Math.min(1, info.depth / PRESTIGE.minDepth));
      needBar.text.textContent = `${formatAmount(info.depth)} m / ${formatAmount(PRESTIGE.minDepth)} m`;
    }
    doButton.disabled = !info.available;
    overlay.classList.toggle("is-ready", info.available);
  }

  function open() {
    showConfirm(false);
    refresh();
    overlay.hidden = false;
  }

  function close() {
    overlay.hidden = true;
    showConfirm(false);
  }

  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) close();
  });
  closeButton.addEventListener("click", close);
  doButton.addEventListener("click", () => showConfirm(true));
  noButton.addEventListener("click", () => showConfirm(false));
  treeButton.addEventListener("click", () => {
    close();
    onViewTree();
  });
  yesButton.addEventListener("click", () => {
    close();
    onConfirm();
  });

  return { node: overlay, open, close, refresh };
}