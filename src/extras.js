// Server-side checks added on top of the website scan: official entity data (EU VIES, GLEIF, the register of
// sole traders), website standards (security.txt, verified mobile apps, HSTS preload, MDN HTTP Observatory),
// popularity (Tranco) and green hosting (Green Web Foundation). Every source here is free and allows this
// use without a key; each call carries one domain or one registration number and nothing about the visitor.
import { fetchJson, fetchTarget, readTextCapped, uniq } from "./lib.js";

const enc = encodeURIComponent;

// ---------- official entity data ----------

// EU VIES: is the OIB an active VAT number, and under which name and address is it registered.
// Name and address are kept only for legal entities. For a sole trader or a person VIES returns the
// owner's own name and often a home address: that would join personal data from a second source, which
// the legitimate interest assessment rules out, so only "active VAT number: yes/no" is kept.
const LEGAL_ENTITY = /\b(d\.?\s?o\.?\s?o|j\.?\s?d\.?\s?o\.?\s?o|d\.?\s?d|k\.?\s?d|j\.?\s?t\.?\s?d)\.?(\s|,|$)|\b(ustanova|udruga|zadruga|banka|agencija|sveučilište|fakultet|grad|općina|županija|ministarstvo|zavod|institut|fond|komora|savez)\b/i;
async function vies(oib) {
  const j = await fetchJson(`https://ec.europa.eu/taxation_customs/vies/rest-api/ms/HR/vat/${enc(oib)}`, {}, 10000);
  if (!j || typeof j.isValid !== "boolean") return { checked: false };
  const clean = (s) => (s && s !== "---" ? s.replace(/\s+/g, " ").trim() : null);
  const name = clean(j.name);
  const entity = !!name && LEGAL_ENTITY.test(name) && !/\bvl\.|\bobrt\b/i.test(name);
  return {
    checked: true, vat_number: `HR${oib}`, valid: j.isValid,
    name: entity ? name : null, address: entity ? clean(j.address) : null, natural_person_hidden: !!name && !entity,
    checked_at: j.requestDate || null,
  };
}

// GLEIF (CC0): Legal Entity Identifier and BIC. Croatian entities are registered there under their court
// register number, not the OIB, so the search uses the official name from VIES and accepts only a single
// match in Croatia whose name starts the same way.
const LEGAL_FORM = /\s*,?\s*\b(d\.?\s?o\.?\s?o\.?|j\.?\s?d\.?\s?o\.?\s?o\.?|d\.?\s?d\.?|dioničko društvo|društvo s ograničenom odgovornošću)\s*$/i;
async function gleif(name) {
  const core = name.replace(LEGAL_FORM, "").trim();
  if (core.length < 3) return null;
  const j = await fetchJson(`https://api.gleif.org/api/v1/lei-records?filter%5Bfulltext%5D=${enc(core)}&filter%5Bentity.legalAddress.country%5D=HR&page%5Bsize%5D=2`, {}, 10000);
  if (!j?.data || j.data.length !== 1) return null;
  const a = j.data[0].attributes, legal = a.entity?.legalName?.name || "";
  if (!legal.toUpperCase().startsWith(core.toUpperCase())) return null;
  return {
    lei: a.lei, legal_name: legal, entity_status: a.entity?.status || null, registration_status: a.registration?.status || null,
    bic: (a.bic || [])[0] || null, url: `https://search.gleif.org/#/record/${enc(a.lei)}`,
  };
}

export async function entityReport(identity) {
  const oib = identity?.oib;
  const name = identity?.company_name || "";
  // Sole traders (obrt) are not in the court register; their register has a public search.
  const obrt = /,\s*vl\.\s/.test(name) || /\bobrt\b/i.test(name);
  if (!oib) return { obrt_register_url: obrt ? "https://pretrazivac-obrta.gov.hr/" : null };
  const v = await vies(oib).catch(() => ({ checked: false }));
  const lei = v.checked && v.valid && v.name && !obrt ? await gleif(v.name).catch(() => null) : null;
  return {
    vies: v,
    gleif: lei,
    obrt_register_url: obrt || /\bobrt\b|\bvl\.\s/i.test(v.name || "") ? "https://pretrazivac-obrta.gov.hr/" : null,
  };
}

// ---------- website standards ----------

async function wellKnown(domain, path, maxBytes) {
  const res = await fetchTarget(`https://${domain}${path}`, {}, 6000);
  if (!res.ok) { await res.body?.cancel().catch(() => {}); return null; }
  const type = res.headers.get("content-type") || "";
  const text = await readTextCapped(res, maxBytes, 6000);
  return { type, text };
}

// security.txt (RFC 9116): where to report a vulnerability. Valid needs Contact and an Expires in the future.
async function securityTxt(domain) {
  const r = await wellKnown(domain, "/.well-known/security.txt", 32000).catch(() => null);
  if (!r || /html/i.test(r.type) || !/^Contact:/mi.test(r.text)) return { present: false };
  const contacts = [...r.text.matchAll(/^Contact:\s*(\S+)/gmi)].map((m) => m[1]).slice(0, 3);
  const expires = (r.text.match(/^Expires:\s*(\S+)/mi) || [])[1] || null;
  const exp = expires ? new Date(expires) : null;
  return { present: true, contacts, expires, valid: !!exp && !isNaN(exp) && exp > new Date() };
}

// Apps the site vouches for: Android (Digital Asset Links) and iOS (apple-app-site-association).
async function mobileApps(domain) {
  const json = (r) => { try { return r && !/html/i.test(r.type) ? JSON.parse(r.text) : null; } catch { return null; } };
  const [android, ios] = await Promise.all([
    wellKnown(domain, "/.well-known/assetlinks.json", 64000).then(json).catch(() => null),
    wellKnown(domain, "/.well-known/apple-app-site-association", 64000).then(json).catch(() => null),
  ]);
  const androidApps = Array.isArray(android)
    ? uniq(android.filter((s) => s?.target?.namespace === "android_app").map((s) => s.target.package_name)).slice(0, 5) : [];
  const details = ios?.applinks?.details || [];
  const iosApps = uniq(details.flatMap((d) => d.appIDs || (d.appID ? [d.appID] : [])).map((id) => String(id).replace(/^[A-Z0-9]{10}\./, ""))).slice(0, 5);
  return { android: androidApps, ios: iosApps };
}

// hstspreload.org: is the domain in the browsers' HTTPS-only list.
async function hstsPreload(domain) {
  const j = await fetchJson(`https://hstspreload.org/api/v2/status?domain=${enc(domain)}`, {}, 8000);
  return j?.status ? { status: j.status } : null; // preloaded / pending / unknown / rejected
}

// MDN HTTP Observatory v2: grade of the site's HTTP security headers (asks for a fresh scan; MDN reuses a
// recent one).
async function observatory(domain) {
  const j = await fetchJson(`https://observatory-api.mdn.mozilla.net/api/v2/scan?host=${enc(domain)}`, { method: "POST" }, 15000);
  return j?.grade ? { grade: j.grade, score: j.score, url: j.details_url || `https://developer.mozilla.org/en-US/observatory/analyze?host=${enc(domain)}` } : null;
}

// ---------- popularity, archives, green hosting ----------

async function tranco(domain) {
  const j = await fetchJson(`https://tranco-list.eu/api/ranks/domain/${enc(domain)}`, {}, 8000);
  if (!Array.isArray(j?.ranks)) return null; // no answer or over the limit, which is not "unranked"
  const r = j.ranks[0];
  return { rank: r?.rank ?? null, date: r?.date ?? null, url: "https://tranco-list.eu/query" };
}

async function greenHosting(domain) {
  const j = await fetchJson(`https://api.thegreenwebfoundation.org/api/v3/greencheck/${enc(domain)}`, {}, 8000);
  return j && typeof j.green === "boolean" ? { green: j.green, hosted_by: j.hosted_by || null } : null;
}

export async function extrasReport(domain) {
  const settle = (p) => p.catch(() => null);
  const [security_txt, mobile_apps, hsts_preload, mdn_observatory, rank, green] = await Promise.all([
    settle(securityTxt(domain)), settle(mobileApps(domain)), settle(hstsPreload(domain)), settle(observatory(domain)),
    settle(tranco(domain)), settle(greenHosting(domain)),
  ]);
  return {
    security_txt, mobile_apps, hsts_preload, mdn_observatory, tranco: rank, green_hosting: green,
    // Links only: urlscan.io's public scans and, for .hr, the Croatian web archive of the National Library.
    links: {
      urlscan: `https://urlscan.io/domain/${enc(domain)}`,
      haw: domain.endsWith(".hr") ? "https://haw.nsk.hr/" : null,
    },
  };
}
