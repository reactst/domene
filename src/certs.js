// SSL certificate (live TLS where the runtime allows it) and Certificate Transparency history.
import { fetchJson, daysUntil, uniq } from "./lib.js";

function issuerName(iss) {
  if (!iss) return null;
  if (iss.friendly_name) return iss.friendly_name;
  const o = (iss.name || "").match(/O=("?)([^,"]+)\1/);
  return o ? o[2] : iss.name || null;
}

// Live certificate as served on port 443 (needs a raw TLS socket, so server only).
export function liveCert(live) {
  return live ? {
    source: "TLS",
    issuer: live.issuer, valid_from: live.valid_from, valid_to: live.valid_to,
    days_left: daysUntil(live.valid_to), protocol: live.protocol, names: live.names,
    valid: live.authorized, error: live.authorizationError || null,
  } : null;
}

// crt.sh (Sectigo's public CT search), used when Certspotter is unavailable or over its limit. Its rows are
// turned into Certspotter's shape. Only certificates that have not expired, as Certspotter returns.
async function crtSh(domain) {
  const rows = await fetchJson(`https://crt.sh/?q=${encodeURIComponent(domain)}&output=json&exclude=expired`, {}, 15000);
  if (!Array.isArray(rows)) return null;
  return rows.slice(0, 2000).map((r) => ({
    dns_names: String(r.name_value || "").split("\n").map((n) => n.trim().toLowerCase()).filter(Boolean),
    not_before: r.not_before ? r.not_before + "Z" : null, not_after: r.not_after ? r.not_after + "Z" : null,
    issuer: { name: r.issuer_name || "" },
  }));
}

export async function certReport(domain, { tls } = {}) {
  const [spotter, live] = await Promise.all([
    fetchJson(`https://api.certspotter.com/v1/issuances?domain=${domain}&include_subdomains=true&expand=dns_names&expand=issuer`, {}, 12000),
    tls ? tls(domain).catch(() => null) : null,
  ]);
  const ct = Array.isArray(spotter) ? spotter : await crtSh(domain).catch(() => null);
  const ctSource = Array.isArray(spotter) ? "Certspotter" : Array.isArray(ct) ? "crt.sh" : null;

  const issuances = Array.isArray(ct) ? ct : [];
  const names = uniq(issuances.flatMap((i) => i.dns_names || []).map((n) => n.toLowerCase()));
  const subdomains = uniq(names.map((n) => n.replace(/^\*\./, "")))
    .filter((n) => n !== domain && n.endsWith("." + domain))
    .sort();
  const wildcard = names.some((n) => n === `*.${domain}`);

  // Most recent certificate covering the apex domain, from CT logs.
  const apex = issuances
    .filter((i) => (i.dns_names || []).some((n) => n === domain || n === `*.${domain}`))
    .sort((a, b) => new Date(b.not_before) - new Date(a.not_before))[0];

  const current = liveCert(live) || (apex ? {
    source: "CT log",
    issuer: issuerName(apex.issuer), valid_from: apex.not_before, valid_to: apex.not_after,
    days_left: daysUntil(apex.not_after), names: apex.dns_names,
  } : null);

  const issuers = uniq(issuances.map((i) => issuerName(i.issuer)));
  // Latest certificate expiry per subdomain (a wildcard *.domain covers its first-level names).
  const shown = new Set(subdomains.slice(0, 150));
  const subdomain_certs = {};
  for (const i of issuances) for (const n of uniq((i.dns_names || []).map((x) => x.toLowerCase().replace(/^\*\./, "")))) {
    if (shown.has(n) && (!subdomain_certs[n] || i.not_after > subdomain_certs[n])) subdomain_certs[n] = i.not_after;
  }
  return {
    current,
    ct_available: Array.isArray(ct),
    ct_source: ctSource,
    issued_last_period: issuances.length,
    issuers,
    wildcard,
    subdomains: subdomains.slice(0, 150),
    subdomain_count: subdomains.length,
    subdomain_certs,
  };
}

// Wayback Machine: first and last snapshot.
export async function historyReport(domain) {
  const base = `https://web.archive.org/cdx/search/cdx?url=${domain}&output=json&fl=timestamp,statuscode`;
  const [first, last] = await Promise.all([
    fetchJson(`${base}&limit=1`, {}, 12000),
    fetchJson(`${base}&limit=-1&fastLatest=true`, {}, 12000),
  ]);
  const ts = (j) => (Array.isArray(j) && j[1] ? j[1][0] : null);
  const toIso = (t) => (t ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}` : null);
  const f = ts(first), l = ts(last);
  return {
    checked: Array.isArray(first), // false: the archive did not answer, which is not "no snapshots"
    first_seen: toIso(f), last_seen: toIso(l),
    first_url: f ? `https://web.archive.org/web/${f}/${domain}` : null,
    archive_url: `https://web.archive.org/web/*/${domain}`,
  };
}
