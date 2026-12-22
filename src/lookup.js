// "Tko stoji iza domene": queries public sources and returns one structured report.
// Runs in Node 18+ and in Cloudflare Workers; runtime-specific pieces (WHOIS, live TLS, system DNS)
// are passed in by the caller.
//
// The work is split in two:
//   serverPart: sources a browser cannot reach (WHOIS port 43, the target site itself, live TLS,
//               Wayback, blocklists, anything that needs an API key);
//   corsParts (parts.js): sources that allow CORS, which the web page runs in the visitor's browser.
// lookup() runs both on the server and is what the JSON API and the CLI return.
import { makeDns, safe } from "./lib.js";
import { registryReport } from "./registry.js";
import { liveCert, historyReport, certReport } from "./certs.js";
import { ipReport } from "./hosting.js";
import { reputationReport } from "./reputation.js";
import { webReport } from "./web.js";
import { entityReport, extrasReport } from "./extras.js";
import { corsParts, pickIps } from "./parts.js";
import { normalizeDomain, assemble } from "./report.js";

export { normalizeDomain };
const DEFAULT_DOH = "https://cloudflare-dns.com/dns-query";

export async function serverPart(input, opts = {}) {
  const { whois, tls, resolve4, env = {}, dohUrl = DEFAULT_DOH } = opts;
  const domain = normalizeDomain(input);
  const dns = makeDns(dohUrl);
  const webP = safe(webReport(domain));
  const [registry, web, history, live, a, aaaa, extras, entity] = await Promise.all([
    safe(registryReport(domain, { whois })), webP, safe(historyReport(domain)),
    tls ? tls(domain).catch(() => null) : null, dns.q(domain, "A"), dns.q(domain, "AAAA"),
    safe(extrasReport(domain)),
    // VIES and GLEIF need the OIB and name the website states.
    webP.then((w) => safe(entityReport(w?.identity))),
  ]);
  // A name that works in DNS is registered, whatever the registry lookup made of it.
  if (registry?.registered === false) {
    if (!a.length && !aaaa.length) return { domain, registry };
    delete registry.registered;
    registry.error = "Registar ne vraća podatke za ovu domenu.";
  }
  // Blocklists also check the site's IPs, so the server resolves them itself.
  const reputation = await safe(reputationReport(domain, [...new Set(a)].slice(0, 3).concat([...new Set(aaaa)].slice(0, 2)), { env, resolve4, noncommercial: opts.noncommercial === true }));
  return { domain, registry, web, history, cert_live: liveCert(live), reputation, entity, extras };
}

export async function corsPart(input, opts = {}) {
  const domain = normalizeDomain(input);
  const c = corsParts(domain, { dohUrl: opts.dohUrl || DEFAULT_DOH, reverseIp: opts.reverseIp ?? true, noncommercial: opts.noncommercial === true });
  const [dns, cert, hosting, subs] = await Promise.all([c.dns, c.cert, c.hosting, c.subs]);
  return { domain, dns, cert, hosting, subs };
}

// The network part of the CORS checks without the DNS-heavy work (about 30 outside requests, well under a
// Worker's subrequest limit): certificates from CT logs, and for the site's IPs the owner (RIR RDAP, Team
// Cymru), Shodan InternetDB and HackerTarget. The page pairs it with dnsParts in the browser.
export async function netPart(input, opts = {}) {
  const domain = normalizeDomain(input);
  const dns = makeDns(opts.dohUrl || DEFAULT_DOH);
  const certP = safe(certReport(domain));
  const [v4, v6] = await Promise.all([dns.q(domain, "A"), dns.q(domain, "AAAA")]);
  const ips = pickIps(v4, v6);
  const hosting = await Promise.all(ips.map((ip, i) => safe(ipReport(ip, { dns, withReverse: (opts.reverseIp ?? true) && i === 0, noncommercial: opts.noncommercial === true }))));
  return { domain, cert: await certP, hosting };
}

export async function lookup(input, opts = {}) {
  const started = Date.now();
  const domain = normalizeDomain(input);
  const [server, cors] = await Promise.all([serverPart(domain, opts), corsPart(domain, opts)]);
  return assemble(domain, { ...cors, ...server }, started, opts.lang);
}
