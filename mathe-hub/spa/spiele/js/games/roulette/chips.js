import { createNode } from "../../core/dom.js";
import { formatAmount } from "../../core/format.js";
import {
  ASSET_BASE,
  createChipPlaceholderDataUrl,
  resolveChipTexture,
} from "./assets.js";
import { distributeChipPile, stableJitter } from "./chipFlight.js";

const DEFAULT_VALUES = [1, 5, 10, 25, 100, 500, 1000];

/**
 * Chip-Leiste, Stacks auf dem Tisch, Undo/Clear/Rebet/Double.
 * @param {{
 *   chipValues?: number[],
 *   limits?: { minBetPerSpot?: number, maxBetPerSpot?: number, maxTotalStakePerRound?: number },
 *   onChange?: (bets: Map<string, { type: string, numbers: number[], amount: number }>) => void,
 * }} options
 */
export function createChipController(options = {}) {
  const chipValues = options.chipValues?.length ? [...options.chipValues] : [...DEFAULT_VALUES];
  const limits = {
    minBetPerSpot: options.limits?.minBetPerSpot ?? 1,
    maxBetPerSpot: options.limits?.maxBetPerSpot ?? 500,
    maxTotalStakePerRound: options.limits?.maxTotalStakePerRound ?? 2000,
  };

  /** @type {Map<string, { type: string, numbers: number[], amount: number }>} */
  let bets = new Map();
  /** @type {Array<{ key: string, delta: number, snapshot: Map<string, any> }>} */
  const undoStack = [];
  /** @type {Array<{ type: string, numbers: number[], amount: number }>|null} */
  let lastRoundBets = null;
  let selectedValue = chipValues[0] ?? 1;
  let disabled = false;
  const textureUrls = new Map();
  const listeners = new Set();

  if (typeof options.onChange === "function") listeners.add(options.onChange);

  function actionButton(label, assetName) {
    const btn = createNode("button", "rou-action-btn rou-action-icon layered layered-button");
    btn.type = "button";
    btn.title = label;
    btn.setAttribute("aria-label", label);
    const face = createNode("img", "rou-action-face");
    face.alt = "";
    face.draggable = false;
    face.src = `${ASSET_BASE}ui/${assetName}`;
    btn.append(face);
    return btn;
  }

  function cloneBets(source = bets) {
    return new Map([...source.entries()].map(([k, v]) => [k, { ...v, numbers: [...v.numbers] }]));
  }

  function totalStake() {
    let sum = 0;
    for (const bet of bets.values()) sum += bet.amount;
    return sum;
  }

  function notify() {
    for (const listener of listeners) listener(cloneBets());
    renderTraySelection();
    renderActionState();
  }

  function pushUndo(key, delta) {
    undoStack.push({ key, delta, snapshot: cloneBets() });
    if (undoStack.length > 80) undoStack.shift();
  }

  /**
   * Setzt oder erhöht eine Wette auf einem Spot.
   * @returns {{ ok: boolean, reason?: string }}
   */
  function placeOnSpot(type, numbers, amount = selectedValue) {
    if (disabled) return { ok: false, reason: "busy" };
    const sorted = [...new Set(numbers)].sort((a, b) => a - b);
    const key = `${type}:${sorted.join(",")}`;
    const add = Math.max(0, Math.floor(amount));
    if (add < limits.minBetPerSpot) return { ok: false, reason: "min" };

    const existing = bets.get(key);
    const nextAmount = (existing?.amount ?? 0) + add;
    if (nextAmount > limits.maxBetPerSpot) return { ok: false, reason: "spot_max" };
    if (totalStake() - (existing?.amount ?? 0) + nextAmount > limits.maxTotalStakePerRound) {
      return { ok: false, reason: "round_max" };
    }

    pushUndo(key, add);
    bets.set(key, { type, numbers: sorted, amount: nextAmount });
    notify();
    return { ok: true };
  }

  function undo() {
    if (disabled || undoStack.length === 0) return false;
    const entry = undoStack.pop();
    // Snapshot wurde vor der Aktion gespeichert → direkt wiederherstellen
    bets = entry.snapshot;
    notify();
    return true;
  }

  function clear() {
    if (disabled || bets.size === 0) return false;
    pushUndo("*", 0);
    bets = new Map();
    notify();
    return true;
  }

  /** Leert Wetten ohne Undo (z. B. nach Spin / Chip-Einsammeln). */
  function resetBets() {
    bets = new Map();
    undoStack.length = 0;
    notify();
  }

  function rebet() {
    if (disabled || !lastRoundBets?.length) return false;
    bets = new Map();
    undoStack.length = 0;
    for (const bet of lastRoundBets) {
      const sorted = [...bet.numbers].sort((a, b) => a - b);
      const key = `${bet.type}:${sorted.join(",")}`;
      bets.set(key, { type: bet.type, numbers: sorted, amount: bet.amount });
    }
    notify();
    return true;
  }

  function double() {
    if (disabled || bets.size === 0) return { ok: false, reason: "empty" };
    let needed = 0;
    for (const bet of bets.values()) needed += bet.amount;
    if (totalStake() + needed > limits.maxTotalStakePerRound) {
      return { ok: false, reason: "round_max" };
    }
    for (const bet of bets.values()) {
      if (bet.amount * 2 > limits.maxBetPerSpot) return { ok: false, reason: "spot_max" };
    }
    pushUndo("*", 0);
    for (const [key, bet] of bets) {
      bets.set(key, { ...bet, amount: bet.amount * 2 });
    }
    notify();
    return { ok: true };
  }

  function rememberRound(playedBets) {
    lastRoundBets = playedBets.map((b) => ({
      type: b.type,
      numbers: [...b.numbers],
      amount: b.amount,
    }));
  }

  function getBetsArray() {
    return [...bets.values()].map((b) => ({
      type: b.type,
      numbers: [...b.numbers],
      amount: b.amount,
    }));
  }

  function setDisabled(value) {
    disabled = Boolean(value);
    renderActionState();
    renderTraySelection();
  }

  function selectValue(value) {
    if (!chipValues.includes(value)) return;
    selectedValue = value;
    renderTraySelection();
  }

  // --- UI ---
  const trayPanel = createNode("div", "rou-chip-tray-panel");
  const trayLabel = createNode("div", "rou-chip-tray-label", "Jetons");
  const tray = createNode("div", "rou-chip-tray");
  tray.setAttribute("role", "listbox");
  tray.setAttribute("aria-label", "Chip-Wert wählen");
  trayPanel.append(trayLabel, tray);

  const chipButtons = new Map();

  async function loadTextures() {
    await Promise.all(
      chipValues.map(async (value) => {
        const url = await resolveChipTexture(value);
        textureUrls.set(value, url || createChipPlaceholderDataUrl(value));
      }),
    );
    for (const [value, button] of chipButtons) {
      const img = button.querySelector("img");
      if (img) img.src = textureUrls.get(value);
    }
  }

  for (const value of chipValues) {
    const button = createNode("button", "rou-chip-btn");
    button.type = "button";
    button.setAttribute("role", "option");
    button.dataset.value = String(value);
    button.setAttribute("aria-label", `Chip ${formatAmount(value)} Coins`);
    button.dataset.chipTone = chipTone(value);
    const img = createNode("img", "rou-chip-face");
    img.alt = "";
    img.draggable = false;
    img.src = createChipPlaceholderDataUrl(value);
    // Nennwert immer als Overlay – Texturen allein sind oft unlesbar
    const label = createNode("span", "rou-chip-value", formatAmount(value));
    const selectRing = createNode("span", "rou-chip-select-ring");
    button.append(img, label, selectRing);
    button.addEventListener("click", () => selectValue(value));
    tray.append(button);
    chipButtons.set(value, button);
  }

  const actions = createNode("div", "rou-chip-actions");
  const undoBtn = actionButton("Rückgängig", "btn-undo.webp");
  const clearBtn = actionButton("Alles löschen", "btn-clear.webp");
  const rebetBtn = actionButton("Wie zuvor", "btn-rebet.webp");
  const doubleBtn = actionButton("Verdoppeln", "btn-double.webp");
  rebetBtn.classList.add("rou-action-rebet");
  doubleBtn.classList.add("rou-action-double");
  for (const btn of [undoBtn, clearBtn, rebetBtn, doubleBtn]) btn.type = "button";
  undoBtn.addEventListener("click", () => undo());
  clearBtn.addEventListener("click", () => clear());
  rebetBtn.addEventListener("click", () => rebet());
  doubleBtn.addEventListener("click", () => double());
  actions.append(undoBtn, clearBtn, rebetBtn, doubleBtn);

  function renderTraySelection() {
    for (const [value, button] of chipButtons) {
      const selected = value === selectedValue;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-selected", selected ? "true" : "false");
      button.disabled = disabled;
    }
  }

  function renderActionState() {
    undoBtn.disabled = disabled || undoStack.length === 0;
    clearBtn.disabled = disabled || bets.size === 0;
    rebetBtn.disabled = disabled || !lastRoundBets?.length;
    doubleBtn.disabled = disabled || bets.size === 0;
  }

  function makeChipVisual(value, index, keySalt) {
    const chip = createNode("div", "rou-stack-chip");
    chip.dataset.chipTone = chipTone(value);
    chip.dataset.value = String(value);
    chip.style.setProperty("--stack-i", String(index));
    const layerJ = stableJitter(`${keySalt}:${index}:${value}`, index + 3);
    chip.style.setProperty("--chip-ox", `${(layerJ.x * 0.4).toFixed(2)}px`);
    chip.style.setProperty("--chip-oy", `${(layerJ.y * 0.25).toFixed(2)}px`);
    chip.style.setProperty("--chip-rot", `${(layerJ.rot * 0.4).toFixed(2)}deg`);

    const edge = createNode("span", "rou-stack-chip-edge");
    const rim = createNode("span", "rou-stack-chip-rim");
    const img = createNode("img", "rou-chip-face");
    img.alt = "";
    img.src = textureUrls.get(value) || createChipPlaceholderDataUrl(value);
    const faceLabel = createNode("span", "rou-stack-chip-label", formatAmount(value));
    chip.append(edge, rim, img, faceLabel);
    return chip;
  }

  /**
   * Natürlicher Chip-Haufen innerhalb der Feld-Platzierungsfläche.
   * @param {number} amount
   * @param {{ betKey?: string, width?: number, height?: number, betType?: string }} [opts]
   */
  function buildStackNode(amount, opts = {}) {
    const betKey = opts.betKey || String(amount);
    const pile = createNode("div", "rou-chip-pile is-physical");
    pile.setAttribute("aria-hidden", "true");
    pile.dataset.amount = String(amount);
    pile.dataset.betKey = betKey;

    const parts = decompose(amount, chipValues).slice(0, 18);
    const { stacks, loose, chipSize } = distributeChipPile(parts, betKey, {
      width: opts.width,
      height: opts.height,
      betType: opts.betType,
    });

    pile.style.setProperty("--chip-size", `${chipSize}px`);

    for (let s = 0; s < stacks.length; s += 1) {
      const group = stacks[s];
      const stack = createNode("div", "rou-chip-stack");
      stack.style.setProperty("--stack-jx", `${group.x.toFixed(2)}px`);
      stack.style.setProperty("--stack-jy", `${group.y.toFixed(2)}px`);
      stack.style.setProperty("--stack-rot", `${group.rot.toFixed(2)}deg`);
      stack.style.setProperty("--stack-h", String(group.chips.length));
      group.chips.forEach((value, index) => {
        stack.append(makeChipVisual(value, index, `${betKey}:s${s}`));
      });
      pile.append(stack);
    }

    for (let i = 0; i < loose.length; i += 1) {
      const item = loose[i];
      const looseEl = createNode("div", "rou-chip-loose");
      looseEl.style.setProperty("--loose-x", `${item.x.toFixed(2)}px`);
      looseEl.style.setProperty("--loose-y", `${item.y.toFixed(2)}px`);
      looseEl.style.setProperty("--loose-rot", `${item.rot.toFixed(2)}deg`);
      looseEl.append(makeChipVisual(item.value, 0, `${betKey}:l${i}`));
      pile.append(looseEl);
    }

    if (amount > 0) {
      pile.append(createNode("span", "rou-stack-total", formatAmount(amount)));
    }
    return pile;
  }

  function getSelectedChipButton() {
    return chipButtons.get(selectedValue) ?? null;
  }

  function getTextureForValue(value) {
    return textureUrls.get(value) || createChipPlaceholderDataUrl(value);
  }

  function getChipTone(value) {
    return chipTone(value);
  }

  function getAmountOnKey(key) {
    return bets.get(key)?.amount ?? 0;
  }

  function getSelectedValue() {
    return selectedValue;
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  renderTraySelection();
  renderActionState();
  void loadTextures();

  return {
    tray,
    trayPanel,
    actions,
    placeOnSpot,
    undo,
    clear,
    resetBets,
    rebet,
    double,
    rememberRound,
    getBetsArray,
    getAmountOnKey,
    totalStake,
    setDisabled,
    selectValue,
    getSelectedValue,
    getSelectedChipButton,
    getRebetButton() {
      return rebetBtn;
    },
    getTextureForValue,
    getChipTone,
    buildStackNode,
    subscribe,
    chipValues,
    limits,
  };
}

/** Helle Chips brauchen dunkle Schrift. */
function chipTone(value) {
  return value === 1 || value === 1000 ? "light" : "dark";
}

/** Zerlegt Betrag in Chip-Werte (greedy). */
function decompose(amount, values) {
  const sorted = [...values].sort((a, b) => b - a);
  const parts = [];
  let rest = amount;
  for (const value of sorted) {
    while (rest >= value && parts.length < 12) {
      parts.push(value);
      rest -= value;
    }
  }
  if (parts.length === 0 && amount > 0) parts.push(sorted[sorted.length - 1] ?? 1);
  return parts;
}
