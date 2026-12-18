export const MOCK_PLAYER = {
  name: "Spieler",
  level: 7,
  xp: 340,
  xpForNextLevel: 500,
  features: {
    casino: true,
    multiplayer: false,
  },
  currencies: {
    coins: 0,
    gems: 5,
  },
  equipped: {
    avatar: null,
    frame: null,
    title: "neuling",
  },
  owned: {
    avatar: [],
    frame: [],
    title: ["neuling", "pokerface", "goldrausch"],
  },
  stats: {
    roundsPlayed: 128,
    coinsEarned: 54300,
    biggestCasinoWin: 3200,
    playTimeMinutes: 750,
    gamesTried: 4,
    bestDailyStreak: 3,
  },
  achievementProgress: {
    firstRound: 128,
    rounds100: 128,
    tryGames5: 4,
    earn10k: 54300,
    casinoWin: 3200,
    streak7: 3,
  },
};