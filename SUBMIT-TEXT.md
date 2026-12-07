# PreSwapCheck — Superteam Earn submission text (Long Tail: Consumer Apps)

Listing: https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data/
Deadline: 15 Dec 2026 23:59 UTC. Submit from @masboy024 (Mas's Superteam account).
Target submit date: 13 Dec 2026 (internal package deadline).

## Fields (copy-ready)

**Project name**
```
PreSwapCheck
```

**Live app / demo link**
```
https://preswapcheck-mas-boy1.vercel.app
```

**GitHub repo**
```
https://github.com/masboyalexandria/preswapcheck
```

**Demo video** (≤3 min, unlisted YouTube)
```
{{VIDEO_URL — upload video/preswapcheck-demo.mp4 (67s, 3.6MB) unlisted, then paste URL here.
Interim public copy: https://github.com/masboyalexandria/preswapcheck/releases/tag/v1.0}}
```

**Tweet / build-in-public link** (optional, prepared)
```
{{X_POST_URL — optional; draft below}}
```

## Short description (if the form asks)

```
PreSwapCheck turns Solana's raw safety data into one plain-English answer. Paste a token address and get a 0–100 safety score with a clear verdict — Looks OK, Be careful, or High risk — explained check by check: liquidity, pool age, mint & freeze authority, holder concentration, sell pressure, honeypot and Token-2022 risks. Built for people new to crypto who would never read a block explorer before buying.
```

## How Coingecko API is used (form field)

```
CoinGecko API is the market-data core. PreSwapCheck calls the onchain endpoints server-side: token data (price, market cap, total liquidity reserves), token info (GT Score, holder distribution, mint/freeze authority flags, honeypot flag, developer holding), and token pools (per-pool reserves, pool creation times for pool age, 24h buy/sell counts for sell pressure). The new_pools endpoint powers a live "try a risky one" example that always surfaces a real fresh high-risk token. The API key stays server-side; responses are cached 60s at the edge; CoinGecko is attributed in the UI wherever its data appears.
```

## How Solana is used (form field)

```
Solana mainnet is the ground truth. The app reads the token mint directly via RPC (getAccountInfo, jsonParsed): mint authority, freeze authority, supply, token program, and Token-2022 extensions (permanent delegate, transfer fees). Authority state from the chain is cross-checked against CoinGecko's flags and the UI reports whether both sources agree. getTokenLargestAccounts provides an on-chain holder-concentration cross-check. The product is fully read-only — no wallet connection or signing — so anyone can check a token before ever opening their wallet.
```

## Why it fits Consumer (judging lens)

```
The listing's own idea #1 is a pre-swap token check; PreSwapCheck is that product, finished. It answers a real, repeated consumer question — "is this token safe to buy?" — in seconds, in language a first-time crypto user understands, with every point of the score explained (no black box). It works end to end today: live app, public repo a judge can run in one command (npm run dev, zero dependencies), and live tests on 7 real tokens cross-checked against chain state.
```

## Test evidence to mention (from test/TEST-RESULTS-8DES.txt, 8 Dec 2026)

- BONK 90/100 Looks OK · USDC 90 Looks OK · Wrapped SOL 80 Looks OK · JUP 82 Looks OK
- Bridged ZEC 71 Be careful — mint authority still active (read from chain)
- BITCOINER (Token-2022) 53 Be careful — thin liquidity, 20h pool
- Fresh pump.fun token 16 High risk — $430 liquidity, 4-minute pool
- 21/21 assertions passed; every mint/freeze claim matched Solana RPC ground truth

## X build-in-public post (draft — Mas posts from @masboyramone, optional)

```
Built PreSwapCheck for the @superteam × @coingecko_api Long Tail hackathon 🛡️

Paste a Solana token address → plain-English safety verdict before you swap. Liquidity, pool age, mint/freeze authority, holder concentration, sell pressure — CoinGecko data + live Solana RPC, every point explained.

Try it: https://preswapcheck-mas-boy1.vercel.app
```

## Submission checklist

- [x] Live app deployed + verified end-to-end (BONK 90, both sources live)
- [x] Public GitHub repo with README (setup, .env.example, "How Coingecko API is used", "How Solana is used", 4 screenshots)
- [x] Tests: unit 10/10, live 21/21 assertions on 7 tokens
- [ ] Demo video uploaded unlisted (YouTube) → fill {{VIDEO_URL}}
- [ ] (Optional) X post published → fill {{X_POST_URL}}
- [ ] Submit on Superteam from @masboy024 before 15 Dec 2026 23:59 UTC
- [ ] After submit: read back the saved submission record and confirm every field
