import { createNode } from "../core/dom.js";
import { formatAmount } from "../core/format.js";
import { CURRENCIES } from "../config/currencies.js";

const currencyBar = document.getElementById("currency-bar");

export function renderCurrencyBar(amounts) {
  currencyBar.replaceChildren();
  for (const currency of CURRENCIES) {
    const display = createNode("div", "currency-display");
    display.dataset.currency = currency.id;
    const icon = createNode("img", "currency-icon");
    icon.src = currency.icon;
    icon.alt = currency.label;
    const amount = createNode("span", "currency-amount", formatAmount(amounts[currency.id] ?? 0));
    display.append(icon, amount);
    currencyBar.append(display);
  }
}