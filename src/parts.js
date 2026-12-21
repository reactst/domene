// Checks whose sources allow cross-origin requests (CORS), so they can run in the visitor's
// browser as well as on the server: DNS (DoH), Certificate Transparency, IP owner and Shodan.
// Each part is its own promise so the page can show it as soon as it arrives.
import { makeDns, safe } from "./lib.js";
import { dnsReport } from "./dnsinfo.js";
import { ipReport } from "./hosting.js";
import { certReport } from "./certs.js";
import { subdomainReport } from "./subdomains.js";

// Tried in order; some networks block DoH hostnames but not the resolvers' IP addresses.
export const BROWSER_DOH = ["https://cloudflare-dns.com/dns-query", "https://1.1.1.1/dns-query", "https://8.8.8.8/resolve"];
// The default page mode asks only Cloudflare's resolver, run by the same company that already hosts the tool.
export const CLOUDFLARE_DOH = ["https://cloudflare-dns.com/dns-query", "https://1.1.1.1/dns-query"];

// The server addresses that get a hosting check: up to two IPv4 and one IPv6, to bound the outside requests.
export const pickIps = (v4 = [], v6 = []) => [...[...new Set(v4)].slice(0, 2), ...[...new Set(v6)].slice(0, 1)];

export function corsParts(domain, { dohUrl = BROWSER_DOH, reverseIp = true, noncommercial = false } = {}) {
  const dns = makeDns(dohUrl);
  const dnsP = safe(dnsReport(domain, dns));
  const cert = safe(certReport(domain));
  const hosting = dnsP.then((d) => Promise.all(pickIps(d?.a, d?.aaaa)
    .map((ip, i) => safe(ipReport(ip, { dns, withReverse: reverseIp && i === 0, noncommercial })))));
  const subs = cert.then((c) => safe(subdomainReport(domain, c, dns)));
  return { dns: dnsP, cert, hosting, subs };
}

// Default page mode: the browser does only the DNS lookups (the domain's records and which CT-log
// subdomains still exist); certificates, IP owners, Shodan and HackerTarget come from the server
// (/api/net), so those services never see the visitor's IP address. certP: the cert part from the server.
export function dnsParts(domain, certP, { dohUrl = CLOUDFLARE_DOH } = {}) {
  const dns = makeDns(dohUrl);
  const dnsP = safe(dnsReport(domain, dns));
  const subs = certP.then((c) => safe(subdomainReport(domain, c, dns)));
  return { dns: dnsP, subs };
}
