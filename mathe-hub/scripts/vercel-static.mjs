import { cpSync, mkdirSync, rmSync, existsSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { STATIC_ASSETS, renderStaticAuthPages } from "./static-pages.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "vercel-out");
const pub = join(root, "public");

if (existsSync(out)) rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

for (const [name, html] of Object.entries(renderStaticAuthPages())) {
  writeFileSync(join(out, `${name}.html`), html);
}

for (const asset of STATIC_ASSETS) {
  cpSync(join(pub, asset), join(out, asset));
}

writeFileSync(
  join(out, "build-id.txt"),
  `built=${new Date().toISOString()}\nfrom=mathe-hub-subdir\n`,
);

console.log("mathe-hub/vercel-out ready");
