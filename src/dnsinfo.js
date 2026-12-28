// DNS: records, providers, e-mail security (SPF with its DNS-lookup count, DMARC, DKIM, MTA-STS, TLS-RPT,
// BIMI, DANE and reverse DNS for the main mail server), HTTPS record (HTTP/3, ECH), DNSSEC and CAA.
import { unquote, fetchTarget, readTextCapped, uniq, registrableDomain, IN_BROWSER } from "./lib.js";
import { isSpf, isDmarc, parseSpf } from "./mailfix.js";

const PROVIDERS = {
  dns: [
    [/cloudflare\.com$/, "Cloudflare"], [/awsdns/, "Amazon Route 53"], [/googledomains\.com$|google\.com$/, "Google"],
    [/azure-dns/, "Microsoft Azure"], [/domaincontrol\.com$/, "GoDaddy"], [/hostinger/, "Hostinger"],
    [/plus\.hr$|plus\.hosting/, "Plus Hosting"], [/avalon/, "Avalon"], [/hetzner/, "Hetzner"], [/carnet\.hr$/, "CARNET"],
    [/wixdns\.net$/, "Wix"], [/squarespacedns/, "Squarespace"], [/digitalocean\.com$/, "DigitalOcean"], [/ovh\.net$/, "OVH"],
    [/nsone\.net$/, "NS1"], [/dnsmadeeasy/, "DNS Made Easy"], [/registrar-servers\.com$/, "Namecheap"], [/t-com\.hr$|iskon\.hr$/, "Hrvatski Telekom"],
  ],
  mail: [
    [/google\.com$|googlemail\.com$/, "Google Workspace"], [/outlook\.com$/, "Microsoft 365"], [/zoho\./, "Zoho Mail"],
    [/protonmail\.ch$/, "Proton Mail"], [/mimecast/, "Mimecast"], [/pphosted\.com$/, "Proofpoint"], [/icloud\.com$/, "iCloud"],
    [/hostinger/, "Hostinger"], [/yandex/, "Yandex"], [/mailgun/, "Mailgun"], [/secureserver\.net$/, "GoDaddy"],
    [/purelymail\.com$/, "Purelymail"], [/mxrouting\.net$/, "MXroute"], [/fastmail/, "Fastmail"], [/t-com\.hr$|ht\.hr$/, "Hrvatski Telekom"],
    [/barracudanetworks/, "Barracuda"], [/messagelabs|symanteccloud/, "Broadcom Email Security"],
    [/plus\.hr$|plus\.hosting/, "Plus Hosting"], [/avalon\.hr$/, "Avalon"], [/your-server\.de$|hetzner/, "Hetzner"],
    [/mx\.cloudflare\.net$/, "Cloudflare (prosljeđivanje)"], [/ovh\.net$/, "OVH"], [/ionos\.|1and1/, "IONOS"], [/carnet\.hr$/, "CARNET"], [/mail\.ru$/, "Mail.ru"],
  ],
};

const DKIM_SELECTORS = ["google", "selector1", "selector2", "default", "dkim", "mail", "k1", "k2", "s1", "s2", "mxvault", "zoho", "protonmail", "fm1", "smtp", "everlytickey1", "mandrill",
  "purelymail1", "purelymail2", "purelymail3", "resend", "mailjet", "sendgrid", "dkim1", "key1", "mta", "sig1", "hs1", "hs2", "cm", "titan1", "zmail"];

const providerFor = (list, hosts) => {
  for (const h of hosts) for (const [re, name] of list) if (re.test(h)) return name;
  return null;
};

// RFC 7208 §4.6.4: evaluating SPF may cause at most 10 DNS lookups (include, a, mx, ptr, exists, redirect),
// counted across all nested includes; more is a permanent error and receivers may reject the mail.
// Bounded: at most 25 nested records are fetched, and a loop is not followed twice.
export async function spfLookups(record, dns, seen = new Set(), budget = { left: 25 }) {
  let n = 0;
  for (const term of record.split(/\s+/).slice(1)) {
    const m = term.match(/^[+~?-]?(include|a|mx|ptr|exists|redirect)(?=$|[:=\/])(?:[:=]([^\/\s]+))?/i); // "a" must not match "all"
    if (!m) continue;
    n++;
    const kind = m[1].toLowerCase();
    if ((kind === "include" || kind === "redirect") && m[2] && !m[2].includes("%") && !seen.has(m[2]) && budget.left-- > 0) {
      seen.add(m[2]);
      const sub = (await dns.q(m[2], "TXT")).map(unquote).find((t) => t.startsWith("v=spf1"));
      if (sub) n += await spfLookups(sub, dns, seen, budget);
    }
  }
  return n;
}

// The current SPF and DMARC records for the generator (mailfix.js). Unlike the report it returns all of them, since
// several cancel each other, and says when a name is a CNAME. A failed lookup throws: it must not look like "no record".
export async function mailRecords(domain, dns) {
  const root = registrableDomain(domain);
  const read = async (name) => {
    const j = await dns.full(name, "TXT").catch(() => null) || await dns.full(name, "TXT").catch(() => null);
    if (!j || (j.Status !== undefined && j.Status !== 0 && j.Status !== 3)) throw new Error("DNS upit nije uspio");
    const rows = j.Answer || [];
    return { txt: rows.filter((x) => x.type === 16).map((x) => unquote(x.data)), cname: rows.find((x) => x.type === 5)?.data.replace(/\.$/, "").toLowerCase() || null };
  };
  const [own, dm, up] = await Promise.all([read(domain), read(`_dmarc.${domain}`), root === domain ? null : read(`_dmarc.${root}`)]);
  // "*.domain CNAME …" answers for _dmarc too, but does not stand in the way of a record added there.
  if (dm.cname && !dm.txt.some(isDmarc) && (await read(`_domene-check.${domain}`)).cname === dm.cname) dm.cname = null;
  const parent = up?.txt.find(isDmarc);
  return { domain, spf: own.txt.filter(isSpf), spfCname: own.cname, dmarc: dm.txt.filter(isDmarc), dmarcCname: dm.cname, inherited: parent ? { host: `_dmarc.${root}`, record: parent } : null };
}

// The generator counts again after every change, so answers are kept for as long as the form is open.
export function cachedDns(dns) {
  const memo = new Map();
  const full = (name, type) => {
    const key = name.toLowerCase() + " " + type;
    if (!memo.has(key)) memo.set(key, dns.full(name, type).then((j) => { if (!j) memo.delete(key); return j; }, (e) => { memo.delete(key); throw e; }));
    return memo.get(key);
  };
  return { full, q: async (name, type) => ((await full(name, type).catch(() => null))?.Answer || []).filter((x) => x.type === 16 || type !== "TXT").map((x) => x.data) };
}

// Checks a suggested SPF record in DNS: how many lookups it needs, and which of its includes have no SPF record
// (one such include makes the whole check fail). A failed lookup is not counted as a missing record.
export async function spfCheck(record, dns) {
  const names = parseSpf(record).filter((x) => (x.kind === "include" || x.kind === "redirect") && !x.bad && !x.arg.includes("%")).map((x) => x.arg);
  const [lookups, ...found] = await Promise.all([spfLookups(record, dns), ...names.map((n) => dns.full(n, "TXT").catch(() => null))]);
  const missing = names.filter((_, i) => (found[i]?.Status === 0 || found[i]?.Status === 3) && !(found[i].Answer || []).some((x) => x.type === 16 && isSpf(unquote(x.data))));
  return { lookups, missing };
}

// Reverse DNS of the main mail server: its IP should have a name (PTR) that leads back to the same IP.
// ptr is null when the lookup failed, "" when there is no record.
async function mailPtr(mx, ips, dns) {
  const ip = ips[0];
  if (!ip) return null;
  const j = await dns.full(ip.split(".").reverse().join(".") + ".in-addr.arpa", "PTR").catch(() => null);
  if (!j || (j.Status !== undefined && j.Status !== 0 && j.Status !== 3)) return { mx, ip, ptr: null, confirmed: null };
  const names = (j.Answer || []).filter((x) => x.type === 12).map((x) => x.data.replace(/\.$/, "").toLowerCase()).slice(0, 3);
  if (!names.length) return { mx, ip, ptr: "", confirmed: false };
  const back = await Promise.all(names.map((n) => dns.full(n, "A").catch(() => null)));
  const hit = back.findIndex((b) => (b?.Answer || []).some((x) => x.type === 1 && x.data === ip));
  return { mx, ip, ptr: names[Math.max(hit, 0)], confirmed: hit >= 0 ? true : back.some((b) => !b) ? null : false };
}

// Who receives the DMARC reports (rua=mailto:…). Only the domains are returned, not the addresses.
function dmarcReports(rec) {
  if (!rec) return null;
  const list = (rec.match(/;\s*rua\s*=\s*([^;]+)/i) || [])[1] || "";
  const to = uniq([...list.matchAll(/mailto:[^@,\s]+@([a-z0-9.-]+)/gi)].map((m) => m[1].toLowerCase()));
  return { enabled: to.length > 0, to };
}

// HTTPS record (RFC 9460): "1 . alpn=h3,h2 ech=…". AliasMode (priority 0) carries no parameters.
function httpsRecord(rows) {
  const rec = rows.find((r) => !/^0\s/.test(r));
  if (!rec) return { present: rows.length > 0, http3: false, ech: false };
  const alpn = (rec.match(/alpn="?([^"\s]+)/) || [])[1] || "";
  return { present: true, http3: alpn.split(",").includes("h3"), ech: /\bech=/.test(rec) };
}

export async function dnsReport(domain, dns) {
  // Name servers, DNSSEC and CAA of a subdomain normally come from the registered domain above it.
  const root = registrableDomain(domain);
  const [a, aaaa, mx, ns, txt, dmarc, wwwCname, ds, caa, mtaSts, tlsRpt, bimi, soaFull] = await Promise.all([
    dns.q(domain, "A"), dns.q(domain, "AAAA"), dns.must(domain, "MX"), dns.q(root, "NS"), dns.must(domain, "TXT"),
    dns.must(`_dmarc.${domain}`, "TXT"), dns.q(`www.${domain}`, "CNAME"), dns.must(root, "DS"), dns.must(domain, "CAA"),
    dns.q(`_mta-sts.${domain}`, "TXT"), dns.q(`_smtp._tls.${domain}`, "TXT"), dns.q(`default._bimi.${domain}`, "TXT"),
    dns.full(domain, "A"),
  ]);
  const httpsRows = await dns.q(domain, "HTTPS");
  const dkimHits = (await Promise.all(DKIM_SELECTORS.map(async (s) => {
    const r = (await dns.q(`${s}._domainkey.${domain}`, "TXT")).map(unquote).join("");
    return /p=/.test(r) || /v=DKIM1/i.test(r) ? s : null;
  }))).filter(Boolean);

  const mxHosts = mx.map((m) => m.split(" ").pop().replace(/\.$/, "").toLowerCase()).filter(Boolean);
  // Null MX (RFC 7505): the only record is "0 .", which says that the domain accepts no mail.
  const nullMx = mx.length === 1 && /^0+\s+\.$/.test(mx[0].trim());
  const nsHosts = ns.map((n) => n.replace(/\.$/, "").toLowerCase());
  const txts = txt.map(unquote);
  const spf = txts.find((t) => t.startsWith("v=spf1")) || null;
  const spfAll = spf ? (spf.match(/([~+?-])all\b/) || [])[1] || null : null;
  const findDmarc = (rows) => rows.map(unquote).find((t) => t.toLowerCase().startsWith("v=dmarc1")) || null;
  let dmarcRec = findDmarc(dmarc), inherited = false;
  // RFC 7489: without its own record a subdomain follows the organisational domain (sp=, else p=).
  if (!dmarcRec && root !== domain) { dmarcRec = findDmarc(await dns.must(`_dmarc.${root}`, "TXT")); inherited = !!dmarcRec; }
  const tag = (k) => (dmarcRec?.match(new RegExp(`;\\s*${k}=(\\w+)`, "i")) || [])[1]?.toLowerCase() || null;
  const dmarcPolicy = (inherited && tag("sp")) || tag("p");
  // CAA is looked up from the name upwards (RFC 8659).
  const caaRows = caa.length || root === domain ? caa : await dns.must(root, "CAA");

  let mtaStsMode = null;
  if (mtaSts.some((t) => /v=STSv1/i.test(unquote(t)))) {
    // The policy file lives on the domain's own server, which a browser may not read (CORS).
    const pol = IN_BROWSER ? null : await fetchTarget(`https://mta-sts.${domain}/.well-known/mta-sts.txt`, {}, 5000)
      .then((r) => (r.ok ? readTextCapped(r, 20000, 5000) : null)).catch(() => null);
    mtaStsMode = pol ? (pol.match(/mode:\s*(\w+)/i) || [])[1] || "nepoznato" : IN_BROWSER ? "uključen" : "zapis postoji, politika nedostupna";
  }
  const bimiRec = bimi.map(unquote).find((t) => /v=BIMI1/i.test(t)) || null;
  const bimiTag = (k) => (bimiRec?.match(new RegExp(`(?:^|;)\\s*${k}=([^;\\s]*)`, "i")) || [])[1] || null;
  const spfCount = spf ? await spfLookups(spf, dns) : null;
  // DANE: a TLSA record for SMTP on the main mail server, trusted only when the answer is DNSSEC-validated.
  const tlsaFull = mxHosts[0] ? await dns.full(`_25._tcp.${mxHosts[0]}`, "TLSA").catch(() => null) : null;
  const tlsa = (tlsaFull?.Answer || []).filter((x) => x.type === 52);

  const verifications = uniq(txts.map((t) => (t.match(/^([a-z0-9-]+?)-(?:site-|domain-)?verification=/i) || t.match(/^(MS)=ms\d+/) || [])[1]?.toLowerCase()));
  const caaIssuers = uniq(caaRows.map((c) => (c.match(/issue(?:wild)?\s+"?([^";\s]+)/i) || [])[1]));

  let ocjena = "dobro";
  if (!spf) ocjena = "nema SPF";
  else if (!dmarcRec) ocjena = "nema DMARC";
  else if (dmarcPolicy === "none") ocjena = "DMARC samo prati (p=none)";
  else if (spfAll === "+") ocjena = "SPF dopušta svima (+all)";

  // Services allowed to send mail for the domain, read from SPF includes.
  const SPF_SENDERS = [[/_spf\.google\.com/, "Google Workspace"], [/spf\.protection\.outlook\.com/, "Microsoft 365"],
    [/zoho/, "Zoho"], [/mailgun/, "Mailgun"], [/sendgrid/, "SendGrid"], [/mailchimp|mcsv\.net|mandrillapp/, "Mailchimp"],
    [/amazonses/, "Amazon SES"], [/hubspot/, "HubSpot"], [/purelymail/, "Purelymail"], [/brevo|sendinblue/, "Brevo"], [/resend/, "Resend"]];
  const spfSenders = uniq((spf?.match(/include:(\S+)/g) || []).map((i) => SPF_SENDERS.find(([re]) => re.test(i))?.[1]));
  const mxIps = mxHosts[0] ? await dns.q(mxHosts[0], "A") : [];
  const mailServer = mxHosts[0] ? await mailPtr(mxHosts[0], mxIps, dns) : null;
  let emailProvider = mxHosts.length ? providerFor(PROVIDERS.mail, mxHosts) : nullMx ? "ne prima mail" : "nema MX zapisa";
  if (!emailProvider) {
    // Not a known provider: say where the mail actually goes instead of "unknown".
    const mx0 = mxHosts[0];
    const own = mx0 === domain || mx0.endsWith("." + domain);
    if (own && mxIps.some((ip) => a.includes(ip))) emailProvider = "Vlastiti server (isti kao web)";
    else if (own) emailProvider = `Vlastiti server (${mx0})`;
    else emailProvider = mx0.split(".").slice(-2).join(".");
    if (spfSenders[0]) emailProvider += ` · ${spfSenders[0]}`;
  }

  return {
    a, aaaa, ns: nsHosts, mx: mxHosts, spf_senders: spfSenders, www_cname: wwwCname.map((c) => c.replace(/\.$/, "")),
    ipv6: aaaa.length > 0, null_mx: nullMx, mail_server: mailServer,
    dns_provider: providerFor(PROVIDERS.dns, nsHosts),
    email_provider: emailProvider,
    email_security: {
      ocjena,
      spf, spf_all: spfAll,
      dmarc: dmarcRec, dmarc_policy: dmarcPolicy, dmarc_reports: dmarcReports(dmarcRec),
      dkim_selectors_found: dkimHits,
      mta_sts: mtaStsMode,
      tls_rpt: tlsRpt.some((t) => /v=TLSRPTv1/i.test(unquote(t))),
      bimi: bimiRec,
      bimi_logo: bimiTag("l"), bimi_vmc: bimiTag("a"),
      spf_lookups: spfCount, spf_permerror: spfCount != null && spfCount > 10,
      dane: mxHosts[0] ? { mx: mxHosts[0], tlsa: tlsa.length > 0, validated: tlsa.length > 0 && !!tlsaFull?.AD } : null,
    },
    https_record: httpsRecord(httpsRows),
    dnssec: { signed: ds.length > 0, validated: !!soaFull?.AD },
    caa: { present: caaRows.length > 0, allowed_issuers: caaIssuers },
    verified_services: verifications,
  };
}
