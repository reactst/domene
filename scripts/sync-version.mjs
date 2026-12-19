// Copies the version from package.json into src/version.js, which the Worker and the page import.
// Runs from the "version" script, so `npm version patch|minor|major` bumps both, commits and tags.
// With --check it only verifies they match (exit code 1 if not).
import { readFileSync, writeFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const file = new URL("../src/version.js", import.meta.url);
const src = readFileSync(file, "utf8");
const current = src.match(/VERSION = "([^"]+)"/)?.[1];
if (process.argv.includes("--check")) {
  if (current !== pkg.version) { console.error(`src/version.js has ${current}, package.json has ${pkg.version}`); process.exit(1); }
  console.log(`version ${pkg.version}`);
} else {
  writeFileSync(file, src.replace(/VERSION = "[^"]+"/, `VERSION = "${pkg.version}"`));
  console.log(`src/version.js -> ${pkg.version}`);
}
