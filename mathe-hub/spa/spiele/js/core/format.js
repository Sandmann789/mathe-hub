const SUFFIXES = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
const COMPACT_THRESHOLD = 10000;

function formatScientific(value) {
  const [mantissa, exponent] = value.toExponential(2).split("e");
  return `${Number(mantissa).toLocaleString("de-DE")}e${Number(exponent)}`;
}

export function formatAmount(value) {
  if (!Number.isFinite(value)) return "∞";
  if (value < COMPACT_THRESHOLD) return value.toLocaleString("de-DE");
  let tier = 0;
  let scaled = value;
  while (scaled >= 1000 && tier < SUFFIXES.length - 1) {
    scaled /= 1000;
    tier += 1;
  }
  if (scaled >= 1000) return formatScientific(value);
  const decimals = scaled < 10 ? 2 : scaled < 100 ? 1 : 0;
  const factor = 10 ** decimals;
  const truncated = Math.floor(scaled * factor) / factor;
  const text = truncated.toLocaleString("de-DE", { maximumFractionDigits: decimals });
  return `${text}${SUFFIXES[tier]}`;
}

export function formatDuration(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} Min.`;
  return `${hours} Std. ${minutes} Min.`;
}

export function formatStat(value, format) {
  if (format === "amount") return formatAmount(value);
  if (format === "duration") return formatDuration(value);
  if (format === "days") return `${value} ${value === 1 ? "Tag" : "Tage"}`;
  return value.toLocaleString("de-DE");
}