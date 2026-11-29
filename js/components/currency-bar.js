import { createNode } from "../core/dom.js";
import { formatAmount } from "../core/format.js";
import { CURRENCIES } from "../config/currencies.js";

const currencyBar = document.getElementById("currency-bar");
const heldAmounts = {};
let lastAmounts = {};

export function renderCurrencyBar(amounts) {
  lastAmounts = amounts;
  currencyBar.replaceChildren();
  for (const currency of CURRENCIES) {
    const shownAmount = Math.max((amounts[currency.id] ?? 0) - (heldAmounts[currency.id] ?? 0), 0);
    const display = createNode("div", "currency-display");
    display.dataset.currency = currency.id;
    const icon = createNode("img", "currency-icon");
    icon.src = currency.icon;
    icon.alt = currency.label;
    const amount = createNode("span", "currency-amount", formatAmount(shownAmount));
    display.append(icon, amount);
    currencyBar.append(display);
  }
}

export function holdCurrencyDisplay(id, amount) {
  heldAmounts[id] = (heldAmounts[id] ?? 0) + amount;
}

export function releaseCurrencyDisplay(id, amount) {
  heldAmounts[id] = Math.max((heldAmounts[id] ?? 0) - amount, 0);
  renderCurrencyBar(lastAmounts);
}