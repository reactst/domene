// Cloudflare Worker: same routes as server.js (/, /api, /api/server, /api/cors, /m/<module>.js).
import { connect } from "cloudflare:sockets";
import { createApp, memoryLimiter, memoryCache, ipTag } from "./app.js";
import { BROWSER_DOH } from "./parts.js";

async function whoisWorker(server, query) {
  const sock = connect({ hostname: server, port: 43 });
  const w = sock.writable.getWriter();
  await w.write(new TextEncoder().encode(query + "\r\n"));
  w.releaseLock();
  const reader = sock.readable.getReader();
  const dec = new TextDecoder();
  let text = "";
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const { value, done } = await reader.read();
    if (done) break;
    text += dec.decode(value, { stream: true });
  }
  await sock.close().catch(() => {});
  return text;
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
      // One line per API call for Workers Logs: the domain checked and the visitor's IP as ipTag
      // (keyed HMAC of the IPv4 address or IPv6 /64 and the UTC date; the address cannot be read back).
      // Invocation logs stay off in wrangler.toml, because they store the raw IP in cf-connecting-ip.
      const domain = String(url.searchParams.get("domena") || url.searchParams.get("domain") || "").trim().toLowerCase().slice(0, 253);
      const salt = env.IP_SALT || env.TICKET_SECRET || env.TURNSTILE_SECRET;
      console.log({ path: url.pathname, domain, ip: salt ? await ipTag(salt, ip) : "no-salt", status: res.status });
    }
    return res;
  },
};
