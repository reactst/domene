// Node transport for the user's target site: one HTTP hop whose DNS lookup refuses private
// addresses, so a domain pointing at 127.0.0.1, 10.x or 169.254.169.254 cannot reach internal
// services (checked at connect time, so DNS rebinding does not help either).
import http from "node:http";
import https from "node:https";
import dns from "node:dns";
import zlib from "node:zlib";
import { Readable, pipeline } from "node:stream";
import { isPublicIp } from "./netguard.js";

export function guardedLookup(hostname, options, cb) {
  if (typeof options === "function") { cb = options; options = {}; }
  dns.lookup(hostname, { ...options, all: true }, (err, addrs) => {
    if (err) return cb(err);
    const bad = addrs.find((a) => !isPublicIp(a.address));
    if (bad) return cb(Object.assign(new Error(`Blokirano: ${hostname} vodi na privatnu adresu`), { code: "EBLOCKED" }));
    if (options.all) cb(null, addrs);
    else cb(null, addrs[0].address, addrs[0].family);
  });
}

const DECODERS = { gzip: () => zlib.createGunzip(), "x-gzip": () => zlib.createGunzip(), deflate: () => zlib.createInflate(), br: () => zlib.createBrotliDecompress() };

export function nodeTargetTransport(url, init = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const mod = u.protocol === "https:" ? https : http;
    const req = mod.request(u, {
      method: init.method || "GET",
      headers: { "accept-encoding": "gzip, deflate, br", ...(init.headers || {}) },
      lookup: guardedLookup, signal: init.signal,
    }, (res) => {
      const headers = new Headers();
      for (let i = 0; i < res.rawHeaders.length; i += 2) { try { headers.append(res.rawHeaders[i], res.rawHeaders[i + 1]); } catch { /* invalid header */ } }
      const status = res.statusCode >= 200 && res.statusCode <= 599 ? res.statusCode : 502;
      const noBody = [204, 205, 304].includes(status) || init.method === "HEAD";
      const dec = DECODERS[(res.headers["content-encoding"] || "").toLowerCase()];
      const stream = dec && !noBody ? pipeline(res, dec(), () => {}) : res; // pipeline also closes the socket when the reader stops early
      if (noBody) res.resume();
      resolve(new Response(noBody ? null : Readable.toWeb(stream), { status, statusText: res.statusMessage, headers }));
    });
    req.on("error", reject);
    req.end();
  });
}
