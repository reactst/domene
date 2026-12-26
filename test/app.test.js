import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { createApp, memoryLimiter, memoryCache } from "../src/app.js";
import { pageFor } from "../src/page.js";
import { VERSION } from "../src/version.js";

const app = createApp({ env: { TICKET_SECRET: "test" }, limiter: memoryLimiter(), cache: memoryCache(), readModule: async () => new Response("") });
const get = (path) => app(new Request("https://tool.example" + path), { ip: "192.0.2.1" });

test("robots, sitemap, icon and page metadata use the site's own address", async () => {
  assert.match(await (await get("/robots.txt")).text(), /Sitemap: https:\/\/tool\.example\/sitemap\.xml/);
  assert.match(await (await get("/sitemap.xml")).text(), /<loc>https:\/\/tool\.example\/\?lang=hr<\/loc>/);
  assert.equal((await get("/favicon.ico")).headers.get("content-type"), "image/svg+xml");
  for (const [path, canonical] of [["/?lang=hr", "/?lang=hr"], ["/?lang=en", "/?lang=en"], ["/terms", "/terms"], ["/uvjeti", "/uvjeti"]]) {
    const html = await (await get(path)).text();
    assert.ok(html.includes(`rel="canonical" href="https://tool.example${canonical}"`), path);
    assert.ok(!html.includes("__ORIGIN__"), path);
  }
});

test("no advertising; the page says what is kept; the field has a label", () => {
  for (const [lang, kept] of [["hr", "Čuvamo samo domene"], ["en", "We keep only the domains"]]) {
    const html = pageFor(lang);
    assert.ok(!/JAVITE SE|CONTACT GINTECH|gintech\.hr\/kontakt/.test(html));
    assert.ok(html.includes(kept));
    assert.match(html, /<input id="d" aria-label="/);
    assert.match(html, /role="status"/);
  }
});

test("the page script parses, keeps the form on the page, and has English for its own texts", () => {
  const js = pageFor("en").match(/<script type="module">([\s\S]*?)<\/script>/)[1];
  assert.doesNotThrow(() => new Function(js.replace(/^import .*$/gm, "").replace(/^/, "return async () => {") + "}"));
  assert.match(js, /addEventListener\("submit", \(e\) => \{\s*e\.preventDefault\(\)/);
  const en = js.slice(js.indexOf("const EN = {"), js.indexOf("const FORMS"));
  // Texts with Croatian letters; the rest are mostly names that are the same in both languages.
  const missing = [...js.matchAll(/\bt\("([^"]*[čćžšđ][^"]*)"/gi)].map((m) => m[1]).filter((k) => !en.includes(JSON.stringify(k) + ":"));
  assert.deepEqual(missing, []);
});

test("the API stays closed without a key or ticket", async () => {
  assert.equal((await get("/api?domena=example.com")).status, 401);
  assert.equal((await get("/api/server?domena=example.com")).status, 403);
  assert.equal((await get("/api/net?domena=example.com")).status, 403);
});

test("the Worker logs the domain and nothing about the visitor", async () => {
  registerHooks({ resolve: (s, c, next) => (s === "cloudflare:sockets" ? { url: "data:text/javascript,export const connect=()=>{}", shortCircuit: true } : next(s, c)) });
  const { default: worker } = await import("../src/worker.js");
  const lines = [], log = console.log;
  console.log = (x) => lines.push(x);
  try {
    for (const q of ["Example.COM", "ivan@example.com, moj mail"]) {
      await worker.fetch(new Request("https://tool.example/api?domena=" + encodeURIComponent(q), { headers: { "cf-connecting-ip": "198.51.100.7" } }), { NO_CACHE: "1", TICKET_SECRET: "test" }, { waitUntil() {} });
    }
  } finally { console.log = log; }
  assert.deepEqual(lines, [{ path: "/api", domain: "example.com", status: 401 }, { path: "/api", domain: null, status: 400 }]);
  assert.equal(VERSION.split(".").length, 3);
});
