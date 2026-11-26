const coinDisplay = document.getElementById("coin-display");

export function renderCoinDisplay(coins) {
  coinDisplay.textContent = coins.toLocaleString("de-DE");
}
