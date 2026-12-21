// Reputation: phishing/malware blocklists.
// Phishing Army, Google Safe Browsing (v4) and abuse.ch URLhaus are free only for non-commercial use, so
// they run only with NONCOMMERCIAL_SOURCES=1 (and, for the last two, their keys). So do the Spamhaus DNS
// lists, whose free use is limited to low-volume, non-commercial queries. Optional: Spamhaus DBL/ZEN through a
// non-public resolver (Spamhaus refuses queries that come through public DNS such as 1.1.1.1).
import { fetchRaw, fetchJson } from "./lib.js";
import { LICENCE_OFF } from "./hosting.js";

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

async function googleSafeBrowsing(domain, key) {
  const j = await fetchJson(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${key}`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client: { clientId: "gintech-domain-lookup", clientVersion: "1.0" },
      threatInfo: {
        threatTypes: ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE", "POTENTIALLY_HARMFUL_APPLICATION"],
        platformTypes: ["ANY_PLATFORM"], threatEntryTypes: ["URL"],
        threatEntries: [{ url: `http://${domain}/` }, { url: `https://${domain}/` }],
      },
    }),
  });
  if (!j) return { checked: false };
  const matches = j.matches || [];
  // Google: a warning may be shown only while the response is still valid (cacheDuration, e.g. "300s").
  const secs = matches.map((m) => parseFloat(m.cacheDuration)).filter((n) => n > 0);
  return {
    checked: true, listed: matches.length > 0, threats: [...new Set(matches.map((m) => m.threatType))],
    cache_seconds: secs.length ? Math.floor(Math.min(...secs)) : null,
    advisory: matches.length ? GOOGLE_ADVISORY : null,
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
  const [pa, gsb, uh, sh] = await Promise.all([
    !noncommercial ? off : phishingArmy().then((s) => ({ checked: true, listed: s.has(domain) || s.has(`www.${domain}`) })).catch((e) => ({ checked: false, error: e.message })),
    !noncommercial ? off : env.GSB_API_KEY ? googleSafeBrowsing(domain, env.GSB_API_KEY) : { checked: false, note: "potreban besplatni ključ (GSB_API_KEY)" },
    !noncommercial ? off : env.ABUSECH_AUTH_KEY ? urlhaus(domain, env.ABUSECH_AUTH_KEY) : { checked: false, note: "potreban besplatni ključ (ABUSECH_AUTH_KEY)" },
    !noncommercial ? off : resolve4 ? spamhaus(domain, ips, resolve4) : { checked: false, note: "nije dostupno u ovom okruženju" },
  ]);
  const listedIn = [
    pa.listed && "Phishing Army (PhishTank, OpenPhish, CERT.PL…)",
    uh.listed && "URLhaus (malware)",
    sh.domain_listed && `Spamhaus DBL (${sh.domain_reasons.join(", ")})`,
    sh.ips_listed?.length && `Spamhaus ZEN (IP ${sh.ips_listed.join(", ")})`,
  ].filter(Boolean);
  const checkedAny = [pa, gsb, uh, sh].some((s) => s.checked);
  return {
    // null: no list was checked, so nothing can be said either way.
    clean: checkedAny ? listedIn.length === 0 && !gsb.listed : null,
    listed_in: listedIn,
    // Kept apart from listed_in: Google's matches must be worded as suspected, with Google's advisory.
    google_suspected: gsb.listed ? gsb.threats : [],
    sources: { phishing_army: pa, google_safe_browsing: gsb, urlhaus: uh, spamhaus: sh },
  };
}
