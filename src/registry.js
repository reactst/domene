// Registry data: RDAP where the TLD has it, WHOIS (port 43) otherwise.
import { checkTargetUrl } from "./netguard.js";
import { fetchJson, fetchRaw, collectEntities, vcardField, registrableDomain } from "./lib.js";

const WHOIS_SERVERS = { hr: "whois.dns.hr", ba: "whois.nic.ba", rs: "whois.rnids.rs", me: "whois.nic.me", si: "whois.register.si" };

// Official RDAP servers of ccTLD registries that are not (yet) in IANA's bootstrap file. Their terms
// allow one-off technical lookups like this one, not bulk collection or advertising (README).
const EXTRA_RDAP = { rs: "https://rdap.rnids.rs/", de: "https://rdap.denic.de/", ch: "https://rdap.nic.ch/", li: "https://rdap.nic.li/" };

let bootstrap = null;
async function rdapBase(tld) {
  if (!bootstrap) bootstrap = await fetchJson("https://data.iana.org/rdap/dns.json");
  const svc = bootstrap?.services.find((s) => s[0].includes(tld));
  return svc ? svc[1][0].replace(/\/?$/, "/") : EXTRA_RDAP[tld] || null;
}

function parseRdap(j) {
  const ev = (a) => j.events?.find((e) => e.eventAction === a)?.eventDate || null;
  const ents = collectEntities(j.entities);
  const byRole = (r) => ents.find((e) => e.roles?.includes(r));
  const registrar = byRole("registrar");
  const registrant = byRole("registrant");
  const regOrg = vcardField(registrant, "org") || vcardField(registrant, "fn");
  const redacted = !regOrg || /redacted|privacy|withheld|data protected|not disclosed/i.test(regOrg);
  const adr = registrant?.vcardArray?.[1]?.find((f) => f[0] === "adr");
  const regCountry = adr ? (Array.isArray(adr[3]) ? adr[3][6] : null) || adr[1]?.cc || null : null;
  return {
    source: "RDAP",
    registrar: vcardField(registrar, "fn"),
    registrar_iana_id: registrar?.publicIds?.find((p) => /iana/i.test(p.type))?.identifier || null,
    registrant: { organization: redacted ? null : regOrg, country: regCountry || null, hidden: redacted },
    abuse_email: vcardField(byRole("abuse"), "email"),
    created: ev("registration"), updated: ev("last changed"), expires: ev("expiration"),
    status: j.status || [],
    nameservers: (j.nameservers || []).map((n) => n.ldhName?.toLowerCase()).filter(Boolean),
    dnssec_signed: j.secureDNS ? !!j.secureDNS.delegationSigned : null,
  };
}

function parseWhois(text) {
  const get = (re) => { const m = text.match(re); return m ? m[1].trim() : null; };
  const all = (re) => [...text.matchAll(re)].map((m) => m[1].trim().toLowerCase());
  const org = get(/^Registrant(?: Organi[sz]ation)?:\s*(.+)$/im);
  const hidden = !org || /redacted|privacy/i.test(org);
  return {
    source: "WHOIS",
    registrar: get(/^Registrar:\s*(.+)$/im),
    registrar_iana_id: get(/^Registrar IANA ID:\s*(.+)$/im),
    registrant: { organization: hidden ? null : org, country: get(/^Registrant Country:\s*(.+)$/im), hidden },
    abuse_email: get(/^Registrar Abuse Contact Email:\s*(.+)$/im),
    created: get(/^Creation Date:\s*(.+)$/im) || get(/^created:\s*(.+)$/im),
    updated: get(/^Updated Date:\s*(.+)$/im) || get(/^changed:\s*(.+)$/im),
    expires: get(/^(?:Registr(?:y|ar Registration) )?Expir\w* Date:\s*(.+)$/im) || get(/^expires?:\s*(.+)$/im),
    status: all(/^(?:Domain )?Status:\s*(\S+)/gim),
    nameservers: all(/^(?:Name Server|nserver):\s*(\S+)/gim),
    dnssec_signed: /^DNSSEC:\s*signed/im.test(text) ? true : /^DNSSEC:\s*unsigned/im.test(text) ? false : null,
  };
}

// What the registry's status codes mean for the owner. RDAP writes "client transfer prohibited", WHOIS
// "clientTransferProhibited". transfer_locked is null where nothing can be concluded: no codes at all, or a
// country registry (.de, .hr…), which protects transfers with an auth code instead of this lock.
export function domainStatus(domain, status) {
  const codes = (status || []).map((s) => String(s).toLowerCase().replace(/[^a-z]/g, ""));
  if (!codes.length) return null;
  const has = (...names) => names.some((n) => codes.includes(n));
  const locked = has("clienttransferprohibited", "servertransferprohibited", "transferprohibited");
  return {
    transfer_locked: locked || (domain.split(".").pop().length > 2 ? false : null),
    registry_lock: ["transfer", "update", "delete"].every((x) => has(`server${x}prohibited`)),
    on_hold: has("clienthold", "serverhold"),
    being_deleted: has("redemptionperiod", "pendingdelete"),
    pending_transfer: has("pendingtransfer"),
  };
}

async function whoisServerFor(tld, whois) {
  if (WHOIS_SERVERS[tld]) return WHOIS_SERVERS[tld];
  const iana = await whois("whois.iana.org", tld);
  return (iana.match(/^whois:\s*(\S+)/im) || [])[1] || null;
}

// The registrar's RDAP address comes from the registry's answer, so it is checked like a user's
// target: https only, standard port, no private or local addresses.
function safeRdapUrl(href) {
  try { const u = new URL(href); if (u.protocol !== "https:") return false; checkTargetUrl(u); return true; } catch { return false; }
}

// 404 is the registry saying "no such domain"; any other failure says nothing.
async function rdapDomain(url) {
  try {
    const res = await fetchRaw(url, { headers: { accept: "application/rdap+json, application/json" } });
    if (res.ok) return { data: await res.json() };
    await res.body?.cancel().catch(() => {});
    return { missing: res.status === 404 };
  } catch { return { missing: false }; }
}

// Registries know "google.com", not "mail.google.com", so the registrable part is asked for. The full name
// is tried as well when that finds nothing (an unusual second-level suffix).
export async function registryReport(domain, opts) {
  const root = registrableDomain(domain);
  const out = await oneDomain(root, opts);
  if (out.registered === false && root !== domain) {
    const full = await oneDomain(domain, opts).catch(() => null);
    if (full && !full.error && full.registered !== false) return { domain, ...full, lifecycle: domainStatus(domain, full.status) };
  }
  return { domain: root, ...out, ...(out.status ? { lifecycle: domainStatus(root, out.status) } : {}) };
}

async function oneDomain(domain, { whois }) {
  const tld = domain.split(".").pop();
  const base = await rdapBase(tld);
  let missing = false;
  if (base) {
    const { data: j, missing: m } = await rdapDomain(`${base}domain/${domain}`);
    missing = !!m;
    if (j) {
      const out = parseRdap(j);
      // Thin registries (.com, .net) keep registrant data at the registrar's RDAP server.
      const related = j.links?.find((l) => l.rel === "related" && /rdap/.test(l.type || l.href))?.href;
      if (related && related !== `${base}domain/${domain}` && safeRdapUrl(related)) {
        const r = await fetchJson(related);
        if (r) {
          const rr = parseRdap(r);
          if (rr.registrant.organization || rr.registrant.country) out.registrant = rr.registrant;
          out.abuse_email = out.abuse_email || rr.abuse_email;
        }
      }
      return out;
    }
    // Not in RDAP: the domain is probably free. Confirm over WHOIS if we can.
    if (!whois) return missing ? { registered: false, source: "RDAP" } : { error: "Registar trenutno ne odgovara." };
  }
  if (!whois) return { error: `Za .${tld} nema RDAP-a, a WHOIS nije dostupan.` };
  const server = await whoisServerFor(tld, whois).catch(() => null);
  if (!server && missing) return { registered: false, source: "RDAP" };
  if (!server) return { error: `Nije pronađen WHOIS poslužitelj za .${tld}.` };
  const text = await whois(server, domain).catch((e) => { if (missing) return "not found"; throw e; });
  if (/no match|not found|no entries found|no data found|status:\s*free/i.test(text)) return { registered: false, source: "WHOIS" };
  const out = parseWhois(text);
  // Neither "not found" nor a record (a rate limit, a policy notice): don't pass it off as data.
  if (!out.registrar && !out.created && !out.nameservers.length) return { error: "WHOIS nije vratio podatke o domeni." };
  return out;
}
