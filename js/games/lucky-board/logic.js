export function buildRingPositions(columns, rows) {
  const positions = [];
  for (let col = 0; col < columns; col += 1) positions.push({ row: 0, col });
  for (let row = 1; row < rows - 1; row += 1) positions.push({ row, col: columns - 1 });
  for (let col = columns - 1; col >= 0; col -= 1) positions.push({ row: rows - 1, col });
  for (let row = rows - 2; row >= 1; row -= 1) positions.push({ row, col: 0 });
  return positions;
}

export function pickFieldIndex(fields, rarityId) {
  const candidates = [];
  fields.forEach((entry, index) => {
    if (entry.rarity === rarityId) candidates.push(index);
  });
  if (candidates.length === 0) {
    throw new Error(`Es gibt kein Feld mit der Seltenheit "${rarityId}".`);
  }
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function buildDelays(stepCount, isTease, animation) {
  const tail = [...animation.endDelays];
  if (isTease) tail[tail.length - 1] = animation.teaseDelay;
  const usedTail = tail.slice(Math.max(tail.length - stepCount, 0));
  const earlyCount = stepCount - usedTail.length;
  const tailTotal = usedTail.reduce((sum, delay) => sum + delay, 0);
  const delays = [];
  if (earlyCount > 0) {
    const weights = Array.from({ length: earlyCount }, (_, index) => {
      const progress = earlyCount === 1 ? 1 : index / (earlyCount - 1);
      return animation.startDelay + (usedTail[0] - animation.startDelay) * progress ** 2;
    });
    const weightTotal = weights.reduce((sum, weight) => sum + weight, 0);
    const scale = Math.max(animation.duration - tailTotal, 0) / weightTotal;
    for (const weight of weights) delays.push(weight * scale);
  }
  return [...delays, ...usedTail];
}