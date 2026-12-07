// PreSwapCheck verdict engine — pure functions, no I/O. Fully unit-testable.
//
// Scoring starts at 100 and subtracts for each risk signal. Every deduction
// is returned with a plain-English explanation so the UI (and the README)
// can show exactly why a token scored the way it did. No black box.

export const VERDICTS = {
  OK: { key: "ok", label: "Looks OK", emoji: "🟢" },
  CAUTION: { key: "caution", label: "Be careful", emoji: "🟡" },
  HIGH_RISK: { key: "high_risk", label: "High risk", emoji: "🔴" },
};

const KNOWN_STABLECOIN_IDS = new Set([
  "usd-coin", "tether", "dai", "first-digital-usd", "paypal-usd",
  "usds", "ethena-usde", "frax", "true-usd", "paxos-standard",
]);

function fmtUsd(n) {
  if (n == null || !isFinite(n)) return "unknown";
  if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
  if (n >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
  return "$" + n.toFixed(2);
}

function fmtAge(hours) {
  if (hours == null || !isFinite(hours)) return "unknown";
  if (hours < 1) { const m = Math.max(1, Math.round(hours * 60)); return m + (m === 1 ? " minute" : " minutes"); }
  if (hours < 48) return Math.round(hours) + " hours";
  const days = hours / 24;
  if (days < 60) return Math.round(days) + " days";
  const months = days / 30.44;
  if (months < 24) return months.toFixed(1) + " months";
  return (days / 365.25).toFixed(1) + " years";
}

// input shape (all fields optional except address):
// {
//   address, name, symbol, priceUsd, marketCapUsd, fdvUsd, volume24hUsd,
//   totalReserveUsd, topPool: { reserveUsd, createdAtIso, dexName, name },
//   poolCount, tx24h: { buys, sells }, priceChange24hPct,
//   mintAuthority, freezeAuthority,       // from Solana RPC (null = renounced)
//   cgMintAuthority, cgFreezeAuthority,   // from CoinGecko info (cross-check)
//   top10Pct, holdersCount,               // CoinGecko holders distribution
//   rpcTop10Pct,                          // RPC largest accounts (best-effort)
//   isHoneypot, gtScore, developerHoldingPct,
//   coingeckoCoinId, categories, tokenProgram, extensions: { permanentDelegate, transferFeeBps }
// }
export function evaluateToken(t) {
  const checks = [];
  let score = 100;
  const deduct = (points, check) => { score -= points; checks.push({ ...check, points: -points }); };
  const pass = (check) => checks.push({ ...check, points: 0 });

  const isStablecoin = KNOWN_STABLECOIN_IDS.has(t.coingeckoCoinId) ||
    (Array.isArray(t.categories) && t.categories.some((c) => /stablecoin/i.test(c)));

  // --- Honeypot: hard stop -------------------------------------------------
  if (t.isHoneypot === true) {
    checks.push({
      id: "honeypot", status: "bad", points: 0,
      title: "Honeypot warning",
      plain: "CoinGecko flags this token as a honeypot — you may be able to buy but not sell. Do not swap into it.",
      value: "Flagged by CoinGecko", source: "CoinGecko",
    });
    return finish(Math.min(score, 5), checks, t, "Honeypot flag overrides everything else.");
  }

  // --- Liquidity -----------------------------------------------------------
  const liq = t.totalReserveUsd;
  if (liq == null) {
    deduct(20, {
      id: "liquidity", status: "warn", title: "Liquidity",
      plain: "CoinGecko has no liquidity data for this token. If nobody is providing liquidity, you may not be able to sell.",
      value: "No data", source: "CoinGecko",
    });
  } else if (liq < 10000) {
    deduct(35, {
      id: "liquidity", status: "bad", title: "Liquidity",
      plain: `Only ${fmtUsd(liq)} of liquidity across all pools. Selling even a small amount could crash the price or fail.`,
      value: fmtUsd(liq) + " total", source: "CoinGecko",
    });
  } else if (liq < 50000) {
    deduct(25, {
      id: "liquidity", status: "bad", title: "Liquidity",
      plain: `${fmtUsd(liq)} of liquidity is thin. Expect big price swings when you buy or sell.`,
      value: fmtUsd(liq) + " total", source: "CoinGecko",
    });
  } else if (liq < 250000) {
    deduct(12, {
      id: "liquidity", status: "warn", title: "Liquidity",
      plain: `${fmtUsd(liq)} of liquidity. Fine for small swaps, but larger trades will move the price.`,
      value: fmtUsd(liq) + " total", source: "CoinGecko",
    });
  } else if (liq < 1000000) {
    deduct(5, {
      id: "liquidity", status: "ok", title: "Liquidity",
      plain: `${fmtUsd(liq)} of liquidity — healthy for everyday swap sizes.`,
      value: fmtUsd(liq) + " total", source: "CoinGecko",
    });
  } else {
    pass({
      id: "liquidity", status: "ok", title: "Liquidity",
      plain: `${fmtUsd(liq)} of liquidity across ${t.poolCount ?? "several"} pools. Selling should be easy at normal sizes.`,
      value: fmtUsd(liq) + " total", source: "CoinGecko",
    });
  }

  // --- Pool age ------------------------------------------------------------
  // Age = oldest pool among the token's top pools by liquidity. Solana pools
  // are recreated often, so an established token can show young pools; when
  // the token itself is clearly established (many holders, real market cap,
  // strong GT score) the deduction is capped and the text says why.
  const ageHours = t.topPool?.createdAtIso
    ? (Date.now() - new Date(t.topPool.createdAtIso).getTime()) / 3.6e6
    : null;
  const established = (t.holdersCount ?? 0) >= 10000 ||
    (t.marketCapUsd ?? t.fdvUsd ?? 0) >= 5_000_000 || (t.gtScore ?? 0) >= 70;
  if (ageHours == null) {
    deduct(10, {
      id: "pool_age", status: "warn", title: "Pool age",
      plain: "We could not find when trading started. New pools are where most rug pulls happen.",
      value: "Unknown", source: "CoinGecko",
    });
  } else if (ageHours < 24 * 30 && established) {
    deduct(4, {
      id: "pool_age", status: "warn", title: "Pool age",
      plain: `The oldest of its main pools is ${fmtAge(ageHours)} old, but this token itself is established (${t.holdersCount ? t.holdersCount.toLocaleString() + " holders" : "large market cap"}). Solana pools get recreated often, so pool age matters less here.`,
      value: fmtAge(ageHours) + " (established token)", source: "CoinGecko",
    });
  } else if (ageHours < 1) {
    deduct(25, {
      id: "pool_age", status: "bad", title: "Pool age",
      plain: `The main pool is only ${fmtAge(ageHours)} old. Brand-new pools are the highest-risk moment to buy.`,
      value: fmtAge(ageHours) + " old", source: "CoinGecko",
    });
  } else if (ageHours < 24) {
    deduct(18, {
      id: "pool_age", status: "bad", title: "Pool age",
      plain: `The main pool is ${fmtAge(ageHours)} old — less than a day. Most scam tokens die within their first day.`,
      value: fmtAge(ageHours) + " old", source: "CoinGecko",
    });
  } else if (ageHours < 24 * 7) {
    deduct(10, {
      id: "pool_age", status: "warn", title: "Pool age",
      plain: `The main pool is ${fmtAge(ageHours)} old. Still new — give it time to prove itself.`,
      value: fmtAge(ageHours) + " old", source: "CoinGecko",
    });
  } else if (ageHours < 24 * 30) {
    deduct(4, {
      id: "pool_age", status: "warn", title: "Pool age",
      plain: `The main pool has traded for ${fmtAge(ageHours)}. Young, but past the danger window of the first week.`,
      value: fmtAge(ageHours) + " old", source: "CoinGecko",
    });
  } else {
    pass({
      id: "pool_age", status: "ok", title: "Pool age",
      plain: `The main pool has been trading for ${fmtAge(ageHours)}. Longevity is a good sign.`,
      value: fmtAge(ageHours) + " old", source: "CoinGecko",
    });
  }

  // --- Mint authority (Solana RPC is ground truth) -------------------------
  const mintActive = t.mintAuthority != null;
  if (mintActive && isStablecoin) {
    pass({
      id: "mint_authority", status: "ok", title: "Mint authority",
      plain: "The issuer can still create new tokens — normal and expected for a regulated stablecoin, whose supply follows real deposits.",
      value: "Active (stablecoin)", source: "Solana RPC",
    });
  } else if (mintActive) {
    deduct(25, {
      id: "mint_authority", status: "bad", title: "Mint authority",
      plain: "Whoever holds the mint authority can create unlimited new tokens and dump them on you. Safe tokens give this up.",
      value: "Still active ⚠️", source: "Solana RPC",
    });
  } else if (t.mintAuthority === null) {
    pass({
      id: "mint_authority", status: "ok", title: "Mint authority",
      plain: "Nobody can create more of this token. The supply is fixed forever — exactly what you want to see.",
      value: "Renounced ✓", source: "Solana RPC",
    });
  } else {
    deduct(8, {
      id: "mint_authority", status: "warn", title: "Mint authority",
      plain: "We could not read the mint authority from the chain right now, so treat this as unverified.",
      value: "Unverified", source: "Solana RPC",
    });
  }

  // --- Freeze authority ------------------------------------------------------
  const freezeActive = t.freezeAuthority != null;
  if (freezeActive && isStablecoin) {
    pass({
      id: "freeze_authority", status: "ok", title: "Freeze authority",
      plain: "The issuer can freeze tokens — standard compliance tooling for regulated stablecoins.",
      value: "Active (stablecoin)", source: "Solana RPC",
    });
  } else if (freezeActive) {
    deduct(20, {
      id: "freeze_authority", status: "bad", title: "Freeze authority",
      plain: "The creator can freeze your tokens so you cannot sell them. That power should not exist on a fair token.",
      value: "Still active ⚠️", source: "Solana RPC",
    });
  } else if (t.freezeAuthority === null) {
    pass({
      id: "freeze_authority", status: "ok", title: "Freeze authority",
      plain: "Nobody can freeze your tokens. Once you hold them, you can always sell.",
      value: "Renounced ✓", source: "Solana RPC",
    });
  } else {
    deduct(8, {
      id: "freeze_authority", status: "warn", title: "Freeze authority",
      plain: "We could not read the freeze authority from the chain right now, so treat this as unverified.",
      value: "Unverified", source: "Solana RPC",
    });
  }

  // --- Token-2022 extension risks -------------------------------------------
  if (t.extensions?.permanentDelegate) {
    deduct(20, {
      id: "permanent_delegate", status: "bad", title: "Permanent delegate",
      plain: "This Token-2022 mint has a permanent delegate who can move or burn tokens from any wallet, including yours.",
      value: "Present ⚠️", source: "Solana RPC",
    });
  }
  if (t.extensions?.transferFeeBps > 0) {
    deduct(5, {
      id: "transfer_fee", status: "warn", title: "Transfer fee",
      plain: `Every transfer pays a ${(t.extensions.transferFeeBps / 100).toFixed(2)}% fee set by the token. Factor that into any trade.`,
      value: (t.extensions.transferFeeBps / 100).toFixed(2) + "%", source: "Solana RPC",
    });
  }

  // --- Holder concentration ---------------------------------------------------
  const top10 = t.top10Pct ?? t.rpcTop10Pct;
  const top10Source = t.top10Pct != null ? "CoinGecko" : "Solana RPC";
  if (top10 == null) {
    deduct(10, {
      id: "holders", status: "warn", title: "Holder concentration",
      plain: "Holder distribution is unavailable. If a few wallets hold most of the supply, they can crash the price at will.",
      value: "No data", source: "CoinGecko",
    });
  } else if (top10 > 80) {
    deduct(25, {
      id: "holders", status: "bad", title: "Holder concentration",
      plain: `The top 10 wallets hold ${top10.toFixed(1)}% of all tokens. One sell from them can wipe out the price.`,
      value: top10.toFixed(1) + "% in top 10", source: top10Source,
    });
  } else if (top10 > 60) {
    deduct(18, {
      id: "holders", status: "bad", title: "Holder concentration",
      plain: `The top 10 wallets hold ${top10.toFixed(1)}% of supply — heavily concentrated. Their exits become your problem.`,
      value: top10.toFixed(1) + "% in top 10", source: top10Source,
    });
  } else if (top10 > 40) {
    deduct(10, {
      id: "holders", status: "warn", title: "Holder concentration",
      plain: `The top 10 wallets hold ${top10.toFixed(1)}% of supply. Not unusual for memecoins, but worth knowing before you buy.`,
      value: top10.toFixed(1) + "% in top 10", source: top10Source,
    });
  } else if (top10 > 25) {
    deduct(4, {
      id: "holders", status: "warn", title: "Holder concentration",
      plain: `The top 10 wallets hold ${top10.toFixed(1)}% of supply${t.holdersCount ? ` across ${t.holdersCount.toLocaleString()} holders` : ""}. Reasonably spread.`,
      value: top10.toFixed(1) + "% in top 10", source: top10Source,
    });
  } else {
    pass({
      id: "holders", status: "ok", title: "Holder concentration",
      plain: `The top 10 wallets hold only ${top10.toFixed(1)}% of supply${t.holdersCount ? ` across ${t.holdersCount.toLocaleString()} holders` : ""}. Well distributed.`,
      value: top10.toFixed(1) + "% in top 10", source: top10Source,
    });
  }

  // --- Sell pressure (24h) ----------------------------------------------------
  const buys = t.tx24h?.buys, sells = t.tx24h?.sells;
  if (buys != null && sells != null && buys + sells >= 50) {
    const sellShare = sells / (buys + sells);
    const pct = (sellShare * 100).toFixed(0);
    if (sellShare > 0.65) {
      deduct(10, {
        id: "sell_pressure", status: "bad", title: "Sell pressure (24h)",
        plain: `${pct}% of trades in the last 24 hours were sells (${sells.toLocaleString()} sells vs ${buys.toLocaleString()} buys). People are heading for the exit.`,
        value: `${pct}% sells`, source: "CoinGecko",
      });
    } else if (sellShare > 0.55) {
      deduct(5, {
        id: "sell_pressure", status: "warn", title: "Sell pressure (24h)",
        plain: `Slightly more sells than buys in 24h (${sells.toLocaleString()} vs ${buys.toLocaleString()}). Mild exit pressure.`,
        value: `${pct}% sells`, source: "CoinGecko",
      });
    } else {
      pass({
        id: "sell_pressure", status: "ok", title: "Sell pressure (24h)",
        plain: `Buys and sells look balanced over 24h (${buys.toLocaleString()} buys, ${sells.toLocaleString()} sells). No stampede for the exit.`,
        value: `${pct}% sells`, source: "CoinGecko",
      });
    }
  } else if (buys != null && sells != null) {
    deduct(6, {
      id: "sell_pressure", status: "warn", title: "Sell pressure (24h)",
      plain: `Only ${buys + sells} trades in 24 hours. Barely anyone is trading this — exiting may be slow.`,
      value: `${buys + sells} trades/24h`, source: "CoinGecko",
    });
  }

  // --- Developer holding ------------------------------------------------------
  if (t.developerHoldingPct != null && t.developerHoldingPct > 20) {
    deduct(8, {
      id: "dev_holding", status: "warn", title: "Developer holding",
      plain: `The developer wallet still holds ${t.developerHoldingPct.toFixed(1)}% of supply. That is a large overhang above the market.`,
      value: t.developerHoldingPct.toFixed(1) + "%", source: "CoinGecko",
    });
  }

  // --- GT score as supporting signal -------------------------------------------
  if (t.gtScore != null) {
    if (t.gtScore < 30) {
      deduct(8, {
        id: "gt_score", status: "warn", title: "CoinGecko GT Score",
        plain: `CoinGecko's trust score for this token is ${t.gtScore.toFixed(0)}/100 — low. It blends liquidity, holders, age and activity.`,
        value: t.gtScore.toFixed(0) + " / 100", source: "CoinGecko",
      });
    } else {
      pass({
        id: "gt_score", status: "ok", title: "CoinGecko GT Score",
        plain: `CoinGecko's trust score is ${t.gtScore.toFixed(0)}/100, blending liquidity, holders, age and trading activity.`,
        value: t.gtScore.toFixed(0) + " / 100", source: "CoinGecko",
      });
    }
  }

  return finish(Math.max(0, Math.min(100, Math.round(score))), checks, t);
}

function finish(score, checks, t, note) {
  const verdict = score >= 75 ? VERDICTS.OK : score >= 45 ? VERDICTS.CAUTION : VERDICTS.HIGH_RISK;
  const bads = checks.filter((c) => c.status === "bad");
  const warns = checks.filter((c) => c.status === "warn");
  let headline;
  if (verdict.key === "ok") {
    headline = bads.length === 0 && warns.length === 0
      ? "No red flags found. This token passes every check we run."
      : "No serious red flags. A few minor things to be aware of below.";
  } else if (verdict.key === "caution") {
    headline = "Tradeable, but go in with your eyes open — read the warnings below first.";
  } else {
    headline = "Serious red flags. Most people should not swap into this token.";
  }
  if (note) headline = note + " " + headline;

  // $100 price-impact estimate against the top pool (constant-product approx).
  let impact100 = null;
  const reserve = t.topPool?.reserveUsd;
  if (reserve && reserve > 0) {
    const quoteSide = reserve / 2;
    impact100 = (100 / (quoteSide + 100)) * 100; // % price move
  }

  return { score, verdict, headline, checks, impact100Pct: impact100 };
}

export { fmtUsd, fmtAge };
