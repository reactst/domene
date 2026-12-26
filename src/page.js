// The web page for the tool (Gintech style). Served by both the Worker and the local server.
import { footerHtml, FOOTER_CSS, OPERATOR } from "./legal.js";

export const PAGE = `<!DOCTYPE html>
<html lang="hr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tko stoji iza domene? Besplatna provjera domene</title>
<meta name="description" content="Besplatna provjera domene: vlasnik, OIB, hosting, e-mail, SSL, sigurnost i crne liste.">
<link rel="canonical" href="__ORIGIN__/?lang=hr">
<link rel="alternate" hreflang="hr" href="__ORIGIN__/?lang=hr">
<link rel="alternate" hreflang="en" href="__ORIGIN__/?lang=en">
<link rel="alternate" hreflang="x-default" href="__ORIGIN__/">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:type" content="website">
<meta property="og:title" content="Tko stoji iza domene?">
<meta property="og:description" content="Besplatan alat otvorenog koda: vlasnik, hosting, e-mail, SSL i sigurnost domene.">
<meta property="og:url" content="__ORIGIN__/?lang=hr">
<meta name="twitter:card" content="summary">
<style>
  :root{--g:#5cc895;--c:#f2735f;--y:#e8c25a;--bg:#070807;--card:#0f1311;--line:#232925;--mute:#9aa29d}
  *{box-sizing:border-box}
  html{overflow-x:clip}
  body{margin:0;min-height:100vh;min-height:100dvh;background:radial-gradient(900px 600px at 100% 0,#13241b,transparent 60%),var(--bg);
    color:#fff;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
  main{max-width:980px;margin:0 auto;padding:56px 20px 80px}
  a{color:var(--g)}
  .mono{font-family:ui-monospace,Consolas,monospace}
  .top{display:flex;justify-content:space-between;align-items:center;gap:12px}
  .lang{font-size:14px;color:var(--mute);text-decoration:none;border:1px solid var(--line);border-radius:20px;padding:10px 16px;white-space:nowrap}
  .lang:hover{color:var(--g);border-color:var(--g)}
  .logo{display:block;line-height:0;flex:none}.logo img{height:40px;width:auto;display:block}
  h1{font-size:clamp(34px,6vw,56px);line-height:1;letter-spacing:-.03em;margin:36px 0 12px;font-weight:800}
  h1 span{color:var(--g)}
  h2{font-size:22px;margin:40px 0 14px;letter-spacing:-.01em}
  p.lead{color:var(--mute);margin:0 0 28px;font-size:18px}
  form{display:flex;gap:10px}
  input{flex:1;min-width:0;background:var(--card);border:1px solid var(--line);border-radius:12px;color:#fff;padding:16px 18px;font:16px ui-monospace,Consolas,monospace}
  input:focus{outline:none;border-color:var(--g);box-shadow:0 0 0 3px #5cc89533}
  input[aria-invalid="true"]{border-color:var(--c)}
  :is(a,button,summary):focus-visible{outline:2px solid var(--g);outline-offset:3px;border-radius:6px}
  button{background:var(--g);color:#06110b;border:0;border-radius:12px;padding:0 26px;font:700 16px system-ui,-apple-system,"Segoe UI",sans-serif;cursor:pointer}
  button.ghost{background:none;color:#cfd5d1;border:1px solid var(--line);border-radius:10px;padding:9px 14px;font-weight:500;font-size:14px;white-space:nowrap}
  button.ghost:hover{border-color:var(--g);color:#fff}
  button.link{background:none;color:var(--g);padding:0;font:inherit;text-decoration:underline}
  button:disabled{opacity:.6;cursor:wait}
  .err{color:var(--c);margin-top:14px}
  .hint{color:var(--mute);font-size:14px;margin:12px 0 0}
  .learn{list-style:none;margin:44px 0 0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:28px}
  .learn b{display:block;font-size:18px;margin-bottom:4px}.learn li{color:var(--mute);font-size:15px}.learn b{color:#fff}
  /* With a report on the page, the intro gives way to it. */
  body.has h1{font-size:24px;margin:24px 0 14px;letter-spacing:-.01em}
  body.has :is(.lead,.hint-in,.learn){display:none}
  body.has main{padding-top:32px}
  .head{display:flex;gap:20px;align-items:center;margin-top:24px;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:22px}
  .head .txt{flex:1;min-width:0}
  .head .ghost{align-self:flex-start}
  progress{appearance:none;-webkit-appearance:none;display:block;width:100%;height:6px;margin-top:12px;border:0;border-radius:3px;overflow:hidden;background:var(--line)}
  progress::-webkit-progress-bar{background:var(--line)}progress::-webkit-progress-value{background:var(--g);transition:width .3s}progress::-moz-progress-bar{background:var(--g)}
  .badge{flex:none;width:96px;height:96px;border-radius:18px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:800}
  .badge b{font-size:48px;line-height:1}
  .badge small{font-size:13px;font-weight:500;opacity:.9}
  .head .dom{font-size:26px;font-weight:800;word-break:break-all}
  .head .sub{color:var(--mute)}.head .say{font-size:17px;margin:2px 0}
  /* The three questions people come with; each opens the section with the evidence. */
  .ask{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:10px}
  .ask a{display:block;color:#fff;text-decoration:none;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px}
  .ask a:hover{border-color:var(--g)}
  .ask .k{color:var(--mute);font-size:14px}
  .ask .v{font-size:19px;font-weight:700;line-height:1.3;margin:3px 0}
  .ask .s{color:var(--mute);font-size:14px;line-height:1.4}
  .f{display:flex;gap:12px;align-items:flex-start;padding:12px 16px;border-radius:12px;margin-bottom:8px;background:var(--card);border:1px solid var(--line)}
  .lvl{flex:none;font-weight:600;font-size:13px;padding:3px 9px;border-radius:6px}
  .f .lvl{min-width:128px;text-align:center}
  .f .body{flex:1;min-width:0}
  .f .go{flex:none;font-size:14px;padding:2px 0}
  .f .area{color:var(--mute);font-size:13px}
  .l-kriticno{background:#4a1a14;color:#ffb3a6}.l-upozorenje{background:#4a3a12;color:#ffe08a}.l-info{background:#1c2a3a;color:#a9cdf5}.l-ok{background:#143a26;color:#9ff0c4}
  table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden}
  td,th{padding:10px 14px;text-align:left;font-weight:400;border-bottom:1px solid var(--line);vertical-align:top;font-size:15px}
  td:first-child,th{color:#cfd5d1;width:38%;font-size:14px}
  th .what{display:block;color:var(--mute);font-size:13px;line-height:1.4;margin-top:1px}
  tr:last-child td,tr:last-child th{border-bottom:0}
  .chips{display:flex;flex-wrap:wrap;gap:6px}
  .chip{background:#18201b;border:1px solid var(--line);border-radius:20px;padding:3px 10px;font-size:13px}
  .chip.bad{border-color:#6b2c24;color:#ffb3a6}
  .yes{color:var(--g)}.no{color:var(--c)}.young{color:var(--y)}
  details{margin-top:16px;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 18px}
  summary{cursor:pointer;color:var(--g);font-size:15px}
  pre{white-space:pre-wrap;word-break:break-all;font:12px/1.5 ui-monospace,Consolas,monospace;color:#cfd5d1}
  .vh{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  #ts{margin-top:12px;max-width:100%}
  .sm{color:var(--mute);font-size:13px;margin:4px 0 0}
  p.sm{margin:0 0 10px;font-size:14px}
  table.subs td.sn{color:#fff;width:42%;font:14px ui-monospace,Consolas,monospace;word-break:break-all}
  table.subs td.sn a{color:var(--g);text-decoration:none}
  .chip.on{border-color:#24533d;color:#9ff0c4}.chip.off{color:var(--mute)}
  .note{color:var(--mute);font-size:13px;margin-top:24px}
  .wait{display:flex;align-items:center;gap:10px;color:var(--mute);background:var(--card);border:1px dashed var(--line);border-radius:14px;padding:14px 16px;margin-bottom:8px}
  .dot{width:8px;height:8px;border-radius:50%;background:var(--g);animation:pulse 1s ease-in-out infinite alternate}
  @keyframes pulse{from{opacity:.25}to{opacity:1}}
  td,.ask .v,.ask .s,.f,.sec .sum{overflow-wrap:anywhere}
  .mono{word-break:break-all}
  /* Detail sections: closed they read as a list with the main fact of each, open they show the table. */
  .bar{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:40px 0 14px}.bar h2{margin:0}
  .sec{margin:0 0 8px;padding:0;scroll-margin-top:12px}
  .sec>summary,.sec>.row{display:flex;align-items:center;gap:6px 14px;padding:14px 18px;color:#fff;list-style:none}
  .sec>summary::-webkit-details-marker{display:none}
  .sec>summary::after{content:"";flex:none;width:8px;height:8px;margin:0 4px;border:solid var(--mute);border-width:0 2px 2px 0;transform:rotate(45deg);transition:transform .15s}
  .sec[open]>summary::after{transform:rotate(225deg)}
  .sec>summary:hover .sum{color:#fff}
  .sec h3{flex:none;width:200px;margin:0;font-size:16px}
  .sec .sum{flex:1;min-width:0;color:var(--mute);font-size:15px}
  .sec>.in{padding:4px 18px 18px}
  .sec table{background:none;border-radius:10px}
  div.sec{background:var(--card);border:1px dashed var(--line);border-radius:14px}
  .fold{background:none;border:0;padding:0;margin:12px 0 0}.fold>summary{padding:6px 0}
  @media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
  details.more{margin-top:6px;background:none;border:0;padding:0}
  details.more summary{font-size:13px}
  .disc{color:var(--mute);font-size:13px;margin:10px 2px 0}__FOOTER_CSS__
  details.more[open] summary{margin-bottom:6px}
  @media(max-width:600px){
    main{padding:28px 16px 56px}
    h1{font-size:38px}
    .logo img{height:30px}
    h2{font-size:19px;margin:28px 0 10px}
    p.lead{font-size:15px;margin-bottom:20px}
    form{flex-direction:column}
    button{padding:15px}
    .hint{font-size:14px}
    .learn{grid-template-columns:1fr;gap:16px;margin-top:28px}
    body.has h1{font-size:20px;margin:18px 0 10px}
    body.has main{padding-top:20px}
    body.has form{flex-direction:row}body.has form button{padding:0 16px}
    .head{flex-wrap:wrap;gap:14px;padding:16px;margin-top:16px;border-radius:16px}
    .head .ghost{flex:1 0 100%;padding:12px}
    .badge{width:68px;height:68px;border-radius:14px}
    .badge b{font-size:34px}
    .badge small{font-size:12px}
    .head .dom{font-size:20px}
    .head .sub{font-size:14px}.head .say{font-size:16px}
    .ask{grid-template-columns:1fr;gap:8px}
    .sec>summary,.sec>.row{flex-wrap:wrap;padding:12px 16px;position:relative;padding-right:40px}
    .sec>summary::after{position:absolute;right:16px;top:20px}
    .sec h3{width:auto;flex:0 1 auto}
    .sec .sum{flex:1 0 100%;font-size:14px}
    .sec .lvl{order:0}.sec .sum{order:1}
    .sec>.in{padding:0 0 8px}.sec .in>:not(table,details.more){margin-left:16px;margin-right:16px}.sec table{border-width:1px 0 0;border-radius:0}
    .sec .in>details.more{margin-left:16px;margin-right:16px}
    .f{flex-direction:column;gap:6px;padding:12px 14px}
    .f .lvl{min-width:0}
    table,tbody,tr,td,th{display:block;width:100%}
    tr{padding:10px 14px;border-bottom:1px solid var(--line)}
    tr:last-child{border-bottom:0}
    td,th{padding:0;border:0;font-size:15px}
    td:first-child,th{width:auto;font-size:14px;margin-bottom:3px}
    table.subs td.sn{width:auto;font-size:14px;letter-spacing:0}
    .note{font-size:12px}
  }
</style>
</head>
<body>
<main>
  <div class="top"><a class="logo" href="/"><img src="data:image/png;base64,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" alt="GINTECH" width="619" height="87"></a><a id="lang" class="lang" href="?lang=en" hreflang="en">English</a></div>
  <h1>Tko stoji iza <span>domene?</span></h1>
  <p class="lead">Provjerite stranicu prije nego što joj povjerite novac ili podatke.</p>
  <form id="f"><input id="d" aria-label="Domena" placeholder="npr. primjer.hr" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" inputmode="url" enterkeyhint="search" autofocus><button id="b">Provjeri</button></form>
  <p class="hint hint-in">Možete zalijepiti i cijelu poveznicu ili e-mail adresu. <button type="button" class="link" id="ex">Isprobajte s wikipedia.org</button></p>
  <div id="ts"></div>
  <p id="st" class="vh" role="status"></p>
  <div id="out"></div>
  <ul class="learn">
    <li><b>Tko stoji iza nje</b>Naziv, OIB i kontakti, ako su javno objavljeni.</li>
    <li><b>Je li na crnoj listi</b>Provjera na listama za phishing, malware i spam.</li>
    <li><b>Koliko je zaštićena</b>Ocjena od A do F i popis onoga što treba popraviti.</li>
  </ul>
  <p class="note">__NOTE__</p>
</main>
__FOOTER__
<script type="module">
// The server part (/api/server) and the CORS part (/api/cors, or this browser when BROWSER_CHECKS is on)
// load in parallel. Each section appears as soon as its data arrives.
import { corsParts, dnsParts } from "/m/parts.js";
import { assemble, normalizeDomain } from "/m/report.js";

// Language: Croatian for visitors from Croatia, Bosnia and Herzegovina, Montenegro and Serbia (or with
// one of those browser languages), English for everyone else. The server decides and fills this in.
const LANG = "__LANG__";
// true: the browser itself calls the CORS sources (DNS over HTTPS, CT logs, RIRs, Shodan, HackerTarget);
// false (the default): the browser only asks Cloudflare's DNS resolver, the server (/api/net) does the
// rest, so the other services never see the visitor's IP address.
const BROWSER_CHECKS = "__BROWSER_CHECKS__";
// true only when the operator set NONCOMMERCIAL_SOURCES=1 (sources free for non-commercial use only).
const NONCOMMERCIAL = "__NONCOMMERCIAL__";
const EN = {
  "Standardi, ugled i arhive": "Standards, reputation and archives", "EU VIES (PDV)": "EU VIES (VAT)", "aktivan PDV broj": "active VAT number",
  "nije u EU sustavu PDV-a (česta pojava kod obrta i malih tvrtki)": "not in the EU VAT system (common for sole traders and small firms)",
  "LEI (GLEIF)": "LEI (GLEIF)", "Obrtni registar": "Register of sole traders", "pretraži obrt": "search the register",
  "SPF DNS upiti": "SPF DNS lookups", "DANE (TLSA za mail server)": "DANE (TLSA for the mail server)", "TLSA postoji, ali nije potvrđen DNSSEC-om": "TLSA present, but not validated by DNSSEC",
  "logo": "logo", "VMC certifikat": "VMC certificate", "CT logovi": "CT logs", "nedostupni": "unavailable",
  "Ruta (RPKI)": "Route (RPKI)", "valjana": "valid", "nije valjana": "invalid", "bez ROA zapisa": "no ROA",
  "Vrsta mreže (PeeringDB)": "Network type (PeeringDB)", " internetskih čvorišta": " internet exchanges", "Prijava zloupotrebe": "Abuse contact",
  "Aktivno iskorištavane (CISA KEV)": "Exploited in the wild (CISA KEV)", "HTTP/3 i ECH (HTTPS zapis)": "HTTP/3 and ECH (HTTPS record)",
  "bez HTTP/3": "no HTTP/3", "bez ECH": "no ECH", "HSTS preload": "HSTS preload", "na popisu preglednika": "on the browsers' list",
  "čeka uvrštenje": "pending", "nije na popisu": "not on the list", "valjan": "valid", "istekao ili bez datuma isteka": "expired or without an expiry date",
  "Mobilne aplikacije (potvrđene)": "Mobile apps (verified)", "Tranco rang (popularnost)": "Tranco rank (popularity)",
  "nije među milijun najposjećenijih": "not among the top million", "Zeleni hosting": "Green hosting", "nije potvrđen": "not confirmed",
  "Javna skeniranja i arhive": "Public scans and archives", "HAW (NSK) arhiva hrvatskog weba": "HAW (NSK) Croatian web archive",
  "Feodo Tracker (botnet C&C)": "Feodo Tracker (botnet C&C)", "Spamhaus DROP (otete mreže)": "Spamhaus DROP (hijacked networks)",
  "da": "yes", "ne": "no", "Provjeri": "Check", "+ još ": "+ ",
  "Kritično": "Critical", "Upozorenje": "Warning", "Preporuka": "Recommendation", "U redu": "OK",
  "Tko stoji iza nje?": "Who is behind it?", "Je li na crnoj listi?": "Is it on a blocklist?", "Koliko dugo postoji?": "How long has it existed?",
  "Nije poznato": "Not known", "Nije provjereno": "Not checked", "kako piše na samoj stranici": "as stated on the website itself", "prema registru domena": "according to the domain registry",
  "Registar skriva podatke vlasnika (GDPR).": "The registry hides the owner's details (GDPR).", "Naziv vlasnika nije javno objavljen.": "The owner's name is not published.",
  "Ne": "No", "Da": "Yes", "Moguće opasno": "Possibly unsafe", "Google sumnja da stranica može biti opasna.": "Google suspects this site may be unsafe.",
  "Nijedna lista nije bila dostupna.": "None of the lists was available.", "Provjerenih lista: ": "Lists checked: ", "registrirana ": "registered ", "Od ": "Since ",
  "prva snimka u web arhivi": "first snapshot in the web archive", "Datum registracije nije dostupan.": "The registration date is not available.",
  "Pronađeni su ozbiljni problemi.": "Serious problems were found.", "Neke stvari treba popraviti.": "Some things need fixing.", "Nema ozbiljnih propusta.": "No serious weaknesses were found.",
  "Ocjena govori koliko je domena tehnički zaštićena, a ne je li vlasnik pouzdan.": "The grade says how well the domain is protected technically, not whether its owner is trustworthy.",
  "Provjereno dijelova: ": "Parts done: ", "Kopiraj poveznicu": "Copy link", "Poveznica je kopirana": "Link copied",
  "Provjerite je li dobro upisana. Ako jest, domena je slobodna ili više ne postoji.": "Check the spelling. If it is right, the domain is free or no longer exists.",
  "Što smo pronašli": "What we found", "Nema ničega što treba popraviti.": "Nothing needs fixing.", "Kako se računa ocjena?": "How is the grade worked out?",
  "Detaljni podaci": "Detailed data", "Otvori sve": "Open all", "Zatvori sve": "Close all", "Pogledaj podatke": "See the data", "Nema podataka: ": "No data for: ", "Nema podataka.": "No data.",
  "HTTP/3, popularnost, arhive i zeleni hosting": "HTTP/3, popularity, archives and green hosting", "Stranica se nije otvorila": "The site did not open",
  "Sigurnosna zaglavlja: ocjena ": "Security headers: grade ", "Nije ni na jednoj provjerenoj listi": "Not on any list checked", "Na crnoj listi": "On a blocklist",
  "nema podataka": "no data", "vrijedi do ": "valid until ", "aktivnih: ": "live: ", "DNS pružatelj": "DNS provider",
  "Ovo nije ispravna domena. Upišite je ovako: primjer.hr": "This is not a valid domain. Type it like this: example.com",
  "EU popis aktivnih PDV brojeva.": "The EU's list of active VAT numbers.", "Međunarodna oznaka pravne osobe.": "An international identifier for legal entities.",
  "Serveri koji upravljaju DNS-om domene.": "The servers that run the domain's DNS.", "Štiti DNS odgovore od krivotvorenja.": "Protects DNS answers from being forged.",
  "Serveri koji primaju mail.": "The servers that receive the mail.", "Popis servera koji smiju slati mail s ove domene.": "The list of servers allowed to send mail from this domain.",
  "Što primatelj treba učiniti s lažnim mailom s ove domene.": "What receivers should do with forged mail from this domain.",
  "Digitalni potpis kojim se dokazuje da je mail stvarno s ove domene.": "A digital signature proving that mail really comes from this domain.",
  "Uz više od 10 upita SPF prestaje raditi.": "Above 10 lookups SPF stops working.", "Traži šifriranu vezu pri slanju maila ovoj domeni.": "Requires an encrypted connection when sending mail to this domain.",
  "Izvještaji o neuspjelim šifriranim vezama.": "Reports about failed encrypted connections.", "Potvrda certifikata mail servera preko DNS-a.": "Confirms the mail server's certificate through DNS.",
  "Jedan certifikat za sve poddomene.": "One certificate for all subdomains.", "Javni popisi izdanih certifikata.": "Public records of issued certificates.",
  "Broj mreže kojoj adresa pripada.": "The number of the network the address belongs to.", "Mreža posrednika koja ubrzava i štiti stranicu.": "An intermediary network that speeds up and protects the site.",
  "Potvrda da mreža smije objavljivati ovu adresu.": "Confirms that the network may announce this address.", "Javno poznati sigurnosni propusti u softveru servera.": "Publicly known security flaws in the server's software.",
  "Upute pregledniku koje otežavaju napade.": "Instructions to the browser that make attacks harder.", "Brža veza (HTTP/3) i skrivanje naziva stranice od mreže (ECH).": "A faster connection (HTTP/3) and hiding the site's name from the network (ECH).",
  "Preglednik stranicu uvijek otvara preko HTTPS-a.": "Browsers always open the site over HTTPS.", "Mozillina ocjena sigurnosti stranice.": "Mozilla's security grade for the site.",
  "Kontakt za prijavu sigurnosnih propusta.": "Where to report security flaws.", "Manji broj znači posjećeniju stranicu.": "A lower number means a more visited site.",
  "OIB": "OIB (HR company ID)", "E-mail": "Email", "Poddomene": "Subdomains",
  "Tko stoji iza": "Who is behind it", "Domena": "Domain",
  "Server i hosting": "Server and hosting", "Web stranica": "Website", "Crne liste": "Blocklists",
  "Svi podaci (JSON)": "All data (JSON)",
  "Provjeravam…": "Checking…", "provjeravam…": "checking…", "Domena nije registrirana.": "The domain is not registered.",
  "Provjera je u tijeku. Ocjena slijedi kad stignu svi podaci.": "Check in progress. The grade appears once all the data is in.",
  "Nalazi se dopunjuju dok provjera traje.": "Findings are added as the check runs.",
  "Tvrtka (sa stranice)": "Company (from the website)", "Sudski registar": "Court register", "Adresa": "Address", "Banka": "Bank",
  "Vlasnik (registar)": "Owner (registry)", "skriven (GDPR)": "hidden (GDPR)", "Država vlasnika": "Owner's country",
  "E-mail adrese": "Email addresses", "Telefoni": "Phones", "Društvene mreže": "Social media",
  "Registrirana": "Registered", "Istječe": "Expires", "Nameserveri": "Nameservers", "uključen": "enabled", "nije uključen": "not enabled",
  "CAA (tko smije izdati SSL)": "CAA (who may issue SSL)", "nema": "none", "Web arhiva": "Web archive", "od ": "since ",
  "nema snimki": "no snapshots", "Povezani servisi (verifikacije)": "Linked services (verifications)",
  "Pružatelj": "Provider", "Smiju slati u ime domene (SPF)": "Allowed to send for the domain (SPF)",
  "nije pronađen među uobičajenim nazivima": "not found under the common names", "BIMI (logo u inboxu)": "BIMI (logo in the inbox)",
  "Izdavatelj": "Issuer", "Vrijedi do": "Valid until", " (još ": " (", " dana)": " days left)", "Protokol": "Protocol",
  "Wildcard certifikat": "Wildcard certificate", "Poddomene iz CT logova (": "Subdomains from CT logs (",
  "IP adresa": "IP address", "Mreža": "Network", "Država": "Country", " (stvarni server je skriven)": " (the real server is hidden)",
  "Otvoreni portovi (Shodan)": "Open ports (Shodan)",
  "nije provjereno (izvor nije dostupan ili ga blokira preglednik)": "not checked (source unavailable or blocked by the browser)",
  "Poznate ranjivosti (CVE)": "Known vulnerabilities (CVE)", "Drugih domena na istom IP-u": "Other domains on the same IP",
  "Dostupnost": "Availability", "stranica se nije otvorila s našeg servera": "the site did not open from our server", "Detalji": "Details",
  "Naslov": "Title", "Konačna adresa": "Final address", "Vrijeme odziva": "Response time", "HTTPS preusmjeravanje": "HTTPS redirect",
  "Sigurnosna zaglavlja": "Security headers", "Tehnologije": "Technologies", "Verzije": "Versions",
  "nije provjereno": "not checked", "skriveno na zahtjev vlasnika domene": "hidden at the domain owner's request", "NA LISTI": "LISTED", "MOGUĆE OPASNO": "POSSIBLY UNSAFE",
  "Google sumnja da stranica može biti opasna; to nije potvrda.": "Google suspects this site may be unsafe; this is not a confirmation.",
  "o phishingu": "about phishing", "o malwareu": "about malware", "čisto": "clean",
  "Nema ocjene: nedostaju podaci (": "No grade: data is missing (", "Provjera je gotova. Ocjena: ": "Check finished. Grade: ",
  "Provjera je gotova.": "Check finished.", "Registrirana domena": "Registered domain", "Registar": "Registry",
  "Greška ": "Error ",
  "Provjera da niste robot nije uspjela. Osvježite stranicu.": "The check that you are not a robot failed. Please reload the page.",
  "Upišite domenu.": "Enter a domain.", 
  "SSL certifikat": "SSL certificate", "razvoj/test": "development/test", "administracija": "administration",
  "udaljeni pristup": "remote access", "aktivna": "live", "ne postoji u DNS-u": "not in DNS", "certifikat do ": "certificate until ",
  " u CT logovima certifikata": " in certificate CT logs", " · aktivno ": " · live: ", " od ": " of ", " provjerenih": " checked",
  "Nema poddomena u CT logovima.": "No subdomains in the CT logs.", "Poddomene nisu provjerene: ": "Subdomains were not checked: ",
  "Crveno označene vode na razvoj, administraciju ili udaljeni pristup i vrijedi provjeriti jesu li zaštićene.": "The ones marked red lead to development, administration or remote access, and it is worth checking that they are protected.",
};
// "1 upozorenje, 2 upozorenja, 5 upozorenja" / "1 warning, 2 warnings".
const FORMS = { warn: [["upozorenje", "upozorenja", "upozorenja"], ["warning", "warnings"]], crit: [["kritičan", "kritična", "kritičnih"], ["critical", "critical"]],
  sub: [["poddomena", "poddomene", "poddomena"], ["subdomain", "subdomains"]], rec: [["preporuka", "preporuke", "preporuka"], ["recommendation", "recommendations"]],
  fine: [["provjera je u redu", "provjere su u redu", "provjera je u redu"], ["check is fine", "checks are fine"]],
  ips: [["IP adresa", "IP adrese", "IP adresa"], ["IP address", "IP addresses"]] };
function count(n, key) {
  const [hr, en] = FORMS[key];
  if (LANG === "en") return n + " " + en[n === 1 ? 0 : 1];
  const d = n % 10, dd = n % 100;
  return n + " " + hr[d === 1 && dd !== 11 ? 0 : d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? 1 : 2];
}
const t = (s) => (LANG === "en" && EN[s] !== undefined ? EN[s] : s);
// Values that come from the data sources in Croatian.
const VALUES = [[/^Vlastiti server \\(isti kao web\\)/, "Own server (same as the website)"], [/^Vlastiti server/, "Own server"], [/^nema MX zapisa$/, "no MX records"], [/ \\(prosljeđivanje\\)/, " (forwarding)"],
  [/^uključen$/, "enabled"], [/^zapis postoji, politika nedostupna$/, "record exists, policy unavailable"], [/^nepoznato$/, "unknown"],
  [/nema odgovora/g, "no response"], [/^dnevni limit izvora je potrošen$/, "the source's daily limit is used up"],
  [/^potreban besplatni ključ/, "needs a free key"], [/^isključeno: izvor je besplatan samo za nekomercijalnu upotrebu$/, "off: the source is free for non-commercial use only"], [/^nije dostupno u ovom okruženju$/, "not available in this environment"],
  [/^Spamhaus odbija upite preko javnog DNS-a$/, "Spamhaus refuses queries over public DNS"],
  [/^zastarjelo$/, "outdated"], [/^nije najnovije$/, "not the latest"], [/^bez sigurnosnih zakrpa$/, "no security patches"],
  [/^podržano$/, "supported"], [/^nema podataka iz CT logova$/, "no data from the CT logs"], [/^ranjivo/, "vulnerable"]];
const tv = (v) => (LANG === "en" && typeof v === "string" ? VALUES.reduce((x, [re, en]) => x.replace(re, en), v) : v);

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const yn = (v, yes = t("da"), no = t("ne")) => v == null ? "–" : v ? '<span class="yes">' + yes + '</span>' : '<span class="no">' + no + '</span>';
const date = (d) => d ? new Date(d).toLocaleDateString(LANG === "en" ? "en-GB" : "hr-HR") : "–";
const chips = (arr, bad) => arr && arr.length ? '<div class="chips">' + arr.map((x) => '<span class="chip' + (bad && bad(x) ? ' bad' : '') + '">' + esc(typeof x === "object" ? x.label : x) + '</span>').join("") + '</div>' : "–";
// Long lists show the first few items; the rest open on tap.
const chipsMore = (arr, n) => !arr || arr.length <= n ? chips(arr) : chips(arr.slice(0, n)) + '<details class="more"><summary>' + t("+ još ") + (arr.length - n) + '</summary>' + chips(arr.slice(n)) + '</details>';
// [label, value, what the term means]. Rows without a value are named together under the table.
const rows = (pairs) => {
  const all = pairs.filter((p) => p), has = all.filter(([, v]) => v != null && v !== "" && v !== "–"), none = all.filter((p) => !has.includes(p));
  return (has.length ? '<table>' + has.map(([k, v, what]) => '<tr><th scope="row">' + k + (what ? '<span class="what">' + t(what) + '</span>' : '') + '</th><td>' + v + '</td></tr>').join("") + '</table>' : '') +
    (none.length ? '<p class="disc">' + (has.length ? t("Nema podataka: ") + none.map((p) => p[0]).join(", ") + '.' : t("Nema podataka.")) + '</p>' : '');
};
const LVL = { "kritično": [t("Kritično"), "kriticno"], upozorenje: [t("Upozorenje"), "upozorenje"], info: [t("Preporuka"), "info"], ok: [t("U redu"), "ok"] };
const GRADE = { A: "#5cc895", B: "#9bd36a", C: "#e8c25a", D: "#f29a5f", F: "#f2735f" };

// Detail sections in page order, and the section each finding belongs to (areas come translated).
const TITLES = { who: "Tko stoji iza", lists: "Crne liste", domain: "Domena", web: "Web stranica", cert: "SSL certifikat", mail: "E-mail", subs: "Poddomene", host: "Server i hosting", std: "Standardi, ugled i arhive" };
const AREA = { Reputacija: "lists", Reputation: "lists", Tvrtka: "who", Company: "who", Domena: "domain", Domain: "domain", DNS: "domain", Web: "web", Softver: "web", Software: "web", GDPR: "web",
  SSL: "cert", "E-mail": "mail", Email: "mail", Poddomene: "subs", Subdomains: "subs", Server: "host", Hosting: "host" };
// Sections the visitor opened. The report is redrawn as each part arrives, so this keeps them open.
const opened = new Set();
const fold = (key, cls, summary, body) => '<details class="' + cls + '" id="s-' + key + '" data-key="' + key + '"' + (opened.has(key) ? ' open' : '') + '><summary>' + summary + '</summary>' + body + '</details>';
// A link to an outside page, its address and label escaped.
// Only http(s): some of these addresses come from the checked domain's own DNS (BIMI).
const ext = (url, label) => new RegExp("^https?://", "i").test(url || "") ? '<a href="' + esc(url) + '" target="_blank" rel="noopener nofollow">' + esc(label) + '</a>' : "–";

const allOpen = () => Object.keys(TITLES).every((k) => opened.has(k));

function render(j, pending = new Set()) {
  const busy = (...k) => k.some((x) => pending.has(x));
  const s = j.sazetak, sig = j.sigurnost;
  if (s.registrirana === false) return '<div class="head"><div><div class="dom">' + esc(j.domain) + '</div><div class="say">' + t("Domena nije registrirana.") + '</div><div class="sub">' + t("Provjerite je li dobro upisana. Ako jest, domena je slobodna ili više ne postoji.") + '</div></div></div>';
  const id = j.web?.identity || {}, reg = j.registry || {}, dns = j.dns || {}, es = dns.email_security || {}, cert = j.cert || {}, web = j.web || {}, rep = j.reputation || {};
  const ent = j.entity || {}, ex = j.extras || {};
  const crit = j.nalazi.filter((n) => n.razina === "kritično").length, warn = j.nalazi.filter((n) => n.razina === "upozorenje").length;
  const done = 5 - pending.size, recs = j.nalazi.filter((n) => n.razina === "info").length;
  const S = {}, sum = {};
  const at = new Date(j.checked_at).toLocaleString(LANG === "en" ? "en-GB" : "hr-HR", { dateStyle: "short", timeStyle: "short" });
  const counts = [crit && count(crit, "crit"), warn && count(warn, "warn"), recs && count(recs, "rec")].filter(Boolean).join(", ");
  const verdict = t(crit ? "Pronađeni su ozbiljni problemi." : warn ? "Neke stvari treba popraviti." : "Nema ozbiljnih propusta.");
  const copy = '<button type="button" class="ghost" data-copy>' + t("Kopiraj poveznicu") + '</button>';
  const empty = '<div class="badge" style="background:#ffffff0d;color:var(--mute);border:1px solid var(--line)"><b>';
  const checked = (counts ? counts + '. ' : '') + (LANG === "en" ? "Checked " : "Provjereno ") + esc(at) + '.';
  let h = '<div class="head">' + (pending.size
    ? empty + '…</b></div><div class="txt"><div class="dom">' + esc(j.domain) + '</div><div class="sub">' + t("Provjera je u tijeku. Ocjena slijedi kad stignu svi podaci.") + '</div>' +
      '<progress max="5" value="' + done + '" aria-label="' + t("Provjereno dijelova: ") + done + '/5"></progress></div>'
    : !sig.ocjena
    ? empty + '–</b></div><div class="txt"><div class="dom">' + esc(j.domain) + '</div><div class="say">' + t("Nema ocjene: nedostaju podaci (") + esc((sig.nedostaje || []).join(", ")) + ').</div><div class="sub">' + checked + '</div></div>' + copy
    : '<div class="badge" style="background:' + GRADE[sig.ocjena] + '22;color:' + GRADE[sig.ocjena] + ';border:1px solid ' + GRADE[sig.ocjena] + '"><b>' + sig.ocjena + '</b><small>' + sig.bodovi + '/100</small></div>' +
      '<div class="txt"><div class="dom">' + esc(j.domain) + '</div><div class="say">' + verdict + '</div><div class="sub">' + checked + ' ' + t("Ocjena govori koliko je domena tehnički zaštićena, a ne je li vlasnik pouzdan.") + '</div></div>' + copy) + '</div>';

  // The three questions. "Not known" and "not checked" are answers too; they must not look like a clean result.
  const card = (key, q, wait, v, sub, cls) => '<a href="#s-' + key + '" data-go="' + key + '"><div class="k">' + t(q) + '</div>' +
    (wait ? '<div class="v" style="color:var(--mute)">' + t("Provjeravam…") + '</div>' : '<div class="v' + (cls ? ' ' + cls : '') + '">' + v + '</div><div class="s">' + sub + '</div>') + '</a>';
  const org = reg.registrant?.organization, listed = rep.listed_in || [], nLists = Object.values(rep.sources || {}).filter((x) => x?.checked).length;
  const suspect = rep.google_suspected?.length;
  const young = reg.created && Date.now() - new Date(reg.created) < 90 * 864e5;
  h += '<div class="ask">' +
    card("who", "Tko stoji iza nje?", busy("server"), org ? esc(org) : id.company_name ? esc(id.company_name) : t("Nije poznato"),
      org ? t("prema registru domena") : id.company_name ? t("kako piše na samoj stranici") : reg.registrant?.hidden ? t("Registar skriva podatke vlasnika (GDPR).") : t("Naziv vlasnika nije javno objavljen.")) +
    (listed.length ? card("lists", "Je li na crnoj listi?", busy("server"), t("Da"), esc(listed.join("; ")), "no")
      : suspect ? card("lists", "Je li na crnoj listi?", busy("server"), t("Moguće opasno"), t("Google sumnja da stranica može biti opasna."), "no")
      : nLists ? card("lists", "Je li na crnoj listi?", busy("server"), t("Ne"), t("Provjerenih lista: ") + nLists, "yes")
      : card("lists", "Je li na crnoj listi?", busy("server"), t("Nije provjereno"), t("Nijedna lista nije bila dostupna."))) +
    card("domain", "Koliko dugo postoji?", busy("server"), s.starost_domene ? esc(s.starost_domene) : j.history?.first_seen ? t("Od ") + date(j.history.first_seen) : t("Nije poznato"),
      s.starost_domene ? t("registrirana ") + date(reg.created) : j.history?.first_seen ? t("prva snimka u web arhivi") : t("Datum registracije nije dostupan."), young ? "young" : "") + '</div>';

  const item = (n) => '<div class="f"><span class="lvl l-' + LVL[n.razina][1] + '">' + LVL[n.razina][0] + '</span><div class="body"><div class="area">' + esc(n.podrucje) + '</div>' + esc(n.tekst) + '</div>' +
    (AREA[n.podrucje] ? '<a class="go" href="#s-' + AREA[n.podrucje] + '" data-go="' + AREA[n.podrucje] + '">' + t("Pogledaj podatke") + '</a>' : '') + '</div>';
  const todo = j.nalazi.filter((n) => n.razina !== "ok"), fine = j.nalazi.filter((n) => n.razina === "ok");
  h += '<h2>' + t("Što smo pronašli") + '</h2>' + (pending.size ? '<div class="wait"><span class="dot"></span>' + t("Nalazi se dopunjuju dok provjera traje.") + '</div>' : '') +
    todo.map(item).join("") + (!todo.length && !pending.size ? '<p class="sm">' + t("Nema ničega što treba popraviti.") + '</p>' : '') +
    (fine.length ? fold("ok", "fold", count(fine.length, "fine"), fine.map(item).join("")) : '');
  if (!pending.size && sig?.ocjena) {
    const o = sig.odbitci, en = LANG === "en";
    const parts = [o.kriticno && "−" + o.kriticno + (en ? " critical" : " kritično"), o.upozorenja && "−" + o.upozorenja + (en ? " warnings" : " upozorenja"), o.info && "−" + o.info + (en ? " recommendations" : " preporuke")].filter(Boolean);
    h += fold("grade", "fold", t("Kako se računa ocjena?"), '<p class="disc">' + (en
      ? "Start at 100. Each critical finding −30 (and the grade is at most D, two or more mean F), each warning −10, each recommendation −2 (at most −15 together). A 90+, B 75+, C 60+, D 40+. "
      : "Kreće se od 100. Svaki kritičan nalaz −30 (i ocjena je najviše D, a dva ili više znače F), svako upozorenje −10, svaka preporuka −2 (ukupno najviše −15). A od 90, B od 75, C od 60, D od 40. ")
      + (parts.length ? (en ? "Here: " : "Ovdje: ") + parts.join(", ") + " = " + Math.max(0, 100 - o.kriticno - o.upozorenja - o.info) + (Math.max(0, 100 - o.kriticno - o.upozorenja - o.info) > sig.bodovi ? (en ? ", capped at " : ", ograničeno na ") + sig.bodovi + (en ? " because of the critical finding" : " zbog kritičnog nalaza") : "") + "." : (en ? "Here: nothing to deduct." : "Ovdje nema odbitaka.")) + '</p>');
  }
  if (!pending.size) h += '<p class="disc">' + (LANG === "en"
    ? "Findings and the grade are worked out automatically from public sources at the time of the check. They are not a certificate or an expert opinion and may contain mistakes. Something wrong? Write to <a href='mailto:__CONTACT_EMAIL__'>__CONTACT_EMAIL__</a>."
    : "Nalazi i ocjena su automatski izračun iz javnih izvora u trenutku provjere. Nisu certifikat ni stručno mišljenje i mogu sadržavati pogreške. Nešto nije točno? Javite nam na <a href='mailto:__CONTACT_EMAIL__'>__CONTACT_EMAIL__</a>.") + '</p>';

  S.who = busy("server") ? null : rows([
    [t("Tvrtka (sa stranice)"), esc(id.company_name)],
    [t("OIB"), id.oib ? esc(id.oib) + ' · <a href="https://sudreg.pravosudje.hr/" target="_blank" rel="noopener">' + t("Sudski registar") + '</a>' : null],
    [t("Adresa"), esc(id.address)],
    ent.vies?.checked ? [t("EU VIES (PDV)"), ent.vies.valid ? '<span class="yes">' + t("aktivan PDV broj") + '</span> · ' + esc(ent.vies.vat_number) + (ent.vies.name ? '<br>' + esc(ent.vies.name) : '') + (ent.vies.address ? '<br><span class="sm">' + esc(ent.vies.address) + '</span>' : '')
      : t("nije u EU sustavu PDV-a (česta pojava kod obrta i malih tvrtki)"), "EU popis aktivnih PDV brojeva."] : null,
    ent.gleif ? [t("LEI (GLEIF)"), ext(ent.gleif.url, ent.gleif.lei) + ' · ' + esc(ent.gleif.legal_name) + (ent.gleif.bic ? ' · BIC ' + esc(ent.gleif.bic) : '') + ' · ' + esc(ent.gleif.entity_status), "Međunarodna oznaka pravne osobe."] : null,
    ent.obrt_register_url ? [t("Obrtni registar"), ext(ent.obrt_register_url, t("pretraži obrt"))] : null,
    [t("Banka"), id.banks?.length ? esc(id.banks.join(", ")) : null],
    [t("Vlasnik (registar)"), reg.registrant?.organization ? esc(reg.registrant.organization) : reg.registrant?.hidden ? t("skriven (GDPR)") : "–"],
    [t("Država vlasnika"), esc(reg.registrant?.country)],
    [t("E-mail adrese"), id.contacts_hidden ? '<span style="color:var(--mute)">' + t("skriveno na zahtjev vlasnika domene") + '</span>' : chips(id.emails)],
    [t("Telefoni"), id.contacts_hidden ? '<span style="color:var(--mute)">' + t("skriveno na zahtjev vlasnika domene") + '</span>' : chips(id.phones)],
    [t("Društvene mreže"), id.contacts_hidden ? '<span style="color:var(--mute)">' + t("skriveno na zahtjev vlasnika domene") + '</span>' : id.socials?.length ? id.socials.map((x) => '<a href="' + esc(x.url) + '" target="_blank" rel="noopener nofollow">' + esc(x.network) + '</a>').join(" · ") : "–"],
  ]);

  S.domain = busy("server", "dns") ? null : rows([
    reg.domain && reg.domain !== j.domain ? [t("Registrirana domena"), esc(reg.domain)] : null,
    reg.error ? [t("Registar"), t("nije provjereno")] : null,
    [t("Registrar"), esc(reg.registrar)], [t("Registrirana"), date(reg.created)], [t("Istječe"), date(reg.expires)],
    [t("Nameserveri"), chips(reg.nameservers?.length ? reg.nameservers : dns.ns), "Serveri koji upravljaju DNS-om domene."], [t("DNSSEC"), yn(dns.dnssec?.signed, t("uključen"), t("nije uključen")), "Štiti DNS odgovore od krivotvorenja."],
    [t("CAA (tko smije izdati SSL)"), dns.caa?.present ? chips(dns.caa.allowed_issuers) : '<span class="no">' + t("nema") + '</span>'],
    [t("Web arhiva"), j.history?.first_seen ? t("od ") + date(j.history.first_seen) + ' · <a href="' + esc(j.history.archive_url) + '" target="_blank" rel="noopener">Wayback Machine</a>' : j.history?.checked ? t("nema snimki") : t("nije provjereno")],
    dns.dns_provider ? [t("DNS pružatelj"), esc(dns.dns_provider)] : null,
    [t("Povezani servisi (verifikacije)"), chips(dns.verified_services)],
  ]);

  S.mail = busy("dns") ? null : rows([
    [t("Pružatelj"), esc(tv(dns.email_provider))], [t("MX"), chips(dns.mx), "Serveri koji primaju mail."], [t("Smiju slati u ime domene (SPF)"), chips(dns.spf_senders)],
    [t("SPF"), es.spf ? '<span class="mono">' + esc(es.spf) + '</span>' : '<span class="no">' + t("nema") + '</span>', "Popis servera koji smiju slati mail s ove domene."],
    [t("DMARC"), es.dmarc ? '<span class="mono">' + esc(es.dmarc) + '</span>' : '<span class="no">' + t("nema") + '</span>', "Što primatelj treba učiniti s lažnim mailom s ove domene."],
    [t("DKIM"), es.dkim_selectors_found?.length ? chips(es.dkim_selectors_found) : t("nije pronađen među uobičajenim nazivima"), "Digitalni potpis kojim se dokazuje da je mail stvarno s ove domene."],
    [t("SPF DNS upiti"), es.spf_lookups != null ? (es.spf_permerror ? '<span class="no">' + es.spf_lookups + ' / 10</span>' : es.spf_lookups + ' / 10') : "–", "Uz više od 10 upita SPF prestaje raditi."],
    [t("MTA-STS"), es.mta_sts ? esc(tv(es.mta_sts)) : t("nema"), "Traži šifriranu vezu pri slanju maila ovoj domeni."], [t("TLS-RPT"), yn(es.tls_rpt), "Izvještaji o neuspjelim šifriranim vezama."],
    [t("DANE (TLSA za mail server)"), es.dane ? (es.dane.validated ? '<span class="yes">' + t("da") + '</span>' : es.dane.tlsa ? t("TLSA postoji, ali nije potvrđen DNSSEC-om") : t("nema")) : "–", "Potvrda certifikata mail servera preko DNS-a."],
    [t("BIMI (logo u inboxu)"), es.bimi ? '<span class="yes">' + t("da") + '</span>' + (es.bimi_logo ? ' · ' + ext(es.bimi_logo, t("logo")) : '') + (es.bimi_vmc ? ' · ' + ext(es.bimi_vmc, t("VMC certifikat")) : '') : t("nema")],
  ]);

  const c = cert.current;
  S.cert = busy("cert") ? null : rows([
    [t("Izdavatelj"), esc(c?.issuer)], [t("Vrijedi do"), c ? date(c.valid_to) + t(' (još ') + c.days_left + t(' dana)') : "–"],
    [t("Protokol"), c?.protocol ? esc(c.protocol) : busy("server") ? t("provjeravam…") : "–"], [t("Wildcard certifikat"), yn(cert.wildcard), "Jedan certifikat za sve poddomene."],
    [t("CT logovi"), cert.ct_source ? esc(cert.ct_source) : t("nedostupni"), "Javni popisi izdanih certifikata."],
  ]);

  // Subdomains: from CT logs, checked in DNS. Sensitive ones (dev, admin, remote access) are listed first.
  const sd = j.subdomains || {};
  const KIND = { dev: "razvoj/test", admin: "administracija", remote: "udaljeni pristup", mail: "E-mail" };
  const subRow = (s) => '<tr><td class="sn">' + (s.live ? '<a href="https://' + esc(s.name) + '" target="_blank" rel="noopener nofollow">' + esc(s.name) + '</a>' : esc(s.name)) + '</td><td>' +
    '<div class="chips">' + (s.kind ? '<span class="chip' + (s.kind !== "mail" && s.live ? ' bad' : '') + '">' + t(KIND[s.kind]) + '</span>' : '') +
    (s.live === true ? '<span class="chip on">' + t("aktivna") + '</span>' : s.live === false ? '<span class="chip off">' + t("ne postoji u DNS-u") + '</span>' : '') + '</div>' +
    (s.cname || s.ips?.length ? '<div class="sm mono">→ ' + esc(s.cname || s.ips.join(", ")) + '</div>' : '') +
    (s.cert_until ? '<div class="sm">' + t("certifikat do ") + date(s.cert_until) + '</div>' : '') + '</td></tr>';
  const SHOW = 15, list = sd.list || [];
  S.subs = busy("cert", "subs") ? null : (sd.error ? '<p class="sm">' + t("Poddomene nisu provjerene: ") + esc(tv(sd.error)) + '</p>'
    : !list.length ? '<p class="sm">' + t("Nema poddomena u CT logovima.") + '</p>'
    : '<p class="sm">' + count(sd.total, "sub") + t(" u CT logovima certifikata") + t(" · aktivno ") + sd.live_count + t(" od ") + sd.checked + t(" provjerenih") + '.' +
      (list.some((s) => s.live && s.kind && s.kind !== "mail") ? ' ' + t("Crveno označene vode na razvoj, administraciju ili udaljeni pristup i vrijedi provjeriti jesu li zaštićene.") : '') + '</p>' +
      '<table class="subs">' + list.slice(0, SHOW).map(subRow).join("") + '</table>' +
      (list.length > SHOW ? '<details class="more"><summary>' + t("+ još ") + (list.length - SHOW) + '</summary><table class="subs">' + list.slice(SHOW).map(subRow).join("") + '</table></details>' : ''));

  const hosts = (j.hosting || []).map((x) => rows([
    [t("IP adresa"), '<span class="mono">' + esc(x.ip) + '</span>'], [t("Mreža"), esc(x.as_name || x.network_owner)], [t("ASN"), esc(x.asn), "Broj mreže kojoj adresa pripada."], [t("Država"), esc(x.country)],
    [t("CDN"), x.cdn ? esc(x.cdn) + t(' (stvarni server je skriven)') : t("ne"), "Mreža posrednika koja ubrzava i štiti stranicu."],
    x.prefix ? [t("Ruta (RPKI)"), '<span class="mono">' + esc(x.prefix) + '</span> · ' + (x.rpki === "valid" ? '<span class="yes">' + t("valjana") + '</span>' : x.rpki && x.rpki.startsWith("invalid") ? '<span class="no">' + t("nije valjana") + '</span>' : x.rpki ? t("bez ROA zapisa") : "–"), "Potvrda da mreža smije objavljivati ovu adresu."] : null,
    x.peeringdb ? [t("Vrsta mreže (PeeringDB)"), esc(x.peeringdb.type || "–") + (x.peeringdb.traffic ? ' · ' + esc(x.peeringdb.traffic) : '') + ' · ' + x.peeringdb.ix_count + t(" internetskih čvorišta") + (x.peeringdb.cix ? ' · <span class="yes">CIX</span>' : '')] : null,
    x.abuse_email ? [t("Prijava zloupotrebe"), '<span class="mono">' + esc(x.abuse_email) + '</span>'] : null,
    !x.cdn && !x.shodan_checked ? [t("Otvoreni portovi (Shodan)"), '<span style="color:var(--mute)">' + (x.shodan_note ? esc(tv(x.shodan_note)) : t("nije provjereno (izvor nije dostupan ili ga blokira preglednik)")) + '</span>'] : null,
    x.ports ? [t("Otvoreni portovi (Shodan)"), chips(x.ports.map((p) => ({ label: p.port + (p.service ? " " + p.service : ""), risky: p.risky })), (p) => p.risky)] : null,
    x.known_cve_count != null ? [t("Poznate ranjivosti (CVE)"), x.known_cve_count ? '<span class="no">' + x.known_cve_count + '</span>' + (x.cves?.length ? '<br>' + chipsMore(x.cves, 6) : '') : '<span class="yes">0</span>', "Javno poznati sigurnosni propusti u softveru servera."] : null,
    x.kev_cves?.length ? [t("Aktivno iskorištavane (CISA KEV)"), chips(x.kev_cves, () => true)] : null,
    x.same_ip ? [t("Drugih domena na istom IP-u"), x.same_ip.count != null ? x.same_ip.count + (x.same_ip.domains?.length ? '<br>' + chipsMore(x.same_ip.domains, 10) : '') : esc(tv(x.same_ip.note) || "–")] : null,
  ]));
  S.host = busy("hosting") ? null : (hosts[0] || rows([[t("IP adresa"), null]])) + (hosts.length > 1 ? '<details class="more"><summary>' + t("+ još ") + count(hosts.length - 1, "ips") + '</summary>' + hosts.slice(1).join('<div style="height:10px"></div>') + '</details>' : '');

  const sh = web.security_headers;
  S.web = busy("server") ? null : web.reachable === false ? rows([[t("Dostupnost"), '<span class="no">' + t("stranica se nije otvorila s našeg servera") + '</span>'], [t("Detalji"), (web.errors || []).map((e) => esc(tv(e))).join("<br>") || "–"]]) : rows([
    [t("Naslov"), esc(web.title)], [t("Konačna adresa"), esc(web.final_url)], [t("Vrijeme odziva"), web.response_ms ? web.response_ms + ' ms' : "–"],
    [t("HTTPS preusmjeravanje"), yn(sh?.https_redirect)],
    [t("Sigurnosna zaglavlja"), sh ? '<b>' + sh.grade + '</b> · ' + sh.checks.map((x) => (x.ok ? '<span class="yes">✓</span> ' : '<span class="no">✗</span> ') + esc(x.name)).join(" &nbsp; ") : "–", "Upute pregledniku koje otežavaju napade."],
    [t("Tehnologije"), chips((web.technologies || []).map((t) => t.name))],
    [t("Verzije"), (web.version_checks || []).length ? web.version_checks.map((v) => esc(v.software + " " + v.version + " · " + tv(v.status))).join("<br>") : "–"],
  ]);

  // Website standards, popularity, archives and green hosting (extras.js, on the server).
  const obs = ex.mdn_observatory, stxt = ex.security_txt, apps = ex.mobile_apps, hp = ex.hsts_preload;
  S.std = busy("server") ? null : rows([
    [t("HTTP/3 i ECH (HTTPS zapis)"), dns.https_record ? yn(dns.https_record.http3, "HTTP/3", t("bez HTTP/3")) + ' · ' + yn(dns.https_record.ech, "ECH", t("bez ECH")) : "–", "Brža veza (HTTP/3) i skrivanje naziva stranice od mreže (ECH)."],
    [t("HSTS preload"), hp ? (hp.status === "preloaded" ? '<span class="yes">' + t("na popisu preglednika") + '</span>' : hp.status === "pending" ? t("čeka uvrštenje") : t("nije na popisu")) : "–", "Preglednik stranicu uvijek otvara preko HTTPS-a."],
    [t("MDN HTTP Observatory"), obs ? ext(obs.url, obs.grade + " (" + obs.score + ")") : "–", "Mozillina ocjena sigurnosti stranice."],
    [t("security.txt"), stxt ? (stxt.present ? (stxt.valid ? '<span class="yes">' + t("valjan") + '</span>' : '<span class="no">' + t("istekao ili bez datuma isteka") + '</span>') + (stxt.contacts?.length ? ' · <span class="mono">' + esc(stxt.contacts[0]) + '</span>' : '') : t("nema")) : "–", "Kontakt za prijavu sigurnosnih propusta."],
    [t("Mobilne aplikacije (potvrđene)"), apps && (apps.android.length || apps.ios.length) ? [apps.android.length ? "Android: " + esc(apps.android.join(", ")) : "", apps.ios.length ? "iOS: " + esc(apps.ios.join(", ")) : ""].filter(Boolean).join("<br>") : t("nema")],
    [t("Tranco rang (popularnost)"), !ex.tranco ? t("nije provjereno") : ex.tranco.rank ? "#" + Number(ex.tranco.rank).toLocaleString(LANG === "en" ? "en-GB" : "hr-HR") : t("nije među milijun najposjećenijih"), "Manji broj znači posjećeniju stranicu."],
    [t("Zeleni hosting"), ex.green_hosting ? yn(ex.green_hosting.green, t("da") + (ex.green_hosting.hosted_by ? " (" + esc(ex.green_hosting.hosted_by) + ")" : ""), t("nije potvrđen")) : "–"],
    [t("Javna skeniranja i arhive"), [ext(ex.links?.urlscan, "urlscan.io"), ex.links?.haw ? ext(ex.links.haw, t("HAW (NSK) arhiva hrvatskog weba")) : ""].filter((x) => x && x !== "–").join(" · ") || "–"],
  ]);

  const src = rep.sources || {};
  // Google's rules for showing a match: hedged wording, "Advisory provided by Google" with its link,
  // and where to read about phishing and malware.
  const gsbWarn = (g) => '<span class="no">' + t("MOGUĆE OPASNO") + '</span> (' + esc(g.threats.join(", ")) + ')<br><span class="sm">'
    + t("Google sumnja da stranica može biti opasna; to nije potvrda.") + ' <a href="' + esc(g.advisory?.url) + '" target="_blank" rel="noopener">Advisory provided by Google</a> · '
    + '<a href="' + esc(g.advisory?.phishing_info) + '" target="_blank" rel="noopener">' + t("o phishingu") + '</a> · '
    + '<a href="' + esc(g.advisory?.malware_info) + '" target="_blank" rel="noopener">' + t("o malwareu") + '</a></span>';
  const st = (x) => !x ? "–" : !x.checked ? '<span style="color:var(--mute)">' + esc(tv(x.note || x.error) || t("nije provjereno")) + '</span>' : (x.listed || x.domain_listed) ? '<span class="no">' + t("NA LISTI") + '</span>' : '<span class="yes">' + t("čisto") + '</span>';
  S.lists = busy("server") ? null : rows([
    [t("Phishing Army (PhishTank, OpenPhish, CERT.PL…)"), st(src.phishing_army)], [t("Google Safe Browsing"), src.google_safe_browsing?.listed ? gsbWarn(src.google_safe_browsing) : st(src.google_safe_browsing)],
    [t("URLhaus (malware)"), st(src.urlhaus)], [t("Spamhaus"), st(src.spamhaus)],
    [t("Feodo Tracker (botnet C&C)"), st(src.feodo_tracker)], [t("Spamhaus DROP (otete mreže)"), st(src.spamhaus_drop)],
  ]);


  // The main fact of each section, readable without opening it.
  const none = t("nema podataka"), h0 = (j.hosting || [])[0];
  sum.who = org || id.company_name || t("Nije poznato");
  sum.lists = listed.length ? t("Na crnoj listi") : suspect ? t("Moguće opasno") : nLists ? t("Nije ni na jednoj provjerenoj listi") : t("Nije provjereno");
  sum.domain = [reg.registrar, reg.created && t("registrirana ") + date(reg.created)].filter(Boolean).join(", ") || none;
  sum.web = web.reachable === false ? t("Stranica se nije otvorila") : web.title || (sh ? t("Sigurnosna zaglavlja: ocjena ") + sh.grade : none);
  sum.cert = c ? [c.issuer, t("vrijedi do ") + date(c.valid_to)].filter(Boolean).join(", ") : none;
  sum.mail = tv(dns.email_provider) || none;
  sum.subs = sd.error ? t("Nije provjereno") : count(sd.total || 0, "sub") + (sd.live_count ? ", " + t("aktivnih: ") + sd.live_count : "");
  sum.host = h0 ? [tv(s.hosting), !h0.cdn && !String(s.hosting).endsWith(", " + h0.country) && h0.country].filter(Boolean).join(", ") || h0.ip : none;
  sum.std = t("HTTP/3, popularnost, arhive i zeleni hosting");
  h += '<div class="bar"><h2>' + t("Detaljni podaci") + '</h2><button type="button" class="ghost" data-all>' + t(allOpen() ? "Zatvori sve" : "Otvori sve") + '</button></div>';
  for (const [key, title] of Object.entries(TITLES)) {
    if (S[key] == null) { h += '<div class="sec" id="s-' + key + '"><div class="row"><h3>' + t(title) + '</h3><span class="sum">' + t("Provjeravam…") + '</span><span class="dot"></span></div></div>'; continue; }
    const mine = j.nalazi.filter((n) => AREA[n.podrucje] === key), k = mine.filter((n) => n.razina === "kritično").length, w = mine.filter((n) => n.razina === "upozorenje").length;
    h += fold(key, "sec", '<h3>' + t(title) + '</h3><span class="sum">' + esc(sum[key]) + '</span>' +
      (k ? '<span class="lvl l-kriticno">' + count(k, "crit") + '</span>' : '') + (w ? '<span class="lvl l-upozorenje">' + count(w, "warn") + '</span>' : ''), '<div class="in">' + S[key] + '</div>');
  }
  if (!pending.size) h += '<details><summary>' + t("Svi podaci (JSON)") + '</summary><pre>' + esc(JSON.stringify(j, null, 2)) + '</pre></details>';
  return h;
}

const f = document.getElementById("f"), d = document.getElementById("d"), b = document.getElementById("b"), out = document.getElementById("out");
// Announced by screen readers: that a check started, how it ended, and errors.
const say = (text) => { document.getElementById("st").textContent = text; };
const fail = (text) => { say(text); document.body.classList.remove("has"); out.innerHTML = '<div class="err">' + esc(text) + '</div>'; };
const q = new URLSearchParams(location.search).get("domena"); if (q) { d.value = q; setTimeout(() => f.requestSubmit(), 0); }
let run = 0;

// Language switch: keeps the domain being checked. An explicit ?lang= stays in the address.
const FORCED = new URLSearchParams(location.search).has("lang");
const langLink = () => {
  const other = LANG === "en" ? "hr" : "en";
  const dom = new URLSearchParams(location.search).get("domena");
  const a = document.getElementById("lang");
  a.href = "?" + (dom ? "domena=" + encodeURIComponent(dom) + "&" : "") + "lang=" + other;
  a.textContent = other === "en" ? "English" : "Hrvatski";
  a.hreflang = other;
};
langLink();

// A question or a finding opens its section and scrolls to it, without adding "#s-…" to the address people share.
out.addEventListener("click", async (e) => {
  const cp = e.target.closest("[data-copy]");
  if (cp) {
    try { await navigator.clipboard.writeText(location.href); } catch { return; }
    cp.textContent = t("Poveznica je kopirana"); say(t("Poveznica je kopirana"));
    setTimeout(() => { cp.textContent = t("Kopiraj poveznicu"); }, 2000);
    return;
  }
  if (e.target.closest("[data-all]")) {
    const open = !allOpen();
    for (const k of Object.keys(TITLES)) {
      if (open) opened.add(k); else opened.delete(k);
      const el = document.getElementById("s-" + k);
      if (el.tagName === "DETAILS") el.open = open;
    }
    e.target.closest("[data-all]").textContent = t(open ? "Zatvori sve" : "Otvori sve");
    return;
  }
  const a = e.target.closest("[data-go]");
  if (!a) return;
  e.preventDefault();
  const el = document.getElementById("s-" + a.dataset.go);
  opened.add(a.dataset.go);
  if (el.tagName === "DETAILS") { el.open = true; el.querySelector("summary").focus({ preventScroll: true }); }
  el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
});
// "toggle" does not bubble, so it is caught on the way down.
out.addEventListener("toggle", (e) => {
  const key = e.target.dataset?.key;
  if (!key || !e.target.isConnected) return;
  if (e.target.open) opened.add(key); else opened.delete(key);
  const all = out.querySelector("[data-all]");
  if (all) all.textContent = t(allOpen() ? "Zatvori sve" : "Otvori sve");
}, true);
document.getElementById("ex").addEventListener("click", () => { d.value = "wikipedia.org"; f.requestSubmit(); });
d.addEventListener("input", () => d.removeAttribute("aria-invalid"));

async function getJson(path, domain, headers = {}) {
  const r = await fetch(path + "?domena=" + encodeURIComponent(domain) + "&lang=" + LANG, { headers });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || t("Greška ") + r.status);
  return j;
}

// Cloudflare Turnstile: usually invisible; shows a checkbox only when Cloudflare is unsure.
const SITEKEY = "__TURNSTILE_SITEKEY__";
const tsReady = SITEKEY ? new Promise((ok) => {
  window.onTurnstile = ok;
  const sc = document.createElement("script");
  sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstile";
  sc.async = true; document.head.appendChild(sc);
}) : null;
let tsId = null, tsWait = null;
async function humanToken() {
  if (!SITEKEY) return "";
  await tsReady;
  return new Promise((resolve, reject) => {
    tsWait = { resolve, reject };
    const opts = { sitekey: SITEKEY, action: "provjera", execution: "execute", appearance: "interaction-only", size: "flexible",
      // When Cloudflare wants a click, bring the box into view (on phones it can sit below the fold).
      "before-interactive-callback": () => requestAnimationFrame(() => document.getElementById("ts").scrollIntoView({ block: "center", behavior: "smooth" })),
      callback: (t) => tsWait && tsWait.resolve(t),
      "error-callback": () => tsWait && tsWait.reject(new Error(t("Provjera da niste robot nije uspjela. Osvježite stranicu."))) };
    if (tsId === null) tsId = window.turnstile.render("#ts", opts); else window.turnstile.reset(tsId);
    window.turnstile.execute(tsId);
  });
}

f.addEventListener("submit", (e) => {
  e.preventDefault();
  let domain;
  try { domain = normalizeDomain(d.value); } catch (err) {
    fail(t(d.value.trim() ? "Ovo nije ispravna domena. Upišite je ovako: primjer.hr" : err.message));
    d.setAttribute("aria-invalid", "true"); d.focus();
    return;
  }
  d.removeAttribute("aria-invalid"); d.value = domain;
  opened.clear();
  document.body.classList.add("has");
  const me = ++run, started = Date.now();
  const parts = {}, pending = new Set(["server", "dns", "cert", "hosting", "subs"]);
  let fallback = false;
  history.replaceState(null, "", "?domena=" + encodeURIComponent(domain) + (FORCED ? "&lang=" + LANG : ""));
  langLink();
  d.blur(); // closes the phone keyboard so the results are visible
  b.disabled = true; b.textContent = t("Provjeravam…"); say(t("Provjeravam…"));
  const show = () => {
    if (me !== run) return;
    const j = assemble(domain, parts, started, LANG);
    out.innerHTML = render(j, j.sazetak.registrirana === false ? new Set() : pending);
    if (!pending.size || j.sazetak.registrirana === false) {
      b.disabled = false; b.textContent = t("Provjeri");
      say(j.sazetak.registrirana === false ? t("Domena nije registrirana.") : j.sigurnost.ocjena ? t("Provjera je gotova. Ocjena: ") + j.sigurnost.ocjena : t("Provjera je gotova."));
    }
  };
  const fill = (key, value) => { if (me !== run) return; parts[key] = value; pending.delete(key); show(); };
  show();

  // /api/start checks Turnstile and counts the check once; its tickets let the page fetch the
  // server part and the CORS part in parallel.
  const startP = humanToken().then((tok) => getJson("/api/start", domain, { "x-turnstile": tok }));
  // Server: registry/WHOIS, the site itself, live TLS, Wayback, blocklists.
  const serverP = startP.then((s) => getJson("/api/server", domain, { "x-ticket": s.server_ticket }));
  serverP.then((j) => { if (me !== run) return; const { cors_ticket, ...rest } = j; Object.assign(parts, rest); pending.delete("server"); show(); })
    .catch((err) => { if (me !== run) return; run++; pending.clear(); b.disabled = false; b.textContent = t("Provjeri"); fail(err.message); });

  // DNS, CT logs, IP owner, Shodan, HackerTarget. If DNS over HTTPS is blocked in this browser, the
  // server does all of them (/api/cors).
  const ticketP = startP.then((s) => s.cors_ticket);
  const corsOnServer = () => ticketP.then((tk) => getJson("/api/cors", domain, { "x-ticket": tk }))
    .then((j) => { fill("cert", j.cert); fill("hosting", j.hosting); fill("subs", j.subs); fill("dns", j.dns); })
    .catch((err) => { fill("cert", { error: err.message }); fill("hosting", []); fill("subs", { error: err.message }); fill("dns", { error: err.message }); });
  if (!BROWSER_CHECKS) {
    // Certificates and hosting from the server; DNS and the subdomain lookups here, from Cloudflare's resolver.
    const netP = ticketP.then((tk) => getJson("/api/net", domain, { "x-ticket": tk }));
    netP.then((j) => { if (!fallback) { fill("cert", j.cert); fill("hosting", j.hosting); } })
      .catch((err) => { if (!fallback) { fill("cert", { error: err.message }); fill("hosting", []); } });
    const p = dnsParts(domain, netP.then((j) => j.cert, (err) => ({ error: err.message })));
    p.dns.then((x) => {
      if (!x.error) return fill("dns", x);
      fallback = true;
      corsOnServer();
    });
    p.subs.then((x) => p.dns.then((d) => { if (!d.error && !fallback) fill("subs", x); }));
    return;
  }
  const c = corsParts(domain, { noncommercial: NONCOMMERCIAL });
  c.dns.then((x) => {
    if (!x.error) return fill("dns", x);
    fallback = true;
    corsOnServer();
  });
  c.cert.then((x) => { if (!fallback) fill("cert", x); });
  c.subs.then((x) => { if (!fallback) fill("subs", x); });
  c.hosting.then((x) => { if (!fallback) fill("hosting", x); });
});
</script>
</body>
</html>`;

// English version of the static text (the script translates the rest from LANG).
const STATIC_EN = [
  ['<html lang="hr">', '<html lang="en">'],
  ["<title>Tko stoji iza domene? Besplatna provjera domene</title>", "<title>Who is behind a domain? Free domain check</title>"],
  ['<link rel="canonical" href="__ORIGIN__/?lang=hr">', '<link rel="canonical" href="__ORIGIN__/?lang=en">'],
  ['<meta property="og:title" content="Tko stoji iza domene?">', '<meta property="og:title" content="Who is behind a domain?">'],
  ['content="Besplatan alat otvorenog koda: vlasnik, hosting, e-mail, SSL i sigurnost domene."', 'content="Free open-source tool: a domain\'s owner, hosting, email, SSL and security."'],
  ['<meta property="og:url" content="__ORIGIN__/?lang=hr">', '<meta property="og:url" content="__ORIGIN__/?lang=en">'],
  ['aria-label="Domena"', 'aria-label="Domain"'],
  ['content="Besplatna provjera domene: vlasnik, OIB, hosting, e-mail, SSL, sigurnost i crne liste."',
    'content="Free domain check: owner, company, hosting, email, SSL, security and blocklists."'],
  ["<h1>Tko stoji iza <span>domene?</span></h1>", "<h1>Who is behind <span>a domain?</span></h1>"],
  ["Provjerite stranicu prije nego što joj povjerite novac ili podatke.", "Check a website before you trust it with your money or data."],
  ['placeholder="npr. primjer.hr"', 'placeholder="e.g. example.com"'],
  ['<button id="b">Provjeri</button>', '<button id="b">Check</button>'],
  ["Možete zalijepiti i cijelu poveznicu ili e-mail adresu.", "You can also paste a whole link or an email address."],
  ["Isprobajte s wikipedia.org", "Try it with wikipedia.org"],
  ["<b>Tko stoji iza nje</b>Naziv, OIB i kontakti, ako su javno objavljeni.", "<b>Who is behind it</b>Company name, ID and contacts, if they are public."],
  ["<b>Je li na crnoj listi</b>Provjera na listama za phishing, malware i spam.", "<b>Whether it is blocklisted</b>A check against phishing, malware and spam lists."],
  ["<b>Koliko je zaštićena</b>Ocjena od A do F i popis onoga što treba popraviti.", "<b>How well it is protected</b>A grade from A to F and a list of what to fix."],
];

// The note under the form says which outside services see the visitor's IP address, which depends on
// where the CORS checks run (BROWSER_CHECKS).
const NOTE = {
  hr: "Podaci su iz javnih izvora: RDAP/WHOIS, DNS, CT logovi certifikata, regionalni internetski registri, Shodan InternetDB, Wayback Machine, VIES, GLEIF, javne crne liste, drugi javni izvori i sama web stranica. Osobni podaci vlasnika su po GDPR-u u pravilu skriveni. Čuvamo samo domene upisane u alat (do 7 dana), a ne i tko ih je provjerio. ",
  en: "Data comes from public sources: RDAP/WHOIS, DNS, certificate CT logs, regional internet registries, Shodan InternetDB, Wayback Machine, VIES, GLEIF, public blocklists, other public sources and the website itself. Owners' personal data is usually hidden under the GDPR. We keep only the domains run through the tool (for up to 7 days), not who checked them. ",
  hr_server: "DNS zapise Vaš preglednik dohvaća preko Cloudflareova DNS resolvera (Cloudflare i inače poslužuje ovaj alat). Sve ostale izvore poziva naš server, pa oni ne vide Vašu IP adresu.",
  en_server: "Your browser looks up DNS records through Cloudflare's DNS resolver (Cloudflare also hosts this tool). Our server calls all the other sources, so they do not see your IP address.",
  hr_browser: "Dio provjera (DNS, certifikati, vlasnik IP adrese i otvoreni portovi) Vaš preglednik radi izravno, pa ti servisi vide Vašu IP adresu: Cloudflare DNS, Certspotter, regionalni internetski registri, Shodan i HackerTarget.",
  en_browser: "Some checks (DNS, certificates, IP owner and open ports) run directly in your browser, so those services see your IP address: Cloudflare DNS, Certspotter, regional internet registries, Shodan and HackerTarget.",
};

export function pageFor(lang, siteKey = "", { browserChecks = false, noncommercial = false } = {}) {
  const en = lang === "en";
  const note = NOTE[lang] + NOTE[lang + (browserChecks ? "_browser" : "_server")] +
    (en ? ' <a href="' + OPERATOR.privacy_en + '" target="_blank" rel="noopener">Privacy</a> · <a href="/terms?lang=en">Terms of use</a>'
      : ' <a href="' + OPERATOR.privacy_hr + '" target="_blank" rel="noopener">Privatnost</a> · <a href="/uvjeti">Uvjeti korištenja</a>');
  let html = PAGE.replace("__TURNSTILE_SITEKEY__", siteKey).replace('"__LANG__"', JSON.stringify(lang))
    .replace('"__BROWSER_CHECKS__"', JSON.stringify(Boolean(browserChecks)))
    .replace('"__NONCOMMERCIAL__"', JSON.stringify(Boolean(noncommercial)))
    .replace("__NOTE__", note).replace("__FOOTER__", footerHtml(lang)).replace("__FOOTER_CSS__", FOOTER_CSS)
    .split("__CONTACT_EMAIL__").join(OPERATOR.email);
  if (lang === "en") for (const [hr, en] of STATIC_EN) {
    if (!html.includes(hr)) throw new Error("page.js: missing text for English: " + hr.slice(0, 40));
    html = html.replace(hr, en);
  }
  return html;
}
