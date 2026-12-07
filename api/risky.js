// Finds a current "risky example" token live: a fresh Solana pool whose
// token still has an active mint authority and thin liquidity. Powers the
// "Try a risky one" chip so the demo always shows a real red-flag case.
import { checkToken } from "../lib/check.js";

const CG_BASE = process.env.COINGECKO_API_BASE || "https://pro-api.coingecko.com/api/v3";
let cache = { at: 0, payload: null };
const TTL_MS = 10 * 60_000;

export default async function handler(req, res) {
  if (cache.payload && Date.now() - cache.at < TTL_MS) {
    res.setHeader("Cache-Control", "public, s-maxage=300");
    res.status(200).json(cache.payload);
    return;
  }
  const key = process.env.COINGECKO_API_KEY;
  if (!key) { res.status(503).json({ error: "no_key" }); return; }
  try {
    const r = await fetch(`${CG_BASE}/onchain/networks/solana/new_pools?page=1&include=base_token`, {
      headers: { "x-cg-pro-api-key": key, accept: "application/json" },
    });
    if (!r.ok) throw new Error("cg_" + r.status);
    const json = await r.json();
    const pools = json.data || [];
    const included = new Map((json.included || []).map((i) => [i.id, i]));
    // Candidate base tokens from fresh pools with modest liquidity
    const candidates = [];
    for (const p of pools) {
      const baseId = p.relationships?.base_token?.data?.id;
      const tok = included.get(baseId);
      const addr = tok?.attributes?.address || baseId?.replace("solana_", "");
      const reserve = Number(p.attributes?.reserve_in_usd || 0);
      if (addr && reserve > 500 && reserve < 200000) candidates.push(addr);
      if (candidates.length >= 6) break;
    }
    for (const addr of candidates) {
      const result = await checkToken(addr);
      if (!result.error && result.score < 45) {
        cache = { at: Date.now(), payload: { address: addr, score: result.score, symbol: result.token.symbol } };
        res.setHeader("Cache-Control", "public, s-maxage=300");
        res.status(200).json(cache.payload);
        return;
      }
    }
    res.status(404).json({ error: "none_found", message: "No suitably risky fresh token right now." });
  } catch {
    res.status(502).json({ error: "upstream_failure" });
  }
}
