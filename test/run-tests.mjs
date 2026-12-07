// Live integration test: 5 real Solana tokens, verdicts cross-checked
// against Solana RPC ground truth. Requires COINGECKO_API_KEY in env/.env.
// Run: npm test
import { readFile } from "node:fs/promises";

try {
  const env = await readFile(new URL("../.env", import.meta.url), "utf8");
  for (const line of env.split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch { /* env may come from shell */ }

const { checkToken } = await import("../lib/check.js");

const TOKENS = [
  { label: "BONK (established memecoin)", addr: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", expect: ["ok", "caution"] },
  { label: "USDC (regulated stablecoin)", addr: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", expect: ["ok", "caution"] },
  { label: "Wrapped SOL", addr: "So11111111111111111111111111111111111111112", expect: ["ok", "caution"] },
  { label: "JUP (established DeFi)", addr: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", expect: ["ok", "caution"] },
  { label: "BLUEDOGE (fresh pump.fun, thin liquidity)", addr: "8zjN2XWu9XqQbnsXpUAEs4S3ScHGAYf44Yh4wVw2pump", expect: ["high_risk", "caution"] },
  { label: "ZEC bridged (mint authority ACTIVE)", addr: "A7bdiYdS5GjqGFtxf17ppRHtDKPkkRqbKtR27dxvQXaS", expect: ["caution", "high_risk"] },
  { label: "BITCOINER (Token-2022)", addr: "CiYjMv6g6QvsAExDtdpcHPraCcZPRNu28Fad4ekEETCH", expect: ["ok", "caution", "high_risk"] },
];

async function rpcMint(addr) {
  const res = await fetch("https://api.mainnet-beta.solana.com", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: [addr, { encoding: "jsonParsed" }] }),
  });
  const j = await res.json();
  return j.result?.value?.data?.parsed?.info || null;
}

let passed = 0, failed = 0;
const summary = [];
for (const t of TOKENS) {
  console.log(`\n=== ${t.label} ===`);
  const [r, mint] = await Promise.all([checkToken(t.addr), rpcMint(t.addr)]);
  if (r.error) { failed++; console.log("  ✕ checkToken error:", r.error, r.message); continue; }
  console.log(`  ${r.token.name} (${r.token.symbol}) — score ${r.score}/100 → ${r.verdict.label}`);
  console.log(`  ${r.headline}`);
  for (const c of r.checks) console.log(`   ${c.status === "ok" ? "✓" : c.status === "warn" ? "!" : "✕"} ${c.title}: ${c.value} (${c.points} pts) [${c.source}]`);

  const verdictOk = t.expect.includes(r.verdict.key);
  console.log(`  ${verdictOk ? "✓" : "✕"} verdict in expected set ${JSON.stringify(t.expect)}`);
  verdictOk ? passed++ : failed++;

  // Ground-truth cross-check: app's mint/freeze claims must match chain
  const mintCheck = r.checks.find((c) => c.id === "mint_authority");
  const freezeCheck = r.checks.find((c) => c.id === "freeze_authority");
  const chainMintActive = mint?.mintAuthority != null;
  const chainFreezeActive = mint?.freezeAuthority != null;
  const appMintActive = /active/i.test(mintCheck?.value || "");
  const appFreezeActive = /active/i.test(freezeCheck?.value || "");
  const authoritiesMatch = chainMintActive === appMintActive && chainFreezeActive === appFreezeActive;
  console.log(`  ${authoritiesMatch ? "✓" : "✕"} authority claims match chain (mint active=${chainMintActive}, freeze active=${chainFreezeActive})`);
  authoritiesMatch ? passed++ : failed++;

  const sourcesOk = r.sources.coingecko === "live" && r.sources.solanaRpc === "live";
  console.log(`  ${sourcesOk ? "✓" : "✕"} both data sources live (CG=${r.sources.coingecko}, RPC=${r.sources.solanaRpc}, agreement=${r.sources.authorityAgreement})`);
  sourcesOk ? passed++ : failed++;

  summary.push({ label: t.label, score: r.score, verdict: r.verdict.label, symbol: r.token.symbol });
}

console.log("\n=== SUMMARY ===");
for (const s of summary) console.log(`  ${s.label}: ${s.score}/100 ${s.verdict}`);
console.log(`\n${passed} assertions passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
