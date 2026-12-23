import test from "node:test";
import assert from "node:assert/strict";
import { isTrap, tarpitResponse } from "../src/tarpit.js";

test("tarpit catches scanner paths and leaves the site's own paths alone", () => {
  for (const p of ["/.env", "/.env.local", "/api/.env", "/.git/config", "/wp-config.php", "/blog/wp-admin/", "/xmlrpc.php",
    "/phpinfo.php", "/.aws/credentials", "/backup.zip", "/dump.sql", "/docker-compose.yml", "/%2Eenv", "//.env", "/id_rsa"]) assert.ok(isTrap(p), p);
  for (const p of ["/", "/api", "/api/server", "/m/lib.js", "/terms", "/uvjeti", "/robots.txt", "/sitemap.xml", "/favicon.ico",
    "/.well-known/security.txt", "/.well-known/assetlinks.json", "/environment"]) assert.ok(!isTrap(p), p);
});

test("tarpit answers 404 with harmless, unindexed text", async () => {
  const r = tarpitResponse({}, { step: 1, maxMs: 200 });
  assert.equal(r.status, 404);
  assert.equal(r.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.match(r.headers.get("cache-control"), /no-store/);
  const t = await r.text();
  assert.match(t, /NICE TRY/);
  assert.ok(!/^[A-Z_]+=/m.test(t), "nothing shaped like KEY=value");
});
