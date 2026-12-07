// Captures README screenshots + records the demo video session from the LIVE site.
import { chromium } from "playwright-core";

const BASE = "https://preswapcheck-mas-boy1.vercel.app";
const OUT = new URL("./screenshots/", import.meta.url).pathname;
const VID = new URL("./video/", import.meta.url).pathname;
const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const ZEC = "A7bdiYdS5GjqGFtxf17ppRHtDKPkkRqbKtR27dxvQXaS";

const browser = await chromium.launch({ proxy: { server: "http://hatch-egress-proxy:3128" } });

// --- Screenshots (desktop) ---
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
await page.goto(BASE + "/", { waitUntil: "networkidle" });
await page.waitForSelector("#verdictCard", { timeout: 60000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: OUT + "1-first-screen-bonk.png" });
await page.locator("#verdictCard").screenshot({ path: OUT + "2-verdict-card-bonk.png" });

await page.goto(BASE + "/check/" + ZEC, { waitUntil: "networkidle" });
await page.waitForSelector("#verdictCard", { timeout: 60000 });
await page.waitForTimeout(1200);
await page.locator("#verdictCard").screenshot({ path: OUT + "3-mint-authority-warning.png" });

// Risky example via the chip (live finder)
await page.goto(BASE + "/", { waitUntil: "networkidle" });
await page.waitForSelector("#verdictCard", { timeout: 60000 });
await page.waitForTimeout(2500); // let /api/risky resolve
await page.click("#riskyChip");
await page.waitForFunction(() => document.querySelector(".verdict")?.textContent.includes("High risk"), { timeout: 90000 });
await page.waitForTimeout(1000);
await page.locator("#verdictCard").screenshot({ path: OUT + "4-high-risk-verdict.png" });
await ctx.close();

// --- Mobile screenshot ---
const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const mpage = await mctx.newPage();
await mpage.goto(BASE + "/", { waitUntil: "networkidle" });
await mpage.waitForSelector("#verdictCard", { timeout: 60000 });
await mpage.waitForTimeout(1200);
await mpage.screenshot({ path: OUT + "5-mobile.png" });
await mctx.close();

// --- Demo video recording ---
const vctx = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  recordVideo: { dir: VID, size: { width: 1280, height: 800 } },
});
const vpage = await vctx.newPage();
const pause = (ms) => vpage.waitForTimeout(ms);

await vpage.goto(BASE + "/", { waitUntil: "networkidle" });
await vpage.waitForSelector("#verdictCard", { timeout: 60000 });
await pause(6000);                       // hero + auto BONK verdict
await vpage.mouse.wheel(0, 420); await pause(4500);   // checks list
await vpage.mouse.wheel(0, 420); await pause(4500);   // impact + actions
await vpage.mouse.wheel(0, -840); await pause(1500);
// Risky example
await vpage.click("#riskyChip");
await vpage.waitForFunction(() => document.querySelector(".verdict")?.textContent.includes("High risk"), { timeout: 90000 });
await pause(5000);
await vpage.mouse.wheel(0, 420); await pause(4500);
// ZEC mint authority case: type the address like a user would
await vpage.mouse.wheel(0, -840); await pause(1200);
await vpage.fill("#addressInput", ZEC);
await pause(1500);
await vpage.click("#checkBtn");
await vpage.waitForFunction(() => document.querySelector(".token-name")?.textContent.includes("Zcash"), { timeout: 90000 });
await pause(5000);
await vpage.mouse.wheel(0, 300); await pause(4000);
// How the score works
await vpage.mouse.wheel(0, 600); await pause(1500);
await vpage.click(".how summary");
await pause(5000);
await vpage.mouse.wheel(0, 300); await pause(4000);

await vctx.close(); // flushes video
await browser.close();
console.log("screenshots + video done");
