import { cpSync, mkdirSync, rmSync, existsSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const out = join(root, "public");

spawnSync(process.execPath, [join(root, "scripts", "generate-legal-static.mjs")], {
  stdio: "inherit",
});

if (existsSync(out)) {
  rmSync(out, { recursive: true, force: true });
}
mkdirSync(out, { recursive: true });

const copy = (from, to) => {
  const src = join(root, from);
  if (!existsSync(src)) {
    console.warn("skip missing:", from);
    return;
  }
  cpSync(src, join(out, to), { recursive: true });
  console.log("copied", from, "->", to);
};

copy("index.html", "index.html");
copy("css", "css");
copy("js", "js");
copy("assets", "assets");

const legalDir = join(root, "legal-static");
if (existsSync(legalDir)) {
  for (const name of [
    "impressum",
    "datenschutz",
    "nutzungsbedingungen",
    "jugendschutz",
    "virtuelle-waehrung",
    "schulnutzung",
    "cookies",
  ]) {
    const src = join(legalDir, `${name}.html`);
    if (existsSync(src)) {
      writeFileSync(join(out, `${name}.html`), readFileSync(src, "utf8"));
      console.log("legal", name);
    }
  }
}

writeFileSync(
  join(out, "build-id.txt"),
  `built=${new Date().toISOString()}\ncommit=${process.env.VERCEL_GIT_COMMIT_SHA || "local"}\n`,
);

console.log("public/ ready");
