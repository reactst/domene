import { registrableDomain } from "./lib.js";

// Subdomains: names found in Certificate Transparency logs, checked in DNS to see which still exist
// and where they point. Names whose target is gone come first (see danglingCname), then the sensitive-looking
// ones (development, admin panels, remote access).
const KINDS = [
  ["dev", /^(?:dev|devel|develop|development|test|testing|tst|stage|staging|stg|preprod|uat|qa|sandbox|old|backup|bak|tmp|temp)\d*$/],
  ["admin", /^(?:admin|administrator|adm|cpanel|whm|plesk|webmin|phpmyadmin|pma|db|mysql|sql|pgadmin|git|gitlab|jenkins|ci|grafana|kibana|prometheus|monitor|monitoring|dashboard|panel|manage|cms|wp-admin|backend)\d*$/],
  ["remote", /^(?:vpn|remote|rdp|rdweb|citrix|owa|exchange|ftp|sftp|ssh|intranet|internal|fw|firewall|router|nas)\d*$/],
  ["mail", /^(?:mail|webmail|smtp|imap|pop|pop3|mx|autodiscover|autoconfig|email)\d*$/],
];
const kindOf = (name, domain) => {
  const first = name.slice(0, -(domain.length + 1)).split(".")[0];
  return KINDS.find(([, re]) => re.test(first))?.[0] || null;
};

// Cloud names a customer picks: once deleted, the same name can usually be registered by someone else.
// Only services whose deleted names disappear from DNS; others (GitHub Pages, Shopify, Heroku…) keep
// answering for every name, so DNS alone cannot tell.
const CLAIMABLE = [
  [/\.(?:azurewebsites\.net|cloudapp\.net|cloudapp\.azure\.com|trafficmanager\.net|azureedge\.net|azurefd\.net|azure-api\.net|azurecontainer\.io|(?:blob|file|z\d+\.web)\.core\.windows\.net)$/, "Microsoft Azure"],
  [/\.elasticbeanstalk\.com$/, "AWS Elastic Beanstalk"],
];
const MAX_TARGET_CHECKS = 10;

// The subdomain's CNAME leads to a name that does not exist (NXDOMAIN). risk: "claimable" (a name in a cloud
// service that others can pick), "domain" (the target's whole domain does not exist, so it may be free to
// register) or "broken" (it only does not work).
async function danglingCname(answers, domain, dns, budget) {
  const target = answers.filter((a) => a.type === 5).pop()?.data?.replace(/\.$/, "").toLowerCase();
  if (!target) return null;
  if (target === domain || target.endsWith("." + domain)) return { target, risk: "broken" };
  const service = CLAIMABLE.find(([re]) => re.test(target))?.[1];
  if (service) return { target, service, risk: "claimable" };
  if (budget.left-- <= 0) return { target, risk: "broken" };
  const j = await dns.full(registrableDomain(target), "NS").catch(() => null);
  return { target, risk: j?.Status === 3 ? "domain" : "broken" };
}

const MAX_DNS = 40; // DNS lookups per check, to stay polite to the resolver

export async function subdomainReport(domain, cert, dns) {
  if (!cert || cert.error || !Array.isArray(cert.subdomains)) return { error: cert?.error || "nema podataka iz CT logova" };
  const names = cert.subdomains;
  const list = names.map((name) => ({ name, kind: kindOf(name, domain), cert_until: cert.subdomain_certs?.[name] || null }));
  // Sensitive names first, then the shorter (usually more important) ones.
  const order = [...list].sort((a, b) => (!!b.kind - !!a.kind) || (a.name.length - b.name.length) || a.name.localeCompare(b.name));
  const toCheck = order.slice(0, MAX_DNS);

  let next = 0;
  const budget = { left: MAX_TARGET_CHECKS };
  const worker = async () => {
    while (next < toCheck.length) {
      const s = toCheck[next++];
      const j = await dns.full(s.name, "A").catch(() => null);
      if (!j) { s.live = null; continue; }
      const ans = j.Answer || [];
      s.cname = ans.find((a) => a.type === 5)?.data?.replace(/\.$/, "") || null;
      s.ips = ans.filter((a) => a.type === 1).map((a) => a.data).slice(0, 2);
      // NXDOMAIN with a CNAME in the answer: the alias exists, what it points to does not.
      s.live = s.ips.length > 0 || (!!s.cname && j.Status !== 3);
      if (!s.ips.length && j.Status === 3) s.dangling = await danglingCname(ans, domain, dns, budget);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  order.sort((a, b) => !!b.dangling - !!a.dangling);

  return {
    total: cert.subdomain_count ?? names.length,
    checked: toCheck.length,
    live_count: toCheck.filter((s) => s.live).length,
    dangling_count: toCheck.filter((s) => s.dangling).length,
    list: order,
  };
}
