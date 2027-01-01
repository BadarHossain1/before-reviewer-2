// Runs after "next build", on the finished files in out/:
//  1. locks every page with a security rule that allows only our own scripts and no other site;
//  2. writes sw.js, which keeps the whole site on the device so it works without internet.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const OUT = "out";
const files = readdirSync(OUT, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));

for (const file of files.filter((f) => f.endsWith(".html"))) {
  const html = readFileSync(file, "utf8");
  const inline = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
  const rule = [
    "default-src 'self'", `script-src 'self' ${[...new Set(inline)].join(" ")}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
    "connect-src 'self'", "worker-src 'self' blob:", "object-src 'none'", "base-uri 'none'", "form-action 'none'",
  ].join("; ");
  const locked = html.replace(/<head>/, `<head><meta http-equiv="Content-Security-Policy" content="${rule}"/>`);
  if (locked === html) throw new Error(`${file} has no <head>`);
  writeFileSync(file, locked);
}

const addresses = files.map((f) => `/${relative(OUT, f).split(sep).join("/")}`)
  .filter((a) => !/\/sw\.js$|\.txt$|\.map$|\/share\.png$|\/(?:404|_not-found)/.test(a))
  .map((a) => (a === "/index.html" ? "/" : a.replace(/\.html$/, "")));
const version = createHash("sha256").update(files.filter((f) => !f.endsWith("sw.js")).sort().map((f) => createHash("sha256").update(readFileSync(f)).digest("hex")).join()).digest("hex").slice(0, 12);
writeFileSync(join(OUT, "sw.js"), readFileSync("scripts/sw.js", "utf8").replace("__VERSION__", version).replace('["__FILES__"]', JSON.stringify(addresses)));
console.log(`Locked the pages. ${addresses.length} files work offline (version ${version}).`);
