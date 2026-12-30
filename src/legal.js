// Operator details, the page footer and the terms of use (/uvjeti, /terms) in Croatian and English.
import { FONT_PRELOAD, THEME_CSS, TERMS_CSS } from "./theme.js";
import { VERSION } from "./version.js";
import { OPERATOR } from "./operator.js";
//
// The privacy notice lives on gintech.hr (section "alat-domene" of gintech.hr/privatnost). It describes
// what this code actually does, so keep it in step when changing retention (CACHE_SECONDS, the KV TTL
// in worker.js), where the checks run (BROWSER_CHECKS), what is logged, or the list of sources.

export { OPERATOR };
export const UPDATED = { hr: "prosinac 2026.", en: "December 2026" };

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const mail = `<a href="mailto:${OPERATOR.email}">${OPERATOR.email}</a>`;

export const FOOTER_CSS = `
  footer{max-width:980px;margin:0 auto;padding:22px 20px 40px;border-top:1px solid var(--line);color:var(--mute);font-size:13px;line-height:1.7}
  footer a{color:#cfd5d1}
  footer nav{display:flex;flex-wrap:wrap;gap:4px 16px;margin-top:6px}
  footer nav a{display:inline-block;padding:6px 0}`;

export function footerHtml(lang) {
  const en = lang === "en";
  // The business details themselves are on gintech.hr; the Electronic Commerce Act (Art. 6) only needs
  // them to be easy to reach from here, which the link does.
  return `<footer>
  <div>${en ? "Free open-source tool" : "Besplatan alat otvorenog koda"} · <a href="${OPERATOR.source_url}" target="_blank" rel="noopener">${en ? "source code on GitHub" : "izvorni kod na GitHubu"}</a> · v${VERSION}</div>
  <nav>
    <a href="${en ? OPERATOR.privacy_en : OPERATOR.privacy_hr}" target="_blank" rel="noopener">${en ? "Privacy" : "Privatnost"}</a>
    <a href="${en ? "/terms" : "/uvjeti"}">${en ? "Terms of use" : "Uvjeti korištenja"}</a>
    <a href="${OPERATOR.details_url}" target="_blank" rel="noopener">${en ? "Business details" : "Podaci o obrtu"}</a>
    <span>${en ? "Corrections, objections and removal of data:" : "Ispravci, prigovori i uklanjanje podataka:"} ${mail}</span>
  </nav>
</footer>`;
}

// ---------- terms of use ----------
const TERMS_HR = `
<h1>Uvjeti korištenja</h1>
<p class="lead">Za alat „Tko stoji iza domene?” (domene.gintech.hr) i njegov API. Zadnje ažuriranje: ${UPDATED.hr}</p>

<h2>1. Usluga</h2>
<p>Alat je besplatan i otvorenog koda, bez oglasa i plaćenih usluga. Za upisanu domenu prikuplja javno dostupne podatke i iz njih automatski izračunava nalaze i ocjenu od A do F. Pružatelj je ${esc(OPERATOR.name)}, ${esc(OPERATOR.address)}, OIB ${OPERATOR.oib}.</p>

<h2>2. Što rezultat jest, a što nije</h2>
<p>Rezultat je informativan prikaz stanja u trenutku provjere, napravljen automatski iz javnih izvora. Nije certifikat, revizija, stručno mišljenje ni ocjena poslovanja ili pouzdanosti vlasnika. Izvori mogu biti netočni, zastarjeli ili nedostupni, pa i rezultat može sadržavati pogreške. Prije važne odluke provjerite podatke i u izvornim registrima.</p>
<p>Pravila po kojima se računa ocjena prikazana su uz svaku ocjenu. Ako mislite da je neki nalaz o Vašoj domeni netočan, javite nam na ${mail} i provjerit ćemo ga.</p>

<h2>3. Dopušteno korištenje</h2>
<p>Alat smijete koristiti za provjeru stranica s kojima poslujete ili planirate poslovati te za provjeru vlastitih domena. Nije dopušteno:</p>
<ul>
<li>koristiti prikazane kontakte za slanje neželjenih poruka ili ih skupljati u baze podataka;</li>
<li>zaobilaziti ograničenja broja upita, zaštitu od botova ili automatski masovno slati upite;</li>
<li>koristiti alat za napad, preopterećenje ili neovlašteno ispitivanje tuđih sustava;</li>
<li>prikazivati rezultate tako da dovode u zabludu, na primjer bez datuma provjere ili kao službenu ocjenu.</li>
</ul>

<h2>4. API</h2>
<p>API ključeve dodjeljujemo pojedinačno. Ključ je osoban i ne smije se dijeliti. Za API vrijede isti uvjeti i ista ograničenja broja upita. Preko API-ja se ne vraćaju telefoni ni osobne e-mail adrese. Ključ možemo opozvati ako se ovi uvjeti krše.</p>

<h2>5. Odgovornost</h2>
<p>Alat se pruža kakav jest, bez jamstva točnosti, potpunosti ili dostupnosti. U granicama koje dopušta zakon ne odgovaramo za štetu nastalu oslanjanjem na rezultat. To ne ograničava odgovornost za štetu prouzročenu namjerno ili krajnjom nepažnjom ni prava koja potrošači imaju po zakonu.</p>

<h2>6. Mjerodavno pravo</h2>
<p>Primjenjuje se pravo Republike Hrvatske. Za sporove je nadležan stvarno nadležni sud u Splitu, osim ako zakon za potrošače propisuje drukčije. Prigovore možete poslati na ${mail} ili na adresu sjedišta, a odgovaramo pisano u roku od 15 dana.</p>`;

const TERMS_EN = `
<h1>Terms of use</h1>
<p class="lead">For the “Who is behind a domain?” tool (domene.gintech.hr) and its API. Last updated: ${UPDATED.en}</p>

<h2>1. The service</h2>
<p>The tool is free and open source, with no ads or paid services. For the domain you enter it collects publicly available data and automatically works out findings and a grade from A to F. It is provided by ${esc(OPERATOR.name)}, ${esc(OPERATOR.address_en)}, OIB ${OPERATOR.oib}.</p>

<h2>2. What a result is and is not</h2>
<p>A result is an informational snapshot at the time of the check, produced automatically from public sources. It is not a certificate, an audit, an expert opinion or an assessment of the owner's business or trustworthiness. Sources can be wrong, out of date or unavailable, so a result can contain mistakes. Before an important decision, check the data in the original registers as well.</p>
<p>The rules behind the grade are shown with every grade. If you think a finding about your domain is wrong, write to ${mail} and we will look into it.</p>

<h2>3. Permitted use</h2>
<p>You may use the tool to check sites you do or plan to do business with, and your own domains. You may not:</p>
<ul>
<li>use the contacts shown to send unsolicited messages, or collect them into databases;</li>
<li>get around the request limits or the bot protection, or send automated bulk requests;</li>
<li>use the tool to attack, overload or probe other people's systems without permission;</li>
<li>present results in a misleading way, for example without the date of the check or as an official rating.</li>
</ul>

<h2>4. API</h2>
<p>API keys are issued individually. A key is personal and must not be shared. The same terms and request limits apply to the API. Phone numbers and personal email addresses are not returned through the API. We may revoke a key if these terms are broken.</p>

<h2>5. Liability</h2>
<p>The tool is provided as is, without any guarantee of accuracy, completeness or availability. To the extent the law allows, we are not liable for loss caused by relying on a result. This does not limit liability for loss caused intentionally or by gross negligence, or the rights consumers have by law.</p>

<h2>6. Governing law</h2>
<p>Croatian law applies. The competent court in Split has jurisdiction, unless consumer law provides otherwise. You can send complaints to ${mail} or to our registered address, and we reply in writing within 15 days.</p>`;

export function termsPage(lang) {
  const en = lang === "en";
  const body = en ? TERMS_EN : TERMS_HR;
  const title = en ? "Terms of use" : "Uvjeti korištenja";
  return `<!DOCTYPE html>
<html lang="${en ? "en" : "hr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | ${en ? "Who is behind a domain?" : "Tko stoji iza domene?"}</title>
<link rel="canonical" href="__ORIGIN__/${en ? "terms" : "uvjeti"}">
<link rel="alternate" hreflang="hr" href="__ORIGIN__/uvjeti">
<link rel="alternate" hreflang="en" href="__ORIGIN__/terms">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
${FONT_PRELOAD}
<style>
  :root{--g:#5cc895;--bg:#070807;--card:#0f1311;--line:#232925;--mute:#9aa29d}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:#fff;font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}
  main{max-width:820px;margin:0 auto;padding:40px 20px 40px}
  a{color:var(--g)}
  .back{font:13px ui-monospace,Consolas,monospace;text-decoration:none}
  h1{font-size:clamp(30px,5vw,44px);line-height:1.1;letter-spacing:-.02em;margin:24px 0 8px}
  h2{font-size:20px;margin:34px 0 10px}
  .lead{color:var(--mute);margin:0 0 20px}
  p,li{color:#dfe4e1}
  table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden;margin:10px 0}
  td{padding:10px 14px;border-bottom:1px solid var(--line);vertical-align:top;font-size:15px;overflow-wrap:anywhere}
  td:first-child{color:var(--mute);width:26%;font-size:14px}
  tr:last-child td{border-bottom:0}
  @media (max-width:640px){table,tbody,tr,td{display:block;width:100%}td{border:0;padding:2px 14px}tr{padding:8px 0;border-bottom:1px solid var(--line)}td:first-child{width:auto;font-size:12px}}
  ${FOOTER_CSS}${THEME_CSS}${TERMS_CSS}
</style>
</head>
<body>
<main>
<a class="back" href="/${en ? "?lang=en" : ""}">← ${en ? "Back to the tool" : "Natrag na alat"}</a>
${body}
</main>
${footerHtml(lang)}
</body>
</html>`;
}
