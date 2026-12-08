import { asset } from "../core/assets.js";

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

export const SPRITE = {
  maxSize: 160,
  shadowOffset: 0.07,
  shadowAlpha: 0.3,
};

export const JACKPOT = {
  impactAt: 1400,
  wordDuration: 2600,
  wordLeave: 350,
  countDuration: 3200,
  hold: 1300,
  fadeOut: 450,
  confettiBurst: 220,
  confettiRate: 60,
  rainCount: 70,
  rainSize: 6,
  sparkleCount: 36,
  burstSparkleCount: 18,
  countMilestones: [0.33, 0.66],
  sparkleImage: asset("assets/ui/sparkle.png"),
};