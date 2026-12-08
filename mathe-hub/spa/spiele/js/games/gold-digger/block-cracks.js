import { CRACKS, GRID_SIZE } from "./config.js";
import { createRandom } from "./random.js";

const DIRECTIONS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

function between(random, minimum, maximum) {
  return minimum + Math.floor(random() * (maximum - minimum + 1));
}

function turn(heading, random) {
  return (heading + (random() < 0.5 ? -1 : 1) + 8) % 8;
}

function walk(pixels, random, startX, startY, startHeading, length, startOrder) {
  let x = startX;
  let y = startY;
  let base = startHeading;
  for (let step = 1; step <= length; step += 1) {
    if (random() < CRACKS.drift) base = turn(base, random);
    const heading = random() < CRACKS.wobble ? turn(base, random) : base;
    x += DIRECTIONS[heading][0];
    y += DIRECTIONS[heading][1];
    pixels.push({ x, y, heading: base, order: startOrder + step });
  }
}

function buildPixels(random) {
  const center = Math.floor(GRID_SIZE / 2);
  const firstHeading = between(random, 0, 7);
  const pixels = [];
  for (let index = 0; index < CRACKS.mainCount; index += 1) {
    const heading = (firstHeading + Math.round((index * 8) / CRACKS.mainCount) + between(random, 0, 1)) % 8;
    const length = between(random, CRACKS.minLength, CRACKS.maxLength);
    const arm = [];
    walk(arm, random, center, center, heading, length, 0);
    pixels.push(...arm);
    if (random() < CRACKS.branchChance && arm.length > 3) {
      const origin = arm[between(random, 1, arm.length - 3)];
      const branchLength = between(random, CRACKS.branchMin, CRACKS.branchMax);
      walk(pixels, random, origin.x, origin.y, turn(origin.heading, random), branchLength, origin.order);
    }
  }
  return pixels;
}

export function drawBlockCracks(context, stage, seed) {
  context.clearRect(0, 0, GRID_SIZE, GRID_SIZE);
  if (stage <= 0) return;
  const depth = Math.ceil(((CRACKS.maxLength + CRACKS.branchMax) * stage) / CRACKS.stages);
  context.fillStyle = "rgba(14, 7, 3, 0.85)";
  for (const pixel of buildPixels(createRandom(seed + 7919))) {
    if (pixel.order > depth) continue;
    if (pixel.x < 0 || pixel.y < 0 || pixel.x >= GRID_SIZE || pixel.y >= GRID_SIZE) continue;
    context.fillRect(pixel.x, pixel.y, 1, 1);
  }
}