export const CURRENCY_BURST = {
  steps: {
    coins: [
      { min: 0, count: 14 },
      { min: 250, count: 22 },
      { min: 1000, count: 32 },
      { min: 10000, count: 44 },
      { min: 100000, count: 60 },
    ],
    gems: [
      { min: 0, count: 6 },
      { min: 5, count: 10 },
      { min: 10, count: 16 },
    ],
  },
  spread: { min: 10, max: 27 },
  size: 6.4,
  burstDuration: 400,
  flyDuration: 650,
  stagger: 60,
  staggerBudget: 1400,
};

export const COSMETIC_BURST = {
  spread: { min: 0, max: 0 },
  burstDuration: 450,
  flyDuration: 800,
  stagger: 0,
  staggerBudget: 0,
  titleSize: 5.5,
  imageSize: 12,
};

export const JACKPOT = {
  wordDuration: 2600,
  wordLeave: 350,
  countDuration: 2200,
  hold: 1300,
  fadeOut: 450,
  confettiBurst: 220,
  confettiRain: 140,
  rainCount: 70,
  rainSize: 6,
};