import { cpSync, mkdirSync, rmSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const out = join(root, "public");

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

writeFileSync(
  join(out, "build-id.txt"),
  `built=${new Date().toISOString()}\ncommit=${process.env.VERCEL_GIT_COMMIT_SHA || "local"}\n`,
);

console.log("public/ ready");
