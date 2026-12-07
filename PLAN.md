# PreSwapCheck — Long Tail Consumer Apps entry (Superteam Earn × CoinGecko)

## Listing verified 8 Dec 2026 (official listing page)
- Listing: https://superteam.fun/earn/listing/long-tail-consumer-apps-with-coingecko-data/
- Track idea #1 in the listing is literally "Pre-swap token check" — PreSwapCheck is that product, built out fully.
- Prizes: 1st $3,000 USDC + 1yr CoinGecko Lite; 2nd $2,000 + Lite; 3rd $1,250 + Lite; 4th/5th Analyst plan (non-cash).
- Deadline: 15 Dec 2026 23:59 UTC (= 16 Dec 07:59 WITA). Results 22 Dec 2026. Internal package deadline: 13 Dec 2026.
- Eligibility: built during hackathon (from 1 Dec 2026); one project per track (TailScout = AI Agents track, untouched; this is a different project in Consumer track — explicitly allowed: "You can enter more than one track with a different project in each"); CoinGecko API data must be core; meaningful Solana use required; never commit API keys.
- Submit requires: live app link; public GitHub repo; demo video ≤3 min (YouTube/Loom/X, link-viewable); README with setup steps + .env.example, "How Coingecko API is used", "How Solana is used", 2–4 screenshots/GIFs; CoinGecko attribution wherever data is shown.
- Judging: usefulness (would someone use it next week?), CoinGecko data at work, execution (judge can run it from README), Solana integration, design + 3-min demo. Track lens: "could someone new to crypto use it without help?"
- Disqualifiers: mock-ups without working build; API not meaningful; reskinned Builder Kit recipe; leaked keys; fabricated results; one project in several tracks.

## Product
PreSwapCheck — paste a Solana token address, get a plain-English safety verdict before you swap:
- Verdict (Looks OK / Be careful / High risk) + 0–100 score with transparent rules
- Liquidity (CoinGecko onchain reserves), pool age (pool_created_at), sell pressure (24h buys vs sells)
- Mint & freeze authority read directly from Solana mainnet RPC (cross-checked with CoinGecko token info)
- Holder concentration (CoinGecko holders distribution + RPC largest accounts best-effort)
- Honeypot flag, GT score, Token-2022 extension risks (permanent delegate, transfer fee) from RPC parsed mint
- "$100 buy" price-impact estimate against top pool
- First screen: input + example chips + a live BONK verdict loaded automatically

## Data sources (verified live 8 Dec 2026)
- CoinGecko API (Analyst key, pro-api.coingecko.com): /onchain/networks/solana/tokens/{addr}, /info (gt_score, holders, mint/freeze authority, is_honeypot, developer holding), /pools (reserve, pool_created_at, buys/sells), /pools/{pool}/trades.
- Solana mainnet-beta public RPC: getAccountInfo (jsonParsed mint: mintAuthority, freezeAuthority, supply, Token-2022 extensions), getTokenLargestAccounts (best-effort; public RPC 429s this method often — graceful skip).
- Key handling: COINGECKO_API_KEY env var only (Vercel env + local .env, never committed). .env.example ships blank. Without a key the app still runs RPC-only checks and labels market data unavailable.

## Build checklist
- [x] Verify listing + endpoints + key (8 Dec 2026)
- [x] App: public/ SPA + api/check.js + lib/ verdict engine
- [x] Tests: 7 real tokens incl. risky (thin liquidity/fresh pool) + active mint authority (ZEC) + Token-2022; 21/21 assertions, verdicts cross-checked vs RPC (test/TEST-RESULTS-8DES.txt)
- [x] Deploy Vercel: https://preswapcheck-mas-boy1.vercel.app (project prj_7ejqh6Hm0xwNZrG8hpyiffs1LZJK, env COINGECKO_API_KEY set, SSO protection disabled, verified live)
- [x] GitHub repo masboyalexandria/preswapcheck (public), README with required sections + 5 screenshots
- [x] Demo video 67s (Playwright capture + Kokoro TTS + burned captions): video/preswapcheck-demo.mp4 + GitHub release v1.0 asset. YouTube unlisted upload: no upload route available to the build agent — main agent/Mas to upload and fill {{VIDEO_URL}}
- [x] SUBMIT-TEXT.md copy-ready for Superteam (submit via @masboy024 by main agent/Mas)

## Honest odds
Consumer track is competitive; top-3 maybe 5–12%. Strengths: listing's own idea #1 executed completely, real dual-source data (CoinGecko + chain), judge-runnable in one command, plain-language UX for crypto newcomers. No capital, no KYC, no live presentation.
