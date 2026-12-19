// Lighthouse through Google's PageSpeed Insights API (Lighthouse cannot run inside a Worker).
// Runs only when the visitor asks for it: a run takes 15-60 s and costs API quota.
// PSI_KEY (Worker secret) is a Google Cloud API key restricted to the PageSpeed Insights API; without
// it Google's shared anonymous quota is used, which is usually exhausted.
const CATEGORIES = ["performance", "accessibility", "best-practices", "seo"];
const METRICS = ["first-contentful-paint", "largest-contentful-paint", "total-blocking-time", "cumulative-layout-shift", "speed-index"];

/**
 * @returns {Promise<{strategy, final_url, fetched_at, lighthouse_version, scores, metrics, opportunities, report_url}>}
 * Errors are message keys app.js translates: lh_quota, lh_load, lh_fail.
 */
export async function lighthouse(domain, { strategy = "mobile", lang = "hr", env = {} } = {}) {
  const u = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  u.searchParams.set("url", `https://${domain}/`);
  u.searchParams.set("strategy", strategy === "desktop" ? "desktop" : "mobile");
  u.searchParams.set("locale", lang === "en" ? "en" : "hr");
  for (const c of CATEGORIES) u.searchParams.append("category", c);
  if (env.PSI_KEY) u.searchParams.set("key", env.PSI_KEY);

  let r, j;
  try {
    r = await fetch(u, { signal: AbortSignal.timeout(100000) });
    j = await r.json();
  } catch { throw new Error("lh_fail"); }
  // Google's own error text is never passed on (it can echo the request, key included).
  if (r.status === 429) throw new Error("lh_quota");
  const lr = j?.lighthouseResult;
  if (!r.ok || !lr) {
    const m = String(j?.error?.message || "");
    throw new Error(/FAILED_DOCUMENT_REQUEST|ERRORED_DOCUMENT_REQUEST|NO_FCP|DNS_FAILURE|unable to reliably load|NOT_HTML/i.test(m) ? "lh_load" : "lh_fail");
  }
  if (lr.runtimeError?.code && lr.runtimeError.code !== "NO_ERROR") throw new Error("lh_load");

  const audits = lr.audits || {};
  const scores = {};
  for (const c of CATEGORIES) {
    const cat = lr.categories?.[c];
    if (cat) scores[c] = { title: cat.title, score: cat.score == null ? null : Math.round(cat.score * 100) };
  }
  const metrics = METRICS.filter((id) => audits[id]).map((id) => ({
    id, title: audits[id].title, value: audits[id].displayValue || "", score: audits[id].score,
  }));

  // What would speed the page up most: failing performance audits that are not metrics themselves,
  // largest estimated saving first (works for the older "opportunity" audits and the newer insights).
  const saving = (a) => a.details?.overallSavingsMs || Object.values(a.metricSavings || {}).reduce((s, v) => s + (Number(v) || 0), 0);
  const perfRefs = lr.categories?.performance?.auditRefs || [];
  const seen = new Set();
  const opportunities = perfRefs
    .filter((ref) => ref.group !== "metrics" && !METRICS.includes(ref.id))
    .map((ref) => audits[ref.id])
    .filter((a) => a && typeof a.score === "number" && a.score < 0.9 && saving(a) > 0 && !seen.has(a.title) && seen.add(a.title))
    .sort((a, b) => saving(b) - saving(a))
    .slice(0, 6)
    .map((a) => ({ title: a.title, value: a.displayValue || "" }));

  return {
    strategy: u.searchParams.get("strategy"),
    final_url: lr.finalDisplayedUrl || lr.finalUrl || null,
    fetched_at: lr.fetchTime || null,
    lighthouse_version: lr.lighthouseVersion || null,
    scores, metrics, opportunities,
    report_url: `https://pagespeed.web.dev/analysis?url=${encodeURIComponent(`https://${domain}/`)}&form_factor=${u.searchParams.get("strategy")}`,
  };
}
