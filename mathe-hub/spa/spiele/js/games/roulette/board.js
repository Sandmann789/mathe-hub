import { createNode } from "../../core/dom.js";

/** Europäische Radfarben (Client-Spiegel der Server-Regeln). */
const RED_SET = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export function colorOf(n) {
  if (n === 0) return "green";
  return RED_SET.has(n) ? "red" : "black";
}

export const TABLE_ROWS = Array.from({ length: 12 }, (_, i) => {
  const base = i * 3 + 1;
  return [base, base + 1, base + 2];
});

export const TABLE_COLUMNS = [
  [1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34],
  [2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35],
  [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36],
];

const DEFAULT_MULTIPLIERS = {
  plein: 35,
  cheval: 17,
  transversale: 11,
  trio: 11,
  carre: 8,
  basket: 8,
  sixline: 5,
  colonne: 2,
  douzaine: 2,
  rouge: 1,
  noir: 1,
  pair: 1,
  impair: 1,
  manque: 1,
  passe: 1,
};

/** Deutsche Bezeichnungen fürs Setzfeld (Tipp-Hinweise / aria). */
const TYPE_LABELS = {
  plein: "Zahl",
  cheval: "Split",
  transversale: "Straße",
  trio: "Trio",
  carre: "Eckwetten",
  basket: "Korb",
  sixline: "Sechserserie",
  colonne: "Spalte",
  douzaine: "Dutzend",
  rouge: "Rot",
  noir: "Schwarz",
  pair: "Gerade",
  impair: "Ungerade",
  manque: "1–18",
  passe: "19–36",
};

function betKey(type, numbers) {
  return `${type}:${[...numbers].sort((a, b) => a - b).join(",")}`;
}

function oddsText(type, multipliers) {
  const m = multipliers[type] ?? DEFAULT_MULTIPLIERS[type] ?? 0;
  return `${m}:1`;
}

/**
 * Europäischer Wetttisch mit Hit-Zones für Innen-/Außenwetten.
 * @param {{
 *   multipliers?: Record<string, number>,
 *   onPlace?: (spot: { type: string, numbers: number[], key: string }) => void,
 *   getStack?: (key: string) => HTMLElement|null,
 * }} options
 */
export function createRouletteBoard(options = {}) {
  const multipliers = { ...DEFAULT_MULTIPLIERS, ...(options.multipliers || {}) };
  const root = createNode("div", "rou-board");
  root.setAttribute("role", "application");
  root.setAttribute("aria-label", "Europäisches Roulette-Setzfeld");

  const hint = createNode("div", "rou-board-hint", "Tippe auf ein Feld, um zu setzen");
  hint.setAttribute("role", "status");
  hint.setAttribute("aria-live", "polite");

  /** Sichtbare Stacks für SVG-Hit-Zones (Splits/Corners), die kein HTML-Slot haben. */
  const markers = createNode("div", "rou-bet-markers");
  markers.setAttribute("aria-label", "Gesetzte Wetten");

  const grid = createNode("div", "rou-board-grid rou-cloth");
  /** @type {Map<string, HTMLElement>} */
  const spotNodes = new Map();
  /** @type {Map<number, HTMLElement>} */
  const numberCells = new Map();
  let highlightedNumbers = new Set();
  let winningNumber = null;
  let disabled = false;

  function setHint(spot) {
    if (!spot) {
      hint.textContent = "Tippe auf ein Feld, um zu setzen";
      return;
    }
    const label = TYPE_LABELS[spot.type] ?? spot.type;
    const nums =
      spot.numbers.length <= 6
        ? spot.numbers.join(", ")
        : `${spot.numbers.length} Zahlen`;
    hint.textContent = `${label}: ${nums} · Quote ${oddsText(spot.type, multipliers)}`;
  }

  function clearHover() {
    highlightedNumbers = new Set();
    for (const cell of numberCells.values()) cell.classList.remove("is-hover");
    for (const node of spotNodes.values()) node.classList.remove("is-hover");
    setHint(null);
  }

  function applyHover(spot, zoneEl) {
    clearHover();
    if (!spot) return;
    highlightedNumbers = new Set(spot.numbers);
    for (const n of spot.numbers) numberCells.get(n)?.classList.add("is-hover");
    zoneEl?.classList.add("is-hover");
    setHint(spot);
  }

  function registerSpot(el, spot) {
    const key = spot.key || betKey(spot.type, spot.numbers);
    const full = { ...spot, key };
    el.dataset.betKey = key;
    el.dataset.betType = spot.type;
    el.tabIndex = 0;
    el.setAttribute("role", "button");
    el.setAttribute(
      "aria-label",
      `${TYPE_LABELS[spot.type] ?? spot.type} ${spot.numbers.join(", ")}, Quote ${oddsText(spot.type, multipliers)}`,
    );

    const activate = (event) => {
      event.preventDefault();
      if (disabled) return;
      options.onPlace?.(full);
    };

    el.addEventListener("click", activate);
    el.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") activate(event);
    });
    el.addEventListener("pointerenter", () => applyHover(full, el));
    el.addEventListener("pointerleave", () => clearHover());
    el.addEventListener("focus", () => applyHover(full, el));
    el.addEventListener("blur", () => clearHover());

    // Chip-Stacks nur auf HTML-Buttons; SVG-Hit-Zones bleiben unsichtbar
    if (el.namespaceURI !== "http://www.w3.org/2000/svg") {
      const chipSlot = createNode("div", "rou-spot-chips");
      el.append(chipSlot);
    }
    spotNodes.set(key, el);
    return el;
  }

  // --- Zero ---
  const zero = createNode("button", "rou-cell rou-zero");
  zero.type = "button";
  zero.append(createNode("span", "rou-cell-num", "0"));
  registerSpot(zero, { type: "plein", numbers: [0] });
  numberCells.set(0, zero);

  // --- Number grid 3×12 (Spalte 3 oben) ---
  const numbersWrap = createNode("div", "rou-numbers");
  for (let col = 0; col < 12; col += 1) {
    for (let row = 2; row >= 0; row -= 1) {
      const n = TABLE_ROWS[col][row];
      const cell = createNode("button", `rou-cell rou-num is-${colorOf(n)}`);
      cell.type = "button";
      cell.append(createNode("span", "rou-cell-num", String(n)));
      registerSpot(cell, { type: "plein", numbers: [n] });
      numberCells.set(n, cell);
      numbersWrap.append(cell);
    }
  }

  // --- Spalten ---
  const colsWrap = createNode("div", "rou-columns");
  for (let i = 2; i >= 0; i -= 1) {
    const col = TABLE_COLUMNS[i];
    const cell = createNode("button", "rou-cell rou-outside rou-col");
    cell.type = "button";
    cell.append(createNode("span", "rou-cell-label", "Spalte"));
    cell.append(createNode("span", "rou-cell-sub", "2:1"));
    registerSpot(cell, { type: "colonne", numbers: [...col] });
    colsWrap.append(cell);
  }

  // --- Dutzende ---
  const dozens = createNode("div", "rou-dozens");
  const dozenDefs = [
    { label: "1. Dutzend", sub: "1–12", numbers: Array.from({ length: 12 }, (_, i) => i + 1) },
    { label: "2. Dutzend", sub: "13–24", numbers: Array.from({ length: 12 }, (_, i) => i + 13) },
    { label: "3. Dutzend", sub: "25–36", numbers: Array.from({ length: 12 }, (_, i) => i + 25) },
  ];
  for (const d of dozenDefs) {
    const cell = createNode("button", "rou-cell rou-outside rou-dozen");
    cell.type = "button";
    cell.append(createNode("span", "rou-cell-label", d.label));
    cell.append(createNode("span", "rou-cell-sub", d.sub));
    registerSpot(cell, { type: "douzaine", numbers: d.numbers });
    dozens.append(cell);
  }

  // --- Einfache Chancen ---
  const evenMoney = createNode("div", "rou-even");
  const evenDefs = [
    { type: "manque", label: "1–18", numbers: Array.from({ length: 18 }, (_, i) => i + 1) },
    {
      type: "pair",
      label: "Gerade",
      numbers: Array.from({ length: 36 }, (_, i) => i + 1).filter((n) => n % 2 === 0),
    },
    {
      type: "rouge",
      label: "Rot",
      numbers: Array.from({ length: 36 }, (_, i) => i + 1).filter((n) => colorOf(n) === "red"),
      className: "is-red",
    },
    {
      type: "noir",
      label: "Schwarz",
      numbers: Array.from({ length: 36 }, (_, i) => i + 1).filter((n) => colorOf(n) === "black"),
      className: "is-black",
    },
    {
      type: "impair",
      label: "Ungerade",
      numbers: Array.from({ length: 36 }, (_, i) => i + 1).filter((n) => n % 2 === 1),
    },
    { type: "passe", label: "19–36", numbers: Array.from({ length: 18 }, (_, i) => i + 19) },
  ];
  for (const d of evenDefs) {
    const cell = createNode("button", `rou-cell rou-outside rou-even-cell ${d.className || ""}`);
    cell.type = "button";
    cell.append(createNode("span", "rou-cell-label", d.label));
    registerSpot(cell, { type: d.type, numbers: d.numbers });
    evenMoney.append(cell);
  }

  // --- Line hit-zones (SVG overlay) ---
  const overlay = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  overlay.classList.add("rou-hit-overlay");
  overlay.setAttribute("viewBox", "0 0 1200 390");
  overlay.setAttribute("preserveAspectRatio", "none");
  overlay.setAttribute("aria-hidden", "true");
  const hitLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");
  overlay.append(hitLayer);

  function svgSpot(attrs, spot) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", attrs.tag || "rect");
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "tag") continue;
      el.setAttribute(k, String(v));
    }
    el.classList.add("rou-hit-zone");
    registerSpot(el, spot);
    hitLayer.append(el);
  }

  // Layout: zero | 12 cols × 3 rows | columns
  // x: zero 0–80, numbers 80–1040 (12*80), cols 1040–1120
  const ZX = 80;
  const CW = 80;
  const RH = 90;
  const TOP = 20;

  // Vertikale Splits (innerhalb einer Street: 1-2, 2-3)
  for (let col = 0; col < 12; col += 1) {
    const x = ZX + col * CW;
    const a = TABLE_ROWS[col];
    // zwischen row2 (oben=3) und row1 (mitte=2): Zahlen a[2] und a[1]
    svgSpot(
      { x: x + 28, y: TOP + RH - 10, width: 24, height: 20 },
      { type: "cheval", numbers: [a[1], a[2]] },
    );
    svgSpot(
      { x: x + 28, y: TOP + 2 * RH - 10, width: 24, height: 20 },
      { type: "cheval", numbers: [a[0], a[1]] },
    );
  }

  // Horizontale Splits zwischen Spalten
  for (let col = 0; col < 11; col += 1) {
    const x = ZX + (col + 1) * CW - 10;
    for (let row = 0; row < 3; row += 1) {
      const n1 = TABLE_ROWS[col][2 - row];
      const n2 = TABLE_ROWS[col + 1][2 - row];
      svgSpot(
        { x, y: TOP + row * RH + 28, width: 20, height: 34 },
        { type: "cheval", numbers: [n1, n2] },
      );
    }
  }

  // 0-Splits
  svgSpot({ x: 60, y: TOP + 28, width: 24, height: 34 }, { type: "cheval", numbers: [0, 3] });
  svgSpot({ x: 60, y: TOP + RH + 28, width: 24, height: 34 }, { type: "cheval", numbers: [0, 2] });
  svgSpot({ x: 60, y: TOP + 2 * RH + 28, width: 24, height: 34 }, { type: "cheval", numbers: [0, 1] });

  // Streets (linke Kante jeder Spalte)
  for (let col = 0; col < 12; col += 1) {
    const x = ZX + col * CW;
    svgSpot(
      { x: x + 2, y: TOP + 3 * RH - 14, width: 28, height: 18 },
      { type: "transversale", numbers: [...TABLE_ROWS[col]] },
    );
  }

  // Sixlines (zwischen Spalten unten)
  for (let col = 0; col < 11; col += 1) {
    const x = ZX + (col + 1) * CW - 14;
    svgSpot(
      { x, y: TOP + 3 * RH - 14, width: 28, height: 18 },
      { type: "sixline", numbers: [...TABLE_ROWS[col], ...TABLE_ROWS[col + 1]] },
    );
  }

  // Corners
  for (let col = 0; col < 11; col += 1) {
    const x = ZX + (col + 1) * CW - 12;
    const a = TABLE_ROWS[col];
    const b = TABLE_ROWS[col + 1];
    // zwischen oberer und mittlerer Reihe: a[2],a[1],b[2],b[1]
    svgSpot(
      { x, y: TOP + RH - 12, width: 24, height: 24 },
      { type: "carre", numbers: [a[1], a[2], b[1], b[2]] },
    );
    svgSpot(
      { x, y: TOP + 2 * RH - 12, width: 24, height: 24 },
      { type: "carre", numbers: [a[0], a[1], b[0], b[1]] },
    );
  }

  // Trios + Basket an der 0
  svgSpot({ x: 48, y: TOP + RH - 12, width: 28, height: 24 }, { type: "trio", numbers: [0, 2, 3] });
  svgSpot({ x: 48, y: TOP + 2 * RH - 12, width: 28, height: 24 }, { type: "trio", numbers: [0, 1, 2] });
  svgSpot({ x: 40, y: TOP + 1.5 * RH - 12, width: 28, height: 24 }, { type: "basket", numbers: [0, 1, 2, 3] });

  const main = createNode("div", "rou-board-main");
  main.append(zero, numbersWrap, colsWrap, overlay);

  // Dutzende / Einfache Chancen nur unter dem Zahlenfeld (klassisches Tuch)
  const under = createNode("div", "rou-board-under");
  const underSpacerL = createNode("div", "rou-under-spacer");
  const underSpacerR = createNode("div", "rou-under-spacer");
  const underBets = createNode("div", "rou-under-bets");
  underBets.append(dozens, evenMoney);
  under.append(underSpacerL, underBets, underSpacerR);

  grid.append(main, under);
  root.append(hint, markers, grid);

  function refreshStacks(getStackAmount, buildStackNode) {
    markers.replaceChildren();
    for (const [key, el] of spotNodes) {
      const amount = getStackAmount(key);
      const slot = el.querySelector?.(".rou-spot-chips") ?? null;
      const betType = el.dataset?.betType || key.split(":")[0];
      if (slot) {
        const prev = slot.querySelector(".rou-chip-pile, .rou-chip-stack");
        const prevAmt = prev ? Number(prev.dataset.amount || 0) : 0;
        slot.replaceChildren();
        if (amount > 0 && buildStackNode) {
          // Platzierungsfläche = tatsächliche Slot-Größe (responsiv)
          const rect = slot.getBoundingClientRect();
          const node = buildStackNode(amount, {
            betKey: key,
            betType,
            width: Math.max(20, rect.width || slot.clientWidth || 40),
            height: Math.max(18, rect.height || slot.clientHeight || 32),
          });
          node.dataset.amount = String(amount);
          if (amount > prevAmt) node.classList.add("is-landing");
          if (amount < prevAmt && amount > 0) node.classList.add("is-settling");
          slot.append(node);
        }
      } else if (amount > 0 && buildStackNode) {
        const item = createNode("div", "rou-bet-marker");
        const type = key.split(":")[0];
        item.dataset.betKey = key;
        item.append(
          buildStackNode(amount, { betKey: key, betType: type, width: 64, height: 40 }),
          createNode("span", "rou-bet-marker-label", TYPE_LABELS[type] ?? type),
        );
        markers.append(item);
      }
    }
  }

  function getSpotElement(key) {
    return spotNodes.get(key) ?? null;
  }

  function getChipSlot(key) {
    const el = spotNodes.get(key);
    return el?.querySelector?.(".rou-spot-chips") ?? el ?? null;
  }

  function setWinningNumber(n, { celebrate = false, winningKeys = [] } = {}) {
    winningNumber = n;
    const wonKeys = new Set(winningKeys);
    const pleinWon = wonKeys.has(`plein:${n}`);
    root.classList.toggle("is-win-show", Boolean(celebrate));
    for (const [num, cell] of numberCells) {
      // Beim Gewinn nur die Zahl umranden, auf die wirklich gesetzt wurde.
      cell.classList.toggle("is-winner", celebrate ? pleinWon && num === n : num === n);
    }
    for (const [key, el] of spotNodes) {
      const htmlSpot = el.namespaceURI !== "http://www.w3.org/2000/svg";
      const gold = celebrate && htmlSpot && wonKeys.has(key);
      el.classList.toggle("is-win-gold", gold);
      const pile = el.querySelector?.(".rou-chip-pile");
      pile?.classList.toggle("is-win-pile", celebrate && wonKeys.has(key));
    }
    for (const marker of markers.querySelectorAll(".rou-bet-marker")) {
      marker.classList.toggle("is-win-gold", celebrate && wonKeys.has(marker.dataset.betKey));
    }
  }

  function clearWinningNumber() {
    winningNumber = null;
    root.classList.remove("is-win-show");
    for (const cell of numberCells.values()) cell.classList.remove("is-winner");
    for (const el of spotNodes.values()) {
      el.classList.remove("is-win-gold");
      el.querySelector?.(".rou-chip-pile")?.classList.remove("is-win-pile");
    }
    for (const marker of markers.querySelectorAll(".rou-bet-marker")) {
      marker.classList.remove("is-win-gold");
    }
  }

  function setDisabled(value) {
    disabled = Boolean(value);
    root.classList.toggle("is-disabled", disabled);
  }

  return {
    root,
    refreshStacks,
    getSpotElement,
    getChipSlot,
    setWinningNumber,
    clearWinningNumber,
    setDisabled,
    spotNodes,
    numberCells,
  };
}
