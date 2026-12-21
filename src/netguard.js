// Which addresses the server may contact on behalf of a user (SSRF protection).
// Runtime-neutral: used by the redirect check in lib.js and by the Node DNS hook.

const V4_BLOCKED = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
];
const v4int = (ip) => ip.split(".").reduce((a, o) => a * 256 + Number(o), 0);
const isV4 = (s) => /^\d{1,3}(\.\d{1,3}){3}$/.test(s) && s.split(".").every((o) => Number(o) <= 255);

function v4Public(ip) {
  const n = v4int(ip);
  return !V4_BLOCKED.some(([base, bits]) => {
    const size = 2 ** (32 - bits), start = v4int(base);
    return n >= start && n < start + size;
  });
}

// Expands an IPv6 address to 8 numbers (handles "::" and an embedded IPv4 tail).
export function v6parts(ip) {
  let s = ip.toLowerCase().replace(/^\[|\]$/g, "").split("%")[0];
  const tail = s.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (tail) {
    const n = v4int(tail[1]);
    s = s.slice(0, -tail[1].length) + `${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`;
  }
  const [head, rest] = s.split("::");
  const h = head ? head.split(":") : [], r = rest !== undefined && rest ? rest.split(":") : [];
  const fill = rest !== undefined ? Array(8 - h.length - r.length).fill("0") : [];
  const parts = [...h, ...fill, ...r].map((x) => parseInt(x || "0", 16));
  return parts.length === 8 && parts.every((x) => x >= 0 && x <= 0xffff) ? parts : null;
}

function v6Public(ip) {
  const p = v6parts(ip);
  if (!p) return false;
  const v4tail = `${p[6] >> 8}.${p[6] & 255}.${p[7] >> 8}.${p[7] & 255}`;
  if (p.slice(0, 6).every((x) => x === 0)) return p[6] === 0 && p[7] <= 1 ? false : v4Public(v4tail); // ::, ::1, ::a.b.c.d
  if (p.slice(0, 5).every((x) => x === 0) && p[5] === 0xffff) return v4Public(v4tail); // ::ffff:a.b.c.d
  if (p[0] === 0x64 && p[1] === 0xff9b) return v4Public(v4tail); // NAT64
  if ((p[0] & 0xfe00) === 0xfc00) return false; // fc00::/7 unique local
  if ((p[0] & 0xffc0) === 0xfe80) return false; // fe80::/10 link local
  if ((p[0] & 0xff00) === 0xff00) return false; // multicast
  if (p[0] === 0x2001 && p[1] === 0x0db8) return false; // documentation
  if (p[0] === 0x2002) return v4Public(`${p[1] >> 8}.${p[1] & 255}.${p[2] >> 8}.${p[2] & 255}`); // 6to4
  return true;
}

export const isIpLiteral = (host) => isV4(host) || host.includes(":");
export const isPublicIp = (ip) => (isV4(ip) ? v4Public(ip) : v6Public(ip));

// Throws if the server must not open this URL: other schemes, non-web ports, private IP literals
// and local-only names. Names that resolve to private addresses are caught by the DNS hook (Node);
// Cloudflare Workers cannot reach private networks at all.
export function checkTargetUrl(u) {
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error(`Blokirano: protokol ${u.protocol}`);
  if (u.port && u.port !== "80" && u.port !== "443") throw new Error(`Blokirano: port ${u.port}`);
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (isIpLiteral(host) ? !isPublicIp(host) : /(^|\.)(localhost|local|internal|intranet|lan|home\.arpa)$/.test(host) || !host.includes(".")) {
    throw new Error(`Blokirano: ${host} nije javna adresa`);
  }
}
