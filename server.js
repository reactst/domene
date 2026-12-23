// Local / self-hosted server: node server.js → http://localhost:8787
// Routes and protections are in src/app.js. Settings come from environment variables
// (API_KEYS, TURNSTILE_SITE_KEY, TURNSTILE_SECRET, TICKET_SECRET, LIMIT_PER_MINUTE, LIMIT_PER_DAY,
// LIMIT_GLOBAL_PER_MINUTE, TRUST_PROXY=1 when running behind a reverse proxy that appends to X-Forwarded-For).
import http from "node:http";
import { readFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { createApp, memoryLimiter, memoryCache } from "./src/app.js";
import { nodeOptions } from "./src/node-options.js";

const PORT = Number(process.env.PORT || 8787);
const env = process.env;

const app = createApp({
  env,
  lookupOpts: nodeOptions(),
  limiter: memoryLimiter({ perMinute: Number(env.LIMIT_PER_MINUTE || 10), perDay: Number(env.LIMIT_PER_DAY || 100),
    globalPerMinute: Number(env.LIMIT_GLOBAL_PER_MINUTE || 30) }),
  cache: memoryCache(),
  readModule: async (name) => new Response(await readFile(new URL(`./src/${name}.js`, import.meta.url)), {
    headers: { "content-type": "text/javascript; charset=utf-8", "x-content-type-options": "nosniff", "cache-control": "public, max-age=300" },
  }),
});

http.createServer(async (req, res) => {
  // The trusted proxy appends the address it saw as the LAST entry; anything before it comes from the
  // client and could be forged to get fresh limits on every request.
  const ip = (env.TRUST_PROXY === "1" && String(req.headers["x-forwarded-for"] || "").split(",").pop().trim()) || req.socket.remoteAddress;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
  try {
    const out = await app(new Request(`http://${req.headers.host || "localhost"}${req.url}`, { method: req.method, headers }), { ip });
    res.writeHead(out.status, Object.fromEntries(out.headers));
    if (out.body && req.method !== "HEAD") {
      const body = Readable.fromWeb(out.body);
      res.on("close", () => body.destroy()); // stop a slow (tarpit) body when the client hangs up
      body.pipe(res);
    } else res.end();
  } catch (e) {
    res.writeHead(500, { "content-type": "text/plain" }); res.end("Greška");
  }
}).listen(PORT, () => console.log(`http://localhost:${PORT}`));
