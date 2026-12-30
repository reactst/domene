import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { scanLines, SCAN_SOURCES } from "../src/scan.js";
import { BROWSER_MODULES } from "../src/modules.js";
import { createApp, memoryLimiter, memoryCache } from "../src/app.js";

const texts = (...a) => scanLines(...a).map((l) => l.text);

test("the scan log says only what the sources answered", () => {
  assert.deepEqual(texts("server", { registry: { registrar: "R", created: "2001-01-13T00:00:00Z" }, web: { reachable: false } }, true),
    ["Registrar: R", "Registered 2001-01-13", "The site does not answer"]);
  // No list answered: that must not read as "not on a blocklist".
  assert.ok(!texts("server", { registry: {}, web: {}, reputation: { sources: { a: { checked: false } } } }, true).join().includes("blocklist"));
  assert.ok(scanLines("server", { reputation: { listed_in: ["X"] } }, true)[0].bad);
  assert.deepEqual(texts("subs", { total: 3, live_count: 2, checked: 3 }, false), ["Poddomene: 3, aktivno 2 od 3 provjerenih"]);
});

test("a source that failed or sent nothing is logged as no data", () => {
  for (const key of SCAN_SOURCES) for (const v of [{ error: "x" }, key === "hosting" ? [] : {}]) {
    if ((key === "dns" || key === "subs") && !v.error) continue;
    const lines = scanLines(key, v, true);
    assert.ok(lines.length === 1 && lines[0].bad && /no data$/.test(lines[0].text), key);
  }
});

test("the browser modules are published by the Worker, and the typefaces are served", async () => {
  const published = readFileSync(new URL("../src/.assetsignore", import.meta.url), "utf8");
  for (const m of BROWSER_MODULES) assert.ok(published.includes(`!${m}.js`), m);
  const app = createApp({ env: { TICKET_SECRET: "test" }, limiter: memoryLimiter(), cache: memoryCache(), readModule: async () => new Response("") });
  for (const f of ["vt323", "vt323-hr", "matrix", "matrix-bold"]) {
    const res = await app(new Request(`https://tool.example/font/${f}.woff2`));
    assert.equal(res.headers.get("content-type"), "font/woff2");
    assert.equal(Buffer.from(await res.arrayBuffer()).toString("latin1", 0, 4), "wOF2");
  }
});
