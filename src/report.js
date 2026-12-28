// Turns the collected data into findings, a grade and a summary. Shared by the server and the
// browser (the page assembles partial results as they arrive), so it must stay runtime-neutral.
import { daysUntil } from "./lib.js";
import { RISKY_PORTS } from "./hosting.js";

export const NAPOMENA = "Podaci su iz javnih izvora (RDAP/WHOIS, DNS, CT logovi, RIR, Shodan InternetDB, Wayback Machine, javne crne liste) i sa same web stranice. Osobni podaci vlasnika su po GDPR-u u pravilu skriveni. Ocjena je automatski izračun u trenutku provjere (checked_at), nije certifikat ni stručno mišljenje i može sadržavati pogreške. Uvjeti korištenja: https://domene.gintech.hr/uvjeti";

export function normalizeDomain(input) {
  let s = String(input || "").trim().toLowerCase();
  if (!s) throw new Error("Upišite domenu.");
  if (!/^[a-z]+:\/\//.test(s)) s = "http://" + s;
  let host;
  try { host = new URL(s).hostname; } catch { throw new Error("Neispravna domena."); }
  host = host.replace(/^www\./, "").replace(/\.$/, "");
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) || /^\d+(\.\d+){3}$/.test(host)) throw new Error("Neispravna domena.");
  if (host.length > 253 || host.split(".").some((l) => l.length > 63)) throw new Error("Neispravna domena.");
  return host; // URL() already converted IDN to punycode
}

// Report language: "hr" (Croatia, Bosnia and Herzegovina, Montenegro, Serbia) or "en" (everyone else).
// Severity keys (kritično / upozorenje / info / ok) stay the same in both; only the texts change.
const RISKY_EN = { 445: "SMB (Windows sharing)", 3389: "RDP (remote desktop)" };
const AREA_EN = { Reputacija: "Reputation", Domena: "Domain", Softver: "Software", "E-mail": "Email", Poddomene: "Subdomains", Tvrtka: "Company" };

function ageText(created, en) {
  const d = created ? new Date(created) : null;
  if (!d || isNaN(d)) return null;
  const days = Math.floor((Date.now() - d) / 864e5);
  if (days < 31) return en ? `${days} days` : `${days} dana`;
  if (days < 365) return en ? `${Math.floor(days / 30)} mo.` : `${Math.floor(days / 30)} mj.`;
  return en ? `${(days / 365).toFixed(1)} yrs` : `${(days / 365).toFixed(1).replace(".", ",")} god.`;
}

// ---------- findings ----------
export function findings(r, lang = "hr") {
  const en = lang === "en";
  const out = [];
  const add = (razina, podrucje, hr, eng) => out.push({ razina, podrucje: en ? AREA_EN[podrucje] || podrucje : podrucje, tekst: en ? eng : hr });
  const { registry: reg, dns, hosting, cert, web, reputation: rep } = r;

  // Reputation
  if (rep?.listed_in?.length) add("kritično", "Reputacija", `Domena je na crnoj listi: ${rep.listed_in.join("; ")}.`, `The domain is on a blocklist: ${rep.listed_in.join("; ")}.`);
  if (rep?.google_suspected?.length) add("kritično", "Reputacija",
    `Google Safe Browsing označava stranicu kao moguće opasnu (${rep.google_suspected.join(", ")}). To je procjena, ne potvrda. Advisory provided by Google.`,
    `Google Safe Browsing flags this site as possibly unsafe (${rep.google_suspected.join(", ")}). This is a suspicion, not a confirmation. Advisory provided by Google.`);
  if (rep && !rep.error && rep.clean === true) add("ok", "Reputacija", "Domena nije na provjerenim listama phishinga i malwarea.", "The domain is not on the checked phishing and malware lists.");

  // Official entity data: the OIB on the site is an active EU VAT number (VIES). Not being in VIES is not a
  // finding: many sole traders and small firms are outside the VAT system.
  const v = r.entity?.vies;
  if (v?.checked && v.valid) add("ok", "Tvrtka", `OIB ${r.web?.identity?.oib} je aktivan PDV broj u EU sustavu VIES${v.name ? ": " + v.name : ""}.`, `OIB ${r.web?.identity?.oib} is an active VAT number in the EU VIES system${v.name ? ": " + v.name : ""}.`);

  // Registration
  const ageDays = reg?.created ? (Date.now() - new Date(reg.created)) / 864e5 : null;
  if (ageDays !== null && ageDays < 90) add("upozorenje", "Domena", `Domena je registrirana prije ${Math.floor(ageDays)} dana. Nove domene su česte kod prijevara.`, `The domain was registered ${Math.floor(ageDays)} days ago. New domains are common in scams.`);
  const exp = daysUntil(reg?.expires);
  if (exp !== null && exp < 30) add("upozorenje", "Domena", `Domena istječe za ${exp} dana.`, `The domain expires in ${exp} days.`);

  const lc = reg?.lifecycle;
  if (lc?.being_deleted) add("kritično", "Domena", "Domena je u postupku brisanja (istekla je i nije obnovljena). Nakon brisanja može je registrirati bilo tko.", "The domain is being deleted (it expired and was not renewed). Once it is deleted, anyone can register it.");
  if (lc?.on_hold) add("kritično", "Domena", "Domena je zaustavljena kod registra (hold) i zato ne radi. Razlog može biti neplaćanje, nepotvrđeni podaci ili zloupotreba.", "The registry has put the domain on hold, so it does not work. The reason can be non-payment, unconfirmed details or abuse.");
  if (lc?.transfer_locked === true) add("ok", "Domena", "Domena je zaključana protiv neovlaštenog prijenosa.", "The domain is locked against unauthorised transfer.");
  else if (lc?.transfer_locked === false) add("info", "Domena", "Domena nije zaključana protiv prijenosa. Zaključavanje se obično besplatno uključuje kod registrara.", "The domain is not locked against transfer. The lock can usually be turned on for free at the registrar.");

  // Certificate
  const c = cert?.current;
  // No certificate data is a finding only when the site itself did not open over https; otherwise the CT logs
  // were simply unavailable.
  if (web?.reachable && !c && !/^https:/i.test(web.final_url || "")) add("kritično", "SSL", "Nije pronađen SSL certifikat.", "No SSL certificate was found.");
  if (c) {
    if (c.days_left < 0) add("kritično", "SSL", `SSL certifikat je istekao prije ${-c.days_left} dana.`, `The SSL certificate expired ${-c.days_left} days ago.`);
    else if (c.days_left < 14) add("upozorenje", "SSL", `SSL certifikat istječe za ${c.days_left} dana.`, `The SSL certificate expires in ${c.days_left} days.`);
    else add("ok", "SSL", `SSL certifikat vrijedi još ${c.days_left} dana (${c.issuer || "nepoznat izdavatelj"}).`, `The SSL certificate is valid for ${c.days_left} more days (${c.issuer || "unknown issuer"}).`);
    if (c.valid === false) add("kritično", "SSL", `Preglednici ne vjeruju certifikatu (${c.error}).`, `Browsers do not trust the certificate (${c.error}).`);
    if (c.protocol && /TLSv1(\.0|\.1)?$/.test(c.protocol)) add("upozorenje", "SSL", `Server koristi zastarjeli protokol ${c.protocol}.`, `The server uses the outdated protocol ${c.protocol}.`);
  }

  // Subdomains that point to development copies or admin/remote-access logins are worth a look.
  const sens = (r.subdomains?.list || []).filter((s) => s.live && (s.kind === "dev" || s.kind === "admin" || s.kind === "remote")).map((s) => s.name);
  if (sens.length) {
    const names = sens.slice(0, 5).join(", ") + (sens.length > 5 ? (en ? ` and ${sens.length - 5} more` : ` i još ${sens.length - 5}`) : "");
    add("upozorenje", "Poddomene", `Javno su vidljive poddomene za razvoj, administraciju ili udaljeni pristup: ${names}. Provjerite jesu li zaštićene i trebaju li biti dostupne s interneta.`,
      `Subdomains for development, administration or remote access are publicly visible: ${names}. Check that they are protected and need to be reachable from the internet.`);
  }

  // Subdomains whose CNAME leads nowhere. DNS cannot prove that a takeover is possible, so the text says "may".
  const dang = (r.subdomains?.list || []).filter((s) => s.dangling), open = dang.filter((s) => s.dangling.risk !== "broken"), broken = dang.filter((s) => s.dangling.risk === "broken");
  const show = (l) => l.slice(0, 5).map((s) => `${s.name} → ${s.dangling.target}`).join(", ") + (l.length > 5 ? (en ? ` and ${l.length - 5} more` : ` i još ${l.length - 5}`) : "");
  if (open.length) add("upozorenje", "Poddomene", `Moguće preuzimanje poddomene: odredište više ne postoji, pa bi ga mogao zauzeti netko drugi i objavljivati pod ovom domenom (${show(open)}). Obrišite te DNS zapise ako ih ne koristite.`,
    `Possible subdomain takeover: the target no longer exists, so someone else may be able to claim it and publish under this domain (${show(open)}). Delete these DNS records if you do not use them.`);
  if (broken.length) add("info", "Poddomene", `Poddomene vode na odredište koje ne postoji (${show(broken)}). Vjerojatno su to zaostali DNS zapisi.`, `Some subdomains point to a target that does not exist (${show(broken)}). These are probably leftover DNS records.`);

  // Web
  if (web && web.reachable === false && reg?.registered !== false) add("info", "Web",
    "Web stranica se nije otvorila s našeg servera (nema odgovora ili blokira automatske provjere). Analiza stranice, tvrtke i OIB-a zato nedostaje.",
    "The website did not open from our server (no response, or it blocks automated checks). The website, company and registration number analysis is therefore missing.");
  if (web?.blocked) add("info", "Web",
    `Stranica je našem serveru odgovorila greškom ${web.status} (često blokada automatskih provjera). Zaglavlja i sadržaj stranice zato nisu ocijenjeni.`,
    `The website answered our server with error ${web.status} (often a block on automated checks). Its headers and content were therefore not assessed.`);
  const sh = web?.security_headers;
  if (sh) {
    if (sh.https_redirect === false) add("upozorenje", "Web", "Stranica se otvara i bez HTTPS-a (nema preusmjeravanja na HTTPS).", "The site also opens without HTTPS (no redirect to HTTPS).");
    const missing = sh.checks.filter((x) => !x.ok).map((x) => x.name).join(", ");
    if (["D", "E", "F"].includes(sh.grade)) add("upozorenje", "Web", `Sigurnosna zaglavlja: ocjena ${sh.grade}. Nedostaje: ${missing}.`, `Security headers: grade ${sh.grade}. Missing: ${missing}.`);
    else add("ok", "Web", `Sigurnosna zaglavlja: ocjena ${sh.grade}.`, `Security headers: grade ${sh.grade}.`);
    if (sh.leaks_version) add("info", "Web", "Server javno otkriva verziju softvera (zaglavlja Server / X-Powered-By).", "The server publicly reveals its software version (Server / X-Powered-By headers).");
  }
  for (const v of web?.version_checks || []) {
    const sw = `${v.software} ${v.version}`;
    if (v.status === "bez sigurnosnih zakrpa") add("upozorenje", "Softver", `${sw} više ne dobiva sigurnosne zakrpe (od ${v.eol}).`, `${sw} no longer receives security patches (since ${v.eol}).`);
    else if (v.status === "zastarjelo") add("upozorenje", "Softver", `${sw} je zastario (najnovija je ${v.latest}).`, `${sw} is outdated (latest is ${v.latest}).`);
    else if (v.status === "nije najnovije") add("info", "Softver", `${sw}, dostupna je ${v.latest}.`, `${sw}, ${v.latest} is available.`);
    else if (/ranjivo/.test(v.status)) add("upozorenje", "Softver", `${sw}: ${v.status}.`, `${sw}: ${v.status.replace("ranjivo", "vulnerable")}.`);
  }
  if (web?.tracking_without_consent_tool) add("info", "GDPR",
    "Stranica koristi alate za praćenje, a na početnoj stranici nije prepoznat alat za privolu za kolačiće. Vrijedi provjeriti traži li se privola prije praćenja.",
    "The site uses tracking tools, and no cookie consent tool was recognised on the homepage. It is worth checking that consent is asked before tracking.");
  if (web?.technologies?.some((t) => t.name.startsWith("Google Fonts"))) add("info", "GDPR", "Fontovi se učitavaju s Googleovih servera, što šalje IP adrese posjetitelja Googleu.", "Fonts are loaded from Google's servers, which sends visitors' IP addresses to Google.");
  if (web?.technologies?.some((t) => t.name.startsWith("Universal Analytics"))) add("info", "Web", "Na stranici je još kod za Universal Analytics, koji je ugašen 2023.", "The site still has Universal Analytics code, which was shut down in 2023.");

  // E-mail
  const es = dns?.email_security;
  if (es && dns.mx?.length) {
    if (!es.spf) add("upozorenje", "E-mail", "Nema SPF zapisa: bilo tko može slati mail koji izgleda kao da dolazi s ove domene.", "No SPF record: anyone can send mail that looks like it comes from this domain.");
    if (!es.dmarc) add("upozorenje", "E-mail", "Nema DMARC zapisa: lažni mailovi u ime domene neće biti odbijeni.", "No DMARC record: forged mail in the domain's name will not be rejected.");
    else if (es.dmarc_policy === "none") add("upozorenje", "E-mail", "DMARC samo prati (p=none) i ne blokira lažne mailove.", "DMARC only monitors (p=none) and does not block forged mail.");
    else add("ok", "E-mail", `DMARC je postavljen na p=${es.dmarc_policy}.`, `DMARC is set to p=${es.dmarc_policy}.`);
    if (es.dmarc && es.dmarc_reports?.enabled === false) add("info", "E-mail", "DMARC nema adresu za izvještaje (rua), pa vlasnik ne saznaje tko šalje lažne mailove u ime domene.", "DMARC has no reporting address (rua), so the owner does not find out who sends forged mail in the domain's name.");
    const ms = dns.mail_server;
    if (ms?.ptr === "") add("upozorenje", "E-mail", `IP adresa mail servera ${ms.mx} (${ms.ip}) nema povratni DNS zapis (PTR). Ako se s nje i šalje mail, primatelji ga često odbijaju ili stavljaju u spam.`, `The IP address of the mail server ${ms.mx} (${ms.ip}) has no reverse DNS record (PTR). If mail is also sent from it, receivers often reject it or mark it as spam.`);
    else if (ms?.ptr && ms.confirmed === false) add("info", "E-mail", `Povratni DNS mail servera (${ms.ptr}) ne vodi natrag na istu adresu (${ms.ip}). Ako se s nje i šalje mail, može završiti u spamu.`, `The mail server's reverse DNS name (${ms.ptr}) does not lead back to the same address (${ms.ip}). If mail is also sent from it, it may end up in spam.`);
    if (es.spf_all === "+") add("upozorenje", "E-mail", "SPF završava s +all i dopušta slanje s bilo kojeg servera.", "SPF ends with +all and allows sending from any server.");
    if (es.spf_permerror) add("upozorenje", "E-mail", `SPF traži ${es.spf_lookups} DNS upita, a dopušteno je najviše 10 (RFC 7208). Primatelji ga mogu smatrati neispravnim i odbiti mail.`,
      `SPF needs ${es.spf_lookups} DNS lookups, and at most 10 are allowed (RFC 7208). Receivers may treat it as broken and reject the mail.`);
    if (es.dane?.validated) add("ok", "E-mail", `Mail server ${es.dane.mx} ima DANE (TLSA zapis potvrđen DNSSEC-om).`, `The mail server ${es.dane.mx} has DANE (a TLSA record validated by DNSSEC).`);
    if (!es.dkim_selectors_found.length) add("info", "E-mail", "DKIM potpis nije pronađen među uobičajenim nazivima (možda koristi drugi naziv).", "No DKIM signature was found under the common selector names (it may use another name).");
  } else if (es && dns.null_mx && es.spf) {
    add("ok", "E-mail", "Domena izričito ne prima mail (null MX).", "The domain explicitly accepts no mail (null MX).");
  } else if (es && !dns.mx?.length && !es.spf) {
    add("info", "E-mail", "Domena ne prima mail. Preporuka je SPF \"v=spf1 -all\" da se spriječi lažno slanje.", "The domain does not receive mail. An SPF record \"v=spf1 -all\" is recommended to stop forged sending.");
  }

  // DNS
  if (dns?.dnssec && !dns.dnssec.signed) add("info", "DNS", "DNSSEC nije uključen.", "DNSSEC is not enabled.");
  if (dns?.caa && !dns.caa.present) add("info", "DNS", "Nema CAA zapisa (tko smije izdati SSL certifikat za domenu).", "No CAA record (which authorities may issue SSL certificates for the domain).");

  // Hosting / ports
  for (const h of hosting || []) {
    const risky = (h.ports || []).filter((p) => p.risky);
    const list = risky.map((p) => `${p.port} (${en ? RISKY_EN[p.port] || RISKY_PORTS[p.port] : RISKY_PORTS[p.port]})`).join(", ");
    if (risky.length) add("kritično", "Server", `Na ${h.ip} su s interneta dostupni rizični servisi: ${list}.`, `Risky services on ${h.ip} are reachable from the internet: ${list}.`);
    // KEV: CISA's list of vulnerabilities attackers are known to exploit. Shodan infers CVEs from software
    // versions, so this stays a warning, but those come first in the text.
    if (h.kev_cves?.length) add("upozorenje", "Server", `Shodan za ${h.ip} navodi ${h.known_cve_count} poznatih ranjivosti, od toga ${h.kev_cves.length} s CISA-ina popisa ranjivosti koje se aktivno iskorištavaju (${h.kev_cves.slice(0, 5).join(", ")}).`,
      `Shodan lists ${h.known_cve_count} known vulnerabilities on ${h.ip}, ${h.kev_cves.length} of them on CISA's list of vulnerabilities exploited in the wild (${h.kev_cves.slice(0, 5).join(", ")}).`);
    else if (h.known_cve_count > 0) add("upozorenje", "Server", `Shodan za ${h.ip} navodi ${h.known_cve_count} poznatih ranjivosti (CVE) u softveru servera.`, `Shodan lists ${h.known_cve_count} known vulnerabilities (CVE) in the server software on ${h.ip}.`);
    // RPKI: the AS announcing this address block is not the one its owner authorised (hijack or misconfiguration).
    if (h.rpki && h.rpki.startsWith("invalid")) add("upozorenje", "Hosting", `Ruta za ${h.ip} (${h.prefix}, AS${h.asn}) nije valjana prema RPKI-ju: objavljuje je mreža koja za to nema ovlaštenje. To može biti pogreška ili otmica rute.`,
      `The route for ${h.ip} (${h.prefix}, AS${h.asn}) is RPKI-invalid: it is announced by a network that is not authorised to. This can be a mistake or a route hijack.`);
  }
  const cdns = [...new Set((hosting || []).map((h) => h.cdn).filter(Boolean))].join(", ");
  if (cdns) add("ok", "Hosting", `Stvarni server skriven je iza CDN-a (${cdns}).`, `The real server is hidden behind a CDN (${cdns}).`);

  const order = { "kritično": 0, upozorenje: 1, info: 2, ok: 3 };
  return out.sort((a, b) => order[a.razina] - order[b.razina]);
}

// Severity of each finding type was set with Jev (2026-12-16); low-confidence cases decided by hand:
// website unreachable and tracking without consent stay info (our detection can't tell for sure).
// 2026-12-26: a mail server without PTR is a warning (Jev 0.76). Decided by hand: on hold and being deleted are
// critical, a possible subdomain takeover is a warning (DNS alone can't prove it), and no transfer lock, a broken
// CNAME, a PTR that does not lead back and DMARC without rua are recommendations.
// Grade rules:
//  - start at 100;
//  - critical (an active danger: blocklist, no / expired / untrusted certificate, open RDP/SMB): -30 each, and the grade is at most D (two or more: F);
//  - warning (a real weakness: no HTTPS redirect, weak security headers, no SPF/DMARC or DMARC p=none,
//    SPF +all, outdated or unsupported software, known CVEs, exposed dev/admin subdomains): -10 each;
//  - info (a recommendation, hardening): -2 each, at most -15 together, so a pile of
//    recommendations alone can't drop a site below B (but they do keep it from an A).
export const SCORE_RULES = { "kritično": 30, upozorenje: 10, info: 2, infoMax: 15 };

// Areas without which a grade would mean nothing. Missing data must not look like a clean result.
export function missingAreas(r, lang = "hr") {
  const en = lang === "en", out = [];
  if (!r.web || r.web.error || r.web.reachable === false || r.web.blocked) out.push(en ? "website" : "web stranica");
  if (!r.dns || r.dns.error) out.push("DNS");
  return out;
}

// missing (from missingAreas) not empty: no grade and no points, only the findings.
export function score(list, missing = []) {
  const n = (lvl) => list.filter((f) => f.razina === lvl).length;
  const crit = n("kritično"), warn = n("upozorenje"), info = n("info");
  const minus = { kriticno: crit * SCORE_RULES["kritično"], upozorenja: warn * SCORE_RULES.upozorenje, info: Math.min(info * SCORE_RULES.info, SCORE_RULES.infoMax) };
  let s = Math.max(0, 100 - minus.kriticno - minus.upozorenja - minus.info);
  if (crit >= 2) s = Math.min(s, 39);
  else if (crit === 1) s = Math.min(s, 59);
  if (missing.length) return { bodovi: null, ocjena: null, nedostaje: missing, odbitci: minus };
  return { bodovi: s, ocjena: s >= 90 ? "A" : s >= 75 ? "B" : s >= 60 ? "C" : s >= 40 ? "D" : "F", odbitci: minus };
}

export function summarize(domain, r, lang = "hr") {
  const en = lang === "en";
  const { registry: reg, dns, hosting, web, cert, history } = r;
  const id = web?.identity;
  const host = hosting?.find((h) => h.cdn) || hosting?.find((h) => h.as_name || h.network_owner) || hosting?.[0];
  return {
    vlasnik: reg?.registrant?.organization || (id?.company_name ? `${id.company_name} (${en ? "per website" : "prema web stranici"})`
      : reg?.registrant?.hidden ? (en ? "hidden (GDPR / privacy)" : "skriven (GDPR / privatnost)") : en ? "unknown" : "nepoznat"),
    oib: id?.oib || null,
    sluzbeni_naziv: r.entity?.vies?.valid ? r.entity.vies.name : null,
    lei: r.entity?.gleif?.lei || null,
    tranco_rang: r.extras?.tranco?.rank || null,
    drzava_vlasnika: reg?.registrant?.country || null,
    registrar: reg?.registrar || null,
    starost_domene: ageText(reg?.created, en),
    istek_domene: reg?.expires ? reg.expires.slice(0, 10) : null,
    web_od: history?.first_seen || null,
    dns: dns?.dns_provider || dns?.ns?.[0] || null,
    hosting: host ? host.cdn ? `${host.cdn} (CDN)` : host.as_name || host.network_owner || host.network_name : null,
    lokacija_servera: host && !host.cdn ? host.country : null,
    email: dns?.email_provider || null,
    ssl: cert?.current ? (en ? `${cert.current.issuer || "?"}, ${cert.current.days_left} days left` : `${cert.current.issuer || "?"}, još ${cert.current.days_left} dana`) : null,
    platforma: web?.technologies?.find((t) => /CMS|Web shop|Graditelj|Framework/.test(t.category))?.name || null,
    poddomene: cert?.subdomain_count || 0,
  };
}

// Builds the final report from the parts. Parts may be missing while the page is still loading.
// The server part carries the live TLS certificate, which replaces the CT-log one when present.
export function assemble(domain, p, started = Date.now(), lang = "hr") {
  const en = lang === "en";
  const base = { domain, checked_at: new Date().toISOString(), took_ms: Date.now() - started };
  if (p.registry?.registered === false) {
    return { ...base, sazetak: { registrirana: false }, nalazi: [{ razina: "info", podrucje: en ? "Domain" : "Domena", tekst: en ? "The domain is not registered." : "Domena nije registrirana." }] };
  }
  const cert = p.cert_live ? { ...(p.cert && !p.cert.error ? p.cert : {}), current: p.cert_live } : p.cert;
  const report = { registry: p.registry, dns: p.dns, hosting: p.hosting, cert, subdomains: p.subs, history: p.history, web: p.web, reputation: p.reputation, entity: p.entity, extras: p.extras };
  const nalazi = findings(report, lang);
  return { ...base, sazetak: summarize(domain, report, lang), sigurnost: score(nalazi, missingAreas(report, lang)), nalazi, ...report, napomena: en ? NOTE_EN : NAPOMENA };
}

export const NOTE_EN = "Data comes from public sources (RDAP/WHOIS, DNS, CT logs, RIRs, Shodan InternetDB, Wayback Machine, public blocklists) and from the website itself. Owners' personal data is usually hidden under the GDPR. The grade is an automated assessment at the time of the check (checked_at), not a certificate or expert opinion, and may contain mistakes. Terms of use: https://domene.gintech.hr/terms";
