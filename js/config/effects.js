export const CURRENCY_BURST = {
    steps: [
      { min: 0, count: 6 },
      { min: 250, count: 10 },
      { min: 1000, count: 14 },
      { min: 10000, count: 20 },
      { min: 100000, count: 28 },
    ],
    spread: { min: 70, max: 170 },
    size: 34,
    burstDuration: 380,
    flyDuration: 650,
    stagger: 60,
  };
  
  export const COSMETIC_BURST = {
    spread: { min: 0, max: 0 },
    burstDuration: 450,
    flyDuration: 800,
    stagger: 0,
  };