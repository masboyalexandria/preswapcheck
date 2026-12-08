# 🛡️ PreSwapCheck

**Paste a Solana token address. Get a plain-English safety verdict before you swap.**

Every day, people lose money swapping into scam tokens. The warning signs — thin liquidity, a minutes-old pool, an active mint authority, concentrated holders — are all visible in public data, but almost nobody reads raw chain data before buying. PreSwapCheck reads it for you and answers the only question that matters: *is this token safe to buy, or are there red flags?*

- **Live app:** https://preswapcheck-mas-boy1.vercel.app
- **Demo video (67s):** https://youtu.be/Oul2cfaHV7U (mirror: [GitHub release v1.0](https://github.com/masboyalexandria/preswapcheck/releases/tag/v1.0))
- Built for the **Long Tail: Consumer Apps with CoinGecko Data** track (Superteam Earn × CoinGecko), 8–13 Dec 2026.

![First screen: paste an address, get a verdict](screenshots/1-first-screen-bonk.png)

## What it does

1. Paste any Solana token mint address (or tap an example).
2. In seconds you get a **0–100 safety score** and a plain verdict: **Looks OK**, **Be careful**, or **High risk**.
3. Every check is explained in one sentence a crypto newcomer can understand, with the number behind it and the data source that produced it.
4. A "What would a $100 buy do?" estimate shows the price impact against the token's main pool.
5. Copy the verdict or share a link (`/check/<address>`) — the same check, ready to send to a friend before they buy.

![High-risk verdict on a minutes-old token](screenshots/4-high-risk-verdict.png)

## The checks

| Check | What it catches | Source |
|---|---|---|
| Liquidity | Pools too thin to sell into | CoinGecko onchain reserves |
| Pool age | Brand-new pools (peak rug-pull window) | CoinGecko pool creation times |
| Mint authority | Creator can print unlimited new tokens | **Solana RPC** (cross-checked with CoinGecko) |
| Freeze authority | Creator can freeze your tokens | **Solana RPC** (cross-checked) |
| Holder concentration | Top-10 wallets able to dump on you | CoinGecko holders distribution (+ RPC largest accounts) |
| Sell pressure (24h) | Everyone heading for the exit | CoinGecko pool transactions (top-5 pools aggregated) |
| Honeypot flag | Buyable but not sellable | CoinGecko token info |
| Token-2022 risks | Permanent delegate, transfer fees | **Solana RPC** parsed mint extensions |
| GT Score | CoinGecko's blended trust signal | CoinGecko token info |

Scoring is fully transparent: start at 100, subtract fixed points per risk (documented in [`lib/verdict.js`](lib/verdict.js) and in the app's "How the score works" section). No black box. Regulated stablecoins are exempt from the mint/freeze deductions — issuers legitimately keep those powers — and the app says so.

![Mint authority warning on bridged ZEC](screenshots/3-mint-authority-warning.png)

## How Coingecko API is used

CoinGecko API is the market-data core of the product — every market and security signal comes from it:

- `GET /onchain/networks/solana/tokens/{address}` — price, market cap/FDV, 24h volume, total liquidity reserves, top pools.
- `GET /onchain/networks/solana/tokens/{address}/info` — GT Score, holder distribution (top-10 concentration, holder count), mint/freeze authority flags, honeypot flag, developer holding.
- `GET /onchain/networks/solana/tokens/{address}/pools` — per-pool reserves, pool creation timestamps (pool age), and 24h buy/sell transaction counts (sell pressure, aggregated across the top 5 pools).
- `GET /onchain/networks/solana/new_pools` — powers the "Try a risky one" example: it finds a currently-fresh token and verifies it scores High risk, so the demo always shows a real red-flag case.

The API key lives server-side only (`COINGECKO_API_KEY` env var in the serverless function); it is never sent to the browser and never committed. Responses are cached for 60s at the edge. Market data in the UI is attributed to CoinGecko, per the attribution guide. Without a key the app still runs its Solana RPC checks and labels market data unavailable — try it.

## How Solana is used

Solana mainnet is the ground truth for everything CoinGecko can only report second-hand:

- `getAccountInfo` (jsonParsed) on the mint reads **mint authority** and **freeze authority** directly from chain state, plus supply, decimals, and the token program (SPL Token vs Token-2022). The UI cross-checks these against CoinGecko's flags and reports whether both sources agree.
- **Token-2022 extensions** are parsed from the mint: a permanent delegate (can move/burn tokens from any wallet) and transfer-fee configs are flagged as risks.
- `getTokenLargestAccounts` provides an on-chain holder-concentration cross-check (best-effort — the public RPC rate-limits this method, so the app degrades gracefully to CoinGecko's distribution).
- Input validation distinguishes a real mint from a wallet/pool address, so users pasting the wrong address get a helpful explanation instead of a broken page.

The product is read-only: no wallet connection, no signing, no funds ever touched. It is a safety screen you use *before* opening your wallet.

## Run it yourself

```bash
git clone https://github.com/masboyalexandria/preswapcheck
cd preswapcheck
cp .env.example .env   # add your COINGECKO_API_KEY (Analyst/Pro)
npm run dev            # → http://localhost:3000
```

No dependencies to install (Node ≥ 18, standard library only). The dev server serves the same code Vercel runs in production.

Tests:

```bash
npm run test:unit   # verdict-engine unit tests (deterministic, no network)
npm test            # live integration: 7 real tokens, verdicts cross-checked against Solana RPC
```

Live test results (8 Dec 2026): BONK 90/100 Looks OK · USDC 90 Looks OK · Wrapped SOL 80 Looks OK · JUP 82 Looks OK · bridged ZEC 71 Be careful (mint authority active) · BITCOINER (Token-2022) 53 Be careful · fresh pump.fun token 16 High risk. All authority claims matched chain state; both data sources live. Full output: [`test/TEST-RESULTS-8DES.txt`](test/TEST-RESULTS-8DES.txt).

## Project structure

```
public/          Vanilla-JS frontend (no build step), mobile-first
api/check.js     Serverless endpoint: GET /api/check?address=<mint>
api/risky.js     Finds a live High-risk example token for the demo chip
lib/check.js     Data layer: CoinGecko API + Solana RPC, graceful degradation
lib/verdict.js   Transparent scoring engine (pure, unit-tested)
test/            Unit tests, live integration tests, local dev server
screenshots/     README/demo captures from the live app
video/           Demo capture script + narration
```

## Deploy

The repo deploys as-is to Vercel (static `public/` + `api/` functions). Set one env var: `COINGECKO_API_KEY`. `vercel.json` handles the `/check/<address>` share-link rewrite and API caching headers.

## Honest limitations

- A safety score is not a quality score: a token can pass every check and still be a bad investment. The app says this on every verdict.
- Pool age uses the oldest pool among the token's top pools by liquidity; for established tokens whose pools churn, the deduction is capped and the text explains why.
- Holder data and GT Score come from CoinGecko's index; brand-new tokens may have gaps, which the verdict treats as a (small) risk rather than hiding.
- Public Solana RPC rate-limits `getTokenLargestAccounts`; concentration falls back to CoinGecko's distribution when that happens.

## Attribution & license

Market and security data by [CoinGecko API](https://www.coingecko.com/en/api). Chain state from Solana mainnet public RPC. MIT License — see [LICENSE](LICENSE).

*PreSwapCheck is a safety screen, not financial advice. Always do your own research.*
