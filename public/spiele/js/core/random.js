export function pickWeighted(items, getWeight) {
    const total = items.reduce((sum, item) => sum + getWeight(item), 0);
    let roll = Math.random() * total;
    for (const item of items) {
      roll -= getWeight(item);
      if (roll < 0) return item;
    }
    return items[items.length - 1];
  }