/**
 * Bündelt den Bereich nach dem Login (spa/spiele) für die Auslieferung:
 * - ein minifiziertes JS-Paket statt ~44 einzelner ES-Module (kein Import-Wasserfall)
 * - ein CSS-Paket statt der @import-Kette
 * - Dateinamen mit Content-Hash → dürfen ein Jahr im Browser-Cache bleiben
 * Ergebnis: spa/spiele/dist/ inkl. index.html. Ohne dist/ liefert der Server
 * weiterhin die Quelldateien aus (lokale Entwicklung).
 * Aufruf: node scripts/build-spa.mjs
 */
import { build } from "esbuild";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const spaDir = join(root, "spa", "spiele");
const outDir = join(spaDir, "dist");
const sourceHtml = join(spaDir, "index.html");

if (!existsSync(sourceHtml)) {
  console.log("build-spa: spa/spiele/index.html fehlt, nichts zu bündeln");
  process.exit(0);
}

const html = readFileSync(sourceHtml, "utf8");
const refs = [
  ...html.matchAll(/<link rel="stylesheet" href="((?:css|js)\/[^"]+)">/g),
  ...html.matchAll(/<script type="module" src="(js\/[^"]+)"><\/script>/g),
].map((match) => match[1]);

rmSync(outDir, { recursive: true, force: true });

const result = await build({
  entryPoints: refs.map((ref) => join(spaDir, ref)),
  outdir: outDir,
  bundle: true,
  splitting: true,
  format: "esm",
  minify: true,
  target: ["es2020", "safari15"],
  entryNames: "[name]-[hash]",
  chunkNames: "chunk-[hash]",
  assetNames: "assets/[name]-[hash]",
  // Bilder aus CSS (url(...)) werden mit Hash kopiert; Bildpfade im JS bleiben unverändert.
  loader: { ".png": "file", ".svg": "file", ".webp": "file", ".woff2": "file", ".ttf": "file", ".woff": "file" },
  metafile: true,
  logLevel: "warning",
});

const outputs = Object.entries(result.metafile.outputs);
let outHtml = html;
for (const ref of refs) {
  const entry = relative(root, join(spaDir, ref)).replaceAll("\\", "/");
  const output = outputs.find(([, meta]) => meta.entryPoint === entry);
  if (!output) throw new Error(`build-spa: keine Ausgabe für ${ref}`);
  const target = relative(spaDir, join(root, output[0])).replaceAll("\\", "/");
  outHtml = outHtml.replace(`"${ref}"`, `"${target}"`);
}

// Sichtbarer Ladezustand, bis das Paket gerendert hat (wird vom Router ersetzt).
outHtml = outHtml.replace(
  '<main id="page-container" class="page-container"></main>',
  '<main id="page-container" class="page-container"><p class="app-loading" role="status">Lade …</p></main>',
);

writeFileSync(join(outDir, "index.html"), outHtml);

const totalKb = outputs.reduce((sum, [, meta]) => sum + meta.bytes, 0) / 1024;
console.log(`build-spa: ${refs.length} Einstiegspunkte → ${outputs.length} Dateien, ${totalKb.toFixed(1)} KB`);
