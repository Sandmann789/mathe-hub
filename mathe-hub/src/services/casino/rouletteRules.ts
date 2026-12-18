import { randomInt } from "node:crypto";

/**
 * Europäische Roulette-Regeln (rein, ohne DB).
 * Auszahlungsfaktor = Gewinnquote; Gutschrift = Einsatz * (Faktor + 1).
 */

/** Radreihenfolge (europäisch), exakt. */
export const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
  16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
] as const;

export type WheelNumber = (typeof WHEEL_ORDER)[number];

export type RouletteColor = "red" | "black" | "green";

const RED_SET = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

/** Farbe je Feld 0–36. */
export const NUMBER_COLOR: Record<number, RouletteColor> = Object.fromEntries(
  Array.from({ length: 37 }, (_, n) => {
    if (n === 0) return [n, "green" as const];
    return [n, RED_SET.has(n) ? ("red" as const) : ("black" as const)];
  }),
) as Record<number, RouletteColor>;

/** Tischzeilen: [1,2,3] … [34,35,36]. */
export const TABLE_ROWS: readonly (readonly [number, number, number])[] = Array.from(
  { length: 12 },
  (_, i) => {
    const base = i * 3 + 1;
    return [base, base + 1, base + 2] as const;
  },
);

/** Spalte 1 / 2 / 3 (je 12 Zahlen). */
export const TABLE_COLUMNS: readonly (readonly number[])[] = [
  [1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34],
  [2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35],
  [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36],
] as const;

export type BetType =
  | "plein"
  | "cheval"
  | "transversale"
  | "trio"
  | "carre"
  | "basket"
  | "sixline"
  | "colonne"
  | "douzaine"
  | "rouge"
  | "noir"
  | "pair"
  | "impair"
  | "manque"
  | "passe";

export type CanonicalBet = {
  type: BetType;
  /** Sortierte abgedeckte Zahlen (0–36). */
  numbers: number[];
  /** Gewinnquote ohne Einsatzrückgabe (z. B. 35 bei Plein). */
  multiplier: number;
  key: string;
};

export type PlacedBet = {
  type: BetType;
  numbers: number[];
  amount: number;
};

export type ValidatedBet = PlacedBet & {
  key: string;
  multiplier: number;
};

function betKey(type: BetType, numbers: number[]): string {
  return `${type}:${[...numbers].sort((a, b) => a - b).join(",")}`;
}

function sortedUnique(nums: number[]): number[] {
  return [...new Set(nums)].sort((a, b) => a - b);
}

function makeBet(type: BetType, numbers: number[], multiplier: number): CanonicalBet {
  const sorted = sortedUnique(numbers);
  return { type, numbers: sorted, multiplier, key: betKey(type, sorted) };
}

function buildCanonicalTable(): Map<string, CanonicalBet> {
  const map = new Map<string, CanonicalBet>();
  const add = (bet: CanonicalBet) => {
    map.set(bet.key, bet);
  };

  // Plein: 0–36, 35:1
  for (let n = 0; n <= 36; n += 1) {
    add(makeBet("plein", [n], 35));
  }

  // Cheval / Split: horizontal + vertikal + 0-1, 0-2, 0-3
  for (const row of TABLE_ROWS) {
    add(makeBet("cheval", [row[0], row[1]], 17));
    add(makeBet("cheval", [row[1], row[2]], 17));
  }
  for (let r = 0; r < TABLE_ROWS.length - 1; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      add(makeBet("cheval", [TABLE_ROWS[r]![c]!, TABLE_ROWS[r + 1]![c]!], 17));
    }
  }
  add(makeBet("cheval", [0, 1], 17));
  add(makeBet("cheval", [0, 2], 17));
  add(makeBet("cheval", [0, 3], 17));

  // Transversale / Street
  for (const row of TABLE_ROWS) {
    add(makeBet("transversale", [...row], 11));
  }

  // Trio (0er-Dreier)
  add(makeBet("trio", [0, 1, 2], 11));
  add(makeBet("trio", [0, 2, 3], 11));

  // Carré / Corner
  for (let r = 0; r < TABLE_ROWS.length - 1; r += 1) {
    const a = TABLE_ROWS[r]!;
    const b = TABLE_ROWS[r + 1]!;
    add(makeBet("carre", [a[0], a[1], b[0], b[1]], 8));
    add(makeBet("carre", [a[1], a[2], b[1], b[2]], 8));
  }

  // Basket 0-1-2-3
  add(makeBet("basket", [0, 1, 2, 3], 8));

  // Sixline: zwei aufeinanderfolgende Streets
  for (let r = 0; r < TABLE_ROWS.length - 1; r += 1) {
    add(makeBet("sixline", [...TABLE_ROWS[r]!, ...TABLE_ROWS[r + 1]!], 5));
  }

  // Colonnes
  for (const col of TABLE_COLUMNS) {
    add(makeBet("colonne", [...col], 2));
  }

  // Douzaines
  add(makeBet("douzaine", Array.from({ length: 12 }, (_, i) => i + 1), 2));
  add(makeBet("douzaine", Array.from({ length: 12 }, (_, i) => i + 13), 2));
  add(makeBet("douzaine", Array.from({ length: 12 }, (_, i) => i + 25), 2));

  // Einfache Chancen (1:1) – Zahlenlisten ohne 0
  const rouge = Array.from({ length: 36 }, (_, i) => i + 1).filter((n) => NUMBER_COLOR[n] === "red");
  const noir = Array.from({ length: 36 }, (_, i) => i + 1).filter((n) => NUMBER_COLOR[n] === "black");
  const pair = Array.from({ length: 36 }, (_, i) => i + 1).filter((n) => n % 2 === 0);
  const impair = Array.from({ length: 36 }, (_, i) => i + 1).filter((n) => n % 2 === 1);
  const manque = Array.from({ length: 18 }, (_, i) => i + 1);
  const passe = Array.from({ length: 18 }, (_, i) => i + 19);

  add(makeBet("rouge", rouge, 1));
  add(makeBet("noir", noir, 1));
  add(makeBet("pair", pair, 1));
  add(makeBet("impair", impair, 1));
  add(makeBet("manque", manque, 1));
  add(makeBet("passe", passe, 1));

  return map;
}

/** Alle gültigen Wetten, keyed by type + sortierte Zahlen. */
export const CANONICAL_BETS: ReadonlyMap<string, CanonicalBet> = buildCanonicalTable();

export const ALL_CANONICAL_BETS: readonly CanonicalBet[] = [...CANONICAL_BETS.values()];

const EVEN_MONEY_TYPES = new Set<BetType>([
  "rouge",
  "noir",
  "pair",
  "impair",
  "manque",
  "passe",
]);

export type ValidateBetInput = {
  type: string;
  numbers: number[];
  amount: number;
};

/**
 * Prüft eine einzelne Wette gegen die kanonische Tabelle.
 * Nur exakte Kombinationen (Typ + Zahlenmenge) werden akzeptiert.
 */
export function validateBet(input: ValidateBetInput): ValidatedBet {
  if (!Number.isInteger(input.amount) || input.amount < 1) {
    throw new Error("Einsatz muss eine positive Ganzzahl sein.");
  }
  if (!Array.isArray(input.numbers) || input.numbers.length === 0) {
    throw new Error("Zahlenliste fehlt.");
  }
  if (input.numbers.some((n) => !Number.isInteger(n) || n < 0 || n > 36)) {
    throw new Error("Ungueltige Roulette-Zahl.");
  }

  const type = input.type as BetType;
  const sorted = sortedUnique(input.numbers);
  if (sorted.length !== input.numbers.length) {
    throw new Error("Zahlen duerfen nicht doppelt vorkommen.");
  }

  const key = betKey(type, sorted);
  const canonical = CANONICAL_BETS.get(key);
  if (!canonical) {
    throw new Error("Ungueltige Wettkombination.");
  }

  return {
    type: canonical.type,
    numbers: canonical.numbers,
    amount: input.amount,
    key: canonical.key,
    multiplier: canonical.multiplier,
  };
}

export type BetPayoutDetail = {
  key: string;
  type: BetType;
  amount: number;
  won: boolean;
  /** Gutschrift inkl. Einsatzrückgabe; 0 bei Verlust. */
  credit: number;
};

export type PayoutResult = {
  totalStake: number;
  totalPayout: number;
  details: BetPayoutDetail[];
};

/**
 * Berechnet Auszahlungen für eine Runde.
 * Bei 0 verlieren alle Einfachen Chancen vollständig (europäisch, kein La Partage).
 * Gewinn: credit = amount * (multiplier + 1).
 */
export function calculatePayout(bets: ValidatedBet[], result: number): PayoutResult {
  if (!Number.isInteger(result) || result < 0 || result > 36) {
    throw new Error("Ungueltiges Roulette-Ergebnis.");
  }

  let totalStake = 0;
  let totalPayout = 0;
  const details: BetPayoutDetail[] = [];

  for (const bet of bets) {
    totalStake += bet.amount;
    const covers = bet.numbers.includes(result);
    // Einfache Chancen: bei 0 immer verloren
    const evenMoneyOnZero = result === 0 && EVEN_MONEY_TYPES.has(bet.type);
    const won = covers && !evenMoneyOnZero;
    const credit = won ? bet.amount * (bet.multiplier + 1) : 0;
    totalPayout += credit;
    details.push({
      key: bet.key,
      type: bet.type,
      amount: bet.amount,
      won,
      credit,
    });
  }

  return { totalStake, totalPayout, details };
}

/** Kryptographisch sicherer Wurf 0–36. */
export function rollResult(): number {
  return randomInt(0, 37);
}

export function colorOf(n: number): RouletteColor {
  const c = NUMBER_COLOR[n];
  if (!c) throw new Error("Ungueltige Zahl.");
  return c;
}
