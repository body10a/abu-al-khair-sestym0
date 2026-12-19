import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const checks = [];
const check = (name, ok) => checks.push([name, Boolean(ok)]);

for (const f of ["vercel.json", "package.json", "y/package.json", "y/src/App.jsx", "y/src/Login.jsx", "server/serverless.js", "api/_vercel-handler.js", "abuAlkhair.db"]) {
  check(`file exists: ${f}`, fs.existsSync(path.join(root, f)));
}

const jsFiles = [];
const walk = (dir) => {
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(rel);
    else if (rel.endsWith(".js")) jsFiles.push(rel);
  }
};
walk("api");
walk("server");
for (const f of jsFiles) {
  let ok = true;
  try { execFileSync(process.execPath, ["--check", path.join(root, f)], { stdio: "pipe" }); } catch { ok = false; }
  check(`syntax ok: ${f}`, ok);
}

for (const f of ["package.json", "y/package.json", "vercel.json"]) {
  let ok = true;
  try { JSON.parse(read(f)); } catch { ok = false; }
  check(`valid JSON: ${f}`, ok);
}

check("account change has no bootstrap bypass", !/bootstrapOk/.test(read("api/settings/account.js")));
check("account change requires the current username", /currentUsername===String\(current\.username\)/.test(read("api/settings/account.js")));
check("login is remembered on the device", /admin_session/.test(read("y/src/App.jsx")));
check("Vercel output folder is y/dist", JSON.parse(read("vercel.json")).outputDirectory === "y/dist");

let failed = 0;
for (const [name, ok] of checks) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) failed++;
}
if (failed) { console.error(`${failed} check(s) failed`); process.exit(1); }
console.log(`All ${checks.length} checks passed.`);
