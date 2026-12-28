// Offline tests: every site, registry and DNS answer is simulated.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import zlib from "node:zlib";
import { once } from "node:events";
import { setTargetTransport, makeDns, registrableDomain } from "../src/lib.js";
import { webReport } from "../src/web.js";
import { assemble } from "../src/report.js";
import { registryReport, domainStatus } from "../src/registry.js";
import { dnsReport } from "../src/dnsinfo.js";
import { subdomainReport } from "../src/subdomains.js";
import { extrasReport } from "../src/extras.js";

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const HEADERS = { "strict-transport-security": "max-age=1", "content-security-policy": "default-src 'self'", "x-frame-options": "DENY",
  "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "permissions-policy": "x" };
const page = (html = "ok", status = 200) => () => new Response(html, { status, headers: HEADERS });
const redirect = (location) => () => new Response(null, { status: 301, headers: { location } });
const site = (routes) => setTargetTransport(async (url) => {
  for (const [re, answer] of routes) if (re.test(url)) return answer();
  throw new Error("getaddrinfo ENOTFOUND");
});
const DNS_OK = { mx: [], dnssec: { signed: true }, caa: { present: true }, email_security: { spf: "v=spf1 -all" } };
const levels = (r) => r.nalazi.map((n) => n.razina);

test("a missing www name does not cause an unhandled rejection", async () => {
  const seen = [];
  const on = (e) => seen.push(e);
  process.on("unhandledRejection", on);
  site([[/^https:\/\/a\.example\.net/, page()], [/^http:/, redirect("https://a.example.net/")]]);
  assert.equal((await webReport("a.example.net")).reachable, true);
  await new Promise((r) => setTimeout(r, 20));
  process.off("unhandledRejection", on);
  assert.deepEqual(seen, []);
});

test("HTTPS redirect: several hops count, an error page is unknown, plain http is a failure", async () => {
  const run = async (first) => { site([[/^http:\/\/www/, redirect("https://www.example.net/")], [/^http:/, first], [/^https:/, page()]]); return (await webReport("example.net")).security_headers; };
  const chain = await run(redirect("http://www.example.net/"));
  assert.equal(chain.https_redirect, true);
  assert.equal(chain.grade, "A");
  const denied = await run(page("no", 403));
  assert.equal(denied.https_redirect, null);
  assert.equal(denied.grade, "A");
  assert.equal((await run(page())).https_redirect, false);
});

test("a malformed tel: link does not lose the analysis", async () => {
  site([[/^http:/, redirect("https://example.net/")], [/^https:/, page('<a href="tel:+385%zz1234567">x</a>')]]);
  assert.equal((await webReport("example.net")).reachable, true);
});

test("code in scripts and styles is not read as page text, however the closing tag is written", async () => {
  const html = `<title>X</title><script>const a = "skriveni@example.hr";</script ><style>/* stil@example.hr */</style\n x>
    <p>pravi@example.hr</p><a href="mailto:ured%40example.hr">e-mail</a>`.replaceAll("example.hr", "firma.hr");
  site([[/^http:/, redirect("https://firma.hr/")], [/^https:/, page(html)]]);
  assert.deepEqual((await webReport("firma.hr")).identity.emails.sort(), ["pravi@firma.hr", "ured@firma.hr"]);
});

test("a bot-block page is not graded", async () => {
  site([[/^http:/, redirect("https://example.net/")], [/^https:/, () => new Response("Just a moment", { status: 403 })]]);
  const web = await webReport("example.net");
  assert.equal(web.blocked, true);
  const r = assemble("example.net", { web, dns: DNS_OK });
  assert.equal(r.sigurnost.ocjena, null);
  assert.ok(!levels(r).includes("upozorenje"));
});

test("missing data gives no grade instead of an A", () => {
  const r = assemble("example.net", { web: { error: "x" }, dns: { error: "x" }, cert: { error: "x" }, hosting: [] });
  assert.equal(r.sigurnost.ocjena, null);
  assert.deepEqual(r.sigurnost.nedostaje, ["web stranica", "DNS"]);
});

test("unavailable CT logs are not a missing certificate; a site that opens only over http is", () => {
  const web = (final_url) => ({ reachable: true, final_url, security_headers: { grade: "A", checks: [], https_redirect: true } });
  const ok = assemble("example.net", { web: web("https://example.net/"), dns: DNS_OK, cert: { error: "429" } });
  assert.ok(!levels(ok).includes("kritično"));
  assert.equal(ok.sigurnost.ocjena, "A");
  assert.ok(levels(assemble("example.net", { web: web("http://example.net/"), dns: DNS_OK, cert: { current: null } })).includes("kritično"));
});

test("registrableDomain", () => {
  for (const [name, want] of [["mail.google.com", "google.com"], ["a.b.example.co.uk", "example.co.uk"], ["example.com.hr", "example.com.hr"], ["domene.gintech.hr", "gintech.hr"], ["x.hr", "x.hr"]]) assert.equal(registrableDomain(name), want);
});

test("registry: a subdomain is looked up by its registered domain; an outage is not 'unregistered'", async () => {
  const rdap = (answer) => { globalThis.fetch = async (url) => new URL(url).hostname === "data.iana.org"
    ? Response.json({ services: [[["com"], ["https://rdap.example/"]]] }) : answer(String(url)); };
  rdap((u) => (u.endsWith("/domain/google.com") ? Response.json({ events: [{ eventAction: "registration", eventDate: "1997-09-15" }] }) : new Response("", { status: 404 })));
  const sub = await registryReport("mail.google.com", {});
  assert.equal(sub.domain, "google.com");
  assert.equal(sub.created, "1997-09-15");
  assert.equal((await registryReport("free-name.com", {})).registered, false);
  rdap(() => new Response("", { status: 503 }));
  const down = await registryReport("google.com", {});
  assert.notEqual(down.registered, false);
  assert.ok(down.error);
});

const doh = (records) => { globalThis.fetch = async (url) => {
  const q = new URL(url).searchParams, key = `${q.get("name")} ${q.get("type")}`;
  if (records[key] === "fail") throw new Error("timeout");
  return Response.json({ Answer: (records[key] || []).map((data) => ({ type: { MX: 15, TXT: 16, NS: 2, DS: 43, CAA: 257 }[q.get("type")], data })) });
}; };

test("a subdomain inherits DMARC, DNSSEC and CAA from its registered domain", async () => {
  doh({ "_dmarc.example.com TXT": ['"v=DMARC1; p=reject; sp=quarantine"'], "example.com DS": ["1 13 2 AB"], "example.com CAA": ['0 issue "pki.goog"'] });
  const d = await dnsReport("shop.example.com", makeDns("https://doh.example/"));
  assert.equal(d.email_security.dmarc_policy, "quarantine");
  assert.equal(d.dnssec.signed, true);
  assert.equal(d.caa.present, true);
});

test("a failed DMARC lookup is an error, not a missing record", async () => {
  doh({ "_dmarc.example.com TXT": "fail" });
  await assert.rejects(dnsReport("example.com", makeDns("https://doh.example/")));
});

test("domain status: lock, hold and deletion in RDAP and WHOIS spelling; no guess for country registries", () => {
  const rdap = domainStatus("a.com", ["client transfer prohibited", "server transfer prohibited", "server update prohibited", "server delete prohibited"]);
  assert.ok(rdap.transfer_locked && rdap.registry_lock && !rdap.on_hold);
  assert.equal(domainStatus("a.com", ["clientTransferProhibited"]).registry_lock, false);
  assert.equal(domainStatus("a.com", ["active"]).transfer_locked, false);
  assert.equal(domainStatus("a.de", ["active"]).transfer_locked, null);
  assert.equal(domainStatus("a.com", []), null);
  const bad = assemble("a.com", { registry: { lifecycle: domainStatus("a.com", ["clientHold", "pending delete"]) } });
  assert.equal(levels(bad).filter((l) => l === "kritično").length, 2);
});

// DNS answers by "name type": a list of records [type, data], or "NX" with the records found before the dead end.
const zone = (records) => { globalThis.fetch = async (url) => {
  const q = new URL(url).searchParams, r = records[`${q.get("name")} ${q.get("type")}`];
  if (r === "fail") throw new Error("timeout");
  return Response.json({ Status: !r || r.nx ? 3 : 0, Answer: (r?.nx || r || []).map(([type, data]) => ({ type, data })) });
}; };
const dnsOf = (records) => { zone(records); return dnsReport("a.com", makeDns("https://doh.example/")); };

test("null MX means that the domain accepts no mail", async () => {
  const d = await dnsOf({ "a.com MX": [[15, "0 ."]], "a.com TXT": [[16, '"v=spf1 -all"']] });
  assert.equal(d.null_mx, true);
  assert.deepEqual(d.mx, []);
  assert.equal(d.mail_server, null);
  assert.equal(d.email_provider, "ne prima mail");
  assert.ok(assemble("a.com", { dns: d }).nalazi.some((n) => n.razina === "ok" && /null MX/.test(n.tekst)));
  assert.equal((await dnsOf({})).null_mx, false);
});

test("mail server PTR: confirmed, missing, not leading back, and unknown when the lookup fails", async () => {
  const base = { "a.com MX": [[15, "10 mx.b.net."]], "mx.b.net A": [[1, "192.0.2.5"]] }, ptr = "5.2.0.192.in-addr.arpa PTR";
  const run = async (extra) => { const d = await dnsOf({ ...base, ...extra }); return { ...d.mail_server, found: assemble("a.com", { dns: d }).nalazi.filter((n) => /PTR|Povratni DNS/.test(n.tekst)).map((n) => n.razina) }; };
  const good = await run({ [ptr]: [[12, "mx.b.net."]] });
  assert.deepEqual([good.ptr, good.confirmed, good.found], ["mx.b.net", true, []]);
  assert.deepEqual((await run({})).found, ["upozorenje"]);
  const wrong = await run({ [ptr]: [[12, "other.net."]], "other.net A": [[1, "192.0.2.9"]] });
  assert.deepEqual([wrong.confirmed, wrong.found], [false, ["info"]]);
  assert.deepEqual((await run({ [ptr]: "fail" })).found, []);
  assert.deepEqual((await run({ [ptr]: [[12, "other.net."]], "other.net A": "fail" })).found, []);
});

test("DMARC reports: only the receiving domains are returned", async () => {
  const rec = async (txt) => (await dnsOf({ "_dmarc.a.com TXT": [[16, `"${txt}"`]] })).email_security.dmarc_reports;
  assert.deepEqual(await rec("v=DMARC1; p=reject; rua=mailto:ana@a.com!10m, mailto:x@Reports.example"), { enabled: true, to: ["a.com", "reports.example"] });
  assert.deepEqual(await rec("v=DMARC1; p=reject; ruf=mailto:x@a.com"), { enabled: false, to: [] });
  assert.equal((await dnsOf({})).email_security.dmarc_reports, null);
});

test("dangling subdomains: cloud name, unregistered domain and plain broken; an IPv6-only target is fine", async () => {
  zone({ "app.a.com A": { nx: [[5, "gone.azurewebsites.net."]] }, "old.a.com A": { nx: [[5, "x.dead.example."]] }, "b.a.com A": { nx: [[5, "x.alive.net."]] }, "alive.net NS": [[2, "ns.alive.net."]],
    "own.a.com A": { nx: [[5, "c.a.com."]] }, "six.a.com A": [[5, "v6.alive.net."]], "ok.a.com A": [[5, "h.alive.net."], [1, "192.0.2.1"]] });
  const names = ["ok", "six", "own", "b", "old", "app", "none"].map((n) => n + ".a.com");
  const r = await subdomainReport("a.com", { subdomains: names }, makeDns("https://doh.example/"));
  const by = Object.fromEntries(r.list.map((s) => [s.name.split(".")[0], s]));
  assert.deepEqual(["app", "old", "b", "own"].map((n) => by[n].dangling.risk), ["claimable", "domain", "broken", "broken"]);
  assert.deepEqual(["app", "six", "ok", "none"].map((n) => by[n].live), [false, true, true, false]);
  assert.ok(!by.six.dangling && !by.none.dangling);
  assert.equal(r.dangling_count, 4);
  assert.ok(r.list.slice(0, 4).every((s) => s.dangling));
  assert.deepEqual(assemble("a.com", { subs: r }).nalazi.filter((n) => /odredište/.test(n.tekst)).map((n) => n.razina), ["upozorenje", "info"]);
});

test("Tranco: no answer differs from unranked", async () => {
  setTargetTransport(async () => { throw new Error("offline"); });
  globalThis.fetch = async (u) => (String(u).includes("tranco") ? new Response("", { status: 429 }) : new Response("", { status: 500 }));
  assert.equal((await extrasReport("example.com")).tranco, null);
  globalThis.fetch = async (u) => (String(u).includes("tranco") ? Response.json({ ranks: [] }) : new Response("", { status: 500 }));
  assert.equal((await extrasReport("example.com")).tranco.rank, null);
});

test("cancelling a compressed answer closes its connection", async () => {
  // Same pipeline as node-target.js, whose own lookup refuses the loopback address this test needs.
  const { nodeTargetTransport } = await import("../src/node-target.js");
  const srv = http.createServer((q, s) => { s.writeHead(404, { "content-encoding": "gzip" }); const z = zlib.createGzip(); z.pipe(s); z.write("x".repeat(200000)); z.flush(); });
  srv.listen(0, "127.0.0.1"); await once(srv, "listening");
  const conn = once(srv, "connection");
  const res = await nodeTargetTransport(`http://127.0.0.1:${srv.address().port}/`);
  const [sock] = await conn;
  const closed = once(sock, "close");
  await res.body.cancel();
  const t = setTimeout(() => srv.closeAllConnections(), 3000);
  const t0 = Date.now();
  await closed; clearTimeout(t);
  srv.close();
  assert.ok(Date.now() - t0 < 2500, "the socket stayed open");
});
