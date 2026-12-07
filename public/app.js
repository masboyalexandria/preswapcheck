// PreSwapCheck frontend — vanilla JS, no build step.
const form = document.getElementById("checkForm");
const input = document.getElementById("addressInput");
const btn = document.getElementById("checkBtn");
const hint = document.getElementById("formHint");
const resultEl = document.getElementById("result");

const EXAMPLE_BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
let riskyAddress = null; // filled from /api/risky when available

const fmtUsd = (n) => {
  if (n == null || !isFinite(n)) return "—";
  if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
  if (n >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
  return "$" + n.toFixed(2);
};
const fmtPrice = (n) => {
  if (n == null || !isFinite(n)) return "—";
  if (n >= 1) return "$" + n.toFixed(2);
  if (n >= 0.01) return "$" + n.toFixed(4);
  return "$" + n.toPrecision(3);
};
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function ringSvg(score, color) {
  const r = 44, c = 2 * Math.PI * r;
  const filled = (score / 100) * c;
  return `<svg width="104" height="104" viewBox="0 0 104 104">
    <circle cx="52" cy="52" r="${r}" fill="none" stroke="#263350" stroke-width="9"/>
    <circle cx="52" cy="52" r="${r}" fill="none" stroke="${color}" stroke-width="9"
      stroke-linecap="round" stroke-dasharray="${filled} ${c}"/>
  </svg>`;
}

function renderLoading(addr) {
  resultEl.innerHTML = `<div class="card"><div class="loading"><span class="spinner"></span>Checking <span class="addr">${esc(addr)}</span> — reading CoinGecko market data and Solana chain state…</div></div>`;
}

function renderError(message) {
  resultEl.innerHTML = `<div class="card error-card"><div class="verdict high_risk">Couldn't check that</div><p class="headline">${esc(message)}</p></div>`;
}

function renderResult(d) {
  const color = d.verdict.key === "ok" ? "#2ecc71" : d.verdict.key === "caution" ? "#f5b041" : "#ff5c5c";
  const icon = { ok: "✓", warn: "!", bad: "✕" };
  const t = d.token;
  const chg = t.priceChange24hPct;
  const checksHtml = d.checks.map((c) => `
    <div class="check">
      <div class="dot ${c.status}">${icon[c.status] || "•"}</div>
      <div class="check-main">
        <div class="check-top">
          <span class="check-title">${esc(c.title)}<span class="src">${esc(c.source)}</span>${c.points < 0 ? `<span class="pts">${c.points} pts</span>` : ""}</span>
          <span class="check-value">${esc(c.value)}</span>
        </div>
        <p class="check-plain">${esc(c.plain)}</p>
      </div>
    </div>`).join("");

  const impactHtml = d.impact100Pct != null ? `
    <div class="impact">💡 <strong>What would a $100 buy do?</strong> Against the main pool
    (${esc(t.topPool?.name || "top pool")}${t.topPool?.dexName ? " on " + esc(t.topPool.dexName) : ""}),
    a $100 buy would move the price by roughly <strong>${d.impact100Pct < 0.01 ? "less than 0.01" : d.impact100Pct.toFixed(2)}%</strong>.
    ${d.impact100Pct > 5 ? "That's a lot — this pool is shallow for your size." : d.impact100Pct > 1 ? "Noticeable, but normal for a pool this size." : "Barely a ripple — the pool can absorb it."}
    <span class="src">Estimate from CoinGecko pool reserves</span></div>` : "";

  const agree = d.sources.authorityAgreement;
  resultEl.innerHTML = `
  <div class="card" id="verdictCard">
    <div class="card-head">
      <div class="score-ring">${ringSvg(d.score, color)}<div class="score-num">${d.score}<small>/ 100</small></div></div>
      <div>
        <div class="verdict ${d.verdict.key}">${d.verdict.emoji} ${esc(d.verdict.label)}</div>
        <p class="headline">${esc(d.headline)}</p>
      </div>
    </div>
    <div class="token-line">
      ${t.imageUrl ? `<img src="${esc(t.imageUrl)}" alt="" onerror="this.style.display='none'">` : ""}
      <span class="token-name">${esc(t.name || "Unknown token")}${t.symbol ? " (" + esc(t.symbol) + ")" : ""}</span>
      <span class="addr">${esc(d.address)}</span>
    </div>
    <div class="stats">
      <div class="stat"><div class="k">Price</div><div class="v">${fmtPrice(t.priceUsd)}</div></div>
      <div class="stat"><div class="k">24h change</div><div class="v ${chg >= 0 ? "pos" : "neg"}">${chg == null ? "—" : (chg >= 0 ? "+" : "") + chg.toFixed(2) + "%"}</div></div>
      <div class="stat"><div class="k">Market cap</div><div class="v">${fmtUsd(t.marketCapUsd ?? t.fdvUsd)}</div></div>
      <div class="stat"><div class="k">Liquidity</div><div class="v">${fmtUsd(t.totalReserveUsd)}</div></div>
      <div class="stat"><div class="k">24h volume</div><div class="v">${fmtUsd(t.volume24hUsd)}</div></div>
      <div class="stat"><div class="k">Holders</div><div class="v">${t.holdersCount ? t.holdersCount.toLocaleString() : "—"}</div></div>
    </div>
    <div class="checks">${checksHtml}</div>
    ${impactHtml}
    <div class="actions">
      <button id="copyVerdict">Copy verdict</button>
      <button id="copyLink">Copy share link</button>
      <a href="https://solscan.io/token/${esc(d.address)}" target="_blank" rel="noopener">View on Solscan ↗</a>
      ${t.coingeckoCoinId ? `<a href="https://www.coingecko.com/en/coins/${esc(t.coingeckoCoinId)}" target="_blank" rel="noopener">CoinGecko page ↗</a>` : ""}
    </div>
    <p class="meta">Checked ${new Date(d.checkedAt).toLocaleString()} · Market &amp; security data: CoinGecko API (${esc(d.sources.coingecko)}) · Mint state: Solana mainnet RPC (${esc(d.sources.solanaRpc)})${agree === true ? " · Both sources agree on mint/freeze authority ✓" : agree === false ? " · ⚠️ Sources disagree on authority state — chain data shown" : ""}. ${esc(d.disclaimer)}</p>
  </div>`;

  document.getElementById("copyVerdict").onclick = async () => {
    const lines = [
      `🛡️ PreSwapCheck: ${t.name || "Token"} (${t.symbol || "?"}) — ${d.verdict.label} (${d.score}/100)`,
      d.headline,
      ...d.checks.map((c) => `${c.status === "ok" ? "✅" : c.status === "warn" ? "⚠️" : "🚨"} ${c.title}: ${c.value}`),
      `Token: ${d.address}`,
      `Checked with PreSwapCheck (CoinGecko data + Solana RPC)`,
    ];
    await navigator.clipboard.writeText(lines.join("\n"));
    document.getElementById("copyVerdict").textContent = "Copied ✓";
  };
  document.getElementById("copyLink").onclick = async () => {
    await navigator.clipboard.writeText(location.origin + "/check/" + d.address);
    document.getElementById("copyLink").textContent = "Link copied ✓";
  };
}

async function runCheck(address, { push = true } = {}) {
  const addr = (address || "").trim();
  if (!addr) { hint.textContent = "Paste a token address first."; return; }
  hint.textContent = "";
  btn.disabled = true; btn.textContent = "Checking…";
  renderLoading(addr);
  try {
    const res = await fetch("/api/check?address=" + encodeURIComponent(addr));
    const data = await res.json();
    if (data.error) { renderError(data.message || "Something went wrong."); }
    else {
      renderResult(data);
      if (push) history.replaceState(null, "", "/check/" + addr);
      document.getElementById("verdictCard")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  } catch {
    renderError("Network hiccup — please try again.");
  } finally {
    btn.disabled = false; btn.textContent = "Check token";
  }
}

form.addEventListener("submit", (e) => { e.preventDefault(); runCheck(input.value); });
document.querySelectorAll(".chip[data-addr]").forEach((chip) => {
  chip.addEventListener("click", () => { input.value = chip.dataset.addr; runCheck(chip.dataset.addr); });
});
document.getElementById("riskyChip").addEventListener("click", () => {
  if (riskyAddress) { input.value = riskyAddress; runCheck(riskyAddress); }
  else hint.textContent = "Loading a fresh risky example…";
});

// First screen must show the product working: load the token from the URL,
// or run the BONK example automatically.
(async () => {
  try {
    const r = await fetch("/api/risky");
    if (r.ok) { const j = await r.json(); riskyAddress = j.address || null; }
  } catch { /* chip stays disabled-ish; harmless */ }
  const m = location.pathname.match(/\/check\/([1-9A-HJ-NP-Za-km-z]{32,44})/);
  const initial = m ? m[1] : EXAMPLE_BONK;
  input.value = initial;
  runCheck(initial, { push: false });
})();
