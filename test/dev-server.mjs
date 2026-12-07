// Tiny local dev server: serves public/ + /api/* without Vercel. Judge-friendly.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import checkHandler from "../api/check.js";
import riskyHandler from "../api/risky.js";

// Load .env if present (simple KEY=VALUE parser, no dependency)
try {
  const env = await readFile(new URL("../.env", import.meta.url), "utf8");
  for (const line of env.split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch { /* no .env — fine */ }

const pubDir = fileURLToPath(new URL("../public/", import.meta.url));
const MIME = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".svg": "image/svg+xml" };

function wrapRes(res) {
  return {
    status(code) { res.statusCode = code; return this; },
    setHeader(k, v) { res.setHeader(k, v); return this; },
    json(obj) { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(obj)); },
  };
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/check") {
    req.query = Object.fromEntries(url.searchParams);
    return checkHandler(req, wrapRes(res));
  }
  if (url.pathname === "/api/risky") return riskyHandler(req, wrapRes(res));
  const path = url.pathname === "/" || url.pathname.startsWith("/check/")
    ? "/index.html" : url.pathname;
  try {
    const body = await readFile(join(pubDir, path));
    res.setHeader("Content-Type", MIME[extname(path)] || "application/octet-stream");
    res.end(body);
  } catch {
    res.statusCode = 404; res.end("Not found");
  }
});

const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`PreSwapCheck dev server: http://localhost:${port}`));
