// Shared helpers: fetch with timeout, DNS over HTTPS, RDAP vCard parsing.

export const TIMEOUT_MS = 8000;
import { checkTargetUrl } from "./netguard.js";

export const IN_BROWSER = typeof document !== "undefined";
export const UA = "Mozilla/5.0 (compatible; GintechDomainLookup/1.0; +https://gintech.hr)";

export async function fetchRaw(url, init = {}, timeout = TIMEOUT_MS) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    // Browsers: no custom User-Agent (it would force a CORS preflight that many APIs reject).
    const ua = IN_BROWSER ? {} : { "user-agent": UA };
    return await fetch(url, { ...init, signal: ctrl.signal, headers: { ...ua, ...(init.headers || {}) } });
  } finally { clearTimeout(t); }
}

// ---------- fetching the user's target (their website), with SSRF protection ----------
// One hop of HTTP. Workers and browsers use fetch; Node replaces it (node-target.js) with a transport
// whose DNS lookup refuses private addresses.
let targetTransport = (url, init) => fetch(url, { ...init, redirect: "manual" });
export const setTargetTransport = (fn) => { targetTransport = fn; };

// Like fetch, but every redirect hop is checked (scheme, port, address) before it is opened.
export async function fetchTarget(url, init = {}, timeout = TIMEOUT_MS) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    let u = new URL(url);
    for (let hop = 0; ; hop++) {
      checkTargetUrl(u);
      const res = await targetTransport(u.href, { ...init, signal: ctrl.signal, headers: { ...(IN_BROWSER ? {} : { "user-agent": UA }), ...(init.headers || {}) } });
      const loc = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
      if (loc && init.redirect !== "manual") {
        if (hop >= 5) throw new Error("Previše preusmjeravanja");
        await res.body?.cancel().catch(() => {});
        u = new URL(loc, u);
        continue;
      }
      if (res.url !== u.href) Object.defineProperty(res, "url", { value: u.href });
      return res;
    }
  } finally { clearTimeout(t); }
}

// Reads at most maxBytes of a body, within a time limit, then stops downloading.
export async function readTextCapped(res, maxBytes, timeoutMs = TIMEOUT_MS) {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  const deadline = Date.now() + timeoutMs;
  let out = "", size = 0;
  try {
    while (size < maxBytes) {
      const left = deadline - Date.now();
      if (left <= 0) break;
      let timer;
      const r = await Promise.race([reader.read(), new Promise((ok) => { timer = setTimeout(() => ok({ timeout: true }), left); })]);
      clearTimeout(timer);
      if (r.timeout || r.done) break;
      const chunk = r.value.subarray(0, maxBytes - size);
      size += chunk.length;
      out += dec.decode(chunk, { stream: true });
    }
  } finally { reader.cancel().catch(() => {}); }
  return out + dec.decode();
}

export async function fetchJson(url, init = {}, timeout = TIMEOUT_MS) {
  try {
    const res = await fetchRaw(url, { ...init, headers: { accept: "application/json, application/rdap+json, application/dns-json", ...(init.headers || {}) } }, timeout);
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

export async function fetchText(url, init = {}, timeout = TIMEOUT_MS) {
  try {
    const res = await fetchRaw(url, init, timeout);
    if (!res.ok) return null;
    return await res.text();
  } catch { return null; }
}

export const safe = (p) => p.catch((e) => ({ error: String((e && e.message) || e) }));
export const unquote = (t) => t.replace(/^"|"$/g, "").replace(/" "/g, "");
export const daysUntil = (d) => (d ? Math.floor((new Date(d) - Date.now()) / 864e5) : null);

const TYPES = { A: 1, NS: 2, CNAME: 5, SOA: 6, PTR: 12, MX: 15, TXT: 16, AAAA: 28, DS: 43, DNSKEY: 48, TLSA: 52, HTTPS: 65, CAA: 257 };

// Returns { q(name, type) → string[], full(name, type) → raw JSON } using DoH JSON endpoints.
// Accepts one URL or a list. Until one endpoint has answered, queries go one at a time, so a blocked
// endpoint costs one failed request instead of dozens; then they run in parallel on the one that works
// (some networks block cloudflare-dns.com by name but not 1.1.1.1 by IP).
export function makeDns(dohUrls) {
  const urls = [].concat(dohUrls);
  let i = 0, ok = false, dead = false, gate = Promise.resolve();
  const attempt = async (name, type) => {
    while (!dead) {
      const at = i;
      try {
        const res = await fetchRaw(`${urls[at]}?name=${encodeURIComponent(name)}&type=${type}`, { headers: { accept: "application/dns-json" } });
        ok = true;
        return res.ok ? await res.json() : null;
      } catch {
        if (ok) return null; // the endpoint works, this one query failed
        if (at === i) i++;
        if (i >= urls.length) dead = true;
      }
    }
    throw new Error("DNS preko HTTPS-a nije dostupan");
  };
  const full = async (name, type) => {
    if (!ok) {
      const prev = gate;
      let release;
      gate = new Promise((r) => (release = r));
      await prev;
      if (!ok) { try { return await attempt(name, type); } finally { release(); } }
      release();
    }
    return attempt(name, type);
  };
  const q = async (name, type) => {
    const j = await full(name, type).catch(() => null);
    return (j?.Answer || []).filter((a) => a.type === TYPES[type]).map((a) => a.data);
  };
  // Like q, for records whose absence is reported as a problem: retries once and then throws, so a failed
  // lookup is not mistaken for "no record".
  const must = async (name, type) => {
    const j = await full(name, type).catch(() => null) || await full(name, type).catch(() => null);
    if (!j) throw new Error("DNS upit nije uspio");
    return (j.Answer || []).filter((a) => a.type === TYPES[type]).map((a) => a.data);
  };
  return { q, full, must };
}

export function collectEntities(list) {
  const out = [];
  const walk = (l) => (l || []).forEach((e) => { out.push(e); walk(e.entities); });
  walk(list);
  return out;
}

export function vcardField(entity, key) {
  const v = entity?.vcardArray?.[1]?.find((f) => f[0] === key);
  if (!v) return null;
  return Array.isArray(v[3]) ? v[3].filter(Boolean).join(", ") || v[1]?.label || null : v[3] || null;
}

// Second-level names that registries sell under ("example.com.hr", "example.co.uk"). Not the full Public
// Suffix List, only the usual ones; registryReport tries the full name too when the guess finds nothing.
const SECOND_LEVEL = /^(?:com|co|net|org|edu|gov|mil|ac|or|ne|go|gob|gouv|gv|sch|ltd|plc|me|iz|from|name|in|nom|info|biz)$/;
// The domain someone registers: "mail.google.com" → "google.com", "shop.example.co.uk" → "example.co.uk".
export function registrableDomain(domain) {
  const p = domain.split(".");
  if (p.length <= 2) return domain;
  return p.slice(p[p.length - 1].length === 2 && SECOND_LEVEL.test(p[p.length - 2]) ? -3 : -2).join(".");
}

export const uniq = (a) => [...new Set(a.filter(Boolean))];
