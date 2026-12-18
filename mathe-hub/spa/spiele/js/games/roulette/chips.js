import { createNode } from "../../core/dom.js";
import { formatAmount } from "../../core/format.js";
import {
  createChipPlaceholderDataUrl,
  resolveChipTexture,
} from "./assets.js";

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
    bets = entry.snapshot;
    // Letzten Schritt rückgängig: snapshot war VOR dem Zug – undoStack speichert snapshot vor Änderung
    // Korrektur: wir speichern snapshot vor Änderung, also bets = snapshot ist richtig.
    // Aber pushUndo speichert cloneBets() NACHdem? Oben: pushUndo vor bets.set mit cloneBets() der ALTEN map.
    // Wait - pushUndo calls cloneBets() which clones current bets BEFORE set. Good.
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
  const tray = createNode("div", "rou-chip-tray");
  tray.setAttribute("role", "listbox");
  tray.setAttribute("aria-label", "Chip-Wert wählen");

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
    button.setAttribute("aria-label", `Chip ${value}`);
    const img = createNode("img", "rou-chip-face");
    img.alt = "";
    img.src = createChipPlaceholderDataUrl(value);
    const label = createNode("span", "rou-chip-value", formatAmount(value));
    button.append(img, label);
    button.addEventListener("click", () => selectValue(value));
    tray.append(button);
    chipButtons.set(value, button);
  }

  const actions = createNode("div", "rou-chip-actions");
  const undoBtn = createNode("button", "rou-action-btn", "Rückgängig");
  const clearBtn = createNode("button", "rou-action-btn", "Löschen");
  const rebetBtn = createNode("button", "rou-action-btn", "Erneut");
  const doubleBtn = createNode("button", "rou-action-btn", "Verdoppeln");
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

  /**
   * Baut einen Chip-Stack-DOM für einen Spot.
   * @param {number} amount
   */
  function buildStackNode(amount) {
    const stack = createNode("div", "rou-chip-stack");
    stack.setAttribute("aria-hidden", "true");
    const parts = decompose(amount, chipValues);
    const maxShow = 5;
    const shown = parts.slice(0, maxShow);
    shown.forEach((value, index) => {
      const chip = createNode("div", "rou-stack-chip");
      chip.style.setProperty("--stack-i", String(index));
      const img = createNode("img", "rou-chip-face");
      img.alt = "";
      img.src = textureUrls.get(value) || createChipPlaceholderDataUrl(value);
      const label = createNode("span", "rou-chip-value", formatAmount(value));
      chip.append(img, label);
      stack.append(chip);
    });
    if (amount > 0) {
      const total = createNode("span", "rou-stack-total", formatAmount(amount));
      stack.append(total);
    }
    return stack;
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
    buildStackNode,
    subscribe,
    chipValues,
    limits,
  };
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
