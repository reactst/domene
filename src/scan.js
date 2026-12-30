// The scan console: while a check runs, the domain's name is decoded letter by letter as the sources answer,
// beside each source's state and a log. It only shows what the check really asks and what came back, and it
// never holds the report up: the sections under it fill in as before.
const SOURCES = {
  server: ["Registar i stranica", "Registry and site"],
  dns: ["DNS i e-mail", "DNS and email"],
  cert: ["Certifikati", "Certificates"],
  hosting: ["Server", "Server"],
  subs: ["Poddomene", "Subdomains"],
};
export const SCAN_SOURCES = Object.keys(SOURCES);

const ASKS = [
  ["Pitam registar tko drži domenu (RDAP, WHOIS)", "Asking the registry who holds the domain (RDAP, WHOIS)"],
  ["Čitam DNS zapise: A, AAAA, MX, NS, TXT, CAA", "Reading DNS records: A, AAAA, MX, NS, TXT, CAA"],
  ["Otvaram stranicu i čitam sigurnosna zaglavlja", "Opening the site and reading its security headers"],
  ["Tražim izdane certifikate u javnim zapisima", "Searching public logs for issued certificates"],
  ["Provjeravam liste za phishing, malware i spam", "Checking the phishing, malware and spam lists"],
];

// What one source's answer says, as log lines: { text, bad }. Missing values are left out, never guessed.
export function scanLines(key, v, en) {
  const out = [], add = (hr, eng, bad = false) => out.push({ text: en ? eng : hr, bad });
  const some = (list, n = 3) => list.slice(0, n).join(", ") + (list.length > n ? ` +${list.length - n}` : "");
  const day = (d) => String(d).slice(0, 10);
  if (key !== "server" && (!v || v.error)) return [{ text: SOURCES[key][en ? 1 : 0] + (en ? ": no data" : ": nema podataka"), bad: true }];
  if (key === "server") {
    const reg = v.registry || {}, web = v.web || {}, rep = v.reputation || {};
    if (reg.registered === false) add("Domena nije registrirana", "The domain is not registered", true);
    if (reg.registrar) add("Registrar: " + reg.registrar, "Registrar: " + reg.registrar);
    if (reg.created) add("Registrirana " + day(reg.created), "Registered " + day(reg.created));
    if (web.reachable) add("Stranica odgovara" + (web.status ? ", HTTP " + web.status : ""), "The site answers" + (web.status ? ", HTTP " + web.status : ""));
    else if (web.reachable === false) add("Stranica ne odgovara", "The site does not answer", true);
    if (web.security_headers?.grade) add("Sigurnosna zaglavlja: ocjena " + web.security_headers.grade, "Security headers: grade " + web.security_headers.grade);
    const lists = Object.values(rep.sources || {}).filter((x) => x?.checked).length;
    if (rep.listed_in?.length) add("Na crnoj listi: " + rep.listed_in.join("; "), "On a blocklist: " + rep.listed_in.join("; "), true);
    else if (rep.google_suspected?.length) add("Google sumnja da je stranica opasna", "Google suspects that the site is unsafe", true);
    else if (lists) add("Nije na crnim listama, provjereno: " + lists, "Not on a blocklist, lists checked: " + lists);
  } else if (key === "dns") {
    const ips = [...(v.a || []), ...(v.aaaa || [])], es = v.email_security || {};
    if (ips.length) add("IP adrese: " + some(ips), "IP addresses: " + some(ips));
    if (v.ns?.length) add("Nameserveri: " + some(v.ns), "Nameservers: " + some(v.ns));
    if (v.mx?.length) add("Mail prima " + some(v.mx, 2), "Mail goes to " + some(v.mx, 2));
    const yes = (x) => (x ? (en ? "found" : "postoji") : en ? "none" : "nema");
    add(`SPF: ${yes(es.spf)}, DMARC: ${yes(es.dmarc)}`, `SPF: ${yes(es.spf)}, DMARC: ${yes(es.dmarc)}`, Boolean(v.mx?.length && !(es.spf && es.dmarc)));
  } else if (key === "cert") {
    if (v.current?.issuer) add("Certifikat izdaje " + v.current.issuer, "Certificate issued by " + v.current.issuer);
    if (v.current?.days_left != null) add("Certifikat, preostalo dana: " + v.current.days_left, "Certificate, days left: " + v.current.days_left, v.current.days_left < 14);
    if (v.subdomain_count) add("Imena u zapisima certifikata: " + v.subdomain_count, "Names in the certificate logs: " + v.subdomain_count);
  } else if (key === "hosting") {
    for (const h of Array.isArray(v) ? v : []) {
      const who = h?.cdn || h?.network_owner || h?.as_name;
      if (who) out.push({ text: h.ip + ": " + who + (h.country ? ", " + h.country : ""), bad: false });
      const risky = (h?.ports || []).filter((p) => p.risky).map((p) => p.port);
      if (risky.length) add("Rizični otvoreni portovi: " + risky.join(", "), "Risky open ports: " + risky.join(", "), true);
    }
  } else if (key === "subs") {
    add(`Poddomene: ${v.total}, aktivno ${v.live_count} od ${v.checked} provjerenih`, `Subdomains: ${v.total}, live ${v.live_count} of ${v.checked} checked`);
    if (v.dangling_count) add("Vode na nepostojeće odredište: " + v.dangling_count, "Pointing to a missing target: " + v.dangling_count, true);
  }
  if (!out.length) add(SOURCES[key][0] + ": nema podataka", SOURCES[key][1] + ": no data", true);
  return out;
}

const NOISE = "ABCDEFGHKLMNPRSTUVXYZ0123456789#$%&*+=<>/?";
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const noise = () => NOISE[Math.floor(Math.random() * NOISE.length)];

// The page's heading is decoded once on arrival. Screen readers get the real text throughout.
export function decodeHeading(h) {
  if (still()) return;
  const nodes = [...h.childNodes].map((n) => (n.nodeType === 3 ? n : n.firstChild)).filter(Boolean);
  const real = nodes.map((n) => n.data), total = real.join("").length;
  h.setAttribute("aria-label", h.textContent);
  let shown = 0;
  const step = () => {
    shown += 1.2;
    let at = 0;
    nodes.forEach((n, i) => { n.data = [...real[i]].map((c) => (at++ < shown || c === " " ? c : noise())).join(""); });
    if (shown < total) setTimeout(step, 28); else h.removeAttribute("aria-label");
  };
  step();
}

export function createScan(en) {
  const $ = (id) => document.getElementById(id), L = en ? 1 : 0;
  const box = $("scan"), log = $("sc-l"), name = $("sc-n"), list = $("sc-c"), sum = $("sc-s");
  let run = 0, t0 = 0, domain = "", order = [], queue = [], answered = new Set(), over = false, clock = 0, printer = 0;

  const secs = () => ((performance.now() - t0) / 1000).toFixed(1);
  const drawName = () => {
    const open = new Set(order.slice(0, over ? order.length : Math.floor((answered.size / SCAN_SOURCES.length) * order.length)));
    name.replaceChildren(...[...domain].map((c, i) => {
      const s = document.createElement("span"), known = open.has(i) || c === ".";
      s.textContent = known || still() ? c : noise();
      if (!known) s.className = "x";
      return s;
    }));
  };
  const drawSum = () => { sum.textContent = `${answered.size}/${SCAN_SOURCES.length} ${en ? "sources" : "izvora"}, ${secs()} s`; };
  const write = ({ at, text, cls }) => {
    const row = document.createElement("div"), span = document.createElement("span");
    row.dataset.t = at; if (cls) row.className = cls;
    span.textContent = text; row.append(span); log.append(row);
    log.scrollTop = log.scrollHeight;
  };
  const halt = () => { clearInterval(clock); clearInterval(printer); clock = printer = 0; };
  const push = (text, cls = "") => queue.push({ at: secs(), text, cls });
  const close = (mine) => {
    if (mine !== run) return;
    document.body.classList.remove("scan"); box.open = false;
  };

  return {
    start(d) {
      halt(); run++; over = false; t0 = performance.now(); domain = d; queue = []; answered = new Set();
      order = [...d].map((_, i) => [Math.random(), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
      // VT323's letters are 0.4em wide: the name fills the screen, whatever its length.
      name.style.fontSize = `clamp(15px, ${(100 / (d.length * 0.41)).toFixed(2)}cqw, 92px)`;
      name.setAttribute("aria-label", d);
      log.replaceChildren();
      list.replaceChildren(...SCAN_SOURCES.map((k) => {
        const li = document.createElement("li"), label = document.createElement("span"), state = document.createElement("b");
        li.className = "run"; li.dataset.src = k; label.textContent = SOURCES[k][L]; state.textContent = "…";
        li.append(label, state, document.createElement("i"));
        return li;
      }));
      document.body.classList.add("scan"); box.hidden = false; box.open = true;
      ASKS.forEach((a) => push(a[L], "ask"));
      drawName(); drawSum();
      clock = setInterval(() => { if (!still()) drawName(); drawSum(); }, 70);
      printer = setInterval(() => { if (queue.length) write(queue.shift()); }, still() ? 0 : 110);
    },
    // A source answered.
    done(key, value) {
      if (over || answered.has(key)) return;
      answered.add(key);
      const li = list.querySelector(`[data-src="${key}"]`), lines = scanLines(key, value, en);
      const failed = key !== "server" && (!value || Boolean(value.error));
      li.className = failed ? "bad" : "ok";
      li.querySelector("b").textContent = failed ? (en ? "no data" : "nema") : secs() + " s";
      lines.forEach((l) => push(l.text, l.bad ? "bad" : ""));
      drawName(); drawSum();
    },
    // The check is complete: the rest of the log is written at once, the name is held for a moment, and the
    // console folds away into one line above the report.
    finish(text) {
      if (over) return;
      over = true; halt(); push(text, "end");
      queue.forEach(write); queue = [];
      for (const li of list.querySelectorAll(".run")) { li.className = ""; li.querySelector("b").textContent = "–"; }
      drawName(); drawSum();
      if (still()) close(run); else setTimeout(close, 1100, run);
    },
    stop() { halt(); run++; over = true; document.body.classList.remove("scan"); box.hidden = true; },
  };
}
