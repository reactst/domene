// Usage: node cli.js example.com   |   node cli.js --version
import { lookup } from "./src/lookup.js";
import { nodeOptions } from "./src/node-options.js";
import { VERSION } from "./src/version.js";

const domain = process.argv[2];
if (domain === "--version" || domain === "-v") { console.log(VERSION); process.exit(0); }
if (!domain) { console.error("Usage: node cli.js example.com"); process.exit(1); }
try {
  console.log(JSON.stringify(await lookup(domain, { ...nodeOptions(), env: process.env, noncommercial: process.env.NONCOMMERCIAL_SOURCES === "1" }), null, 2));
} catch (e) {
  console.error(e.message); process.exit(1);
}
