/**
 * Leichter Roulette-Client-Perf-Smoke (Node, kein Browser).
 * Misst Modul-Importzeiten und Choreographie-CPU (synthetisch).
 * Aufruf: npm run roulette:perf
 */
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Minimales rAF für Node-Smoke (kein DOM)
if (typeof globalThis.requestAnimationFrame !== "function") {
  globalThis.requestAnimationFrame = (cb) =>
    setTimeout(() => cb(performance.now()), 16);
}
if (typeof globalThis.cancelAnimationFrame !== "function") {
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function ms(start) {
  return (performance.now() - start).toFixed(1);
}

const t0 = performance.now();
const choreoUrl = pathToFileURL(join(root, "spa/spiele/js/games/roulette/choreography.js")).href;
const { createSpinChoreography } = await import(choreoUrl);
console.log(`import choreography.js: ${ms(t0)} ms`);

const poses = [];
const t1 = performance.now();
await new Promise((resolve) => {
  const spin = createSpinChoreography({
    result: 17,
    pocketCenter: (n) => (n / 37) * Math.PI * 2,
    pocketAngle: (n) => (n / 37) * Math.PI * 2,
    durationMs: 100,
    onUpdate: (pose) => poses.push(pose),
    onDone: resolve,
  });
  spin.start();
  spin.skip();
});
console.log(`choreography 100ms Lauf: ${ms(t1)} ms, Frames≈${poses.length}`);

const last = poses.at(-1);
if (!last || last.ballRadiusT > 0.05) {
  console.error("Endpose erwartet ballRadiusT≈0");
  process.exit(1);
}

console.log("roulette-perf-measure: OK");
console.log("Hinweis: Echtes FPS bitte in ROULETTE-QA.md manuell messen.");
