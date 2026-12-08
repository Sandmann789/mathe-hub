let activeCount = 0;

export function beginHeavyEffects() {
  activeCount += 1;
  document.documentElement.classList.add("is-fx-heavy");
  let isReleased = false;
  return () => {
    if (isReleased) return;
    isReleased = true;
    activeCount -= 1;
    if (activeCount === 0) document.documentElement.classList.remove("is-fx-heavy");
  };
} 