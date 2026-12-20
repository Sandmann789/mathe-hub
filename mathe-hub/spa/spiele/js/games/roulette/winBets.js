/** Einfache Chancen verlieren bei der Null vollständig. */
const EVEN_MONEY = new Set(["rouge", "noir", "pair", "impair", "manque", "passe"]);

export function betKeyOf(bet) {
  const numbers = [...(bet?.numbers || [])].map(Number).sort((a, b) => a - b);
  return `${bet?.type}:${numbers.join(",")}`;
}

export function betWins(bet, result) {
  if (!bet || !Number.isInteger(result)) return false;
  if (result === 0 && EVEN_MONEY.has(bet.type)) return false;
  return Array.isArray(bet.numbers) && bet.numbers.includes(result);
}

export function winningBetKeys(bets, result) {
  return (bets || []).filter((bet) => betWins(bet, result)).map(betKeyOf);
}

export function numbersFromBetKey(key) {
  const part = String(key || "").split(":")[1] || "";
  if (!part) return [];
  return part.split(",").map(Number).filter((n) => Number.isInteger(n));
}

export function isEvenMoneyType(type) {
  return EVEN_MONEY.has(type);
}
