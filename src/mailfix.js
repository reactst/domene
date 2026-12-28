// Suggested SPF and DMARC records: reads the current ones, applies what the user confirmed and says why each
// thing changed. Pure: no network, no storage, no HTML. dnsinfo.js (mailRecords) reads the DNS and page.js
// draws the form. Everything that comes from DNS or the user is checked here, and escaped by the page.
// Rules: SPF is RFC 7208; DMARC is RFC 9989, reports to another domain RFC 9990.
import { registrableDomain, uniq } from "./lib.js";
import { isPublicIp, v6parts } from "./netguard.js";

// How each service is allowed in SPF, from its own documentation (source):
//   include  goes into the domain's own record;
//   own      the service bounces to its own domain or subdomain, so the domain's own record needs nothing;
//   ask      the value differs by account or data centre, so the user copies it from the service.
// find: its include in an existing record. dkim: DKIM selectors that only this service uses.
export const SERVICES = [
  { id: "ses", name: "Amazon SES", how: "own", find: /(^|\.)amazonses\.com$/, source: "https://docs.aws.amazon.com/ses/latest/dg/mail-from.html" },
  { id: "brevo", name: "Brevo", how: "own", find: /(^|\.)(brevo|sendinblue)\.com$/, source: "https://help.brevo.com/hc/en-us/articles/12163873383186" },
  { id: "fastmail", name: "Fastmail", how: "include", include: "spf.messagingengine.com", find: /(^|\.)messagingengine\.com$/, dkim: /^fm1$/, source: "https://www.fastmail.help/hc/en-us/articles/1500000280261" },
  { id: "godaddy", name: "GoDaddy", how: "include", include: "secureserver.net", find: /(^|\.)secureserver\.net$/, source: "https://www.godaddy.com/help/add-an-spf-record-19218" },
  { id: "google", name: "Google Workspace", how: "include", include: "_spf.google.com", find: /^_spf\.google\.com$/, dkim: /^google$/, source: "https://knowledge.workspace.google.com/admin/security/set-up-spf" },
  { id: "hostinger", name: "Hostinger", how: "include", include: "_spf.mail.hostinger.com", find: /(^|\.)hostinger\.com$/, source: "https://www.hostinger.com/support/1583673-what-is-the-spf-record-for-hostinger-email/" },
  { id: "hubspot", name: "HubSpot", how: "ask", find: /(^|\.)hubspot(email)?\.(com|net)$/, dkim: /^hs[12]$/, source: "https://knowledge.hubspot.com/marketing-email/manage-email-authentication-in-hubspot" },
  { id: "icloud", name: "iCloud", how: "include", include: "icloud.com", find: /^icloud\.com$/, source: "https://support.apple.com/en-us/102374" },
  { id: "mailchimp", name: "Mailchimp", how: "own", find: /(^|\.)(mcsv\.net|mandrillapp\.com)$/, dkim: /^mandrill$/, source: "https://mailchimp.com/help/set-up-email-domain-authentication/" },
  { id: "mailgun", name: "Mailgun", how: "include", include: "mailgun.org", find: /(^|\.)mailgun\.org$/, source: "https://help.mailgun.com/hc/en-us/articles/32884700912923-Domain-Verification-Setup-Guide" },
  { id: "microsoft", name: "Microsoft 365", how: "include", include: "spf.protection.outlook.com", find: /^spf\.protection\.outlook\.com$/, source: "https://learn.microsoft.com/en-us/defender-office-365/email-authentication-spf-configure" },
  { id: "mxroute", name: "MXroute", how: "include", include: "mxroute.com", find: /(^|\.)(mxroute|mxlogin)\.com$/, source: "https://docs.mxroute.com/docs/spf-records.html" },
  { id: "ovh", name: "OVH", how: "include", include: "mx.ovh.com", find: /^mx\.ovh\.(com|net)$/, source: "https://docs.ovh.com/it/microsoft-collaborative-solutions/ordina_e_gestisci_un_gruppo_di_licenze_office_365_ovh/" },
  { id: "proton", name: "Proton Mail", how: "include", include: "_spf.protonmail.ch", find: /(^|\.)protonmail\.ch$/, dkim: /^protonmail$/, source: "https://proton.me/support/anti-spoofing-custom-domain" },
  { id: "purelymail", name: "Purelymail", how: "include", include: "_spf.purelymail.com", find: /(^|\.)purelymail\.com$/, dkim: /^purelymail\d$/, source: "https://purelymail.com/docs/domainDocs" },
  { id: "resend", name: "Resend", how: "own", find: /(^|\.)resend\.com$/, dkim: /^resend$/, source: "https://resend.com/changelog/custom-return-path" },
  { id: "sendgrid", name: "SendGrid", how: "own", find: /(^|\.)sendgrid\.net$/, dkim: /^sendgrid$/, source: "https://www.twilio.com/docs/sendgrid/ui/account-and-settings/how-to-set-up-domain-authentication" },
  { id: "zoho", name: "Zoho Mail", how: "ask", find: /(^|\.)zoho(mail)?\.[a-z.]+$/, dkim: /^(zoho|zmail)$/, source: "https://www.zoho.com/mail/help/adminconsole/spf-configuration.html" },
];
const service = (id) => SERVICES.find((s) => s.id === id);

const note = (code, hr, en) => ({ code, hr, en });
// The name some DNS panels ask for instead of the full one: "@" or "_dmarc", "_dmarc.shop" for a subdomain.
const shortName = (host, domain) => {
  const root = registrableDomain(domain);
  return host === root ? "@" : host.slice(0, -root.length - 1);
};

// ---------- checking input ----------
const LABEL = /^[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$/i;
export function isDomain(s) {
  const p = String(s).replace(/\.$/, "").split(".");
  return p.length > 1 && p.join(".").length <= 253 && p.every((l) => LABEL.test(l)) && /[a-z]/i.test(p[p.length - 1]);
}
const isV4 = (s) => /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?!$)|$)){4}$/.test(s);
const isV6 = (s) => {
  if (!/^[0-9a-f:]+(?:\d+(?:\.\d+){3})?$/i.test(s) || !s.includes(":") || /:::|::.*::/.test(s) || (/^:(?!:)|[^:]:$/.test(s))) return false;
  if (s.split(":").some((g) => !g.includes(".") && g.length > 4)) return false;
  const tail = s.includes(".") ? s.slice(s.lastIndexOf(":") + 1) : null;
  if (tail && !isV4(tail)) return false;
  const groups = s.split(":").filter(Boolean).length + (tail ? 1 : 0);
  return (s.includes("::") ? groups < 8 : groups === 8) && v6parts(s) !== null;
};
const isCidr = (s, max) => s === undefined || (/^(?:0|[1-9]\d{0,2})$/.test(s) && Number(s) <= max);
// A domain in SPF may contain macros (%{i} and similar); the rest must still look like a domain.
const isSpec = (s) => isDomain(s.replace(/%\{[slodiphcrtv]\d*r?[.\-+,\/_=]*\}/gi, "x").replace(/%[%_-]/g, "x")) || /%\{d\d*r?\}$/i.test(s) && /^[\w.%{}-]+$/.test(s);

// The user's own server: "ip4:…" or "ip6:…", or an error.
export function parseIp(input) {
  const [ip, bits, extra] = String(input).trim().replace(/^\+?ip[46]:/i, "").split("/");
  const v4 = isV4(ip), max = v4 ? 32 : 128;
  if (extra !== undefined || !(v4 || isV6(ip)) || !isCidr(bits, max)) return { error: note("ip-bad", "Ovo nije ispravna IP adresa. Primjer: 185.62.73.10", "This is not a valid IP address. Example: 185.62.73.10") };
  if (!isPublicIp(ip)) return { error: note("ip-private", "Ta je adresa privatna ili rezervirana. Upišite javnu adresu s koje server šalje mail.", "That address is private or reserved. Enter the public address the server sends mail from.") };
  if (bits !== undefined && Number(bits) < (v4 ? 16 : 32)) return { error: note("ip-wide", "Taj je raspon preširok: dopustio bi slanje tisućama tuđih servera.", "That range is too wide: it would let thousands of other people's servers send.") };
  return { terms: [(v4 ? "ip4:" : "ip6:") + ip.toLowerCase() + (bits !== undefined && Number(bits) < max ? "/" + bits : "")] };
}

// What a mail service told the user to add: its domain, "include:…", or its whole example record.
export function parseInclude(input, domain) {
  const s = String(input).trim().replace(/^"|"$/g, "");
  if (/^v=spf1(\s|$)/i.test(s)) {
    const terms = parseSpf(s).filter((x) => !x.bad && ["include", "ip4", "ip6"].includes(x.kind) && x.arg !== domain).map((x) => x.text);
    if (terms.length) return { terms };
  }
  const name = s.replace(/^\+?include:/i, "").replace(/\.$/, "").toLowerCase();
  if (!isDomain(name)) return { error: note("include-bad", "Ovo nije ispravna vrijednost. Upišite je kako piše u uputama servisa, npr. include:spf.primjer.hr", "This is not a valid value. Enter it as the service's instructions show it, e.g. include:spf.example.com") };
  if (name === domain) return { error: note("include-self", "Domena ne može uključiti samu sebe. Upišite domenu servisa koji šalje mail.", "A domain cannot include itself. Enter the domain of the service that sends the mail.") };
  return { terms: ["include:" + name] };
}

// One field for both: an IP address, or the value from a service's instructions.
export const parseSource = (input, domain) =>
  (/^\+?ip[46]:|^[\d.]+(\/\d*)?$|^[0-9a-f:]*:[0-9a-f:.]*(\/\d*)?$/i.test(String(input).trim()) ? parseIp(input) : parseInclude(input, domain));

// Deliberately stricter than the e-mail standard: characters that have a meaning in DMARC (, ; !) and rare ones are refused.
export function parseAddress(input) {
  const m = String(input).trim().replace(/^mailto:/i, "").match(/^([a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9_+-])?)@([a-z0-9.-]+)$/i);
  if (!m || m[1].includes("..") || !isDomain(m[2]) || m[2].includes("_") || m[2].endsWith(".")) return null;
  return m[1] + "@" + m[2].toLowerCase();
}

// ---------- SPF ----------
export const isSpf = (txt) => /^v=spf1(?=\s|$)/i.test(txt);

// The terms of one record: { text, key, kind, sign, arg, bad, late }. bad: receivers cannot read it, or it lets
// everyone send. late: it stands after "all", where receivers ignore it.
export function parseSpf(record) {
  let ended = false;
  return record.trim().split(/\s+/).slice(1).map((text) => {
    const m = text.match(/^([+~?-]?)(all|include|a|mx|ptr|ip4|ip6|exists)(?:(?=\/)|:|$)(.*)$/i);
    const mod = !m && text.match(/^([a-z][a-z0-9_.-]*)=(.*)$/i);
    const kind = (m ? m[2] : mod ? mod[1] : "").toLowerCase(), arg = (m ? m[3] : mod ? mod[2] : "").toLowerCase(), sign = (m && m[1]) || "+";
    let ok = /^[\x21-\x7e]+$/.test(text) && !/["\\<>;]/.test(text), open = false;
    if (m) {
      if (kind === "all") ok = ok && !text.includes(":") && !arg;
      else if (kind === "include" || kind === "exists") ok = ok && isSpec(arg);
      else if (kind === "ptr") ok = ok && (text.includes(":") ? isSpec(arg) : !arg);
      else {
        const isIp = kind.startsWith("ip"), [, spec, c1, c2] = arg.match(isIp ? /^([^\/]*)(?:\/(.*))?$/ : /^([^\/]*)(?:\/(?!\/)([^\/]*))?(?:\/\/(.*))?$/) || [];
        if (spec === undefined) ok = false;
        else if (isIp) ok = ok && (kind === "ip4" ? isV4(spec) && isCidr(c1, 32) : isV6(spec) && isCidr(c1, 128));
        else ok = ok && (text.includes(":") ? isSpec(spec) : !spec) && isCidr(c1, 32) && isCidr(c2, 128);
        open = ok && (sign === "+" || sign === "?") && (Number(c1 ?? 1) === 0 || Number(c2 ?? 1) === 0);
      }
    } else if (mod) {
      // "include=…" looks like a modifier, which receivers skip; it is a mistyped mechanism.
      if (/^(all|include|a|mx|ptr|ip4|ip6|exists)$/.test(kind)) ok = false;
      else if (kind === "redirect" || kind === "exp") ok = ok && isSpec(arg);
    } else ok = false;
    const term = { text, key: text.toLowerCase().replace(/^\+/, "").replace(/\.$/, ""), kind, sign, arg: arg.replace(/\.$/, ""), bad: !ok ? "syntax" : open ? "open" : null, late: ended && !!m, modifier: !!mod };
    if (ok && kind === "all") ended = true;
    return term;
  });
}

const serviceOf = (term) => (term.kind === "include" || term.kind === "redirect" ? SERVICES.find((s) => s.find.test(term.arg)) : null);

// The entries the user can keep or remove, over all current records and without repeats.
export function spfTerms(records) {
  const seen = new Set();
  return records.flatMap(parseSpf).filter((x) => x.kind !== "all" && !x.bad && !seen.has(x.key) && seen.add(x.key))
    .map((x) => ({ key: x.key, text: x.text, kind: x.kind, late: x.late, service: serviceOf(x)?.name || null, how: serviceOf(x)?.how || null }));
}

// Services the check found that the SPF record does not name yet. Only a starting point: the user confirms them.
export function detectServices({ provider = "", senders = [], selectors = [], records = [] }) {
  const have = new Set(spfTerms(records).map((x) => x.service));
  const names = [...String(provider || "").split(" · "), ...senders];
  return SERVICES.filter((s) => !have.has(s.name) && (names.some((n) => n === s.name || n + " Mail" === s.name) || (s.dkim && selectors.some((x) => s.dkim.test(x))))).map((s) => s.id);
}

// input: { domain, records, cname, removed: [term keys], services: [ids], terms: [checked extra terms], noMail }
// Returns { host, short, type, current, value, changed, notes, error }. value is null when there is nothing safe to copy.
export function buildSpf({ domain, records = [], cname = null, removed = [], services = [], terms = [], noMail = false }) {
  const out = { host: domain, short: shortName(domain, domain), type: "TXT", current: records, value: null, changed: false, notes: [], error: null };
  const say = (...a) => out.notes.push(note(...a));
  if (cname) {
    out.error = note("spf-cname", `Ime ${domain} je CNAME na ${cname}, pa uz njega ne može stajati TXT zapis. SPF se mijenja na odredištu.`,
      `The name ${domain} is a CNAME to ${cname}, so a TXT record cannot stand beside it. SPF is changed at the target.`);
    return out;
  }
  if (noMail) {
    out.value = "v=spf1 -all";
    out.changed = records.length !== 1 || records[0].trim().toLowerCase() !== out.value;
    say("spf-nomail", "Zapis kaže da nijedan server ne smije slati mail u ime domene.", "The record says that no server may send mail for the domain.");
    if (records.length > 1) say("merge", `Domena sada ima ${records.length} SPF zapisa, a smije imati samo jedan: obrišite ih sve i objavite ovaj.`, `The domain now has ${records.length} SPF records and may have only one: delete them all and publish this one.`);
    return out;
  }

  const many = records.length > 1, gone = new Set(removed), parsed = records.map(parseSpf), all = parsed.flat();
  let dirty = !records.length || many;
  if (!records.length) say("spf-new", "Domena nema SPF zapis, pa se ne zna koji serveri smiju slati u njezino ime.", "The domain has no SPF record, so nobody can tell which servers may send for it.");
  if (many) say("merge", `Domena ima ${records.length} SPF zapisa, a smije imati samo jedan: uz više njih provjera ne uspijeva. Ovdje su spojeni u jedan, a stare treba obrisati.`,
    `The domain has ${records.length} SPF records and may have only one: with several, the check fails. They are merged into one here, and the old ones must be deleted.`);

  const kept = [], seen = new Set(), single = new Set();
  let repeats = false;
  for (const x of all) {
    if (x.kind === "all" && !x.bad) continue;
    if (x.bad) {
      dirty = true;
      if (x.bad === "open") say("open", `„${x.text}” dopušta slanje svim serverima na svijetu, pa je izostavljeno.`, `"${x.text}" lets every server in the world send, so it is left out.`);
      else say("malformed", `„${x.text}” nije ispravno napisano i ruši cijelu provjeru, pa je izostavljeno. Ako Vam taj servis treba, dodajte ga ponovno.`, `"${x.text}" is not written correctly and breaks the whole check, so it is left out. If you need that service, add it again.`);
      continue;
    }
    if (gone.has(x.key)) { dirty = true; if (!seen.has(x.key)) say("removed", `„${x.text}” je uklonjeno jer ste ga isključili.`, `"${x.text}" is removed because you switched it off.`); seen.add(x.key); continue; }
    const once = x.kind === "redirect" || x.kind === "exp";
    if (seen.has(x.key) || (once && single.has(x.kind) && !(many && x.kind === "redirect"))) { dirty = repeats = true; continue; }
    seen.add(x.key);
    if (once) single.add(x.kind);
    // After a merge other records' entries and "all" come first, so a redirect would never be reached.
    if (many && x.kind === "redirect") {
      const inc = "include:" + x.arg;
      say("redirect-merge", `„${x.text}” je pretvoreno u „${inc}”, jer redirect u spojenom zapisu ne bi vrijedio.`, `"${x.text}" becomes "${inc}", because a redirect would have no effect in the merged record.`);
      if (!seen.has(inc)) { seen.add(inc); kept.push({ ...x, text: inc, key: inc, kind: "include", modifier: false }); }
      continue;
    }
    kept.push(x);
  }
  if (repeats) say("repeat", "Ponovljeni unosi zadržani su samo jednom.", "Repeated entries are kept only once.");
  const late = kept.filter((x) => x.late);
  if (late.length) { dirty = true; say("late", `Sve iza „all” primatelji zanemaruju, pa je „all” sada na kraju i vrijedi i ${late.map((x) => x.text).join(", ")}.`, `Receivers ignore everything after "all", so "all" is now last and ${late.map((x) => x.text).join(", ")} counts too.`); }
  if (kept.some((x) => x.kind === "ptr")) say("ptr", "Mehanizam ptr je zastario i spor; bolje ga je zamijeniti IP adresom servera.", "The ptr mechanism is outdated and slow; the server's IP address is a better choice.");

  const add = (text, ...why) => {
    const x = parseSpf("v=spf1 " + text)[0];
    if (!x || x.bad || x.kind === "all" || x.modifier || seen.has(x.key)) return;
    seen.add(x.key); kept.push(x); dirty = true;
    say("added", ...why);
  };
  const chosen = uniq(services).map(service).filter(Boolean);
  for (const s of chosen) {
    if (s.how === "include") add("include:" + s.include, `„include:${s.include}” dopušta slanje servisu ${s.name}.`, `"include:${s.include}" lets ${s.name} send.`);
    if (s.id === "mailgun") say("mailgun", `Mailgun ovdje treba samo ako je u njemu postavljena upravo domena ${domain}. Ako je postavljena poddomena, npr. mg.${domain}, zapis ide na nju.`, `Mailgun belongs here only if the domain set up in it is ${domain} itself. If it is a subdomain such as mg.${domain}, the record goes there.`);
    if (s.how === "own") say("own", `${s.name} za povratne poruke koristi svoju domenu ili poddomenu, pa u SPF ove domene ne treba ništa dodati. Važno je da u njegovim postavkama potvrdite domenu (DKIM).`, `${s.name} uses its own domain or subdomain for returned mail, so this domain's SPF needs nothing for it. What matters is verifying the domain (DKIM) in its settings.`);
    if (s.how === "ask" && !kept.some((x) => serviceOf(x)?.id === s.id)) say("ask", `${s.name} svakom računu daje svoju vrijednost: prepišite je iz njegovih postavki u polje za dodavanje servisa.`, `${s.name} gives each account its own value: copy it from its settings into the field for adding a service.`);
  }
  for (const text of uniq(terms)) {
    if (text === "mx") add("mx", "„mx” dopušta slanje mail serverima same domene.", "\"mx\" lets the domain's own mail servers send.");
    else add(text, `„${text}” ste dodali sami.`, `"${text}" was added by you.`);
  }

  const mechs = kept.filter((x) => !x.modifier), redirect = kept.find((x) => x.kind === "redirect"), others = kept.filter((x) => x.modifier && x !== redirect);
  // The first "all" of each record is the one receivers use.
  const alls = parsed.map((p) => p.find((x) => x.kind === "all" && !x.bad)?.sign || null);
  const strict = records.length > 0 && alls.every((x) => x === "-");
  let end = strict ? "-all" : "~all";
  if (redirect && !alls.some(Boolean)) end = "";
  else if (!strict && records.length) {
    if (alls.includes("+")) { dirty = true; say("plus-all", "„+all” dopušta slanje svima i poništava SPF, pa je zamijenjeno s „~all”.", "\"+all\" lets everyone send and cancels SPF, so it is replaced with \"~all\"."); }
    else if (alls.includes("?")) { dirty = true; say("neutral-all", "„?all” ne govori ništa o ostalim serverima, pa je zamijenjeno s „~all”.", "\"?all\" says nothing about other servers, so it is replaced with \"~all\"."); }
    else if (alls.includes("-")) say("mixed-all", "Zapisi su završavali različito, pa je uzet blaži „~all” dok ne potvrdite da ništa ne nedostaje.", "The records ended differently, so the softer \"~all\" is used until you are sure nothing is missing.");
    else if (alls.includes(null)) { dirty = true; say("no-all", "Zapis nije govorio što s ostalim serverima, pa je na kraj dodano „~all”.", "The record did not say what to do with other servers, so \"~all\" is added at the end."); }
  } else if (!records.length) say("soft-all", "„~all” znači da je mail s ostalih servera sumnjiv, ali se ne odbija odmah.", "\"~all\" means that mail from other servers is suspicious but not rejected outright.");
  if (redirect && end) say("redirect-idle", `„${redirect.text}” nema učinka uz „all”. Možete ga isključiti na popisu.`, `"${redirect.text}" has no effect next to "all". You can switch it off in the list.`);

  if (!mechs.length && !redirect) {
    const quiet = !dirty && alls[0] && "-~".includes(alls[0]);
    if (!quiet && !chosen.some((s) => s.how === "own")) {
      out.error = note("spf-empty", "Odaberite barem jedan servis ili server koji šalje mail. Ako domena ne šalje mail, označite to na početku.", "Choose at least one service or server that sends mail. If the domain sends none, say so at the start.");
      return out;
    }
    if (quiet) say("nobody", "Ovaj zapis kaže da nitko ne šalje mail u ime domene. Ako to nije točno, dodajte servis.", "This record says that nobody sends mail for the domain. If that is not right, add a service.");
  }
  out.value = dirty ? ["v=spf1", ...mechs.map((x) => x.text), end, redirect?.text, ...others.map((x) => x.text)].filter(Boolean).join(" ") : records[0];
  out.changed = dirty;
  if (out.value.length > 255) say("long", "Zapis je dulji od 255 znakova, pa se u DNS-u upisuje u više dijelova pod navodnicima. Većina sučelja to radi sama.", "The record is longer than 255 characters, so DNS stores it as several quoted parts. Most panels do this for you.");
  return out;
}

// ---------- DMARC ----------
export const isDmarc = (txt) => /^v\s*=\s*dmarc1\s*(;|$)/i.test(txt);
const RANK = { none: 0, quarantine: 1, reject: 2 };
const strictest = (list) => list.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), "none");

function parseDmarc(record) {
  const tags = new Map(), bad = [];
  record.split(";").map((x) => x.trim()).filter(Boolean).forEach((part, i) => {
    const m = part.match(/^([a-z]+)\s*=\s*([\x20-\x7e]+)$/i), k = m?.[1].toLowerCase();
    if (i === 0) return;
    if (!m || (/["\\<>]/.test(m[2]) && !/^ru[af]$/.test(k)) || tags.has(k) || k === "v" || (/^(p|sp|np)$/.test(k) && !Object.hasOwn(RANK, m[2].toLowerCase()))) bad.push(part);
    else tags.set(k, /^(p|sp|np|t|adkim|aspf)$/.test(k) ? m[2].toLowerCase() : m[2]);
  });
  return { tags, bad, version: /^v\s*=\s*DMARC1\b/.test(record.trim()) };
}

// The addresses in rua or ruf. A bare address (a common mistake) gets its "mailto:".
function reportUris(value = "") {
  const uris = [], bad = [];
  let fixed = false;
  for (const part of value.split(",").map((x) => x.trim()).filter(Boolean)) {
    const [, scheme = "", rest, size = ""] = part.match(/^(mailto:)?([^!]*)(!\d+[kmgt]?)?$/i) || [];
    const addr = rest && parseAddress(rest);
    if (addr) { uris.push("mailto:" + (scheme ? rest : addr) + size); if (!scheme) fixed = true; }
    else if (/^https?:\/\/[\w.~:\/?#@&=+%-]+$/i.test(part)) uris.push(part);
    else bad.push(part);
  }
  return { uris: uniq(uris), bad, fixed };
}
const uriDomain = (uri) => (uri.match(/^mailto:[^@]+@([^!]+)/i) || [])[1]?.toLowerCase() || null;

// input: { domain, records, cname, inherited: { host, record } | null, address, reviewed, noMail }
// Returns the same shape as buildSpf, plus:
//   state      "managed" (CNAME), "inherited" (the main domain's policy) or "own";
//   policy     the policy that applies now; next: the step on offer ("quarantine", "reject", "full") or null;
//   needsRua   nobody receives reports yet; authorise: records other domains must publish to receive them.
export function buildDmarc({ domain, records = [], cname = null, inherited = null, address = "", reviewed = false, noMail = false }) {
  const host = "_dmarc." + domain;
  const out = { host, short: shortName(host, domain), type: "TXT", current: records, value: null, changed: false, notes: [], error: null, state: "own", policy: null, next: null, needsRua: false, authorise: [] };
  const say = (...a) => out.notes.push(note(...a));
  if (cname) {
    out.state = "managed";
    say("dmarc-cname", `${host} je CNAME na ${cname}: DMARC politikom upravlja taj pružatelj, pa je mijenjajte kod njega. TXT zapis ne može stajati uz CNAME.`,
      `${host} is a CNAME to ${cname}: that provider manages the DMARC policy, so change it there. A TXT record cannot stand beside a CNAME.`);
    if (!records.length) say("dmarc-cname-empty", "Na tom odredištu sada nema DMARC zapisa, pa provjerite postavke kod pružatelja.", "There is no DMARC record at that target now, so check the settings with the provider.");
    return out;
  }
  const parsed = records.map(parseDmarc);
  if (!records.length && inherited) {
    const { tags } = parseDmarc(inherited.record);
    out.policy = tags.get("sp") || tags.get("p") || "none";
    if (!noMail || (out.policy === "reject" && tags.get("t") !== "y")) {
      out.state = "inherited";
      out.current = [inherited.record];
      say("inherited", `Ova poddomena nema svoj zapis i slijedi politiku glavne domene (${inherited.host}): ${out.policy}. Promijenite je tamo; zaseban zapis ovdje bi je nadjačao.`,
        `This subdomain has no record of its own and follows the main domain's policy (${inherited.host}): ${out.policy}. Change it there; a separate record here would override it.`);
      return out;
    }
  }

  // Several records cancel each other. The merged one is never weaker than any of them.
  const tags = new Map();
  let dirty = records.length !== 1;
  for (const p of parsed) for (const [k, v] of p.tags) if (!tags.has(k)) tags.set(k, v);
  if (records.length > 1) {
    const level = (p, ...ks) => ks.map((k) => p.tags.get(k)).find(Boolean) || "none";
    tags.set("p", strictest(parsed.map((p) => level(p, "p"))));
    if (tags.has("sp")) tags.set("sp", strictest(parsed.map((p) => level(p, "sp", "p"))));
    if (tags.has("np")) tags.set("np", strictest(parsed.map((p) => level(p, "np", "sp", "p"))));
    for (const k of ["t", "pct"]) if (!parsed.every((p) => p.tags.has(k))) tags.delete(k);
    if (tags.has("t") && parsed.some((p) => p.tags.get("t") !== "y")) tags.set("t", "n");
    if (tags.has("pct")) tags.set("pct", String(Math.max(...parsed.map((p) => Number(p.tags.get("pct")) || 0))));
    for (const k of ["rua", "ruf"]) if (tags.has(k)) tags.set(k, parsed.map((p) => p.tags.get(k)).filter(Boolean).join(","));
    say("dmarc-merge", `Domena ima ${records.length} DMARC zapisa, pa primatelji ne poštuju nijedan. Ovdje su spojeni u jedan s najstrožom politikom, a stare treba obrisati.`,
      `The domain has ${records.length} DMARC records, so receivers follow none of them. They are merged into one with the strictest policy here, and the old ones must be deleted.`);
  }
  for (const part of parsed.flatMap((p) => p.bad)) { dirty = true; say("dmarc-malformed", `„${part}” nije ispravno ili se ponavlja, pa je izostavljeno.`, `"${part}" is not valid or is repeated, so it is left out.`); }
  if (parsed.some((p) => !p.version)) { dirty = true; say("dmarc-version", "Zapis mora početi točno s „v=DMARC1” (velikim slovima), inače ga primatelji preskaču.", "The record must start with exactly \"v=DMARC1\" (in capitals), or receivers skip it."); }
  for (const k of ["rua", "ruf"]) {
    if (!tags.has(k)) continue;
    const r = reportUris(tags.get(k));
    if (r.fixed) { dirty = true; say("mailto", "Adresi za izvještaje nedostajalo je „mailto:”, pa izvještaji nisu stizali.", "The reporting address was missing \"mailto:\", so reports did not arrive."); }
    for (const x of r.bad) { dirty = true; say("uri-bad", `„${x}” nije ispravna adresa za izvještaje, pa je izostavljena.`, `"${x}" is not a valid reporting address, so it is left out.`); }
    if (!r.uris.length) { dirty = true; tags.delete(k); } else if (r.fixed || r.bad.length || records.length > 1) tags.set(k, r.uris.join(","));
  }

  const had = tags.has("rua");
  out.needsRua = !had && !noMail;
  const p = tags.get("p") || "none";
  if (records.length) out.policy = p;
  if (records.length && !tags.has("p")) { dirty = true; tags.set("p", "none"); say("no-policy", "Zapis nije imao ispravnu politiku (p), a primatelji to čitaju kao p=none, pa sada piše izričito.", "The record had no valid policy (p), which receivers read as p=none, so it now says so."); }

  if (noMail) {
    if (p !== "reject" || !records.length) { dirty = true; tags.set("p", "reject"); }
    say("dmarc-nomail", "p=reject traži od primatelja da odbiju svaki mail koji se predstavlja kao ova domena.", "p=reject asks receivers to reject all mail that claims to come from this domain.");
    for (const k of ["sp", "np"]) if (tags.has(k) && tags.get(k) !== "reject") { dirty = true; tags.set(k, "reject"); say("dmarc-nomail-sub", `${k} je pooštren na reject, jer ni poddomene ne šalju mail.`, `${k} is raised to reject, because the subdomains send no mail either.`); }
    if (tags.get("t") === "y") { dirty = true; tags.delete("t"); say("testing-off", "Probni način (t=y) je uklonjen, jer ublažava politiku.", "Test mode (t=y) is removed, because it softens the policy."); }
    if (tags.has("pct") && tags.get("pct") !== "100") { dirty = true; tags.delete("pct"); say("pct-off", "pct je uklonjen da politika vrijedi za sve poruke.", "pct is removed so that the policy covers every message."); }
  } else {
    const typed = String(address).trim(), addr = typed && parseAddress(typed);
    if (typed && !addr) { out.error = note("address-bad", "Ovo nije ispravna e-mail adresa. Primjer: dmarc@primjer.hr", "This is not a valid email address. Example: dmarc@example.com"); return out; }
    if (!records.length) {
      tags.set("p", "none");
      say("dmarc-new", "Domena nema DMARC zapis. p=none za početak samo prikuplja izvještaje i ne utječe na dostavu.", "The domain has no DMARC record. To start with, p=none only collects reports and does not affect delivery.");
      if (domain !== registrableDomain(domain)) say("dmarc-root", `Zapis na glavnoj domeni (_dmarc.${registrableDomain(domain)}) pokrio bi i ovu i sve ostale poddomene.`, `A record on the main domain (_dmarc.${registrableDomain(domain)}) would cover this and all other subdomains.`);
      if (!addr) { out.error = note("address-needed", "Upišite adresu za izvještaje. Bez nje p=none ničemu ne služi.", "Enter a reporting address. Without one, p=none serves no purpose."); return out; }
    }
    if (addr && !had) { dirty = true; tags.set("rua", "mailto:" + addr); say("rua", "rua je adresa na koju primatelji šalju izvještaje o tome tko šalje mail u ime domene. Javno je vidljiva u DNS-u.", "rua is the address where receivers send reports on who sends mail for the domain. It is publicly visible in DNS."); }
    // One step at a time, and only on the strength of reports that already arrive.
    const softened = p !== "none" && (tags.get("t") === "y" || (tags.has("pct") && Number(tags.get("pct")) < 100));
    if (records.length === 1 && had) out.next = softened ? "full" : p === "none" ? "quarantine" : p === "quarantine" ? "reject" : null;
    if (records.length && p !== "reject" && !had) say("reports-first", "Prije strože politike treba barem mjesec dana čitati izvještaje, pa prvo dodajte adresu za njih.", "Read the reports for at least a month before a stricter policy, so add an address for them first.");
    if (out.next && reviewed) {
      dirty = true;
      if (out.next === "full") { tags.delete("t"); tags.delete("pct"); say("full", `Politika p=${p} sada vrijedi za sve poruke, bez probnog načina.`, `The policy p=${p} now covers every message, without test mode.`); }
      else {
        tags.set("p", out.next);
        if (out.next === "quarantine") say("step", "p=quarantine šalje lažne mailove u neželjenu poštu.", "p=quarantine sends forged mail to the spam folder.");
        else say("step", "p=reject traži da se lažni mailovi odbiju. Mailovi koje Vaši korisnici šalju na mailing liste mogu pritom biti odbijeni.", "p=reject asks for forged mail to be rejected. Mail your users send to mailing lists may be rejected too.");
      }
    } else if (tags.has("pct") && !softened) say("pct", "Oznaka pct je ukinuta u novom standardu (RFC 9989) i primatelji je mogu zanemariti.", "The pct tag was dropped from the new standard (RFC 9989), and receivers may ignore it.");
    if (tags.has("sp") && RANK[tags.get("sp")] < RANK[tags.get("p")]) say("sp-weak", `Za poddomene vrijedi blaža politika (sp=${tags.get("sp")}), pa se u njihovo ime i dalje može slati lažni mail.`, `Subdomains have a weaker policy (sp=${tags.get("sp")}), so forged mail can still be sent in their name.`);
    if (records.length === 1 && p === "reject" && had && !dirty) say("dmarc-done", "Politika je već najstroža moguća, pa nema što mijenjati.", "The policy is already the strictest one, so there is nothing to change.");
  }

  // RFC 9990: a domain outside the organisation must agree to receive the reports.
  const org = registrableDomain(domain);
  out.authorise = uniq(["rua", "ruf"].flatMap((k) => reportUris(tags.get(k)).uris.map(uriDomain))).filter((d) => registrableDomain(d) !== org)
    .map((d) => ({ domain: d, host: `${domain}._report._dmarc.${d}`, type: "TXT", value: "v=DMARC1" }));
  if (out.authorise.length) {
    const list = out.authorise.map((x) => x.domain).join(", ");
    say("external", `Izvještaji idu na drugu domenu (${list}), pa ih ona mora odobriti u svom DNS-u. Servisi za DMARC izvještaje to obično već imaju, a na besplatne adrese poput Gmaila izvještaji ne stižu.`,
      `Reports go to another domain (${list}), so it must allow them in its own DNS. DMARC report services usually have this in place, while free addresses such as Gmail do not get the reports.`);
  }
  tags.delete("v");
  const { p: policy, ...rest } = Object.fromEntries(tags);
  out.value = dirty ? ["v=DMARC1", "p=" + policy, ...Object.entries(rest).map(([k, v]) => k + "=" + v)].join("; ") : records[0];
  out.changed = dirty;
  return out;
}
