# Who is behind a domain? (Tko stoji iza domene?)

Enter a domain and the tool checks public sources and returns a structured report: a summary, a security grade from A to F,
findings ranked by severity, and all the raw data as JSON and as a web page. It runs at [domene.gintech.hr](https://domene.gintech.hr).

The current version is 1.6.1. [CHANGELOG.md](CHANGELOG.md) lists the changes.

## What it checks

| Area | Data | Source |
|---|---|---|
| Domain | registrar, dates, owner (if public), transfer lock, hold and deletion status, DNSSEC | RDAP (IANA bootstrap, plus the official servers of .rs, .de, .ch and .li); WHOIS for .hr (whois.dns.hr) |
| Who is behind it | company name, OIB (validated by its check digit), address, emails, phones, social profiles | home page + contact/imprint/about pages, JSON-LD |
| Official records | active EU VAT number with the registered name and address (legal entities only), LEI and BIC, link to the register of sole traders | EU VIES, GLEIF |
| Email | provider, SPF with its DNS-lookup count (max 10), DMARC, DKIM, MTA-STS, TLS-RPT, BIMI logo and VMC, DANE and reverse DNS (PTR) for the main mail server, null MX, who receives the DMARC reports, who may send on the domain's behalf | DNS |
| DNS | name servers, CAA, DNSSEC, HTTPS record (HTTP/3, ECH), service verifications (Google, Meta, Microsoft…) | DNS over HTTPS |
| Subdomains | which names from the CT logs still exist, and CNAMEs whose target is gone (possible takeover) | CT logs, DNS |
| SSL | issuer, expiry, protocol, wildcard, every subdomain in the CT logs | live TLS connection (Node), Certspotter, crt.sh when Certspotter is unavailable |
| Server | ASN, network owner, country, CDN, route origin (RPKI), abuse contact, network type and exchanges (CIX first), IPv4 and IPv6; open ports, known CVEs and those exploited in the wild, other domains on the same IP | Team Cymru, RIR RDAP, RIPEstat, PeeringDB, CISA KEV; Shodan InternetDB and HackerTarget only with `NONCOMMERCIAL_SOURCES` |
| Website | technologies (CMS, analytics, chat, payments, cookies…), outdated WordPress/PHP/jQuery, security headers, HTTPS redirect | the site itself, api.wordpress.org, endoflife.date |
| Standards and reputation | security.txt, verified Android/iOS apps, HSTS preload, MDN HTTP Observatory grade, Tranco rank, green hosting; links to urlscan.io and, for .hr, the HAW web archive | the site's /.well-known files, hstspreload.org, MDN, Tranco, Green Web Foundation |
| History | first and last snapshot of the site | Wayback Machine |
| Reputation | phishing, malware and botnet lists, hijacked networks | Phishing Army, Spamhaus (DBL/ZEN and DROP), Google Safe Browsing, URLhaus and Feodo Tracker only with `NONCOMMERCIAL_SOURCES` |

## Fixing SPF and DMARC

When a check finds a missing or weak SPF or DMARC record, "Fix" next to the finding opens a generator in the Email section. It starts from the domain's current records and shows a corrected one to copy, with the record type, the host name and one sentence for each change. You add the record yourself at your DNS provider.

- You confirm which services send mail. What the check found is only a starting point, and the SPF record appears once you confirm that the list is complete.
- SPF: there is always exactly one record, and several are merged. Existing entries stay unless you switch them off, `+all` and `?all` become `~all`, and `-all` stays. The tool counts the DNS lookups, warns above 10, and warns about an include that has no SPF record.
- DMARC: a new record starts at `p=none` with a reporting address you enter. An existing policy is never weakened, and it goes up one step at a time (none, quarantine, reject), only after you confirm that you have reviewed the reports. If `_dmarc` is a CNAME, the policy belongs to that provider and no record is offered.
- `v=spf1 -all` and `p=reject` for a domain without mail are offered only after you confirm that nothing sends mail from it.

The rules are in `src/mailfix.js`, which makes no requests, and follow RFC 7208 (SPF), RFC 9989 (DMARC) and RFC 9990 (reports to another domain). Everything runs in the browser. The only requests are DNS lookups to the resolver the check already uses, including lookups of an include you type in. The reporting address is not sent or stored.

Include values come from each service's own documentation; the links are in `SERVICES` in `src/mailfix.js`. Check them again when you add a service or when one changes its instructions:

| In the domain's own SPF record | Services |
|---|---|
| a fixed include | Fastmail, GoDaddy, Google Workspace, Hostinger, iCloud, Mailgun, Microsoft 365, MXroute, OVH, Proton Mail, Purelymail |
| nothing, because returned mail goes to the service's own domain or a subdomain | Amazon SES, Brevo, Mailchimp, Resend, SendGrid |
| a value copied from the account, because it differs by account or data centre | HubSpot, Zoho Mail |

## The look

The retro terminal theme is in `src/theme.js` and applies to screens only, so the PDF has a layout of its own. The scan console (`src/scan.js`) shows only real steps and answers, and never delays the report. The display typeface is [VT323](https://fonts.google.com/specimen/VT323) (SIL Open Font License 1.1), embedded in `src/font.js`.

## Saving a report as PDF

"Save as PDF" opens the browser's print window, where you choose "Save as PDF" as the printer. A print stylesheet lays the whole report out as a dot matrix printout, with every section open, and leaves out the logo, the form, the generator and the JSON. The title is "Domain check for: <domain>", and each page ends with "report by domene.gintech.hr". Chrome and Edge also draw the green bar paper and page numbers, and leave out their own date and address lines; other browsers print on plain paper. The typeface (`src/matrix-font.js`) is made from VT323 by `scripts/make-matrix-font.py`.

## Running it

```powershell
node cli.js example.com
```

```powershell
node server.js
```

The web interface is at http://localhost:8787. The CLI calls the lookup code directly instead of the API, so it needs no key. `node cli.js --version` prints the version.

## Language

Visitors from Croatia, Bosnia and Herzegovina, Montenegro and Serbia (Cloudflare `cf.country`) get the page in Croatian, as does anyone whose browser lists Croatian, Bosnian, Serbian or Montenegrin first. Everyone else gets English. `?lang=hr` or `?lang=en` overrides this, and the button at the top right switches language. Findings, the summary and error messages follow the page's language. `/api` answers in Croatian unless you add `&lang=en`.

## Where each check runs

The page splits the work so that outside services never see the visitor's IP address.

The browser only does DNS lookups: the domain's records, and which subdomains from the CT logs still exist. It sends them only to Cloudflare's resolver (`cloudflare-dns.com`, `1.1.1.1`). A check takes 50 to 90 of these lookups, more than the 50 outgoing requests a Worker may make per request on the free plan.

The server does everything else:

- `/api/server` runs WHOIS (.hr), the analysis of the site itself, the live TLS check, Wayback and the blocklists. The keys for those services stay on the server.
- `/api/net` asks Certspotter, the IP owner's registry (RIR RDAP, Team Cymru), Shodan InternetDB and HackerTarget, in 7 to 15 outgoing requests.

`BROWSER_CHECKS = "1"` switches back to the old split, where the browser calls Certspotter, the registries, Shodan, HackerTarget and Google DNS itself. Each visitor then uses their own share of those services' limits, but the services see the visitor's IP address, and Shodan, SSLMate and HackerTarget have no confirmed legal basis for transfers from the EU. The note on the page changes with the setting; the privacy notice on gintech.hr does not. Before turning it on, redo the legitimate interest assessment and update that section.

| Route | Returns | Who may call it |
|---|---|---|
| `/api/start?domena=x` | only the `server_ticket` and `cors_ticket`; the per-minute, daily and global limits are counted here | passed Turnstile (`x-turnstile` header) or an API key |
| `/api/server?domena=x` | the server part, called by the page | `server_ticket` (3 minutes, that domain only) or an API key |
| `/api/net?domena=x` | certificates and hosting, called by the page | `cors_ticket` or an API key |
| `/api/cors?domena=x` | the whole CORS part on the server; the page uses it when DNS over HTTPS is blocked in the browser | `cors_ticket` or an API key |
| `/api?domena=x` | the full report (the server does everything), for outside use; no phone numbers or personal email addresses | API key only (`x-api-key` header) |
| `/uvjeti`, `/terms` | terms of use (HR / EN, `?lang=` switches language) | anyone |
| `/privatnost`, `/privacy` | 301 to the operator's privacy notice (`privacy_hr` / `privacy_en` in `src/operator.js`) | anyone |
| `/m/<module>.js` | modules for the browser (`lib`, `netguard`, `dnsinfo`, `mailfix`, `hosting`, `certs`, `subdomains`, `parts`, `report`) | anyone |

Each section appears as soon as its data arrives, and the grade appears once every part is in. The server and the browser use the same code (`src/report.js`) to work out the grade and findings.

## Abuse protection

The routes and protections are in `src/app.js`, which the Node server and the Worker share.

- Each IP address gets 10 checks a minute and 100 a day (`LIMIT_PER_MINUTE`, `LIMIT_PER_DAY`). An API key has the same limits, counted per key. Over the limit, the API returns 429 with `Retry-After`. All visitors together get 30 checks a minute (`RL_GLOBAL` on the Worker, `LIMIT_GLOBAL_PER_MINUTE` on the Node server).
- IPv6 addresses are counted per /64 block, so moving to another address in the same block does not reset the limits.
- `RL_GLOBAL` caps all visitors together at 30 checks a minute per Cloudflare location, so many different addresses still cannot use the tool to flood WHOIS servers and the other sources.
- Calls made with a ticket count towards the per-minute limit, so a ticket is not a free pass for its 3 minutes.
- If KV fails, for example when the daily write quota runs out, checks carry on under the per-minute limits and the tool stays up.
- Cloudflare Turnstile checks that the visitor is not a bot and is usually invisible. It is on when `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET` are set.
- `API_KEYS` holds the API keys, separated by commas, each at least 16 characters long. Without it, `/api` is off.
- The API sends no CORS headers, so other sites cannot call it from their pages.
- Results are cached for 15 minutes per domain. `GINTECH.hr`, `www.gintech.hr` and the same address with extra parameters all hit the same entry.
- To prevent SSRF, the server opens only http and https on ports 80 and 443 and refuses private and reserved addresses (127.x, 10.x, 172.16–31.x, 192.168.x, 169.254.x and their IPv6 equivalents). It checks again on every redirect and, in the Node version, at connect time, which also stops DNS rebinding.
- The server reads at most 600 KB of a site and then cuts the download off.
- The page is served with CSP, `X-Frame-Options`, `nosniff` and HSTS.
- Tarpit (`src/tarpit.js`, off with `TARPIT=0`): bots probing for `/.env`, `/.git/config`, `/wp-config.php`, `/phpinfo.php` and similar paths get a 404 whose text drips out a few characters every 2.5 seconds for up to 10 minutes. The tool has none of these files, so only scanners ever ask. To keep the trap from harming the domain, it always answers 404, so no scanner lists it as a leaked `.env`. Its text is plain junk, with nothing shaped like a key or password. It never touches `/.well-known/`, and it sends `noindex` and `no-store`. Each Worker instance holds at most 200 trapped connections; past that, bots get a quick 404. Right after the first wait it tells AI agents in one line that this is a honeypot with no secrets. It gives them no instructions, so no prompt-injection detector has a reason to flag the domain.

To test Turnstile locally, use the `domene-zastita` configuration in `.claude/launch.json`. It uses Cloudflare's test keys, which always pass.

Behind a reverse proxy such as nginx, start the Node server with `TRUST_PROXY=1`. Otherwise every visitor shares the proxy's IP address and its limits. The server then takes the last address in `X-Forwarded-For`, the one the proxy added, so the proxy must append to that header (nginx: `$proxy_add_x_forwarded_for`). Without Turnstile keys the server logs a warning and anyone can start checks; set them before exposing it publicly.

## Data protection (GDPR)

The privacy notice for the tool on domene.gintech.hr is section 6 of [gintech.hr/privatnost](https://gintech.hr/privatnost#alat-domene) ([English](https://gintech.hr/privacy#alat-domene)). The footer and terms of use are in `src/legal.js`, and the privacy measures are in `src/privacy.js` and `src/app.js`.

- The limits count an HMAC of the IP address (IPv6 per /64), keyed with the `IP_SALT` secret (or `TICKET_SECRET`) and the date, and never store the address itself. API keys are stored the same way.
- Per-request Cloudflare logs are off (`[observability.logs] invocation_logs = false`), so no log holds an IP address. The Worker logs one line per API call with the path, the domain and the status, and nothing about the visitor. Workers Logs keeps it for up to 7 days.
- When a domain owner objects, add the domain to `OPTOUT_DOMAINS` in `wrangler.toml` and deploy. The tool then hides email addresses, phone numbers and profiles for that domain and its subdomains. The name, OIB and address stay, because the law requires businesses to publish them.
- `/api` returns only generic email addresses (info@, kontakt@…) and no phone numbers, and adds a `contacts_limited` field.
- Next to the grade, the page shows the date and time of the check and says the grade is an automated assessment, not a certificate, and may contain mistakes. The JSON's `napomena` field says the same.

If you change what the tool collects, where checks run or how long anything is kept, update the privacy notice as well.

## Running your own copy

`src/operator.js` holds the operator's details: business name, address, registration numbers, contact email, phone, and the links to the business details and the privacy notice. The footer, the terms of use and the note next to the grade all read from it. The published code ships it with placeholders; put your own details there.

Also change the terms of use in `src/legal.js`, the contact addresses in `NAPOMENA` and `NOTE_EN` in `src/report.js`, and the `UA` string in `src/lib.js`, which the tool sends to every site it checks. Write your own privacy notice and point `privacy_hr` and `privacy_en` at it. You are then the data controller for your copy.

## Optional free keys

Set these as environment variables locally, or as Worker secrets (`npx wrangler secret put NAME`):

- `GSB_API_KEY` for Google Safe Browsing (Google Cloud console, free)
- `ABUSECH_AUTH_KEY` for the URLhaus malware database (https://auth.abuse.ch/, free)

Both keys are used only together with `NONCOMMERCIAL_SOURCES = "1"` (next section). They stay on the server: no browser module reads them and they are never logged or returned. In the Google Cloud console, restrict the key to the Safe Browsing API only, so a leaked key cannot be used for anything else, and keep billing off on that project.

Google's rules for showing a Safe Browsing match are built in: the page and the findings call the site "possibly unsafe", not confirmed; they carry "Advisory provided by Google" with a link to Google's advisory and links to phishing and malware information; and a match is never cached longer than Google's `cacheDuration`. The tool uses the Safe Browsing v5 API (`urls:search`), with the key sent in a header, not in the URL.

## Data sources and licences

The free tiers of some sources allow only non-commercial use, so they are **off by default** in the code:

| Source | Free tier | What is lost when off |
|---|---|---|
| Shodan InternetDB | free for non-commercial use | open ports, known CVEs, software on the server |
| HackerTarget free API | free tier with a daily limit; commercial terms not confirmed | other domains on the same IP |
| Phishing Army | licence not confirmed (believed to be CC BY-NC 4.0) | phishing blocklist |
| Google Safe Browsing (v5) | non-commercial use only; Google points commercial users to Web Risk | Google's malware and phishing list |
| abuse.ch URLhaus | free under fair use; abuse.ch terms bar commercial use without a licence (Spamhaus) | malware URL database |
| Spamhaus DBL/ZEN (DNS) | free only for low-volume, non-commercial use | Spamhaus domain and IP lists |
| Spamhaus DROP | free list; treated as non-commercial to be safe | hijacked and criminal-run networks |
| abuse.ch Feodo Tracker | abuse.ch terms, as for URLhaus | botnet command-and-control servers |

`NONCOMMERCIAL_SOURCES = "1"` turns them on. The copy at domene.gintech.hr sets it in `wrangler.toml`: the tool is open source, free, and has no ads, no promotion of paid services, no paid plans and no paid API. If you run your own copy, set it only if your use is non-commercial too, or once you hold a commercial licence or written permission from each provider (Shodan membership or API plan, Spamhaus/abuse.ch commercial API, Google Web Risk). The page then shows "off: the source is free for non-commercial use only" in place of those results.

The other sources allow this use: RDAP and WHOIS of the registries (queried one domain at a time, on a user's request, without storing or bulk-collecting the data), DNS over HTTPS (Cloudflare), Certspotter (SSLMate free tier), Team Cymru and RIR RDAP, the Wayback Machine, endoflife.date, the WordPress.org API, IANA, EU VIES (the Commission's public VAT check), GLEIF (CC0), RIPEstat (free; the tool names itself with `sourceapp`), PeeringDB (anonymous lookups; concurrent ones for one AS share a request), CISA KEV (public domain), Tranco (research list, free), hstspreload.org, MDN HTTP Observatory, the Green Web Foundation API and crt.sh. urlscan.io and the HAW archive are only linked, not queried. The registries' RDAP terms (DENIC, SWITCH and others) allow technical and administrative lookups but not advertising; the tool asks about one domain at a time, when a user requests it, and stores nothing.

For a sole trader or a person, VIES returns the owner's own name and often a home address. The tool keeps only whether the VAT number is active and shows VIES's name and address for legal entities (d.o.o., d.d., institutions) only. Check each provider's terms again before you change what the tool asks them, and whenever you add a source.

Spamhaus only answers through a DNS resolver that is not public, such as your ISP's. It refuses queries over 1.1.1.1 or 8.8.8.8, and the tool reports that.

## Deploying to Cloudflare

1. Create a Turnstile widget in the Cloudflare dashboard (Turnstile → Add widget, with the tool's domain). You get a site key and a secret.
2. Put the site key in `wrangler.toml` (`TURNSTILE_SITE_KEY`) and set the secrets:

```powershell
npx wrangler secret put TURNSTILE_SECRET
```

```powershell
npx wrangler secret put TICKET_SECRET
```

```powershell
npx wrangler secret put API_KEYS
```

```powershell
npx wrangler secret put IP_SALT
```

3. For the daily limit, create a KV namespace and put its id in `wrangler.toml` (`kv_namespaces`):

```powershell
npx wrangler kv namespace create LIMITS
```

4. Try it locally, then deploy:

```powershell
npx wrangler dev
```

```powershell
npm run deploy
```

`npm run deploy` checks that `src/version.js` matches `package.json` and then runs `wrangler deploy`.

The Worker (`src/worker.js`) uses Cloudflare's rate limiting (`RL_MINUTE` in `wrangler.toml`) for the per-minute limit and KV for the daily one. It cannot open a live TLS connection, so it reads the certificate from the CT logs.

## Versioning

Version numbers follow [Semantic Versioning](https://semver.org/). A change that breaks the `/api` JSON or the CLI output is a major release; new checks, findings or fields are a minor release; fixes and wording are a patch.

`package.json` holds the version, and `src/version.js` holds a copy for the Worker. The version appears in the page footer, in the `x-tool-version` header of every response, as `tool_version` in `/api`, and in `node cli.js --version`.

To release:

1. Move the entries under Unreleased in [CHANGELOG.md](CHANGELOG.md) to a new version heading and commit.
2. Bump the version. This updates `package.json`, `package-lock.json` and `src/version.js`, commits, and tags `vX.Y.Z`:

```powershell
npm version minor
```

3. Push the commit and the tag, then deploy:

```powershell
git push --follow-tags
```

```powershell
npm run deploy
```

## Limitations

- The GDPR keeps domain owners' personal data out of WHOIS for .hr and most .com domains, which is why the tool looks for the company and OIB on the site itself.
- Behind Cloudflare and similar CDNs, the real server, its ports and the other domains on its IP are hidden.
- HackerTarget (domains on the same IP) and Certspotter have free daily limits.
- The Worker's daily limit is approximate, because KV takes a few seconds to sync.

## Licence

The source code is under the [MIT License](LICENSE). The licence does not cover the Gintech name and logo (`assets/gintech-logo.png` and the copy embedded in `src/page.js`) or the legal texts in `src/legal.js`; see [NOTICE](NOTICE). All rights reserved.
