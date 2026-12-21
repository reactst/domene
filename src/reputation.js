// Reputation: phishing/malware blocklists.
// Phishing Army, Google Safe Browsing and abuse.ch URLhaus and Feodo Tracker are free only for non-commercial use, so
// they run only with NONCOMMERCIAL_SOURCES=1 (and, for the last two, their keys). So do the Spamhaus DNS
// lists and the Spamhaus DROP list, whose free use is limited to non-commercial use. Optional: Spamhaus DBL/ZEN through a
// non-public resolver (Spamhaus refuses queries that come through public DNS such as 1.1.1.1).
import { fetchRaw, fetchJson } from "./lib.js";
import { LICENCE_OFF } from "./hosting.js";
import { isPublicIp, v6parts } from "./netguard.js";

// Lists loaded whole and kept for 6 hours (shared between concurrent checks; failures are not kept).
const lists = new Map();
function cachedList(url, parse) {
  const hit = lists.get(url);
  if (hit && Date.now() - hit.at < 6 * 3600e3) return hit.p;
  const p = fetchRaw(url, {}, 15000).then((r) => (r.ok ? r.text() : Promise.reject(new Error("lista nedostupna")))).then(parse);
  lists.set(url, { p, at: Date.now() });
  p.catch(() => lists.delete(url));
  return p;
}

// abuse.ch Feodo Tracker: IP addresses of botnet command-and-control servers.
const feodo = () => cachedList("https://feodotracker.abuse.ch/downloads/ipblocklist.json",
  (t) => new Map(JSON.parse(t).map((x) => [x.ip_address, x.malware || null])));

// Spamhaus DROP: hijacked or criminal-run address blocks ("don't route or peer"), IPv4 and IPv6, one JSON
// object per line.
const ipBits = (ip) => {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return { v: 4, n: BigInt(ip.split(".").reduce((a, o) => a * 256 + Number(o), 0)) };
  const p = v6parts(ip);
  return p ? { v: 6, n: p.reduce((a, x) => (a << 16n) + BigInt(x), 0n) } : null;
};
const parseDrop = (t) => t.split("\n").map((l) => { try { return JSON.parse(l); } catch { return null; } })
  .filter((x) => x?.cidr).map((x) => { const [base, bits] = x.cidr.split("/"); const b = ipBits(base); return b && { ...b, bits: Number(bits), sbl: x.sblid, cidr: x.cidr }; }).filter(Boolean);
const drop = () => Promise.all([
  cachedList("https://www.spamhaus.org/drop/drop_v4.json", parseDrop),
  cachedList("https://www.spamhaus.org/drop/drop_v6.json", parseDrop).catch(() => []),
]).then(([a, b]) => [...a, ...b]);
function inDrop(ranges, ip) {
  const b = ipBits(ip);
  if (!b) return null;
  const width = b.v === 4 ? 32 : 128;
  return ranges.find((r) => r.v === b.v && r.n >> BigInt(width - r.bits) === b.n >> BigInt(width - r.bits)) || null;
}

let phishSet = null, phishLoaded = 0;
async function phishingArmy() {
  if (phishSet && Date.now() - phishLoaded < 6 * 3600e3) return phishSet;
  const res = await fetchRaw("https://phishing.army/download/phishing_army_blocklist.txt", {}, 15000);
  if (!res.ok) throw new Error("lista nedostupna");
  const txt = await res.text();
  phishSet = new Set(txt.split("\n").map((l) => l.trim().toLowerCase()).filter((l) => l && !l.startsWith("#")));
  phishLoaded = Date.now();
  return phishSet;
}

// Google's terms for showing a Safe Browsing match: hedged wording ("suspected", "possible"), the line
// "Advisory provided by Google" linked to Google's advisory, and pointers to phishing and malware help.
export const GOOGLE_ADVISORY = {
  text: "Advisory provided by Google",
  url: "https://developers.google.com/safe-browsing/v4/advisory",
  phishing_info: "https://www.antiphishing.org/",
  malware_info: "https://developers.google.com/search/docs/monitor-debug/security/malware",
};

// Safe Browsing v5, urls:search: Google checks each URL and its host-suffix and path-prefix expressions.
// The key goes in the x-goog-api-key header rather than the URL, so it cannot end up in a log of URLs.
async function googleSafeBrowsing(domain, key) {
  const q = new URLSearchParams();
  for (const u of [`http://${domain}/`, `https://${domain}/`]) q.append("urls", u);
  q.set("alt", "json"); // v5 answers in protobuf unless asked for JSON
  const j = await fetchJson(`https://safebrowsing.googleapis.com/v5/urls:search?${q}`, { headers: { "x-goog-api-key": key } });
  if (!j) return { checked: false };
  const threats = [...new Set((j.threats || []).flatMap((t) => t.threatTypes || []).filter((t) => t && t !== "THREAT_TYPE_UNSPECIFIED"))];
  // cacheDuration (e.g. "300s") covers the whole answer. A match may be shown only until it runs out.
  const secs = parseFloat(j.cacheDuration);
  return {
    checked: true, listed: threats.length > 0, threats,
    cache_seconds: secs > 0 ? Math.floor(secs) : null,
    advisory: threats.length ? GOOGLE_ADVISORY : null,
  };
}

async function urlhaus(domain, key) {
  const res = await fetchRaw("https://urlhaus-api.abuse.ch/v1/host/", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "Auth-Key": key }, body: `host=${encodeURIComponent(domain)}`,
  }).catch(() => null);
  if (!res?.ok) return { checked: false };
  const j = await res.json();
  return { checked: true, listed: j.query_status === "ok", malware_urls: Number(j.url_count || 0) };
}

const DBL_CODES = { 2: "spam", 4: "phishing", 5: "malware", 6: "botnet C&C", 102: "zloupotrebljena legitimna domena (spam)", 104: "zloupotrebljena legitimna domena (phishing)", 105: "zloupotrebljena legitimna domena (malware)" };

async function spamhaus(domain, ips, resolve4) {
  const look = async (name) => { try { return await resolve4(name); } catch { return []; } };
  // dbltest.com is Spamhaus' permanent test entry: if it doesn't answer 127.0.1.x, our resolver is refused.
  const probe = await look("dbltest.com.dbl.spamhaus.org");
  if (!probe.some((a) => a.startsWith("127.0.1."))) return { checked: false, note: "Spamhaus odbija upite preko javnog DNS-a" };
  const dblRaw = await look(`${domain}.dbl.spamhaus.org`);
  const zenRaw = await Promise.all(ips.map(async (ip) => ({ ip, codes: await look(`${ip.split(".").reverse().join(".")}.zen.spamhaus.org`) })));
  // 127.255.255.x answers are Spamhaus error codes (public resolver, rate limit, bad query), not listings.
  if ([...dblRaw, ...zenRaw.flatMap((z) => z.codes)].some((a) => a.startsWith("127.255.255."))) {
    return { checked: false, note: "Spamhaus je odbio upit (ograničenje ili javni DNS)" };
  }
  // Only real return codes count: DBL answers 127.0.1.x, ZEN answers 127.0.0.x.
  const dbl = dblRaw.filter((a) => a.startsWith("127.0.1."));
  const zen = zenRaw.map((z) => ({ ip: z.ip, codes: z.codes.filter((a) => a.startsWith("127.0.0.")) }));
  const dblCodes = dbl.map((a) => Number(a.split(".")[3]));
  return {
    checked: true,
    domain_listed: dbl.length > 0, domain_reasons: dblCodes.map((c) => DBL_CODES[c] || `kod ${c}`),
    ips_listed: zen.filter((z) => z.codes.length).map((z) => z.ip),
  };
}

export async function reputationReport(domain, ips, { env = {}, resolve4, noncommercial = false } = {}) {
  const off = { checked: false, note: LICENCE_OFF };
  const pub = ips.filter(isPublicIp);
  const [pa, gsb, uh, sh, fd, dr] = await Promise.all([
    !noncommercial ? off : phishingArmy().then((s) => ({ checked: true, listed: s.has(domain) || s.has(`www.${domain}`) })).catch((e) => ({ checked: false, error: e.message })),
    !noncommercial ? off : env.GSB_API_KEY ? googleSafeBrowsing(domain, env.GSB_API_KEY) : { checked: false, note: "potreban besplatni ključ (GSB_API_KEY)" },
    !noncommercial ? off : env.ABUSECH_AUTH_KEY ? urlhaus(domain, env.ABUSECH_AUTH_KEY) : { checked: false, note: "potreban besplatni ključ (ABUSECH_AUTH_KEY)" },
    !noncommercial ? off : resolve4 ? spamhaus(domain, ips.filter((ip) => !ip.includes(":")), resolve4) : { checked: false, note: "nije dostupno u ovom okruženju" },
    !noncommercial ? off : feodo().then((m) => { const hits = pub.filter((ip) => m.has(ip)); return { checked: true, listed: hits.length > 0, ips: hits, malware: [...new Set(hits.map((ip) => m.get(ip)).filter(Boolean))] }; })
      .catch((e) => ({ checked: false, error: e.message })),
    !noncommercial ? off : drop().then((r) => { const hits = pub.map((ip) => ({ ip, r: inDrop(r, ip) })).filter((x) => x.r); return { checked: true, listed: hits.length > 0, ips: hits.map((x) => x.ip), ranges: hits.map((x) => `${x.r.cidr} (${x.r.sbl})`) }; })
      .catch((e) => ({ checked: false, error: e.message })),
  ]);
  const listedIn = [
    pa.listed && "Phishing Army (PhishTank, OpenPhish, CERT.PL…)",
    uh.listed && "URLhaus (malware)",
    sh.domain_listed && `Spamhaus DBL (${sh.domain_reasons.join(", ")})`,
    sh.ips_listed?.length && `Spamhaus ZEN (IP ${sh.ips_listed.join(", ")})`,
    fd.listed && `Feodo Tracker (botnet C&C: ${fd.ips.join(", ")}${fd.malware?.length ? ", " + fd.malware.join(", ") : ""})`,
    dr.listed && `Spamhaus DROP (${dr.ranges.join(", ")})`,
  ].filter(Boolean);
  const checkedAny = [pa, gsb, uh, sh, fd, dr].some((s) => s.checked);
  return {
    // null: no list was checked, so nothing can be said either way.
    clean: checkedAny ? listedIn.length === 0 && !gsb.listed : null,
    listed_in: listedIn,
    // Kept apart from listed_in: Google's matches must be worded as suspected, with Google's advisory.
    google_suspected: gsb.listed ? gsb.threats : [],
    sources: { phishing_army: pa, google_safe_browsing: gsb, urlhaus: uh, spamhaus: sh, feodo_tracker: fd, spamhaus_drop: dr },
  };
}
