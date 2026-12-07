// PreSwapCheck data layer: CoinGecko API (core market/security data) +
// Solana mainnet RPC (ground-truth mint state). Server-side only — the
// CoinGecko key never reaches the browser.

import { evaluateToken } from "./verdict.js";

const CG_BASE = process.env.COINGECKO_API_BASE || "https://pro-api.coingecko.com/api/v3";
const RPC_URL = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isValidSolanaAddress(addr) {
  return typeof addr === "string" && BASE58_RE.test(addr.trim());
}

async function fetchRetry(url, opts, attempts = 3) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(15000) });
      if (res.status >= 500 && i < attempts - 1) { await new Promise((r) => setTimeout(r, 600 * (i + 1))); continue; }
      return res;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    }
  }
  throw lastErr;
}

async function cgFetch(path) {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return { ok: false, reason: "no_key" };
  try {
    const res = await fetchRetry(CG_BASE + path, {
      headers: { "x-cg-pro-api-key": key, accept: "application/json" },
    });
    if (res.status === 404) return { ok: false, reason: "not_found" };
    if (!res.ok) return { ok: false, reason: "http_" + res.status };
    return { ok: true, data: await res.json() };
  } catch {
    return { ok: false, reason: "network_error" };
  }
}

async function rpc(method, params) {
  try {
    const res = await fetchRetry(RPC_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    if (!res.ok) return { ok: false, reason: "http_" + res.status };
    const json = await res.json();
    if (json.error) return { ok: false, reason: "rpc_" + json.error.code };
    return { ok: true, result: json.result };
  } catch {
    return { ok: false, reason: "network_error" };
  }
}

// Parse Token-2022 extensions that matter for buyer safety.
function parseExtensions(parsedInfo) {
  const ext = { permanentDelegate: null, transferFeeBps: 0 };
  const list = parsedInfo?.extensions || [];
  for (const e of list) {
    if (e.extension === "permanentDelegate" && e.state?.delegate) {
      ext.permanentDelegate = e.state.delegate;
    }
    if (e.extension === "transferFeeConfig" && e.state?.newerTransferFee) {
      ext.transferFeeBps = e.state.newerTransferFee.transferFeeBasisPoints || 0;
    }
  }
  return ext;
}

export async function checkToken(rawAddress) {
  const address = (rawAddress || "").trim();
  if (!isValidSolanaAddress(address)) {
    return { error: "invalid_address", message: "That doesn't look like a Solana token address (base58, 32–44 characters)." };
  }

  // Fetch everything in parallel; each source degrades gracefully.
  const [cgToken, cgInfo, cgPools, mintInfo, largest] = await Promise.all([
    cgFetch(`/onchain/networks/solana/tokens/${address}`),
    cgFetch(`/onchain/networks/solana/tokens/${address}/info`),
    cgFetch(`/onchain/networks/solana/tokens/${address}/pools`),
    rpc("getAccountInfo", [address, { encoding: "jsonParsed" }]),
    rpc("getTokenLargestAccounts", [address]),
  ]);

  const mintValue = mintInfo.ok ? mintInfo.result?.value : null;
  const isMint = mintValue?.data?.parsed?.type === "mint";
  if (mintInfo.ok && !mintValue) {
    return { error: "not_found_onchain", message: "No account exists at that address on Solana mainnet. Check the address and try again." };
  }
  if (mintInfo.ok && mintValue && !isMint) {
    return { error: "not_a_mint", message: "That address exists on Solana but it isn't a token mint. Paste the token's mint address (the one shown on explorers and DEX pages)." };
  }

  const parsed = isMint ? mintValue.data.parsed.info : null;
  const tokenProgram = mintValue?.data?.program || null; // "spl-token" | "token-2022"
  const extensions = parseExtensions(parsed);

  const tok = cgToken.ok ? cgToken.data?.data?.attributes : null;
  const info = cgInfo.ok ? cgInfo.data?.data?.attributes : null;
  const pools = cgPools.ok ? (cgPools.data?.data || []) : [];
  // Top pool = highest reserve; pool age = oldest pool among the top page
  // (pools are recreated constantly on Solana; the oldest surviving pool is
  // the honest "how long has this traded" signal available from the API).
  const poolsByReserve = [...pools].sort((a, b) =>
    Number(b.attributes?.reserve_in_usd || 0) - Number(a.attributes?.reserve_in_usd || 0));
  const topPoolRaw = poolsByReserve[0]?.attributes || null;
  const oldestPoolCreatedAt = pools
    .map((p) => p.attributes?.pool_created_at)
    .filter(Boolean)
    .sort()[0] || null;
  // Sell pressure aggregated across the top 5 pools (single-pool numbers are noise)
  const aggTx = poolsByReserve.slice(0, 5).reduce((acc, p) => {
    const h = p.attributes?.transactions?.h24;
    if (h) { acc.buys += h.buys || 0; acc.sells += h.sells || 0; }
    return acc;
  }, { buys: 0, sells: 0 });
  const hasTx = poolsByReserve.some((p) => p.attributes?.transactions?.h24);
  // Liquidity: CoinGecko total, falling back to the sum of pool reserves
  const reserveSum = pools.reduce((acc, p) => acc + Number(p.attributes?.reserve_in_usd || 0), 0);
  const totalReserveUsd = tok?.total_reserve_in_usd != null
    ? Number(tok.total_reserve_in_usd)
    : (pools.length ? reserveSum : null);

  // RPC top-10 concentration (best effort; public RPC often 429s this method)
  let rpcTop10Pct = null;
  if (largest.ok && parsed?.supply) {
    const supply = BigInt(parsed.supply);
    if (supply > 0n) {
      const top10Sum = largest.result.value.slice(0, 10)
        .reduce((acc, a) => acc + BigInt(a.amount), 0n);
      rpcTop10Pct = Number((top10Sum * 10000n) / supply) / 100;
    }
  }

  const num = (v) => (v == null ? null : Number(v));
  const input = {
    address,
    name: tok?.name || info?.name || null,
    symbol: tok?.symbol || info?.symbol || null,
    imageUrl: tok?.image_url || info?.image_url || null,
    priceUsd: num(tok?.price_usd),
    marketCapUsd: num(tok?.market_cap_usd),
    fdvUsd: num(tok?.fdv_usd),
    volume24hUsd: num(tok?.volume_usd?.h24),
    totalReserveUsd,
    poolCount: pools.length || null,
    topPool: topPoolRaw ? {
      name: topPoolRaw.name,
      address: topPoolRaw.address,
      reserveUsd: num(topPoolRaw.reserve_in_usd),
      createdAtIso: oldestPoolCreatedAt,
      dexName: poolsByReserve[0]?.relationships?.dex?.data?.id || null,
    } : null,
    tx24h: hasTx ? aggTx : null,
    priceChange24hPct: num(topPoolRaw?.price_change_percentage?.h24),
    // Solana RPC = ground truth for authority state
    mintAuthority: parsed ? (parsed.mintAuthority ?? null) : undefined,
    freezeAuthority: parsed ? (parsed.freezeAuthority ?? null) : undefined,
    // CoinGecko cross-check values (API returns "yes"/"no"/"unknown" strings)
    cgMintActive: info?.mint_authority === "yes" ? true : info?.mint_authority === "no" ? false : null,
    cgFreezeActive: info?.freeze_authority === "yes" ? true : info?.freeze_authority === "no" ? false : null,
    top10Pct: num(info?.holders?.distribution_percentage?.top_10),
    holdersCount: info?.holders?.count ?? null,
    rpcTop10Pct,
    isHoneypot: info?.is_honeypot === "yes" ? true : info?.is_honeypot === "no" ? false : null,
    gtScore: num(info?.gt_score),
    developerHoldingPct: num(info?.developer_holding_percentage),
    coingeckoCoinId: tok?.coingecko_coin_id || info?.coingecko_coin_id || null,
    categories: info?.categories || null,
    tokenProgram,
    extensions,
  };

  const result = evaluateToken(input);

  // Cross-check note: does CoinGecko agree with the chain on authorities?
  const authorityAgreement = parsed && info && input.cgMintActive != null && input.cgFreezeActive != null
    ? (Boolean(input.mintAuthority) === input.cgMintActive &&
       Boolean(input.freezeAuthority) === input.cgFreezeActive)
    : null;

  return {
    address,
    token: {
      name: input.name, symbol: input.symbol, imageUrl: input.imageUrl,
      priceUsd: input.priceUsd, marketCapUsd: input.marketCapUsd, fdvUsd: input.fdvUsd,
      volume24hUsd: input.volume24hUsd, priceChange24hPct: input.priceChange24hPct,
      totalReserveUsd: input.totalReserveUsd, poolCount: input.poolCount,
      holdersCount: input.holdersCount, coingeckoCoinId: input.coingeckoCoinId,
      tokenProgram, topPool: input.topPool,
      supply: parsed?.supply ?? null, decimals: parsed?.decimals ?? null,
    },
    verdict: result.verdict,
    score: result.score,
    headline: result.headline,
    checks: result.checks,
    impact100Pct: result.impact100Pct,
    sources: {
      coingecko: cgToken.ok ? "live" : cgToken.reason,
      solanaRpc: mintInfo.ok ? "live" : mintInfo.reason,
      authorityAgreement,
      rpcLargestAccounts: largest.ok ? "live" : largest.reason,
    },
    checkedAt: new Date().toISOString(),
    disclaimer: "PreSwapCheck reads public market and on-chain data. It is a safety screen, not financial advice. Always do your own research.",
  };
}
