import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderStaticAuthPages } from "../mathe-hub/scripts/static-pages.mjs";

const outDir = join(process.cwd(), "auth-static");
mkdirSync(outDir, { recursive: true });

for (const [name, html] of Object.entries(renderStaticAuthPages())) {
  writeFileSync(join(outDir, `${name}.html`), html);
}
console.log("wrote auth-static pages");
