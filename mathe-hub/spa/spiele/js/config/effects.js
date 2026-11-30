export const CURRENCY_BURST = {
  steps: [
    { min: 0, count: 14 },
    { min: 250, count: 22 },
    { min: 1000, count: 32 },
    { min: 10000, count: 44 },
    { min: 100000, count: 60 },
  ],
  spread: { min: 80, max: 220 },
  size: 48,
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
};