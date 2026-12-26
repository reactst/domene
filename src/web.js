// Website: reachability, HTTPS redirect, security headers, technologies and their versions,
// and the business identity the site itself publishes (OIB, company, contacts, social profiles).
import { fetchJson, fetchTarget, readTextCapped, uniq } from "./lib.js";

// ---------- technology signatures ----------
// [name, category, test(html, headers, cookies)]
const H = (re) => (html) => re.test(html);
const TECH = [
  ["WordPress", "CMS", (h) => /\/wp-(content|includes)\//.test(h)],
  ["WooCommerce", "Web shop", H(/plugins\/woocommerce\/|woocommerce-(?:page|cart|checkout|js)/)],
  ["Joomla", "CMS", (h, hd) => /\/media\/jui\/|content="Joomla/i.test(h)],
  ["Drupal", "CMS", (h, hd) => /data-drupal|Drupal\.settings/.test(h) || /drupal/i.test(hd["x-generator"] || "")],
  ["PrestaShop", "Web shop", H(/prestashop/i)],
  ["Magento", "Web shop", H(/Mage\.Cookies|\/static\/version\d+\/frontend/)],
  ["OpenCart", "Web shop", H(/catalog\/view\/theme/)],
  ["Shopify", "Web shop", H(/cdn\.shopify\.com/)],
  ["Wix", "Graditelj stranica", (h, hd) => /static\.wixstatic\.com/.test(h) || "x-wix-request-id" in hd],
  ["Squarespace", "Graditelj stranica", H(/static\d*\.squarespace\.com/)],
  ["Webflow", "Graditelj stranica", H(/data-wf-site|webflow\.js/)],
  ["Ghost", "CMS", H(/content="Ghost/)],
  ["Elementor", "WordPress dodatak", H(/elementor/)],
  ["Divi", "WordPress tema", H(/et_pb_|\/themes\/Divi\//)],
  ["WPBakery", "WordPress dodatak", H(/js_composer/)],
  ["Yoast SEO", "WordPress dodatak", H(/yoast/i)],
  ["Rank Math", "WordPress dodatak", H(/rank-math/i)],
  ["Wordfence", "Sigurnost", H(/wordfence/i)],
  ["Next.js", "Framework", H(/__NEXT_DATA__|\/_next\/static/)],
  ["Nuxt", "Framework", H(/__NUXT__|\/_nuxt\//)],
  ["React", "Framework", H(/data-reactroot|react-dom/)],
  ["Vue.js", "Framework", H(/data-v-[0-9a-f]{8}|vue(\.min)?\.js/)],
  ["Angular", "Framework", H(/ng-version=/)],
  ["Laravel", "Framework", (h, hd, c) => /laravel_session|XSRF-TOKEN/.test(c)],
  ["ASP.NET", "Framework", (h, hd, c) => "x-aspnet-version" in hd || /__VIEWSTATE/.test(h) || /ASP\.NET_SessionId/.test(c)],
  ["PHP", "Jezik", (h, hd, c) => /php/i.test(hd["x-powered-by"] || "") || /PHPSESSID/.test(c)],
  ["Google Analytics 4", "Analitika", H(/gtag\/js\?id=G-|['"]G-[A-Z0-9]{6,}['"]/)],
  ["Universal Analytics (ugašen)", "Analitika", H(/['"]UA-\d{4,}-\d+['"]/)],
  ["Google Tag Manager", "Analitika", H(/googletagmanager\.com\/gtm\.js|GTM-[A-Z0-9]{4,}/)],
  ["Meta Pixel", "Marketing", H(/connect\.facebook\.net\/[^"']*fbevents\.js|fbq\(['"]init/)],
  ["TikTok Pixel", "Marketing", H(/analytics\.tiktok\.com/)],
  ["LinkedIn Insight", "Marketing", H(/snap\.licdn\.com/)],
  ["Google Ads", "Marketing", H(/googleadservices\.com|AW-\d{6,}/)],
  ["Hotjar", "Analitika", H(/static\.hotjar\.com/)],
  ["Microsoft Clarity", "Analitika", H(/clarity\.ms/)],
  ["Matomo", "Analitika", H(/matomo|piwik/i)],
  ["Tawk.to", "Chat", H(/embed\.tawk\.to/)],
  ["Tidio", "Chat", H(/code\.tidio\.co/)],
  ["Intercom", "Chat", H(/widget\.intercom\.io/)],
  ["Crisp", "Chat", H(/client\.crisp\.chat/)],
  ["Zendesk", "Chat", H(/static\.zdassets\.com/)],
  ["WhatsApp gumb", "Chat", H(/wa\.me\/|api\.whatsapp\.com\/send/)],
  ["reCAPTCHA", "Zaštita obrazaca", H(/google\.com\/recaptcha|recaptcha\/api\.js/)],
  ["hCaptcha", "Zaštita obrazaca", H(/hcaptcha\.com/)],
  ["Cloudflare Turnstile", "Zaštita obrazaca", H(/challenges\.cloudflare\.com\/turnstile/)],
  ["Cookiebot", "Kolačići (GDPR)", H(/consent\.cookiebot\.com/)],
  ["CookieYes", "Kolačići (GDPR)", H(/cookieyes|cookie-law-info/)],
  ["OneTrust", "Kolačići (GDPR)", H(/onetrust|cookielaw\.org/)],
  ["Complianz", "Kolačići (GDPR)", H(/complianz/)],
  ["Iubenda", "Kolačići (GDPR)", H(/iubenda/)],
  ["Usercentrics", "Kolačići (GDPR)", H(/usercentrics/)],
  ["Didomi", "Kolačići (GDPR)", H(/didomi/i)],
  ["Google Funding Choices", "Kolačići (GDPR)", H(/fundingchoicesmessages\.google\.com/)],
  ["Quantcast Choice", "Kolačići (GDPR)", H(/quantcast\.mgr\.consensu|cmp\.quantcast/)],
  ["Sourcepoint", "Kolačići (GDPR)", H(/sourcepoint|sp-prod\.net/)],
  ["consentmanager", "Kolačići (GDPR)", H(/consentmanager\.net/)],
  ["CookieHub", "Kolačići (GDPR)", H(/cookiehub/i)],
  ["Termly", "Kolačići (GDPR)", H(/termly\.io/)],
  ["Osano", "Kolačići (GDPR)", H(/osano\.com/)],
  ["Klaro", "Kolačići (GDPR)", H(/klaro(\.min)?\.js/)],
  ["Borlabs Cookie", "Kolačići (GDPR)", H(/borlabs-cookie/)],
  ["Cookie Notice", "Kolačići (GDPR)", H(/cookie-notice|gdpr-cookie-compliance|moove_gdpr|cookie-consent|cookieconsent/i)],
  ["TCF okvir privole", "Kolačići (GDPR)", H(/__tcfapi/)],
  ["jQuery", "Biblioteka", H(/jquery(\.min)?\.js|jquery-\d/)],
  ["Bootstrap", "Biblioteka", H(/bootstrap(\.min)?\.(css|js)/)],
  ["Font Awesome", "Biblioteka", H(/font-?awesome/i)],
  ["Google Fonts (s Googleovih servera)", "Fontovi", H(/fonts\.googleapis\.com|fonts\.gstatic\.com/)],
  ["Stripe", "Plaćanje", H(/js\.stripe\.com/)],
  ["PayPal", "Plaćanje", H(/paypal\.com\/sdk|paypalobjects/)],
  ["CorvusPay", "Plaćanje", H(/corvuspay/i)],
  ["WSPay", "Plaćanje", H(/wspay/i)],
  ["Monri", "Plaćanje", H(/monri/i)],
  ["Cloudflare", "CDN", (h, hd) => /cloudflare/i.test(hd.server || "") || "cf-ray" in hd],
];

const CONSENT = new Set(TECH.filter((t) => t[1] === "Kolačići (GDPR)").map((t) => t[0]));
const TRACKERS = new Set(["Google Analytics 4", "Universal Analytics (ugašen)", "Google Tag Manager", "Meta Pixel", "TikTok Pixel", "LinkedIn Insight", "Google Ads", "Hotjar", "Microsoft Clarity"]);

// ---------- versions ----------
function versions(html, headers) {
  const m = (re, s = html) => (s.match(re) || [])[1] || null;
  return {
    wordpress: m(/<meta[^>]+generator[^>]+WordPress\s+([\d.]+)/i) || m(/wp-emoji-release\.min\.js\?ver=([\d.]+)/) || m(/\/wp-includes\/[^"'?]+\?ver=(\d+\.\d+(?:\.\d+)?)["'&]/),
    jquery: m(/jquery(?:\.min)?\.js\?ver=([\d.]+)/) || m(/jquery[-.](\d+\.\d+\.\d+)(?:\.min)?\.js/),
    php: m(/PHP\/([\d.]+)/i, headers["x-powered-by"] || ""),
    server: headers.server || null,
  };
}

const cmpVer = (a, b) => {
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
  return 0;
};

let latestWp = null, phpCycles = null;
async function versionChecks(v) {
  const out = [];
  if (v.wordpress) {
    latestWp ??= (await fetchJson("https://api.wordpress.org/core/version-check/1.7/"))?.offers?.[0]?.current || null;
    if (latestWp) {
      const [lm, ln] = latestWp.split(".").map(Number); const [cm, cn] = v.wordpress.split(".").map(Number);
      const behind = (lm - cm) * 10 + (ln - (cn || 0));
      out.push({ software: "WordPress", version: v.wordpress, latest: latestWp,
        status: cmpVer(v.wordpress, latestWp) >= 0 ? "ok" : behind >= 3 || lm > cm ? "zastarjelo" : "nije najnovije" });
    }
  }
  if (v.php) {
    phpCycles ??= await fetchJson("https://endoflife.date/api/php.json");
    const cycle = v.php.split(".").slice(0, 2).join(".");
    const c = phpCycles?.find((x) => x.cycle === cycle);
    if (c) {
      const eol = typeof c.eol === "string" ? c.eol : null;
      out.push({ software: "PHP", version: v.php, latest: phpCycles[0].latest, eol,
        status: eol && new Date(eol) < new Date() ? "bez sigurnosnih zakrpa" : "podržano" });
    }
  }
  if (v.jquery) {
    out.push({ software: "jQuery", version: v.jquery, latest: null, status: cmpVer(v.jquery, "3.5.0") < 0 ? "ranjivo (XSS, CVE-2020-11022)" : "ok" });
  }
  return out;
}

// ---------- security headers ----------
function securityHeaders(h, httpsRedirect) {
  const checks = [
    ["Strict-Transport-Security", 25, !!h["strict-transport-security"], "Prisiljava preglednik da uvijek koristi HTTPS."],
    ["Content-Security-Policy", 25, !!h["content-security-policy"], "Ograničava odakle se smiju učitati skripte (štiti od XSS-a)."],
    ["X-Frame-Options", 15, !!h["x-frame-options"] || /frame-ancestors/.test(h["content-security-policy"] || ""), "Sprječava ugradnju stranice u tuđi okvir (clickjacking)."],
    ["X-Content-Type-Options", 15, /nosniff/i.test(h["x-content-type-options"] || ""), "Sprječava pogađanje vrste datoteke."],
    ["Referrer-Policy", 10, !!h["referrer-policy"], "Ograničava koje se adrese šalju drugim stranicama."],
    ["Permissions-Policy", 10, !!h["permissions-policy"], "Ograničava pristup kameri, mikrofonu, lokaciji."],
  ];
  let score = checks.reduce((s, c) => s + (c[2] ? c[1] : 0), 0);
  const grade = httpsRedirect === false ? "F" : score >= 90 ? "A" : score >= 70 ? "B" : score >= 50 ? "C" : score >= 25 ? "D" : "E";
  return {
    grade, score, https_redirect: httpsRedirect,
    checks: checks.map(([name, , ok, why]) => ({ name, ok, why })),
    leaks_version: /\d/.test(h.server || "") || !!h["x-powered-by"],
  };
}

// ---------- business identity ----------
function validOib(o) {
  if (!/^\d{11}$/.test(o)) return false;
  let a = 10;
  for (let i = 0; i < 10; i++) { a = (a + Number(o[i])) % 10; if (a === 0) a = 10; a = (a * 2) % 11; }
  let k = 11 - a; if (k === 10) k = 0;
  return k === Number(o[10]);
}

// HTML entities: numeric (&#8211;), hex (&#x2013;) and the common named ones. Unknown names stay as they are.
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…",
  lsquo: "‘", rsquo: "’", sbquo: "‚", ldquo: "“", rdquo: "”", bdquo: "„", laquo: "«", raquo: "»", copy: "©", reg: "®",
  trade: "™", euro: "€", middot: "·", bull: "•", deg: "°", scaron: "š", Scaron: "Š", zcaron: "ž", Zcaron: "Ž",
  ccaron: "č", Ccaron: "Č", cacute: "ć", Cacute: "Ć", dstrok: "đ", Dstrok: "Đ" };
const fromCode = (n) => (n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n === 160 ? 32 : n) : "");
const decodeEntities = (s) => s.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,8}));/gi,
  (m, dec, hex, name) => dec ? fromCode(+dec) : hex ? fromCode(parseInt(hex, 16)) : NAMED[name] ?? m);

const toText = (html) => decodeEntities(html
  .replace(/<script[\s\S]*?<\/script\b[^<>]*>|<style[\s\S]*?<\/style\b[^<>]*>|<noscript[\s\S]*?<\/noscript\b[^<>]*>/gi, " ")
  .replace(/<br\s*\/?>|<\/(p|div|li|h\d|td|tr)>/gi, "\n").replace(/<[^>]+>/g, " "))
  .replace(/[ \t]+/g, " ");

const COMPANY_RE = /([A-ZČĆŽŠĐ0-9][\wČĆŽŠĐčćžšđ&'.\- ]{1,50}?\s(?:j\.\s?d\.\s?o\.\s?o\.|d\.\s?o\.\s?o\.|d\.\s?d\.|j\.\s?t\.\s?d\.|k\.\s?d\.))/g;
export const ROLE_EMAIL = /^(info|kontakt|contact|ured|office|prodaja|sales|podrska|support|hello|pozdrav|admin|web|marketing|narudzbe|recepcija)@/;

function jsonLd(html) {
  const out = [];
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script\b[^<>]*>/gi)) {
    try {
      const j = JSON.parse(m[1].trim());
      const walk = (x) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === "object") { out.push(x); if (x["@graph"]) walk(x["@graph"]); } };
      walk(j);
    } catch { /* ignore broken JSON-LD */ }
  }
  return out.filter((x) => /Organization|LocalBusiness|Corporation|Store|ProfessionalService/i.test([].concat(x["@type"] || []).join(" ")));
}

const SOCIAL = [
  ["Facebook", /https?:\/\/(?:www\.|m\.)?facebook\.com\/(?!sharer|share|dialog|plugins|tr\b|login)(?:profile\.php\?id=\d+|[\w.\-\/%]+)/i],
  ["Instagram", /https?:\/\/(?:www\.)?instagram\.com\/(?!p\/|explore)[\w.\-]+/i],
  ["LinkedIn", /https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/(?:company|in|school)\/[\w.\-%]+/i],
  ["X / Twitter", /https?:\/\/(?:www\.)?(?:twitter|x)\.com\/(?!intent|share|home)[\w]+/i],
  ["YouTube", /https?:\/\/(?:www\.)?youtube\.com\/(?:channel\/|c\/|user\/|@)[\w.\-%]+/i],
  ["TikTok", /https?:\/\/(?:www\.)?tiktok\.com\/@[\w.\-]+/i],
];

// Croatian sole traders (obrt) write the owner after "vl.": "KLIMALUX, vl. Krešimir Relja".
const OBRT_RE = /([^\n•|©:;]{2,60}?)[,\s]+vl\.\s*([A-ZČĆŽŠĐ][a-zčćžšđ]+(?:[ \-][A-ZČĆŽŠĐ][a-zčćžšđ]+){1,2})/g;
const BANK_RE = /bank|štedionic|stedionic|IBAN|žiro|račun/i;
const cleanName = (s) => s.replace(/\s+/g, " ")
  .replace(/^(?:©|\(c\)|Copyright|Sva prava pridržana\.?|Tvrtka|Naziv|Vlasnik)?\s*:?\s*(?:(?:19|20)\d\d\s*[-–.]?\s*)*/i, "").trim();

// Bank the business is paid through. A Croatian IBAN carries the bank's code (HRkk BBBBBBB …);
// otherwise look for a known bank name in the text.
const HR_BANK_CODES = {
  "2360000": "Zagrebačka banka", "2340009": "Privredna banka Zagreb", "2402006": "Erste & Steiermärkische Bank",
  "2484008": "Raiffeisenbank Austria", "2407000": "OTP banka", "2390001": "Hrvatska poštanska banka", "2500009": "Addiko Bank",
};
const BANK_NAMES = [
  [/[Zz]agrebačk\w* bank|\bZABA\b/, "Zagrebačka banka"], [/[Pp]rivredn\w* bank|\bPBZ\b/, "Privredna banka Zagreb"],
  [/\bErste\b/, "Erste & Steiermärkische Bank"], [/Raiffeisen|\bRBA\b/, "Raiffeisenbank Austria"], [/\bOTP bank/i, "OTP banka"],
  [/[Hh]rvatsk\w* poštansk\w* bank|\bHPB\b/, "Hrvatska poštanska banka"], [/Addiko/i, "Addiko Bank"],
  [/Istarsk\w* kreditn\w* bank/i, "Istarska kreditna banka"], [/Karlovačk\w* bank/i, "Karlovačka banka"],
  [/Podravsk\w* bank/i, "Podravska banka"], [/Slatinsk\w* bank/i, "Slatinska banka"], [/KentBank/i, "KentBank"],
  [/Imex bank/i, "Imex banka"], [/Agram bank/i, "Agram banka"], [/J&T bank/i, "J&T banka"], [/Partner bank/i, "Partner banka"],
];
function banks(text) {
  const found = [];
  for (const m of text.matchAll(/\bHR\s?\d{2}\s?(\d{4})\s?(\d{3})/g)) { const b = HR_BANK_CODES[m[1] + m[2]]; if (b) found.push(b); }
  // Names only count next to payment wording, so a news headline about a bank isn't taken as theirs.
  const near = [...text.matchAll(/IBAN|SWIFT|BIC\b|žiro|[Rr]ačun|\bHR\s?\d{2}\s?\d{7}/g)]
    .map((m) => text.slice(Math.max(0, m.index - 150), m.index + 150)).join("\n");
  for (const [re, name] of BANK_NAMES) if (re.test(near)) found.push(name);
  return uniq(found).slice(0, 3);
}

function companyCandidates(text) {
  const out = [];
  for (const m of text.matchAll(COMPANY_RE)) {
    const name = cleanName(m[1]);
    const before = text.slice(Math.max(0, m.index - 60), m.index);
    if (name.length < 6 || /^(?:i|te|ili|za|od)\s/i.test(name) || BANK_RE.test(name) || /IBAN|žiro|račun/i.test(before)) continue;
    out.push({ name, at: m.index });
  }
  for (const m of text.matchAll(OBRT_RE)) {
    // Keep only the trader's name: drop the start of the sentence ("…putem stranice je GINTECH, obrt…").
    const name = cleanName(m[1].split(/\.\s|\s(?:je|su|tvrtka|naziv)\s/i).pop()).replace(/^[^A-ZČĆŽŠĐ0-9"„]+/, "").replace(/,$/, "");
    if (name.length < 2 || BANK_RE.test(name)) continue;
    out.push({ name: `${name}, vl. ${m[2]}`, at: m.index });
  }
  return out.sort((a, b) => a.at - b.at);
}

function identity(pages, domain) {
  const all = pages.map((p) => p.html).join("\n");
  const text = pages.map((p) => toText(p.html)).join("\n");

  const oibs = uniq([...text.matchAll(/(?:OIB|O\.I\.B\.|PDV ID|VAT(?: ID| No\.?)?)[\s:.\-–]*?(?:HR)?\s?(\d{11})\b/gi)].map((m) => m[1])
    .concat([...text.matchAll(/\bHR(\d{11})\b/g)].map((m) => m[1]))).filter(validOib);

  const ld = jsonLd(all);
  const ldName = ld.map((x) => x.legalName || x.name).find(Boolean) || null;

  // Company name: prefer the one written closest before the OIB, otherwise the most frequent.
  // Banks are skipped: they appear in payment details ("IBAN … Zagrebačka banka d.d.").
  const cands = companyCandidates(text);
  let company = null;
  if (oibs[0]) {
    const idx = text.indexOf(oibs[0]);
    company = cands.filter((c) => c.at < idx && c.at > idx - 400).pop()?.name || null;
  }
  if (!company) {
    const counts = {};
    for (const c of cands) counts[c.name] = (counts[c.name] || 0) + 1;
    company = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  }

  const EMAIL = /[\w.+\-]+@[a-z0-9\-]+(?:\.[a-z0-9\-]+)*\.[a-z]{2,}/gi;
  const emails = uniq([
    ...[...all.matchAll(/mailto:(?:%20|\s)*([\w.+\-]+(?:@|%40)[a-z0-9\-]+(?:\.[a-z0-9\-]+)*\.[a-z]{2,})/gi)].map((m) => m[1].replaceAll("%40", "@")),
    ...[...text.matchAll(EMAIL)].map((m) => m[0]),
  ].map((e) => e.toLowerCase()))
    .filter((e) => !/\.(png|jpe?g|gif|svg|webp|css|js)$|example\.|sentry|wixpress|@\dx|^u00/.test(e))
    // Role addresses (info@, prodaja@…) and addresses on the site's own domain first.
    .sort((a, b) => (ROLE_EMAIL.test(b) - ROLE_EMAIL.test(a)) || (b.endsWith("@" + domain) - a.endsWith("@" + domain)))
    .slice(0, 6);

  const phones = uniq([
    ...[...all.matchAll(/href=["']tel:([^"']+)/gi)].map((m) => m[1]),
    ...[...text.matchAll(/(?:\+385|00385)[\s\d\/\-()]{7,14}\d/g)].map((m) => m[0]),
  ].map((p) => safeDecode(p).replace(/[^\d+]/g, "")).filter((p) => p.replace(/\D/g, "").length >= 8)).slice(0, 5);

  const socials = [];
  for (const [name, re] of SOCIAL) {
    const g = new RegExp(re.source, "gi");
    const hit = [...all.matchAll(g)].map((m) => m[0].replace(/["'<].*$/, "").replace(/\/$/, ""))[0];
    if (hit) socials.push({ network: name, url: hit });
  }

  const addr = ld.map((x) => x.address).find(Boolean);
  const address = typeof addr === "string" ? addr : addr ? [addr.streetAddress, addr.postalCode, addr.addressLocality, addr.addressCountry?.name || addr.addressCountry].filter(Boolean).join(", ") : null;

  return {
    company_name: company || ldName,
    structured_name: ldName,
    oib: oibs[0] || null,
    other_oibs: oibs.slice(1),
    address,
    banks: banks(text),
    emails, phones, socials,
    sudski_registar: oibs[0] ? "https://sudreg.pravosudje.hr/" : null,
    pages_checked: pages.map((p) => p.url),
  };
}

// ---------- main ----------
async function get(url, init = {}, timeout = 9000) {
  const t0 = Date.now();
  const res = await fetchTarget(url, init, timeout);
  const html = await readTextCapped(res, 600000, timeout); // a huge page must not exhaust memory
  const headers = Object.fromEntries([...res.headers].map(([k, v]) => [k.toLowerCase(), v]));
  const cookies = res.headers.getSetCookie ? res.headers.getSetCookie().join("; ") : headers["set-cookie"] || "";
  return { res, html, headers, cookies, ms: Date.now() - t0 };
}

// Follows plain http until it reaches https (true) or a page served without it (false). Several hops are
// fine (http → http://www → https). null: could not tell (no answer, or an error page such as 403).
async function redirectsToHttps(domain) {
  let u = new URL(`http://${domain}/`);
  for (let hop = 0; hop < 5; hop++) {
    const r = await fetchTarget(u.href, { redirect: "manual" }, 6000);
    await r.body?.cancel().catch(() => {});
    const loc = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
    if (!loc) return r.ok ? false : null;
    u = new URL(loc, u);
    if (u.protocol === "https:") return true;
  }
  return null;
}

const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

export async function webReport(domain) {
  // https on the bare and www name at once (prefer the bare one), then plain http. Sequential tries
  // could take 27 s when a site drops our requests; this way the worst case is about 15 s.
  const errors = [];
  const attempt = (u) => get(u).catch((e) => { errors.push(`${u}: ${e.name === "AbortError" ? "nema odgovora" : e.message}`); throw e; });
  const bare = attempt(`https://${domain}`), www = attempt(`https://www.${domain}`);
  www.catch(() => {}); // often unused; an unhandled rejection would stop the Node process
  let page = await bare.catch(() => null) || await www.catch(() => null);
  if (!page) page = await get(`http://${domain}`, {}, 6000).catch((e) => { errors.push(`http://${domain}: ${e.name === "AbortError" ? "nema odgovora" : e.message}`); return null; });
  if (!page) return { reachable: false, errors: errors.slice(0, 3) };

  const httpsRedirect = await redirectsToHttps(domain).catch(() => null);

  const { res, html, headers, cookies } = page;
  const finalUrl = new URL(res.url);
  const title = decodeEntities((html.match(/<title[^>]*>([^<]{0,200})<\/title>/i) || [])[1] || "").replace(/\s+/g, " ").trim() || null;
  const description = decodeEntities((html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']{0,300})/i) || [])[1] || "").trim() || null;
  const lang = (html.match(/<html[^>]+lang=["']([\w-]+)/i) || [])[1] || null;

  const tech = TECH.filter(([, , test]) => { try { return test(html, headers, cookies); } catch { return false; } })
    .map(([name, category]) => ({ name, category }));
  const names = new Set(tech.map((t) => t.name));
  const ver = versions(html, headers);
  const verChecks = await versionChecks(ver).catch(() => []);

  // Pages that usually carry the company's legal details.
  const links = uniq([...html.matchAll(/href=["']([^"'#]+)["']/gi)].map((m) => { try { return new URL(m[1], finalUrl).href; } catch { return null; } }))
    .filter((u) => new URL(u).hostname.replace(/^www\./, "") === finalUrl.hostname.replace(/^www\./, ""))
    .filter((u) => /impressum|imprint|kontakt|contact|o-nama|about|uvjeti|terms|pravn|legal|privatnost|privacy/i.test(new URL(u).pathname))
    .sort((a, b) => (/impressum|imprint|kontakt|contact/i.test(a) ? -1 : 0) - (/impressum|imprint|kontakt|contact/i.test(b) ? -1 : 0))
    .slice(0, 3);
  const extra = (await Promise.all(links.map((u) => get(u).then((p) => ({ url: u, html: p.html })).catch(() => null)))).filter(Boolean);

  // An error page (often a bot block, 403 or 503) says nothing about the real site's headers.
  const blocked = res.status >= 400;
  return {
    reachable: true, blocked,
    status: res.status, final_url: res.url, response_ms: page.ms,
    redirected_to_other_domain: finalUrl.hostname.replace(/^www\./, "") !== domain ? finalUrl.hostname : null,
    title, description, lang,
    technologies: tech,
    versions: ver,
    version_checks: verChecks,
    security_headers: blocked ? null : securityHeaders(headers, httpsRedirect),
    tracking_without_consent_tool: !blocked && [...names].some((n) => TRACKERS.has(n)) && ![...names].some((n) => CONSENT.has(n)),
    identity: identity([{ url: res.url, html }, ...extra], domain),
  };
}
