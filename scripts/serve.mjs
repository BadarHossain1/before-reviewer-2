// Serves out/ like the live site: same security headers, and "/privacy" finds privacy.html.
// Usage: node scripts/serve.mjs [port]
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const port = Number(process.argv[2] ?? 4173);
const { headers } = JSON.parse(readFileSync("vercel.json", "utf8"));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".json": "application/json" };

createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  const file = [join("out", path), join("out", `${path}.html`), join("out", path, "index.html")].find((f) => existsSync(f) && statSync(f).isFile());
  for (const { headers: list } of headers.slice(0, 1)) for (const { key, value } of list) response.setHeader(key, value);
  if (!file) return response.writeHead(404).end("Not found");
  response.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" }).end(request.method === "HEAD" ? undefined : readFileSync(file));
}).listen(port, "127.0.0.1", () => console.log(`http://127.0.0.1:${port}`));
