// Hosting: who owns the IP (ASN, RIR RDAP, IPv4 and IPv6), route origin validity (RPKI, RIPEstat), abuse
// contact, network type and exchange points (PeeringDB), open ports and known CVEs (Shodan InternetDB)
// cross-checked against CISA's Known Exploited Vulnerabilities, and other sites on the same IP (HackerTarget).
import { fetchJson, fetchText, fetchRaw, collectEntities, vcardField, unquote, IN_BROWSER } from "./lib.js";
import { v6parts } from "./netguard.js";

const CDN_ASNS = { 13335: "Cloudflare", 54113: "Fastly", 20940: "Akamai", 16625: "Akamai", 209242: "Cloudflare" };

export const RISKY_PORTS = {
  21: "FTP", 23: "Telnet", 135: "Windows RPC", 139: "NetBIOS", 445: "SMB (Windows dijeljenje)", 1433: "MS SQL",
  1521: "Oracle DB", 2375: "Docker API", 3306: "MySQL", 3389: "RDP (udaljena radna površina)", 5432: "PostgreSQL",
  5900: "VNC", 6379: "Redis", 9200: "Elasticsearch", 11211: "Memcached", 27017: "MongoDB", 5985: "WinRM",
};
const KNOWN_PORTS = { 22: "SSH", 25: "SMTP", 53: "DNS", 80: "HTTP", 110: "POP3", 143: "IMAP", 443: "HTTPS", 465: "SMTPS",
  587: "SMTP (slanje)", 993: "IMAPS", 995: "POP3S", 2082: "cPanel", 2083: "cPanel", 2086: "WHM", 2087: "WHM",
  8080: "HTTP alt", 8443: "HTTPS alt", 8880: "Plesk", 10000: "Webmin", ...RISKY_PORTS };

const ipBootstrap = {};
const ipToInt = (ip) => ip.split(".").reduce((a, o) => a * 256 + Number(o), 0);
const isV4 = (ip) => /^\d+\.\d+\.\d+\.\d+$/.test(ip);
const v6big = (ip) => { const p = v6parts(ip); return p ? p.reduce((a, x) => (a << 16n) + BigInt(x), 0n) : null; };
async function ipRdap(ip) {
  const v4 = isV4(ip);
  if (!v4 && !v6parts(ip)) return null;
  const fam = v4 ? "ipv4" : "ipv6";
  ipBootstrap[fam] ||= await fetchJson(`https://data.iana.org/rdap/${fam}.json`);
  const inCidr = (cidr) => {
    const [base, bits] = cidr.split("/");
    if (v4) { const n = ipToInt(ip), start = ipToInt(base); return n >= start && n < start + 2 ** (32 - Number(bits)); }
    const shift = BigInt(128 - Number(bits)), a = v6big(ip), b = v6big(base);
    return a != null && b != null && a >> shift === b >> shift;
  };
  const svc = ipBootstrap[fam]?.services.find((s) => s[0].some(inCidr));
  return svc ? fetchJson(`${svc[1][0].replace(/\/?$/, "/")}ip/${ip}`) : null;
}

// Team Cymru's DNS names: reversed octets (IPv4) or reversed nibbles (IPv6).
function cymruName(ip) {
  if (isV4(ip)) return `${ip.split(".").reverse().join(".")}.origin.asn.cymru.com`;
  const p = v6parts(ip);
  return p ? `${p.map((x) => x.toString(16).padStart(4, "0")).join("").split("").reverse().join(".")}.origin6.asn.cymru.com` : null;
}

// RIPEstat (free, no key; sourceapp names the tool as RIPE asks). Route origin validity: is this AS
// allowed by a ROA to announce this prefix? Abuse contact: used when the registry's RDAP has none.
// RIPEstat sometimes takes 10+ seconds, so it gets a longer timeout, and answers are kept for an hour
// (shared between concurrent lookups; failures are not kept).
const RIPESTAT = "https://stat.ripe.net/data";
const ripeCache = new Map();
function ripe(path, pick) {
  const hit = ripeCache.get(path);
  if (hit && Date.now() - hit.at < 3600e3) return hit.p;
  const p = fetchJson(`${RIPESTAT}/${path}&sourceapp=gintech-domene`, {}, 12000).then((j) => (j?.data ? pick(j.data) : Promise.reject(new Error("RIPEstat"))));
  ripeCache.set(path, { p, at: Date.now() });
  p.catch(() => ripeCache.delete(path));
  if (ripeCache.size > 1000) ripeCache.delete(ripeCache.keys().next().value);
  return p.catch(() => null);
}
// valid / invalid / invalid_asn / invalid_length / unknown
const rpki = (asn, prefix) => ripe(`rpki-validation/data.json?resource=AS${encodeURIComponent(asn)}&prefix=${encodeURIComponent(prefix)}`, (d) => d.status || null);
const ripeAbuse = (ip) => ripe(`abuse-contact-finder/data.json?resource=${encodeURIComponent(ip)}`, (d) => d.abuse_contacts?.[0] || null);

// PeeringDB: what kind of network the AS is and at which internet exchanges it peers (CIX, the Croatian
// exchange, first). Concurrent lookups of one AS share a request; failures (often 429 when anonymous
// requests come in bursts) are not kept, so the next check tries again.
const pdb = new Map();
function peeringDb(asn) {
  if (!pdb.has(asn)) {
    const p = (async () => {
      const [net, lans] = await Promise.all([
        fetchJson(`https://www.peeringdb.com/api/net?asn=${encodeURIComponent(asn)}`),
        fetchJson(`https://www.peeringdb.com/api/netixlan?asn=${encodeURIComponent(asn)}&fields=name`),
      ]);
      const n = net?.data?.[0];
      if (!n) throw new Error("PeeringDB nedostupan ili AS nije upisan");
      const ixs = [...new Set((lans?.data || []).map((x) => x.name.split(":")[0].trim()))]
        .sort((a, b) => (/^CIX\b|Croatian/i.test(b) - /^CIX\b|Croatian/i.test(a)) || a.localeCompare(b));
      return { name: n.name, type: n.info_type || null, traffic: n.info_traffic || null, ix_count: ixs.length, ixs: ixs.slice(0, 8), cix: ixs.some((x) => /^CIX\b|Croatian/i.test(x)) };
    })();
    pdb.set(asn, p);
    p.catch(() => pdb.delete(asn));
    if (pdb.size > 500) pdb.delete(pdb.keys().next().value);
  }
  return pdb.get(asn).catch(() => null);
}

// CISA Known Exploited Vulnerabilities (public domain, about 2 MB): loaded on the server only, kept 12 hours.
let kev = null, kevAt = 0;
function kevSet() {
  if (IN_BROWSER) return Promise.resolve(null);
  if (!kev || Date.now() - kevAt > 12 * 3600e3) {
    kevAt = Date.now();
    kev = fetchJson("https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json", {}, 15000)
      .then((j) => (j?.vulnerabilities ? new Set(j.vulnerabilities.map((v) => v.cveID)) : Promise.reject(new Error("KEV"))));
    kev.catch(() => { kev = null; });
  }
  return kev.catch(() => null);
}

async function reverseIp(ip) {
  const t = await fetchText(`https://api.hackertarget.com/reverseiplookup/?q=${ip}`, {}, 8000);
  if (!t) return { available: false };
  if (/error|API count exceeded|no records/i.test(t)) return { available: !/exceeded/i.test(t), count: 0, domains: [], note: /exceeded/i.test(t) ? "dnevni limit izvora je potrošen" : null };
  const domains = t.split("\n").map((s) => s.trim().toLowerCase()).filter((s) => s && !s.includes(" "));
  return { available: true, count: domains.length, domains: domains.slice(0, 50) };
}

// Shodan InternetDB: 404 means "nothing known about this IP"; a network error (or an ad blocker
// in the browser) means we could not check, which must not read as "no open ports".
async function internetDb(ip) {
  try {
    const res = await fetchRaw(`https://internetdb.shodan.io/${ip}`);
    if (res.status === 404) return { ports: [], vulns: [], cpes: [], hostnames: [], tags: [] };
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

// Shodan InternetDB and the free HackerTarget API are licensed for non-commercial use only, so they run
// only when the operator turns on NONCOMMERCIAL_SOURCES (see README, "Data sources and licences").
export const LICENCE_OFF = "isključeno: izvor je besplatan samo za nekomercijalnu upotrebu";

export async function ipReport(ip, { dns, withReverse, noncommercial = false }) {
  const cymru = cymruName(ip);
  const [originTxt, rdap, idb] = await Promise.all([
    cymru ? dns.q(cymru, "TXT") : [],
    ipRdap(ip).catch(() => null),
    noncommercial ? internetDb(ip) : null,
  ]);
  let asn = null, prefix = null, country = null, asName = null;
  const origin = originTxt.map(unquote)[0];
  if (origin) {
    [asn, prefix, country] = origin.split("|").map((s) => s.trim());
    asn = asn.split(" ")[0];
    const desc = (await dns.q(`AS${asn}.asn.cymru.com`, "TXT")).map(unquote)[0];
    if (desc) asName = desc.split("|").pop().trim();
  }
  const ents = rdap ? collectEntities(rdap.entities) : [];
  const ownerEnt = ents.find((e) => e.roles?.includes("registrant")) || ents[0];
  const owner = vcardField(ownerEnt, "fn") || vcardField(ownerEnt, "org");
  const cdn = (asn && CDN_ASNS[asn]) || (owner && /cloudflare/i.test(owner) ? "Cloudflare" : null);

  const ports = idb?.ports || [];
  const rdapAbuse = vcardField(ents.find((e) => e.roles?.includes("abuse")), "email");
  const cves = cdn || !idb ? [] : idb.vulns || [];
  const [routeStatus, abuse, peering, kevIds] = await Promise.all([
    asn && prefix ? rpki(asn, prefix).catch(() => null) : null,
    rdapAbuse || ripeAbuse(ip).catch(() => null),
    asn ? peeringDb(asn) : null,
    cves.length ? kevSet() : null,
  ]);
  const out = {
    ip, asn: asn ? Number(asn) : null, as_name: asName, prefix: prefix || null,
    country: country || rdap?.country || null,
    network_name: rdap?.name || null, network_owner: owner || null,
    cdn,
    ptr: idb?.hostnames?.[0] || null,
    // Behind a CDN the ports belong to the CDN, not to the site's server.
    shodan_checked: !!idb,
    shodan_note: noncommercial ? null : LICENCE_OFF,
    ports: cdn || !idb ? null : ports.map((p) => ({ port: p, service: KNOWN_PORTS[p] || null, risky: !!RISKY_PORTS[p] })),
    known_cve_count: cdn || !idb ? null : cves.length,
    cves: cves.slice(0, 15),
    // Of those, the ones CISA lists as exploited in the wild (null: the KEV list could not be loaded).
    kev_cves: kevIds ? cves.filter((c) => kevIds.has(c)) : cves.length ? null : [],
    rpki: routeStatus,
    abuse_email: abuse || null,
    peeringdb: peering,
    ipv6: !isV4(ip),
    software: cdn || !idb ? null : (idb?.cpes || []).map((c) => c.replace(/^cpe:\/a:/, "")).slice(0, 10),
    shodan_tags: idb?.tags || [],
  };
  if (withReverse && !cdn) out.same_ip = noncommercial ? await reverseIp(ip) : { available: false, note: LICENCE_OFF };
  return out;
}
