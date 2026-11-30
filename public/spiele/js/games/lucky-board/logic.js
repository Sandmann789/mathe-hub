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