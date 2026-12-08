import { env } from "../config/env.js";

/**
 * Regeln der Haupt-App für jedes Duell-Spiel. Die Haupt-App entscheidet allein über
 * Belohnungen und Bestenlisten-Werte; der Spiel-Server meldet nur Ergebnis, Punkte und Dauer.
 * Die Spiellogik selbst liegt im Spiel-Server (game-server/src/games). Beide Seiten
 * benutzen dieselbe Spiel-ID.
 */
export type DuelLeaderboardMetric = {
  metric: string;
  label: string;
  /** "wins": +1 pro Sieg, "score": Punktzahl aus dem Match */
  source: "wins" | "score";
  /** "increment" summiert, "max" speichert den Bestwert */
  mode: "increment" | "max";
};

export type DuelGameRules = {
  id: string;
  name: string;
  /** Nur in Tests und Entwicklung verfügbar, niemals in Produktion */
  testOnly: boolean;
  minPlayers: number;
  maxPlayers: number;
  /** Kürzere Matches geben keine Belohnung (Schutz vor Absprachen) */
  minDurationMs: number;
  /** Matches, die länger offen sind, gelten als abgebrochen */
  maxDurationMs: number;
  /** Coins aus festen Regeln – niemals vom Client oder Spiel-Server bestimmt */
  rewards: { win: number; draw: number; loss: number };
  leaderboard: DuelLeaderboardMetric[];
};

export const DUEL_GAMES: Record<string, DuelGameRules> = {
  "zahlen-duell": {
    id: "zahlen-duell",
    name: "Zahlen-Duell",
    testOnly: true,
    minPlayers: 2,
    maxPlayers: 2,
    minDurationMs: 5_000,
    maxDurationMs: 3 * 60_000,
    rewards: { win: 10, draw: 3, loss: 1 },
    leaderboard: [{ metric: "wins", label: "Siege", source: "wins", mode: "increment" }],
  },
};

/** Test-Spiele gibt es nur in Tests oder in der Entwicklung mit ENABLE_TEST_DUEL_GAME=true. */
export function isDuelGameAllowedInEnvironment(game: DuelGameRules): boolean {
  if (!game.testOnly) return true;
  if (env.NODE_ENV === "test") return true;
  return env.NODE_ENV === "development" && env.ENABLE_TEST_DUEL_GAME;
}

export function getDuelGame(id: string): DuelGameRules | null {
  const game = DUEL_GAMES[id];
  if (!game || !isDuelGameAllowedInEnvironment(game)) return null;
  return game;
}

export function listEnvironmentDuelGames(): DuelGameRules[] {
  return Object.values(DUEL_GAMES).filter(isDuelGameAllowedInEnvironment);
}
