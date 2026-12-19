// DNS: records, providers, e-mail security (SPF, DMARC, DKIM, MTA-STS, TLS-RPT, BIMI), DNSSEC and CAA.
import { unquote, fetchTarget, readTextCapped, uniq, IN_BROWSER } from "./lib.js";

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

export async function dnsReport(domain, dns) {
  const [a, aaaa, mx, ns, txt, dmarc, wwwCname, ds, caa, mtaSts, tlsRpt, bimi, soaFull] = await Promise.all([
    dns.q(domain, "A"), dns.q(domain, "AAAA"), dns.q(domain, "MX"), dns.q(domain, "NS"), dns.q(domain, "TXT"),
    dns.q(`_dmarc.${domain}`, "TXT"), dns.q(`www.${domain}`, "CNAME"), dns.q(domain, "DS"), dns.q(domain, "CAA"),
    dns.q(`_mta-sts.${domain}`, "TXT"), dns.q(`_smtp._tls.${domain}`, "TXT"), dns.q(`default._bimi.${domain}`, "TXT"),
    dns.full(domain, "A"),
  ]);
  const dkimHits = (await Promise.all(DKIM_SELECTORS.map(async (s) => {
    const r = (await dns.q(`${s}._domainkey.${domain}`, "TXT")).map(unquote).join("");
    return /p=/.test(r) || /v=DKIM1/i.test(r) ? s : null;
  }))).filter(Boolean);

  const mxHosts = mx.map((m) => m.split(" ").pop().replace(/\.$/, "").toLowerCase()).filter(Boolean);
  const nsHosts = ns.map((n) => n.replace(/\.$/, "").toLowerCase());
  const txts = txt.map(unquote);
  const spf = txts.find((t) => t.startsWith("v=spf1")) || null;
  const spfAll = spf ? (spf.match(/([~+?-])all\b/) || [])[1] || null : null;
  const dmarcRec = dmarc.map(unquote).find((t) => t.toLowerCase().startsWith("v=dmarc1")) || null;
  const dmarcPolicy = dmarcRec ? (dmarcRec.match(/;\s*p=(\w+)/i) || [])[1]?.toLowerCase() || null : null;

  let mtaStsMode = null;
  if (mtaSts.some((t) => /v=STSv1/i.test(unquote(t)))) {
    // The policy file lives on the domain's own server, which a browser may not read (CORS).
    const pol = IN_BROWSER ? null : await fetchTarget(`https://mta-sts.${domain}/.well-known/mta-sts.txt`, {}, 5000)
      .then((r) => (r.ok ? readTextCapped(r, 20000, 5000) : null)).catch(() => null);
    mtaStsMode = pol ? (pol.match(/mode:\s*(\w+)/i) || [])[1] || "nepoznato" : IN_BROWSER ? "uključen" : "zapis postoji, politika nedostupna";
  }
  const bimiRec = bimi.map(unquote).find((t) => /v=BIMI1/i.test(t)) || null;

  const verifications = uniq(txts.map((t) => (t.match(/^([a-z0-9-]+?)-(?:site-|domain-)?verification=/i) || t.match(/^(MS)=ms\d+/) || [])[1]?.toLowerCase()));
  const caaIssuers = uniq(caa.map((c) => (c.match(/issue(?:wild)?\s+"?([^";\s]+)/i) || [])[1]));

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
  let emailProvider = mxHosts.length ? providerFor(PROVIDERS.mail, mxHosts) : "nema MX zapisa";
  if (!emailProvider) {
    // Not a known provider: say where the mail actually goes instead of "unknown".
    const mx0 = mxHosts[0];
    const own = mx0 === domain || mx0.endsWith("." + domain);
    const mxIps = own ? await dns.q(mx0, "A") : [];
    if (own && mxIps.some((ip) => a.includes(ip))) emailProvider = "Vlastiti server (isti kao web)";
    else if (own) emailProvider = `Vlastiti server (${mx0})`;
    else emailProvider = mx0.split(".").slice(-2).join(".");
    if (spfSenders[0]) emailProvider += ` · ${spfSenders[0]}`;
  }

  return {
    a, aaaa, ns: nsHosts, mx: mxHosts, spf_senders: spfSenders, www_cname: wwwCname.map((c) => c.replace(/\.$/, "")),
    ipv6: aaaa.length > 0,
    dns_provider: providerFor(PROVIDERS.dns, nsHosts),
    email_provider: emailProvider,
    email_security: {
      ocjena,
      spf, spf_all: spfAll,
      dmarc: dmarcRec, dmarc_policy: dmarcPolicy,
      dkim_selectors_found: dkimHits,
      mta_sts: mtaStsMode,
      tls_rpt: tlsRpt.some((t) => /v=TLSRPTv1/i.test(unquote(t))),
      bimi: bimiRec,
    },
    dnssec: { signed: ds.length > 0, validated: !!soaFull?.AD },
    caa: { present: caa.length > 0, allowed_issuers: caaIssuers },
    verified_services: verifications,
  };
}
