// Hosting: who owns the IP (ASN, RIR RDAP), open ports and known CVEs (Shodan InternetDB),
// and other sites on the same IP (HackerTarget reverse IP).
import { fetchJson, fetchText, fetchRaw, collectEntities, vcardField, unquote } from "./lib.js";

const CDN_ASNS = { 13335: "Cloudflare", 54113: "Fastly", 20940: "Akamai", 16625: "Akamai", 209242: "Cloudflare" };

export const RISKY_PORTS = {
  21: "FTP", 23: "Telnet", 135: "Windows RPC", 139: "NetBIOS", 445: "SMB (Windows dijeljenje)", 1433: "MS SQL",
  1521: "Oracle DB", 2375: "Docker API", 3306: "MySQL", 3389: "RDP (udaljena radna površina)", 5432: "PostgreSQL",
  5900: "VNC", 6379: "Redis", 9200: "Elasticsearch", 11211: "Memcached", 27017: "MongoDB", 5985: "WinRM",
};
const KNOWN_PORTS = { 22: "SSH", 25: "SMTP", 53: "DNS", 80: "HTTP", 110: "POP3", 143: "IMAP", 443: "HTTPS", 465: "SMTPS",
  587: "SMTP (slanje)", 993: "IMAPS", 995: "POP3S", 2082: "cPanel", 2083: "cPanel", 2086: "WHM", 2087: "WHM",
  8080: "HTTP alt", 8443: "HTTPS alt", 8880: "Plesk", 10000: "Webmin", ...RISKY_PORTS };

let ipBootstrap = null;
const ipToInt = (ip) => ip.split(".").reduce((a, o) => a * 256 + Number(o), 0);
async function ipRdap(ip) {
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return null;
  if (!ipBootstrap) ipBootstrap = await fetchJson("https://data.iana.org/rdap/ipv4.json");
  const n = ipToInt(ip);
  const svc = ipBootstrap?.services.find((s) => s[0].some((cidr) => {
    const [base, bits] = cidr.split("/"); const start = ipToInt(base);
    return n >= start && n < start + 2 ** (32 - Number(bits));
  }));
  return svc ? fetchJson(`${svc[1][0].replace(/\/?$/, "/")}ip/${ip}`) : null;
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
  const rev = ip.split(".").reverse().join(".");
  const [originTxt, rdap, idb] = await Promise.all([
    dns.q(`${rev}.origin.asn.cymru.com`, "TXT"),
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
    known_cve_count: cdn || !idb ? null : (idb?.vulns || []).length,
    software: cdn || !idb ? null : (idb?.cpes || []).map((c) => c.replace(/^cpe:\/a:/, "")).slice(0, 10),
    shodan_tags: idb?.tags || [],
  };
  if (withReverse && !cdn) out.same_ip = noncommercial ? await reverseIp(ip) : { available: false, note: LICENCE_OFF };
  return out;
}
