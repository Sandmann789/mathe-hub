import { createNode } from "../../core/dom.js";
import { formatAmount } from "../../core/format.js";
import { createStripeBack } from "./bar.js";
import { formatBonus } from "./bonus-text.js";
import { createIcon } from "./icon.js";
import { toPixels } from "./scale.js";
import { buyTreeNode, canBuyTreeNode, endTreeShopping, gameState, isTreeNodeBought, isTreeNodeOpen } from "./state.js";
import { STAT_LABELS, TREE_BY_ID, TREE_NODES, TREE_SETTINGS } from "./tree-config.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const POP_FRAMES = [{ transform: "scale(1)" }, { transform: "scale(1.3)" }, { transform: "scale(1.12)" }];
const COLORS = ["#ffe27a", "#ffffff", "#c8a0ff", "#ffb020"];
const DRAG_THRESHOLD = 6;

const CHILDREN = new Map();
for (const node of TREE_NODES) {
  for (const parent of node.parents) {
    if (!CHILDREN.has(parent)) CHILDREN.set(parent, []);
    CHILDREN.get(parent).push(node);
  }
}

const EXTENT = Math.max(...TREE_NODES.map((node) => Math.max(Math.abs(node.x), Math.abs(node.y)))) + 24;

function randomBetween(minimum, maximum) {
  return minimum + Math.random() * (maximum - minimum);
}

function computeDistances() {
  const distance = new Map();
  const queue = [];
  for (const node of TREE_NODES) {
    if (isTreeNodeBought(node.id)) distance.set(node.id, 0);
  }
  for (const node of TREE_NODES) {
    if (!distance.has(node.id) && isTreeNodeOpen(node)) {
      distance.set(node.id, 1);
      queue.push(node);
    }
  }
  while (queue.length > 0) {
    const current = queue.shift();
    for (const child of CHILDREN.get(current.id) ?? []) {
      if (distance.has(child.id)) continue;
      distance.set(child.id, distance.get(current.id) + 1);
      queue.push(child);
    }
  }
  return distance;
}

function describeEffects(node) {
  return node.effects.map((effect) =>
    effect.unlock ? effect.text : `${formatBonus(effect.format, effect.amount)} ${STAT_LABELS[effect.stat]}`,
  );
}

function createHexNode(node) {
  const element = createNode("button", "gd-tree-node");
  element.type = "button";
  element.dataset.id = node.id;
  element.style.setProperty("--x", String(node.x));
  element.style.setProperty("--y", String(node.y));
  const iconSlot = createNode("span", "gd-tree-icon");
  iconSlot.append(createNode("span", "gd-tree-badge text-outline", node.badge));
  const image = new Image();
  image.className = "gd-tree-image";
  image.addEventListener("load", () => iconSlot.replaceChildren(image));
  image.src = `${TREE_SETTINGS.iconFolder}/${node.id}.png`;
  const price = createNode("span", "gd-tree-price");
  price.append(
    createIcon("stars", "gd-icon gd-tree-price-icon"),
    createNode("span", "gd-tree-price-text text-outline", formatAmount(node.cost)),
  );
  element.append(
    createNode("span", "gd-tree-hex gd-tree-base"),
    createNode("span", "gd-tree-hex gd-tree-rim"),
    createNode("span", "gd-tree-hex gd-tree-face"),
    iconSlot,
    createNode("span", "gd-tree-check"),
    price,
  );
  return element;
}

function populateBackground(layer) {
  for (let index = 0; index < 38; index += 1) {
    const dot = createNode("span", "gd-tree-dot");
    dot.style.setProperty("--x", `${randomBetween(0, 100).toFixed(1)}%`);
    dot.style.setProperty("--size", randomBetween(0.6, 2).toFixed(2));
    dot.style.setProperty("--duration", `${randomBetween(14, 30).toFixed(1)}s`);
    dot.style.setProperty("--delay", `${(-randomBetween(0, 30)).toFixed(1)}s`);
    dot.style.setProperty("--color", COLORS[index % COLORS.length]);
    layer.append(dot);
  }
  for (let index = 0; index < 14; index += 1) {
    const spark = createNode("span", "gd-tree-spark");
    spark.style.setProperty("--x", `${randomBetween(2, 98).toFixed(1)}%`);
    spark.style.setProperty("--y", `${randomBetween(2, 98).toFixed(1)}%`);
    spark.style.setProperty("--size", randomBetween(2, 4.6).toFixed(2));
    spark.style.setProperty("--duration", `${randomBetween(2.4, 4.4).toFixed(1)}s`);
    spark.style.setProperty("--delay", `${(-randomBetween(0, 4)).toFixed(1)}s`);
    layer.append(spark);
  }
}

export function createPrestigeTree(onClose) {
  const overlay = createNode("div", "gd-tree");
  overlay.hidden = true;

  const background = createNode("div", "gd-tree-bg");
  populateBackground(background);

  const viewport = createNode("div", "gd-tree-viewport");
  const world = createNode("div", "gd-tree-world");
  const lines = document.createElementNS(SVG_NS, "svg");
  lines.setAttribute("viewBox", `${-EXTENT} ${-EXTENT} ${EXTENT * 2} ${EXTENT * 2}`);
  lines.setAttribute("class", "gd-tree-lines");
  lines.style.left = `calc(var(--u) * ${-EXTENT})`;
  lines.style.top = `calc(var(--u) * ${-EXTENT})`;
  lines.style.width = `calc(var(--u) * ${EXTENT * 2})`;
  lines.style.height = `calc(var(--u) * ${EXTENT * 2})`;
  const lineEntries = [];
  for (const node of TREE_NODES) {
    for (const parentId of node.parents) {
      const parent = TREE_BY_ID.get(parentId);
      const line = document.createElementNS(SVG_NS, "line");
      line.setAttribute("x1", String(parent.x));
      line.setAttribute("y1", String(parent.y));
      line.setAttribute("x2", String(node.x));
      line.setAttribute("y2", String(node.y));
      lines.append(line);
      lineEntries.push({ line, parent, node });
    }
  }
  world.append(lines);
  const elements = new Map();
  for (const node of TREE_NODES) {
    const element = createHexNode(node);
    elements.set(node.id, element);
    world.append(element);
  }
  viewport.append(world);

  const title = createNode("span", "gd-tree-title text-outline", TREE_SETTINGS.title);
  const starsValue = createNode("span", "gd-tree-stars-value text-outline");
  const starsChip = createNode("div", "gd-tree-stars");
  starsChip.append(createIcon("stars", "gd-icon gd-tree-stars-icon"), starsValue);
  const closeButton = createNode("button", "gd-tree-close");
  closeButton.type = "button";
  const closeLabel = createNode("span", "gd-tree-close-label text-outline");
  closeButton.append(closeLabel);
  const top = createNode("div", "gd-tree-top");
  top.append(title, starsChip, closeButton);

  const detailName = createNode("span", "gd-tree-detail-name text-outline");
  const detailText = createNode("span", "gd-tree-detail-text text-outline");
  const detailEffects = createNode("div", "gd-tree-detail-effects");
  const detailState = createNode("span", "gd-tree-detail-state text-outline");
  const buyButton = createNode("button", "gd-tree-buy");
  buyButton.type = "button";
  const buyLabel = createNode("span", "gd-tree-buy-label text-outline");
  const buyCost = createNode("span", "gd-tree-buy-cost");
  buyCost.append(createIcon("stars", "gd-icon gd-tree-buy-icon"), createNode("span", "gd-tree-buy-number text-outline"));
  buyButton.append(createStripeBack("gd-tree-buy-back"), buyLabel, buyCost);
  const detailHint = createNode("span", "gd-tree-hint text-outline");
  const side = createNode("aside", "gd-tree-side");
  side.append(detailHint, detailName, detailText, detailEffects, detailState, buyButton);

  overlay.append(background, viewport, top, side);

  let pan = { x: 0, y: 0 };
  let frame = 0;
  let drag = null;
  let selectedId = null;
  let distances = new Map();

  function applyPan() {
    frame = 0;
    world.style.transform = `translate3d(${pan.x}px, ${pan.y}px, 0)`;
    background.style.transform = `translate3d(${pan.x * 0.12}px, ${pan.y * 0.12}px, 0)`;
  }

  function setPan(x, y) {
    const limit = toPixels(EXTENT);
    pan = { x: Math.max(-limit, Math.min(limit, x)), y: Math.max(-limit, Math.min(limit, y)) };
    if (!frame) frame = requestAnimationFrame(applyPan);
  }

  function getStateText(node) {
    if (isTreeNodeBought(node.id)) return "Gekauft";
    if (!isTreeNodeOpen(node)) {
      const names = node.parents.map((id) => TREE_BY_ID.get(id).name).join(" oder ");
      return `Kaufe zuerst: ${names}`;
    }
    if (!gameState.treeBuyable) return TREE_SETTINGS.hintViewOnly;
    if (gameState.stars < node.cost) return `Dir fehlen ${formatAmount(node.cost - gameState.stars)} Sterne`;
    return "";
  }

  function renderDetail() {
    const node = selectedId ? TREE_BY_ID.get(selectedId) : null;
    detailHint.textContent = gameState.treeBuyable ? TREE_SETTINGS.hintBuy : TREE_SETTINGS.hintViewOnly;
    detailHint.hidden = node !== null;
    for (const part of [detailName, detailText, detailEffects, detailState, buyButton]) part.hidden = node === null;
    if (!node) return;
    detailName.textContent = node.name;
    detailText.textContent = node.description;
    detailEffects.replaceChildren(
      ...describeEffects(node).map((text) => createNode("span", "gd-tree-effect text-outline", text)),
    );
    const bought = isTreeNodeBought(node.id);
    detailState.textContent = getStateText(node);
    detailState.hidden = detailState.textContent === "";
    buyLabel.textContent = bought ? "Gekauft" : "Kaufen";
    buyCost.hidden = bought;
    buyCost.lastChild.textContent = formatAmount(node.cost);
    buyButton.disabled = !canBuyTreeNode(node);
  }

  function refresh() {
    distances = computeDistances();
    starsValue.textContent = formatAmount(gameState.stars);
    for (const node of TREE_NODES) {
      const element = elements.get(node.id);
      const distance = distances.get(node.id) ?? 99;
      element.classList.toggle("is-bought", distance === 0);
      element.classList.toggle("is-available", distance === 1);
      element.classList.toggle("is-affordable", distance === 1 && gameState.treeBuyable && gameState.stars >= node.cost);
      element.classList.toggle("is-next", distance === 2);
      element.classList.toggle("is-far", distance === 3);
      element.classList.toggle("is-hidden", distance >= 4);
      element.classList.toggle("is-selected", node.id === selectedId);
    }
    for (const { line, parent, node } of lineEntries) {
      const child = distances.get(node.id) ?? 99;
      let state = "is-hidden";
      if (child === 0 && distances.get(parent.id) === 0) state = "is-lit";
      else if (child <= 1) state = "is-open";
      else if (child === 2) state = "is-next";
      else if (child === 3) state = "is-far";
      line.setAttribute("class", `gd-tree-line ${state}`);
    }
    renderDetail();
  }

  function select(id) {
    if ((distances.get(id) ?? 99) >= 3) return;
    selectedId = id;
    refresh();
  }

  function celebrate(id) {
    const node = TREE_BY_ID.get(id);
    const element = elements.get(id);
    element.animate(POP_FRAMES, { duration: 360, easing: "ease-out" });
    for (let index = 0; index < 14; index += 1) {
      const spark = createNode("span", "gd-tree-burst");
      spark.style.left = `calc(var(--u) * ${node.x})`;
      spark.style.top = `calc(var(--u) * ${node.y})`;
      spark.style.setProperty("--size", randomBetween(1.2, 3).toFixed(2));
      spark.style.setProperty("--color", COLORS[index % COLORS.length]);
      world.append(spark);
      const angle = Math.random() * Math.PI * 2;
      const distance = toPixels(randomBetween(8, 18));
      spark
        .animate(
          [
            { opacity: 1, transform: "translate(0, 0) scale(0.4)" },
            { opacity: 0, transform: `translate(${Math.cos(angle) * distance}px, ${Math.sin(angle) * distance}px) scale(1)` },
          ],
          { duration: randomBetween(500, 900), easing: "ease-out", fill: "both" },
        )
        .finished.then(() => spark.remove());
    }
  }

  viewport.addEventListener("pointerdown", (event) => {
    drag = {
      startX: event.clientX,
      startY: event.clientY,
      panX: pan.x,
      panY: pan.y,
      moved: false,
      element: event.target.closest(".gd-tree-node"),
    };
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add("is-dragging");
  });

  viewport.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD) drag.moved = true;
    if (drag.moved) setPan(drag.panX + dx, drag.panY + dy);
  });

  function endDrag() {
    if (drag && !drag.moved && drag.element) select(drag.element.dataset.id);
    drag = null;
    viewport.classList.remove("is-dragging");
  }

  viewport.addEventListener("pointerup", endDrag);
  viewport.addEventListener("pointercancel", () => {
    drag = null;
    viewport.classList.remove("is-dragging");
  });

  buyButton.addEventListener("click", () => {
    if (!selectedId || !buyTreeNode(selectedId)) return;
    celebrate(selectedId);
    refresh();
  });

  function close() {
    endTreeShopping();
    overlay.hidden = true;
    onClose();
  }

  closeButton.addEventListener("click", close);

  function open() {
    selectedId = null;
    closeLabel.textContent = gameState.treeBuyable ? TREE_SETTINGS.closeBuy : TREE_SETTINGS.closeView;
    overlay.hidden = false;
    setPan(-toPixels(TREE_SETTINGS.startX), -toPixels(TREE_SETTINGS.startY));
    refresh();
  }

  return { node: overlay, open, close };
}