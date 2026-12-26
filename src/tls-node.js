import tls from "node:tls";
import { guardedLookup } from "./node-target.js";

// Reads the live certificate a server presents on port 443 (Node only).
// Verification does not stop the connection on purpose: the report must also show expired, self-signed and
// mismatched certificates. The result of the check is returned as `authorized`, and no data is sent or read.
export function tlsNode(host, timeoutMs = 7000) {
  return new Promise((resolve, reject) => {
    const sock = tls.connect({ host, port: 443, servername: host, rejectUnauthorized: false, lookup: guardedLookup }, () => {
      const c = sock.getPeerCertificate();
      const out = {
        issuer: c.issuer?.O || c.issuer?.CN || null,
        subject: c.subject?.CN || null,
        valid_from: c.valid_from ? new Date(c.valid_from).toISOString() : null,
        valid_to: c.valid_to ? new Date(c.valid_to).toISOString() : null,
        names: (c.subjectaltname || "").split(", ").map((s) => s.replace(/^DNS:/, "")).filter(Boolean),
        protocol: sock.getProtocol(),
        authorized: sock.authorized,
        authorizationError: sock.authorizationError ? String(sock.authorizationError) : null,
      };
      sock.end();
      resolve(out);
    });
    sock.setTimeout(timeoutMs, () => { sock.destroy(); reject(new Error("TLS timeout")); });
    sock.on("error", reject);
  });
}
