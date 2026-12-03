import { CRACKS } from "./config.js";
import { createRandom } from "./random.js";

const DIRECTIONS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

function walk(pixels, random, startX, startY, startHeading, steps, startOrder) {
  let x = startX;
  let y = startY;
  let heading = startHeading;
  let run = 0;
  for (let step = 1; step <= steps; step += 1) {
    if (run === 0) {
      const turn = random() < 0.7 ? (random() < 0.5 ? -1 : 1) : 0;
      heading = (heading + turn + 8) % 8;
      run = CRACKS.runMin + Math.floor(random() * (CRACKS.runMax - CRACKS.runMin + 1));
    }
    run -= 1;
    x += DIRECTIONS[heading][0];
    y += DIRECTIONS[heading][1];
    pixels.push({ x, y, heading, order: startOrder + step });
  }
}

function buildPixels(random) {
  const center = Math.floor(CRACKS.resolution / 2);
  const pixels = [];
  for (let index = 0; index < CRACKS.walkCount; index += 1) {
    const heading = Math.floor((index / CRACKS.walkCount) * 8 + random() * 1.5) % 8;
    const steps = CRACKS.minSteps + Math.floor(random() * (CRACKS.maxSteps - CRACKS.minSteps + 1));
    const startX = center + Math.floor(random() * 5) - 2;
    const startY = center + Math.floor(random() * 5) - 2;
    const main = [];
    walk(main, random, startX, startY, heading, steps, 0);
    pixels.push(...main);
    if (random() < CRACKS.branchChance) {
      const origin = main[Math.floor(random() * Math.min(main.length, 8))];
      const branchHeading = (origin.heading + (random() < 0.5 ? 2 : 6)) % 8;
      const length = CRACKS.branchMin + Math.floor(random() * (CRACKS.branchMax - CRACKS.branchMin + 1));
      walk(pixels, random, origin.x, origin.y, branchHeading, length, origin.order);
    }
  }
  return pixels;
}

export function drawBlockCracks(context, stage, seed) {
  const size = CRACKS.resolution;
  context.clearRect(0, 0, size, size);
  if (stage <= 0) return;
  const depth = Math.ceil(((CRACKS.maxSteps + CRACKS.branchMax) * stage) / CRACKS.stages);
  context.fillStyle = "rgba(14, 7, 3, 0.85)";
  for (const pixel of buildPixels(createRandom(seed + 7919))) {
    if (pixel.order > depth) continue;
    if (pixel.x < 0 || pixel.y < 0 || pixel.x >= size || pixel.y >= size) continue;
    context.fillRect(pixel.x, pixel.y, 1, 1);
  }
}