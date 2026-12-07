// Unit tests for the verdict engine — deterministic, no network.
import { evaluateToken } from "../lib/verdict.js";

let passed = 0, failed = 0;
function expect(name, cond, detail = "") {
  if (cond) { passed++; console.log("  ✓", name); }
  else { failed++; console.log("  ✕", name, detail); }
}

const base = {
  address: "X", name: "Test", symbol: "TST", priceUsd: 1, marketCapUsd: 1e7,
  totalReserveUsd: 2_000_000, poolCount: 5,
  topPool: { name: "TST/SOL", reserveUsd: 1_000_000, createdAtIso: new Date(Date.now() - 400 * 864e5).toISOString(), dexName: "raydium" },
  tx24h: { buys: 1000, sells: 900 },
  mintAuthority: null, freezeAuthority: null,
  top10Pct: 15, holdersCount: 50000, isHoneypot: false, gtScore: 80,
  coingeckoCoinId: "test", categories: [], tokenProgram: "spl-token", extensions: {},
};

console.log("verdict engine:");
let r = evaluateToken(base);
expect("clean token scores 100 / Looks OK", r.score === 100 && r.verdict.key === "ok", JSON.stringify(r.score));

r = evaluateToken({ ...base, mintAuthority: "SomeKey", freezeAuthority: "SomeKey" });
expect("mint+freeze active → 55 / Be careful", r.score === 55 && r.verdict.key === "caution", JSON.stringify(r.score));

r = evaluateToken({ ...base, totalReserveUsd: 5000, topPool: { ...base.topPool, createdAtIso: new Date().toISOString(), reserveUsd: 4000 }, mintAuthority: "K", top10Pct: 90 });
expect("fresh thin concentrated token → High risk", r.verdict.key === "high_risk" && r.score < 45, JSON.stringify(r.score));

r = evaluateToken({ ...base, isHoneypot: true });
expect("honeypot caps score at 5", r.score === 5 && r.verdict.key === "high_risk");

r = evaluateToken({ ...base, mintAuthority: "CircleKey", freezeAuthority: "CircleKey", coingeckoCoinId: "usd-coin", categories: ["stablecoins"] });
expect("stablecoin mint/freeze exempt", r.score === 100, JSON.stringify(r.score));

r = evaluateToken({ ...base, tx24h: { buys: 100, sells: 400 } });
expect("heavy sell pressure deducts 10", r.score === 90, JSON.stringify(r.score));

r = evaluateToken({ ...base, extensions: { permanentDelegate: "DelKey", transferFeeBps: 0 } });
expect("permanent delegate deducts 20", r.score === 80, JSON.stringify(r.score));

r = evaluateToken({ ...base, totalReserveUsd: null, topPool: null, tx24h: null, top10Pct: null, gtScore: null, mintAuthority: undefined, freezeAuthority: undefined });
expect("missing data degrades, never crashes", r.score >= 0 && r.score < 100 && r.checks.length >= 5, JSON.stringify(r.score));

r = evaluateToken(base);
expect("$100 impact computed from top pool", r.impact100Pct != null && r.impact100Pct > 0 && r.impact100Pct < 0.1, JSON.stringify(r.impact100Pct));

expect("every check has plain text + source", r.checks.every((c) => c.plain && c.source && c.title));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
