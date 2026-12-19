// Subdomains: names found in Certificate Transparency logs, checked in DNS to see which still exist
// and where they point. Sensitive-looking names (development, admin panels, remote access) come first.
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

const MAX_DNS = 40; // DNS lookups per check, to stay polite to the resolver

export async function subdomainReport(domain, cert, dns) {
  if (!cert || cert.error || !Array.isArray(cert.subdomains)) return { error: cert?.error || "nema podataka iz CT logova" };
  const names = cert.subdomains;
  const list = names.map((name) => ({ name, kind: kindOf(name, domain), cert_until: cert.subdomain_certs?.[name] || null }));
  // Sensitive names first, then the shorter (usually more important) ones.
  const order = [...list].sort((a, b) => (!!b.kind - !!a.kind) || (a.name.length - b.name.length) || a.name.localeCompare(b.name));
  const toCheck = order.slice(0, MAX_DNS);

  let next = 0;
  const worker = async () => {
    while (next < toCheck.length) {
      const s = toCheck[next++];
      const j = await dns.full(s.name, "A").catch(() => null);
      if (!j) { s.live = null; continue; }
      const ans = j.Answer || [];
      s.cname = ans.find((a) => a.type === 5)?.data?.replace(/\.$/, "") || null;
      s.ips = ans.filter((a) => a.type === 1).map((a) => a.data).slice(0, 2);
      s.live = s.ips.length > 0 || !!s.cname;
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));

  return {
    total: cert.subdomain_count ?? names.length,
    checked: toCheck.length,
    live_count: toCheck.filter((s) => s.live).length,
    list: order,
  };
}
