// HTTP layer shared by the Node server and the Cloudflare Worker (Web Request → Response).
//
//   GET /                      the page
//   GET /uvjeti, /terms        terms of use;  GET /privatnost, /privacy  redirect to the notice on gintech.hr
//   GET /api/start?domena=x    starts a check from the page: needs Turnstile (if configured), counts the
//                              per-minute and daily limits once, and returns the tickets for the two calls below
//   GET /api/server?domena=x   checks a browser cannot do; needs the server_ticket from /api/start or an API key
//   GET /api/net?domena=x      certificates, IP owner, Shodan, HackerTarget (the page does the DNS itself);
//                              needs the cors_ticket from /api/start or an API key
//   GET /api/cors?domena=x     all CORS checks on the server (when DNS over HTTPS is blocked in the browser);
//                              needs the cors_ticket from /api/start (or /api/server) or an API key
//   GET /api/lighthouse?domena=x&strategy=mobile|desktop
//                              Lighthouse via PageSpeed Insights, on request; needs the lh_ticket from /api/server
//   GET /api?domena=x          full report; needs an API key
//   GET /m/<module>.js         browser modules
//
// Abuse protection: per-IP (or per-key) limits per minute and per day, a 15-minute cache keyed by the
// normalized domain, no CORS headers (other sites cannot call the API from their pages).
// Data protection: limits count a keyed hash of the IP (rotated daily), never the IP itself; contacts
// are limited in /api and removed for opted-out domains (privacy.js).
import { lookup, serverPart, corsPart, netPart, normalizeDomain } from "./lookup.js";
import { pageFor } from "./page.js";
import { BROWSER_MODULES } from "./modules.js";
import { lighthouse } from "./lighthouse.js";
import { termsPage, OPERATOR } from "./legal.js";
import { VERSION } from "./version.js";
import { parseOptOut, isOptedOut, protectContacts } from "./privacy.js";
import { isTrap, tarpitResponse } from "./tarpit.js";

const CACHE_SECONDS = 900;
const TICKET_SECONDS = 180;
// Lighthouse is started by a click, often minutes after the check, and its result changes slowly.
const LH_TICKET_SECONDS = 900;
const LH_CACHE_SECONDS = 3600;
// The Turnstile widget is shared with the gintech.hr contact form; each form tags its tokens with an
// action, so a token solved on the contact form is not accepted here (and the other way round).
const TURNSTILE_ACTION = "provjera";

// Sent with every response (the version header too, so a deploy can be checked with one request).
const SECURITY_HEADERS = {
  "x-tool-version": VERSION,
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "DENY",
  "strict-transport-security": "max-age=31536000",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};
const PAGE_CSP = [
  "default-src 'self'", "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
  "frame-src https://challenges.cloudflare.com", "connect-src 'self' https:", "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");

// Croatian for visitors from Croatia, Bosnia and Herzegovina, Montenegro and Serbia, or whose browser's
// first language is Croatian, Bosnian, Serbian or Montenegrin; English for everyone else.
// ?lang=hr / ?lang=en overrides both.
const HR_COUNTRIES = new Set(["HR", "BA", "ME", "RS"]);
const HR_LANGS = new Set(["hr", "bs", "sr", "cnr", "sh"]);
export function pickLang(request) {
  const forced = new URL(request.url).searchParams.get("lang");
  if (forced === "hr" || forced === "en") return forced;
  const country = request.cf?.country || request.headers.get("cf-ipcountry");
  if (country && HR_COUNTRIES.has(country.toUpperCase())) return "hr";
  const first = (request.headers.get("accept-language") || "").split(",")[0].trim().split(/[-;_]/)[0].toLowerCase();
  return HR_LANGS.has(first) ? "hr" : "en";
}

const MSG = {
  get: ["Dopušten je samo GET.", "Only GET is allowed."],
  key: ["Potreban je ispravan API ključ (zaglavlje x-api-key).", "A valid API key is required (x-api-key header)."],
  off: ["Javni API je isključen.", "The public API is turned off."],
  ticket: ["Zahtjev nije došao sa stranice alata. Pokrenite provjeru ponovno.", "The request did not come from the tool's page. Please run the check again."],
  human: ["Provjera da niste robot nije uspjela. Osvježite stranicu i pokušajte ponovno.", "The check that you are not a robot failed. Please reload the page and try again."],
  day: ["Dosegnuli ste dnevni broj provjera. Pokušajte sutra.", "You have reached the daily number of checks. Please try again tomorrow."],
  minute: ["Previše provjera u kratkom vremenu. Pričekajte minutu.", "Too many checks in a short time. Please wait a minute."],
  lh_quota: ["Lighthouse je trenutno nedostupan (potrošena je kvota Googleovog API-ja). Pokušajte kasnije.", "Lighthouse is unavailable right now (the Google API quota is used up). Please try later."],
  lh_load: ["Google nije uspio učitati stranicu za Lighthouse.", "Google could not load the page for Lighthouse."],
  lh_fail: ["Lighthouse provjera nije uspjela. Pokušajte ponovno.", "The Lighthouse check failed. Please try again."],
  busy: ["Alat je trenutno preopterećen. Pokušajte ponovno za minutu.", "The tool is busy right now. Please try again in a minute."],
  "Upišite domenu.": ["Upišite domenu.", "Enter a domain."],
  "Neispravna domena.": ["Neispravna domena.", "Invalid domain."],
};
const msg = (key, lang) => (MSG[key] || [key, key])[lang === "en" ? 1 : 0];

const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body, null, 2), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...SECURITY_HEADERS, ...extra },
});

// ---------- tickets: /api/server hands one out so the page may call /api/cors for that domain ----------
const enc = new TextEncoder();
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function hmac(secret, text) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(text)));
}
async function makeTicket(secret, domain, seconds = TICKET_SECONDS) {
  const exp = Math.floor(Date.now() / 1000) + seconds;
  return `${exp}.${await hmac(secret, `${domain}|${exp}`)}`;
}
async function checkTicket(secret, domain, ticket) {
  const [exp, sig] = String(ticket || "").split(".");
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return sameText(await hmac(secret, `${domain}|${exp}`), sig);
}
// Compares in constant time, so response timing does not reveal how much of a forged ticket was right.
function sameText(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// Who the limits count. An IPv6 user usually holds a whole /64 (billions of addresses), so IPv6 is
// counted per /64 and rotating addresses inside it does not reset the limits.
export function limitKey(ip) {
  if (!ip.includes(":")) return ip;
  let parts = ip.split("%")[0].toLowerCase().split(":");
  const gap = parts.indexOf("");
  if (gap !== -1) {
    const head = parts.slice(0, gap).filter(Boolean), tail = parts.slice(gap).filter(Boolean);
    parts = [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill("0"), ...tail];
  }
  return parts.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

// The limiter and its storage (KV, rate-limit binding) see only this tag: an HMAC of the /64 or IPv4
// address with a secret and the UTC date. It still tells visitors apart for the day, but the address
// cannot be read back from it and the same visitor cannot be linked across days.
export async function ipTag(secret, ip) {
  return (await hmac(secret, `${new Date().toISOString().slice(0, 10)}|${limitKey(ip)}`)).slice(0, 22);
}

// ---------- Cloudflare Turnstile ("are you human") ----------
// Fails closed: no token, no secret, no approved hostnames, a network error or any mismatch → refused.
// TURNSTILE_HOSTNAMES lists the page hostnames tokens may come from (production: domene.gintech.hr).
async function turnstileOk(secret, hostnames, token, ip) {
  if (!secret || hostnames.size === 0 || typeof token !== "string" || token.length === 0 || token.length > 2048) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip && ip !== "?") body.set("remoteip", ip);
  let j;
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body, signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) return false;
    j = await r.json();
  } catch { return false; }
  // Cloudflare's public test keys answer without an action; real keys always return one.
  const actionOk = j.action === TURNSTILE_ACTION || (j.action == null && j.metadata?.result_with_testing_key === true);
  return j.success === true && actionOk && hostnames.has(j.hostname);
}

// ---------- small files for browsers and search engines ----------
const ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#0f1311"/><g fill="none" stroke="#5cc895" stroke-width="3" stroke-linecap="round"><circle cx="14" cy="14" r="7"/><path d="m19.5 19.5 5.5 5.5"/></g></svg>';
const icon = () => ({ type: "image/svg+xml", body: ICON });
const STATIC = {
  "/favicon.svg": icon,
  "/favicon.ico": icon,
  "/robots.txt": (o) => ({ type: "text/plain; charset=utf-8", body: `User-agent: *\nDisallow: /api\n\nSitemap: ${o}/sitemap.xml\n` }),
  "/sitemap.xml": (o) => ({ type: "application/xml; charset=utf-8", body: '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
    + ["/?lang=hr", "/?lang=en", "/uvjeti", "/terms"].map((p) => `<url><loc>${o}${p}</loc></url>`).join("") + "</urlset>\n" }),
};

const ROUTES = {
  "/api/start": { fn: null, auth: "human" },
  "/api/server": { fn: serverPart, auth: "srv" },
  "/api/cors": { fn: corsPart, auth: "ticket" },
  "/api/net": { fn: netPart, auth: "ticket", counter: "n" },
  "/api/lighthouse": { fn: lighthouse, auth: "lh" },
  "/api": { fn: lookup, auth: "key" },
};

/**
 * @param o.env            settings: API_KEYS (comma separated), TURNSTILE_SITE_KEY, TURNSTILE_SECRET, TICKET_SECRET,
 *                         IP_SALT (secret for ipTag; defaults to the ticket secret), OPTOUT_DOMAINS (comma separated),
 *                         BROWSER_CHECKS ("1": the visitor's browser calls the CORS sources itself)
 * @param o.lookupOpts     runtime pieces for lookup (whois, tls, ...)
 * @param o.limiter        async (key) → { ok, retryAfter, reason }
 * @param o.cache          { get(key) → object|null, put(key, object, seconds) }
 * @param o.readModule     async (name) → Response with the module source
 */
export function createApp({ env = {}, lookupOpts = {}, limiter, cache, readModule }) {
  const apiKeys = String(env.API_KEYS || "").split(",").map((k) => k.trim()).filter((k) => k.length >= 16);
  const ticketSecret = env.TICKET_SECRET || env.TURNSTILE_SECRET || crypto.randomUUID() + crypto.randomUUID();
  const siteKey = String(env.TURNSTILE_SITE_KEY || "").replace(/[^\w-]/g, "");
  const tsHostnames = new Set(String(env.TURNSTILE_HOSTNAMES || "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean));
  // With a site key the page asks for Turnstile, so the server insists on it too, even if the
  // secret is missing (then every check is refused instead of silently letting bots through).
  const needHuman = Boolean(siteKey || env.TURNSTILE_SECRET);
  if (!needHuman) console.warn("Turnstile is not configured: anyone can start checks, limited only by the per-IP limits.");
  const browserChecks = env.BROWSER_CHECKS === "1";
  // Sources whose free tier is licensed for non-commercial use only (Shodan InternetDB, HackerTarget,
  // Phishing Army, Google Safe Browsing, abuse.ch URLhaus, Spamhaus DNS lists). Off unless the operator opts in.
  const noncommercial = env.NONCOMMERCIAL_SOURCES === "1";
  // On unless TARPIT=0: scanners probing for config files get a slow 404 (src/tarpit.js).
  const tarpit = env.TARPIT !== "0";
  const pages = { hr: pageFor("hr", siteKey, { browserChecks, noncommercial }), en: pageFor("en", siteKey, { browserChecks, noncommercial }) };
  const terms = { hr: termsPage("hr"), en: termsPage("en") };
  const ipSalt = env.IP_SALT || ticketSecret;
  const optOut = parseOptOut(env.OPTOUT_DOMAINS);

  return async function handle(request, { ip = "?", waitUntil = () => {} } = {}) {
    const url = new URL(request.url);
    const lang = pickLang(request);
    // Scanners probing for /.env, /.git/config, /wp-config.php… get a slow 404 (src/tarpit.js).
    if (tarpit && isTrap(url.pathname)) return tarpitResponse(SECURITY_HEADERS);
    if (request.method !== "GET" && request.method !== "HEAD") return json({ error: msg("get", lang) }, 405, { allow: "GET" });

    if (url.pathname === "/" || url.pathname === "/index.html") {
      return new Response(pages[lang].replaceAll("__ORIGIN__", url.origin), { headers: {
        "content-type": "text/html; charset=utf-8", "content-language": lang, vary: "accept-language",
        "cache-control": "private, no-cache", // the language depends on the visitor's country too
        "content-security-policy": PAGE_CSP, ...SECURITY_HEADERS } });
    }
    // The privacy notice is on gintech.hr; the old addresses here send people there.
    if (url.pathname === "/privatnost" || url.pathname === "/privacy") {
      const forced = url.searchParams.get("lang");
      const en = forced ? forced === "en" : url.pathname === "/privacy";
      return new Response(null, { status: 301, headers: { location: en ? OPERATOR.privacy_en : OPERATOR.privacy_hr, ...SECURITY_HEADERS } });
    }
    if (url.pathname === "/uvjeti" || url.pathname === "/terms") {
      // /terms defaults to English, /uvjeti to Croatian; ?lang= overrides.
      const forced = url.searchParams.get("lang");
      const l = forced === "hr" || forced === "en" ? forced : url.pathname === "/terms" ? "en" : "hr";
      return new Response(terms[l].replaceAll("__ORIGIN__", url.origin), { headers: {
        "content-type": "text/html; charset=utf-8", "content-language": l, "cache-control": "public, max-age=3600",
        "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        ...SECURITY_HEADERS } });
    }
    const file = STATIC[url.pathname]?.(url.origin);
    if (file) return new Response(file.body, { headers: { "content-type": file.type, "cache-control": "public, max-age=86400", ...SECURITY_HEADERS } });
    const mod = url.pathname.match(/^\/m\/([a-z]+)\.js$/)?.[1];
    if (mod && BROWSER_MODULES.includes(mod)) {
      const res = await readModule(mod);
      const headers = new Headers(res.headers);
      headers.set("x-content-type-options", "nosniff");
      return new Response(res.body, { status: res.status, headers });
    }

    const route = ROUTES[url.pathname];
    if (!route) return new Response("Not found", { status: 404, headers: SECURITY_HEADERS });

    let domain;
    try { domain = normalizeDomain(url.searchParams.get("domena") || url.searchParams.get("domain")); } catch (e) { return json({ error: msg(e.message, lang) }, 400); }

    // Who is asking: a key holder, a human that passed Turnstile, or the page holding a ticket.
    const key = request.headers.get("x-api-key") || "";
    const hasKey = key.length > 0 && apiKeys.some((k) => sameText(k, key));
    if (!hasKey) {
      if (route.auth === "key") return json({ error: msg(apiKeys.length ? "key" : "off", lang) }, 401);
      if (route.auth === "srv" && !(await checkTicket(ticketSecret, "srv|" + domain, request.headers.get("x-ticket")))) {
        return json({ error: msg("ticket", lang) }, 403);
      }
      if (route.auth === "ticket" && !(await checkTicket(ticketSecret, domain, request.headers.get("x-ticket")))) {
        return json({ error: msg("ticket", lang) }, 403);
      }
      if (route.auth === "lh" && !(await checkTicket(ticketSecret, "lh|" + domain, request.headers.get("x-ticket")))) {
        return json({ error: msg("ticket", lang) }, 403);
      }
      if (route.auth === "human" && needHuman && !(await turnstileOk(env.TURNSTILE_SECRET, tsHostnames, request.headers.get("x-turnstile"), ip))) {
        return json({ error: msg("human", lang) }, 403);
      }
    }

    // Limits. A ticket call belongs to a check that /api/start already counted, so it only counts
    // per minute (a ticket stays valid for 3 minutes and must not be a free pass for that long);
    // server and CORS tickets have separate counters so one check uses one slot in each.
    // Lighthouse runs have their own counters (per minute and per day), apart from the checks.
    const ticketCall = (route.auth === "ticket" || route.auth === "srv") && !hasKey;
    const lhCall = route.auth === "lh";
    const prefix = route.counter || (route.auth === "srv" ? "s" : route.auth === "ticket" ? "t" : "ip");
    const who = (lhCall ? "lh:" : "") + (hasKey ? `key:${await hmac(ipSalt, key)}` : `${prefix}:${await ipTag(ipSalt, ip)}`);
    const lim = await limiter(who, { daily: !ticketCall, global: !ticketCall && !lhCall });
    if (!lim.ok) {
      const m = lim.reason === "dan" ? "day" : lim.reason === "zauzeto" ? "busy" : "minute";
      return json({ error: msg(m, lang) }, 429, { "retry-after": String(lim.retryAfter || 60) });
    }

    if (url.pathname === "/api/start") {
      return json({ server_ticket: await makeTicket(ticketSecret, "srv|" + domain), cors_ticket: await makeTicket(ticketSecret, domain) });
    }

    // Same domain → same cached answer, whatever the spelling of the request.
    const apiLang = url.searchParams.get("lang") === "en" ? "en" : "hr";
    const strategy = url.searchParams.get("strategy") === "desktop" ? "desktop" : "mobile";
    const cacheKey = `${url.pathname}|${domain}` + (url.pathname === "/api" ? `|${apiLang}` : lhCall ? `|${strategy}|${apiLang}` : "");
    let body = await cache.get(cacheKey);
    if (!body) {
      try {
        body = await route.fn(domain, { env, ...lookupOpts, noncommercial, lang: apiLang, strategy });
        body = protectContacts(body, { optedOut: isOptedOut(optOut, domain), api: url.pathname === "/api" });
      } catch (e) {
        return json({ error: msg(e.message || "Greška", lang) }, lhCall ? 502 : 400);
      }
      // A Google Safe Browsing match may be shown only while Google's response is valid (cacheDuration).
      const gsbSecs = (body.reputation || body.reputacija)?.sources?.google_safe_browsing?.cache_seconds;
      waitUntil(cache.put(cacheKey, body, lhCall ? LH_CACHE_SECONDS : Math.min(CACHE_SECONDS, gsbSecs > 0 ? gsbSecs : CACHE_SECONDS)));
    }
    if (url.pathname === "/api") body = { tool_version: VERSION, ...body };
    if (url.pathname === "/api/server") body = { ...body,
      cors_ticket: await makeTicket(ticketSecret, domain), lh_ticket: await makeTicket(ticketSecret, "lh|" + domain, LH_TICKET_SECONDS) };
    return json(body, 200);
  };
}

// ---------- in-memory limiter and cache (Node; also the Worker's fallback) ----------
export function memoryLimiter({ perMinute = 10, perDay = 100, globalPerMinute = 30 } = {}) {
  const hits = new Map(); // key → { minute: [timestamps], day, dayStart }
  let all = []; // timestamps of checks by everyone (the "global" cap, like RL_GLOBAL on the Worker)
  return async (key, { daily = true, global = true } = {}) => {
    const now = Date.now();
    // Full: drop the oldest visitors only. Clearing everything would let a flood of new addresses
    // reset the limits of everyone else.
    for (const k of hits.keys()) { if (hits.size <= 50000) break; hits.delete(k); }
    const h = hits.get(key) || { minute: [], day: 0, dayStart: now };
    hits.delete(key); // re-insert so the Map keeps the most recently seen visitors last
    if (now - h.dayStart > 864e5) { h.day = 0; h.dayStart = now; }
    h.minute = h.minute.filter((t) => now - t < 60000);
    hits.set(key, h);
    if (daily && h.day >= perDay) return { ok: false, reason: "dan", retryAfter: Math.ceil((h.dayStart + 864e5 - now) / 1000) };
    if (h.minute.length >= perMinute) return { ok: false, reason: "minuta", retryAfter: Math.ceil((h.minute[0] + 60000 - now) / 1000) };
    all = all.filter((t) => now - t < 60000);
    if (global && globalPerMinute > 0 && all.length >= globalPerMinute) return { ok: false, reason: "zauzeto", retryAfter: 60 };
    if (global) all.push(now);
    h.minute.push(now); h.day++;
    return { ok: true };
  };
}

export function memoryCache(max = 500) {
  const m = new Map();
  return {
    async get(k) { const e = m.get(k); if (!e) return null; if (e.exp < Date.now()) { m.delete(k); return null; } return e.v; },
    async put(k, v, seconds) { if (m.size >= max) m.delete(m.keys().next().value); m.set(k, { v, exp: Date.now() + seconds * 1000 }); },
  };
}
