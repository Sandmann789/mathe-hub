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

export function pickExtraCount(chances) {
  const total = chances.reduce((sum, chance) => sum + chance, 0);
  let roll = Math.random() * total;
  for (let count = 0; count < chances.length; count += 1) {
    roll -= chances[count];
    if (roll < 0) return count;
  }
  return 0;
}

export function buildDelays(stepCount, isTease, extraCount, animation) {
  const extras = Math.min(extraCount, stepCount - 1);
  const mainCount = stepCount - extras;
  const delays = [];
  for (let step = 0; step < mainCount; step += 1) {
    const stepsFromEnd = mainCount - 1 - step;
    delays.push(Math.max(animation.startDelay, animation.lastDelay * animation.ratio ** stepsFromEnd));
  }
  for (let extra = 1; extra <= extras; extra += 1) {
    delays.push(animation.lastDelay * animation.extraGrowth ** extra);
  }
  if (isTease) {
    const last = delays.length - 1;
    delays[last] = Math.max(delays[last], animation.teaseDelay);
  }
  return delays;
}