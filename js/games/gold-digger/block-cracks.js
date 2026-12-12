import { CRACKS, GRID_SIZE } from "./config.js";
import { createRandom } from "./random.js";

const HEADINGS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

function between(random, minimum, maximum) {
  return minimum + Math.floor(random() * (maximum - minimum + 1));
}

function inside(x, y) {
  return x >= 0 && y >= 0 && x < GRID_SIZE && y < GRID_SIZE;
}

function add(cells, x, y, order, chip = false) {
  if (!inside(x, y)) return;
  const key = y * GRID_SIZE + x;
  const existing = cells.get(key);
  if (existing && existing.order <= order) return;
  cells.set(key, { x, y, order, chip });
}

function walk(cells, random, startX, startY, baseHeading, maxSteps, startOrder, allowBranch) {
  let x = startX;
  let y = startY;
  let heading = baseHeading;
  let run = 0;
  let order = startOrder;
  for (let step = 0; step < maxSteps; step += 1) {
    if (run <= 0) {
      heading = (baseHeading + between(random, -CRACKS.turnSpread, CRACKS.turnSpread) + 8) % 8;
      run = between(random, CRACKS.runMin, CRACKS.runMax);
      if (allowBranch && random() < CRACKS.branchChance) {
        const side = random() < 0.5 ? 2 : -2;
        walk(cells, random, x, y, (baseHeading + side + 8) % 8, between(random, CRACKS.branchMin, CRACKS.branchMax), order, false);
      }
    }
    run -= 1;
    const [dx, dy] = HEADINGS[heading];
    if (dx !== 0 && dy !== 0) add(cells, x + dx, y, order + 0.5);
    x += dx;
    y += dy;
    order += 1;
    if (!inside(x, y)) return;
    add(cells, x, y, order);
    if (random() < CRACKS.thickChance) add(cells, x - dy, y + dx, order + 0.2);
  }
}

function buildCells(random) {
  const cells = new Map();
  const center = Math.floor(GRID_SIZE / 2);
  const firstHeading = between(random, 0, 7);
  for (let index = 0; index < CRACKS.arms; index += 1) {
    const heading = (firstHeading + Math.round((index * 8) / CRACKS.arms)) % 8;
    walk(cells, random, center + between(random, -1, 1), center + between(random, -1, 1), heading, GRID_SIZE * 1.4, 0, true);
  }
  const base = [...cells.values()];
  for (let index = 0; index < CRACKS.chips; index += 1) {
    const origin = base[between(random, 0, base.length - 1)];
    add(cells, origin.x + between(random, -2, 2), origin.y + between(random, -2, 2), origin.order + between(random, 1, 4), true);
  }
  return [...cells.values()];
}

export function drawBlockCracks(context, stage, seed) {
  context.clearRect(0, 0, GRID_SIZE, GRID_SIZE);
  if (stage <= 0) return;
  const cells = buildCells(createRandom(seed + 7919));
  const maxOrder = cells.reduce((highest, cell) => Math.max(highest, cell.order), 1);
  const reveal = Math.min(1, stage / (CRACKS.stages - 1));
  for (const cell of cells) {
    if (cell.order / maxOrder > reveal) continue;
    context.fillStyle = cell.chip ? "rgba(14, 7, 3, 0.5)" : "rgba(14, 7, 3, 0.85)";
    context.fillRect(cell.x, cell.y, 1, 1);
  }
}