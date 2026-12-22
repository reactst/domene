// Cloudflare Worker: same routes as server.js (/, /api, /api/server, /api/cors, /m/<module>.js).
import { connect } from "cloudflare:sockets";
import { createApp, memoryLimiter, memoryCache } from "./app.js";
import { BROWSER_DOH } from "./parts.js";
import { normalizeDomain } from "./report.js";

async function whoisWorker(server, query) {
  const sock = connect({ hostname: server, port: 43 });
  const talk = async () => {
    const w = sock.writable.getWriter();
    await w.write(new TextEncoder().encode(query + "\r\n"));
    w.releaseLock();
    const reader = sock.readable.getReader();
    const dec = new TextDecoder();
    let text = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return text + dec.decode();
      text += dec.decode(value, { stream: true });
    }
  };
  // The limit covers connecting, writing and every read, so a silent server cannot hold up the check.
  let timer;
  const limit = new Promise((_, no) => { timer = setTimeout(() => no(new Error("WHOIS timeout")), 8000); });
  const talking = talk();
  talking.catch(() => {}); // closing the socket below rejects it after a timeout
  try { return await Promise.race([talking, limit]); }
  finally { clearTimeout(timer); sock.close().catch(() => {}); }
}

// Limits:
// - RL_MINUTE: per visitor per minute (rate-limiting binding; counted per Cloudflare location).
// - RL_GLOBAL: all visitors together per minute, so many addresses at once still hit a ceiling and the
//   Worker cannot be used to flood WHOIS servers and the other sources.
// - LIMITS KV: per visitor per day (approximate: KV is eventually consistent). If KV fails, for example
//   when its daily write quota is used up, the check goes on under the per-minute limits instead of the
//   whole tool going down.
// Without the bindings an in-memory limiter per Worker instance is used, which is weaker.
function workerLimiter(env) {
  const fallback = memoryLimiter({ perMinute: Number(env.LIMIT_PER_MINUTE || 10), perDay: Number(env.LIMIT_PER_DAY || 100) });
  if (!env.RL_MINUTE) return fallback;
  const perDay = Number(env.LIMIT_PER_DAY || 100);
  return async (key, { daily = true, global = true } = {}) => {
    const { success } = await env.RL_MINUTE.limit({ key });
    if (!success) return { ok: false, reason: "minuta", retryAfter: 60 };
    if (global && env.RL_GLOBAL && !(await env.RL_GLOBAL.limit({ key: "all" })).success) return { ok: false, reason: "zauzeto", retryAfter: 60 };
    if (daily && env.LIMITS) {
      try {
        const k = `d:${new Date().toISOString().slice(0, 10)}:${key}`;
        const n = Number(await env.LIMITS.get(k)) || 0;
        if (n >= perDay) return { ok: false, reason: "dan", retryAfter: 3600 };
        await env.LIMITS.put(k, String(n + 1), { expirationTtl: 172800 });
      } catch (e) { console.warn("LIMITS KV:", e.message); }
    }
    return { ok: true };
  };
}

// Cache API, keyed by path + normalized domain (built by app.js).
const workerCache = {
  async get(k) {
    const hit = await caches.default.match(`https://cache.tko-stoji-iza-domene/${encodeURIComponent(k)}`);
    return hit ? hit.json() : null;
  },
  put(k, v, seconds) {
    return caches.default.put(`https://cache.tko-stoji-iza-domene/${encodeURIComponent(k)}`,
      new Response(JSON.stringify(v), { headers: { "content-type": "application/json", "cache-control": `public, max-age=${seconds}` } }));
  },
};

let app = null;
export default {
  async fetch(request, env, ctx) {
    app ||= createApp({
      env,
      lookupOpts: { whois: whoisWorker, env, dohUrl: BROWSER_DOH },
      limiter: workerLimiter(env),
      cache: env.NO_CACHE ? memoryCache() : workerCache,
      readModule: (name) => env.ASSETS.fetch(new URL(`/${name}.js`, request.url)),
    });
    const ip = request.headers.get("cf-connecting-ip") || "?";
    const res = await app(request, { ip, waitUntil: (p) => ctx.waitUntil(p) });
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api")) {
      // One line per API call for Workers Logs: the domain checked, and nothing about who checked it (the
      // privacy notice promises that). Text that is not a domain is not logged, since it could be anything.
      // Invocation logs stay off in wrangler.toml, because they store the raw IP in cf-connecting-ip.
      let domain = null;
      try { domain = normalizeDomain(url.searchParams.get("domena") || url.searchParams.get("domain")); } catch { /* not a domain */ }
      console.log({ path: url.pathname, domain, status: res.status });
    }
    return res;
  },
};
