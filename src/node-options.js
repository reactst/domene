// Runtime pieces for Node: WHOIS over TCP, live TLS certificate, system resolver (for Spamhaus)
// and DoH by IP address (works even where DoH hostnames are blocked).
import { promises as sysdns } from "node:dns";
import { whoisNode } from "./whois-node.js";
import { tlsNode } from "./tls-node.js";
import { setTargetTransport } from "./lib.js";
import { nodeTargetTransport } from "./node-target.js";

// In Node, requests to the user's target go through the transport that refuses private addresses.
setTargetTransport(nodeTargetTransport);

export const nodeOptions = () => ({
  whois: whoisNode,
  tls: tlsNode,
  resolve4: (name) => sysdns.resolve4(name),
  dohUrl: process.env.DOH_URL || "https://1.1.1.1/dns-query",
  env: process.env,
});
