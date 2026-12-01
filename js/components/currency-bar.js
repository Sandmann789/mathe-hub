import { createNode } from "../core/dom.js";
import { formatAmount } from "../core/format.js";
import { CURRENCIES } from "../config/currencies.js";

const currencyBar = document.getElementById("currency-bar");
const heldAmounts = {};
const amountNodes = new Map();
let lastAmounts = {};

function build() {
  for (const currency of CURRENCIES) {
    const display = createNode("div", "currency-display");
    display.dataset.currency = currency.id;
    const icon = createNode("img", "currency-icon");
    icon.src = currency.icon;
    icon.alt = currency.label;
    const amount = createNode("span", "currency-amount", "");
    display.append(icon, amount);
    currencyBar.append(display);
    amountNodes.set(currency.id, amount);
  }
}

function refresh() {
  for (const currency of CURRENCIES) {
    const shownAmount = Math.max((lastAmounts[currency.id] ?? 0) - (heldAmounts[currency.id] ?? 0), 0);
    const text = formatAmount(shownAmount);
    const node = amountNodes.get(currency.id);
    if (node.textContent !== text) node.textContent = text;
  }
}

export function renderCurrencyBar(amounts) {
  lastAmounts = amounts;
  if (amountNodes.size === 0) build();
  refresh();
}

export function holdCurrencyDisplay(id, amount) {
  heldAmounts[id] = (heldAmounts[id] ?? 0) + amount;
}

export function releaseCurrencyDisplay(id, amount) {
  heldAmounts[id] = Math.max((heldAmounts[id] ?? 0) - amount, 0);
  refresh();
}