import { cpSync, mkdirSync, rmSync, existsSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { STATIC_ASSETS } from "../mathe-hub/scripts/static-pages.mjs";

const root = process.cwd();
const out = join(root, "public");

const run = (script) => {
  const result = spawnSync(process.execPath, [join(root, "scripts", script)], {
    stdio: "inherit",
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
};

run("generate-legal-static.mjs");
run("generate-auth-static.mjs");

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

// Auth-Startseite + Login/Register als Root
for (const name of ["index", "login", "register", "admin-login"]) {
  const src = join(root, "auth-static", `${name}.html`);
  writeFileSync(join(out, `${name}.html`), readFileSync(src, "utf8"));
  console.log("auth", name);
}

mkdirSync(join(out, "css"), { recursive: true });
mkdirSync(join(out, "js"), { recursive: true });
copy("css/app.css", "css/app.css");
copy("css/legal.css", "css/legal.css");
copy("js/auth.js", "js/auth.js");
copy("js/cookies.js", "js/cookies.js");

// Neutrales Design der Auth-Seiten aus dem Backend übernehmen
for (const asset of STATIC_ASSETS) {
  const target = join(out, asset);
  if (!existsSync(target)) {
    copy(join("mathe-hub", "public", asset), asset);
  }
}

// Spiele-SPA unter /spiele (ohne Auth-Root-Dateien vermischen)
mkdirSync(join(out, "spiele"), { recursive: true });
copy("index.html", "spiele/index.html");
copy("css", "spiele/css");
copy("js", "spiele/js");
copy("assets", "spiele/assets");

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

console.log("public/ ready (auth start + /spiele)");
