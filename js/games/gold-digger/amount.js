import { createNode } from "../../core/dom.js";
import { formatAmount } from "../../core/format.js";
import { CURRENCIES } from "./config.js";
import { createIcon } from "./icon.js";

export function createAmountNode(currencyId, amount, options = {}) {
  const currency = CURRENCIES[currencyId];
  const node = createNode("span", "gd-amount");
  if (!options.plain) node.style.color = currency.accent;
  node.append(createNode("span", "gd-amount-number", `${options.sign ?? ""}${formatAmount(amount)}`));
  node.append(createIcon(currencyId, "gd-icon gd-amount-icon"));
  if (options.withName) {
    node.append(createNode("span", "gd-amount-name", amount === 1 ? currency.one : currency.name));
  }
  return node;
}