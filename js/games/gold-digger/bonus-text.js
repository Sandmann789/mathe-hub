import { formatAmount } from "../../core/format.js";

function round(value, digits) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function formatBonus(format, amount) {
  if (format === "seconds") return `+${formatAmount(round(amount, 1))} s`;
  if (format === "number") return `+${formatAmount(round(amount, 2))}`;
  return `+${formatAmount(round(amount * 100, 1))} %`;
}