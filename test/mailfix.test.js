// SPF and DMARC generator (mailfix.js) and the DNS reading behind it (dnsinfo.js). Offline: every DNS answer is simulated.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { makeDns } from "../src/lib.js";
import { mailRecords, spfCheck, cachedDns } from "../src/dnsinfo.js";
import { SERVICES, buildSpf, buildDmarc, detectServices, parseAddress, parseInclude, parseSource, parseSpf, spfTerms } from "../src/mailfix.js";
import { pageFor } from "../src/page.js";

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const D = "primjer.hr";
const spf = (records, more = {}) => buildSpf({ domain: D, records: [].concat(records), ...more });
const dmarc = (records, more = {}) => buildDmarc({ domain: D, records: [].concat(records), ...more });
const codes = (r) => r.notes.map((n) => n.code);
const txt = (...values) => ({ Status: 0, Answer: values.map((v) => ({ type: 16, data: `"${v}"` })) });
// zone: { name: answer }; "fail" is a resolver that does not answer, anything else missing is NXDOMAIN.
const dns = (zone, seen = []) => {
  globalThis.fetch = async (url) => {
    const name = new URL(url).searchParams.get("name");
    seen.push(name);
    if (zone[name] === "fail") return new Response("", { status: 500 });
    return new Response(JSON.stringify(zone[name] || { Status: 3 }));
  };
  return cachedDns(makeDns("https://dns.example/q"));
};

test("no SPF: one record from the confirmed services, ending in ~all", () => {
  const r = spf([], { services: ["google", "microsoft"], terms: ["ip4:185.62.73.10"] });
  assert.equal(r.value, "v=spf1 include:_spf.google.com include:spf.protection.outlook.com ip4:185.62.73.10 ~all");
  assert.deepEqual([r.type, r.host, r.short, r.changed], ["TXT", D, "@", true]);
  assert.equal(buildSpf({ domain: "shop.primjer.hr", records: [] }).short, "shop");
  // Nothing chosen is not "nobody sends mail".
  assert.deepEqual([spf([]).value, spf([]).error.code], [null, "spf-empty"]);
});

test("services with their own return path or an account-specific value add nothing and say why", () => {
  const own = spf([], { services: ["resend", "sendgrid"] });
  assert.equal(own.value, "v=spf1 ~all");
  assert.equal(codes(own).filter((c) => c === "own").length, 2);
  const ask = spf("v=spf1 a ~all", { services: ["hubspot"] });
  assert.deepEqual([ask.value, ask.changed, codes(ask).includes("ask")], ["v=spf1 a ~all", false, true]);
  assert.ok(codes(spf([], { services: ["mailgun"] })).includes("mailgun"));
});

test("several SPF records become one that keeps every entry", () => {
  const r = spf(["v=spf1 include:_spf.google.com ip4:185.62.73.10 ~all", "v=spf1 INCLUDE:_spf.google.com mx redirect=spf.drugi.hr"]);
  assert.equal(r.value, "v=spf1 include:_spf.google.com ip4:185.62.73.10 mx include:spf.drugi.hr ~all");
  assert.ok(codes(r).includes("merge") && codes(r).includes("redirect-merge"));
  assert.match(spf(["v=spf1 a -all", "v=spf1 mx -all"]).value, / -all$/);
  assert.match(spf(["v=spf1 a -all", "v=spf1 mx ~all"]).value, / ~all$/);
});

test("existing entries stay unless removed; a good record is left as it is", () => {
  const rec = "v=spf1 a:web.primjer.hr mx/24 exists:%{i}._spf.%{d} ip6:2a00:1450::/32 x-tag=1 -all";
  assert.deepEqual([spf(rec).value, spf(rec).changed], [rec, false]);
  assert.equal(spf(rec, { removed: ["mx/24"] }).value, rec.replace("mx/24 ", "").replace(" x-tag=1 -all", " -all x-tag=1"));
  assert.equal(spf("v=spf1 redirect=_spf.primjer.hr", { services: ["google"] }).value, "v=spf1 include:_spf.google.com redirect=_spf.primjer.hr");
  assert.equal(spf("v=spf1 a ~all include:mailgun.org").value, "v=spf1 a include:mailgun.org ~all");
});

test("+all is never suggested, in any spelling", () => {
  for (const all of ["+all", "all", "?all", "+ALL", "ip4:0.0.0.0/0 ~all", "ip6:::/0 ~all", "a/0 ~all"]) {
    const r = spf("v=spf1 mx " + all);
    assert.equal(r.value, "v=spf1 mx ~all", all);
    assert.equal(r.changed, true, all);
  }
  assert.equal(spf("v=spf1 +all").value, null);
  assert.equal(spf("v=spf1 mx").value, "v=spf1 mx ~all");
});

test("more than 10 lookups and an include without SPF are found; a failed lookup is not a missing record", async () => {
  const zone = { "veliki.net": txt("v=spf1 a mx a:a.hr a:b.hr a:c.hr a:d.hr a:e.hr a:f.hr a:g.hr ~all"), "mali.net": txt("v=spf1 ip4:8.8.8.8 -all"), "nema.net": txt("nešto drugo"), "pao.net": "fail" };
  const many = await spfCheck("v=spf1 include:veliki.net include:mali.net ~all", dns(zone));
  assert.deepEqual(many, { lookups: 11, missing: [] });
  assert.deepEqual(await spfCheck("v=spf1 include:mali.net include:nema.net include:pao.net include:%{d}.x.hr ~all", dns(zone)), { lookups: 4, missing: ["nema.net"] });
});

test("no DMARC: p=none, and only with a valid reporting address", () => {
  assert.deepEqual([dmarc([]).value, dmarc([]).error.code, dmarc([]).needsRua], [null, "address-needed", true]);
  const r = dmarc([], { address: "dmarc@primjer.hr" });
  assert.deepEqual([r.value, r.host, r.short, r.authorise.length], ["v=DMARC1; p=none; rua=mailto:dmarc@primjer.hr", "_dmarc.primjer.hr", "_dmarc", 0]);
  const out = dmarc([], { address: "a@izvjestaji.net" });
  assert.deepEqual(out.authorise, [{ domain: "izvjestaji.net", host: "primjer.hr._report._dmarc.izvjestaji.net", type: "TXT", value: "v=DMARC1" }]);
  assert.ok(codes(out).includes("external"));
});

test("an existing p=reject is never weakened and its tags stay", () => {
  const rec = "v=DMARC1; p=reject; sp=quarantine; adkim=s; rua=mailto:a@primjer.hr; fo=1";
  for (const more of [{}, { reviewed: true }, { address: "b@primjer.hr" }]) assert.deepEqual([dmarc(rec, more).value, dmarc(rec, more).next], [rec, null]);
  assert.equal(dmarc("v=DMARC1; p=reject; adkim=s", { address: "a@primjer.hr" }).value, "v=DMARC1; p=reject; adkim=s; rua=mailto:a@primjer.hr");
  const two = dmarc(["v=DMARC1; p=none; rua=mailto:a@primjer.hr", "v=DMARC1; p=reject; rua=mailto:b@primjer.hr"]);
  assert.equal(two.value, "v=DMARC1; p=reject; rua=mailto:a@primjer.hr,mailto:b@primjer.hr");
});

test("a stricter policy: one step at a time, only when reports arrive and were reviewed", () => {
  const rec = (p, more = "") => `v=DMARC1; p=${p}; rua=mailto:a@primjer.hr${more}`;
  assert.deepEqual([dmarc(rec("none")).value, dmarc(rec("none")).next], [rec("none"), "quarantine"]);
  assert.equal(dmarc(rec("none"), { reviewed: true }).value, rec("quarantine"));
  assert.equal(dmarc(rec("quarantine"), { reviewed: true }).value, rec("reject"));
  assert.equal(dmarc(rec("quarantine", "; t=y"), { reviewed: true }).value, rec("quarantine"));
  const blind = dmarc("v=DMARC1; p=none", { reviewed: true });
  assert.deepEqual([blind.value, blind.next, codes(blind)], ["v=DMARC1; p=none", null, ["reports-first"]]);
});

test("DMARC mistakes are repaired: letter case, a missing mailto:, an unknown policy", () => {
  assert.equal(dmarc("v=dmarc1; p=quarantine; rua=a@primjer.hr").value, "v=DMARC1; p=quarantine; rua=mailto:a@primjer.hr");
  assert.equal(dmarc("v=DMARC1; p=blokiraj; rua=mailto:a@primjer.hr").value, "v=DMARC1; p=none; rua=mailto:a@primjer.hr");
});

test("_dmarc as a CNAME: managed there, no record offered; a wildcard CNAME does not count", async () => {
  const cname = (target, ...more) => ({ Status: 0, Answer: [{ type: 5, data: target + "." }, ...more] });
  const got = await mailRecords(D, dns({ [D]: txt("v=spf1 -all", "v=spf10 x"), "_dmarc.primjer.hr": cname("primjer.dmarc.net", { type: 16, data: '"v=DMARC1; p=none"' }) }));
  assert.deepEqual([got.spf, got.dmarcCname], [["v=spf1 -all"], "primjer.dmarc.net"]);
  for (const noMail of [false, true]) {
    const r = dmarc(got.dmarc, { cname: got.dmarcCname, address: "a@primjer.hr", reviewed: true, noMail });
    assert.deepEqual([r.state, r.value, codes(r)], ["managed", null, ["dmarc-cname"]]);
  }
  const wild = await mailRecords(D, dns({ "_dmarc.primjer.hr": cname(D), "_domene-check.primjer.hr": cname(D) }));
  assert.equal(wild.dmarcCname, null);
  const alias = await mailRecords("shop.primjer.hr", dns({ "shop.primjer.hr": cname("trgovina.net") }));
  assert.deepEqual([buildSpf({ domain: "shop.primjer.hr", records: alias.spf, cname: alias.spfCname }).value, alias.spfCname], [null, "trgovina.net"]);
});

test("a subdomain that follows the main domain's DMARC policy gets no weaker record of its own", async () => {
  const got = await mailRecords("shop.primjer.hr", dns({ "_dmarc.primjer.hr": txt("v=DMARC1; p=reject; sp=quarantine") }));
  const r = buildDmarc({ domain: "shop.primjer.hr", records: got.dmarc, inherited: got.inherited, address: "a@primjer.hr" });
  assert.deepEqual([r.state, r.policy, r.value], ["inherited", "quarantine", null]);
  assert.equal(buildDmarc({ domain: "shop.primjer.hr", records: [], inherited: got.inherited, noMail: true }).value, "v=DMARC1; p=reject");
});

test("a failed DNS lookup stops the generator instead of looking like a missing record", async () => {
  await assert.rejects(mailRecords(D, dns({ "_dmarc.primjer.hr": "fail" })));
  await assert.rejects(mailRecords(D, dns({ [D]: { Status: 2 } })));
});

test("a domain that sends no mail: -all and p=reject, only when the user says so", () => {
  assert.equal(spf([], { noMail: true }).value, "v=spf1 -all");
  assert.equal(spf(["v=spf1 a ~all", "v=spf1 mx ~all"], { noMail: true }).value, "v=spf1 -all");
  assert.equal(dmarc([], { noMail: true }).value, "v=DMARC1; p=reject");
  assert.equal(dmarc("v=DMARC1; p=none; sp=none; rua=mailto:a@primjer.hr", { noMail: true }).value, "v=DMARC1; p=reject; sp=reject; rua=mailto:a@primjer.hr");
  assert.ok(!spf([], { services: ["google"] }).value.includes("-all"));
});

test("invalid input is refused", () => {
  for (const x of ["", "a", "a@b", "a b@primjer.hr", "a@primjer.hr,b@primjer.hr", "a@primjer.hr; p=none", "a!1m@primjer.hr", "ž@primjer.hr", "<b>@primjer.hr", "a@-x.hr", ".a@primjer.hr", "a..b@primjer.hr"]) assert.equal(parseAddress(x), null, x);
  assert.equal(parseAddress(" mailto:DMARC@Primjer.HR "), "DMARC@primjer.hr");
  for (const x of ["", "1.2.3", "300.1.1.1", "10.0.0.1", "127.0.0.1", "8.8.8.8/8", "8.8.8.8/33", "::1", "1::2::3", "include:", "<script>", "a b.hr", "+all", "v=spf1 +all", D]) assert.ok(parseSource(x, D).error, x);
  assert.deepEqual(parseSource("185.62.73.10", D).terms, ["ip4:185.62.73.10"]);
  assert.deepEqual(parseSource("2a00:1450:4001::1/64", D).terms, ["ip6:2a00:1450:4001::1/64"]);
  assert.deepEqual(parseInclude("v=spf1 include:spf.servis.com ip4:8.8.8.8 +all", D).terms, ["include:spf.servis.com", "ip4:8.8.8.8"]);
  // Even unchecked terms cannot get a second "all" or a broken entry into the record.
  assert.equal(spf([], { terms: ["+all", "include:<b>", "redirect=x.hr", "mx"] }).value, "v=spf1 mx ~all");
});

test("HTML inside a TXT record never reaches the suggestion, and the page escapes what it shows", () => {
  const html = "<img/src=x/onerror=alert(1)>";
  const s = spf(`v=spf1 include:${html} a:"><script> mx ~all`), d = dmarc(`v=DMARC1; p=none; rua=mailto:a@primjer.hr,${html}; x=${html}; ${html}`);
  assert.equal(s.value, "v=spf1 mx ~all");
  assert.equal(d.value, "v=DMARC1; p=none; rua=mailto:a@primjer.hr");
  assert.deepEqual(spfTerms([`v=spf1 include:${html} mx`]).map((x) => x.text), ["mx"]);
  const js = pageFor("en").match(/<script type="module">([\s\S]*?)<\/script>/)[1];
  assert.match(js, /const tn = \(n\) => esc\(/);
  assert.match(js, /<code class="rec mono">' \+ esc\(r\.value\)/);
});

test("detected services are a proposal, without those the record already has", () => {
  const got = detectServices({ provider: "Zoho Mail", senders: ["Google Workspace"], selectors: ["resend", "selector1"], records: ["v=spf1 include:_spf.google.com ~all"] });
  assert.deepEqual(got.sort(), ["resend", "zoho"]);
});

test("every service has a source, every note both languages, and each include is recognised", () => {
  for (const s of SERVICES) {
    assert.match(s.source, /^https:\/\//, s.id);
    assert.ok(["include", "own", "ask"].includes(s.how) && (s.how === "include") === !!s.include, s.id);
    if (s.include) assert.ok(s.find.test(s.include) && !parseSpf("v=spf1 include:" + s.include)[0].bad, s.id);
  }
  const notes = [spf(["v=spf1 +all ptr a a:x", "v=spf1 redirect=a.hr"], { services: SERVICES.map((s) => s.id), terms: ["mx"] }), dmarc(["v=dmarc1; pct=5; sp=none", "v=DMARC1; p=reject"], { address: "a@b.net" })].flatMap((r) => r.notes);
  assert.ok(notes.length > 10);
  for (const n of notes) assert.ok(n.hr && n.en && n.hr !== n.en && !/[čćžšđ„]/i.test(n.en), n.code);
});
