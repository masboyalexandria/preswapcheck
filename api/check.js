import { checkToken } from "../lib/check.js";

const cache = new Map(); // address -> { at, payload }
const TTL_MS = 60_000;

export default async function handler(req, res) {
  const address = req.query?.address || new URL(req.url, "http://x").searchParams.get("address");
  if (!address) {
    res.status(400).json({ error: "missing_address", message: "Pass ?address=<solana token mint>" });
    return;
  }
  const key = address.trim();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) {
    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=120");
    res.status(200).json(hit.payload);
    return;
  }
  try {
    const payload = await checkToken(key);
    if (!payload.error) cache.set(key, { at: Date.now(), payload });
    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=120");
    res.status(payload.error ? 400 : 200).json(payload);
  } catch (err) {
    res.status(502).json({ error: "upstream_failure", message: "A data source failed to respond. Please try again in a moment." });
  }
}
