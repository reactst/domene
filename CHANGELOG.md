# Changelog

This file lists the changes to the tool, in the format of
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Version numbers follow
[Semantic Versioning](https://semver.org/): a change that breaks the `/api` JSON or the
CLI output is a major release, new checks, findings, sections or API fields are a minor
release, and fixes, wording and style changes are a patch.

## [Unreleased]

## [1.6.1] - 2026-12-30

### Changed
- The footer of the PDF report says "report by domene.gintech.hr".

## [1.6.0] - 2026-12-30

### Added
- Scan console: while a check runs, the domain's name is decoded letter by letter as the sources answer, next to each source's state and a log of what was asked and found. It folds into one line above the report and can be opened again. Visitors who ask for reduced motion see it without animation.

### Changed
- Retro terminal look for the tool and the terms page: green for what the tool shows, amber for what the visitor types or presses. The display typeface (VT323) is served from the tool's own address.
- The report saved as PDF looks like a dot matrix printout on green bar paper: a summary with the grade first, findings in columns, dot leaders instead of boxes, lists as text, and red only for what is critical. The paper and the page numbers need Chrome or Edge; other browsers print the same text on plain paper. It takes about half the pages.
- The report saved as PDF has no logo. Its title is "Domain check for: <domain>", and every page ends with "report by gintech.hr" in small print.

## [1.5.0] - 2026-12-28

### Added
- SPF and DMARC generator in the Email section, opened with "Fix" next to a finding. It starts from the current records and the services you confirm, merges several SPF records into one, counts DNS lookups, never weakens a DMARC policy, and explains each change. It runs in the browser; the grade and the `/api` JSON are unchanged.
- "Save as PDF": the whole report in a print layout, through the browser's print window.

## [1.4.0] - 2026-12-28

### Added
- Domain lock: whether the domain is locked against transfer, and whether it is on hold, being deleted or moving to another registrar.
- Subdomains whose CNAME leads to a name that no longer exists, with a warning when someone else may be able to claim it (Azure, AWS Elastic Beanstalk, or an unregistered domain). Services that answer for every name, such as GitHub Pages, Shopify and Heroku, cannot be checked through DNS.
- Reverse DNS (PTR) of the main mail server, and whether it leads back to the same address.
- Domains that explicitly accept no mail (null MX) are recognised.
- DMARC reports: whether the owner receives them, and at which domains.
- A question mark next to every item, with an explanation on hover, keyboard focus or tap.

### Changed
- Each section starts with one line on what it answers, and shows "OK" when its checks passed.
- Recommendations are folded when there are warnings to deal with first.
- Security headers are listed one per line, each with its own explanation.
- A subdomain whose target does not exist no longer counts as live.
- The English page's canonical address is `/` instead of `/?lang=en`, also in the language links and the sitemap, to match the address Google indexes. English pages link to `/terms` without `?lang=en`.

## [1.3.1] - 2026-12-26

### Fixed
- Scripts and styles closed with a tag like `</script >` are now left out of the page text, so their code is not mistaken for contact or company details.
- CodeQL findings: every `%40` in a mailto address is decoded, and a test compares the exact host name.

## [1.3.0] - 2026-12-26

### Removed
- Lighthouse (Google PageSpeed Insights): the "Speed and accessibility" section, `/api/lighthouse` and the `PSI_KEY` secret.

### Changed
- Updated wrangler, the Workers compatibility date, and the Node version and actions the tests run on.

## [1.2.1] - 2026-12-25

### Changed
- The report starts with the grade and three answers: who is behind the domain, whether it is on a blocklist and how long it has existed. It says that the grade measures technical protection, not the owner's trustworthiness.
- Findings list what to fix first, passed checks are folded, and each finding links to its data.
- Detailed data is in sections that open on click and show their main fact when closed. They replace the summary tiles and the jump bar. Technical terms have a one-line explanation, and rows without data are listed together.
- The start page says what the tool answers and offers an example. An empty or invalid domain gets an explanation.

### Added
- A button that copies the link to the report.

## [1.2.0] - 2026-12-23

### Added
- Tarpit: bots probing for config files and secrets (`/.env`, `/.git/`, `/wp-config.php`…) get a slow 404 that takes up to 10 minutes, with a one-line note telling AI agents it is a honeypot. `TARPIT=0` turns it off.

## [1.1.0] - 2026-12-22

### Privacy
- The Worker logs only the checked domain, the path and the status. The daily hash of the visitor's IP address is no longer logged, and text that is not a domain is not logged. The page and the GDPR documents say so.

### Removed
- The advertising box under the report and the contact prompt in the daily-limit message. The footer links to the source code instead.

### Added
- Official records: EU VIES (active VAT number, registered name and address for legal entities), GLEIF (LEI, BIC; matched only on a single exact hit), a link to the register of sole traders.
- Email: SPF DNS-lookup count with a warning above 10 (RFC 7208), DANE (TLSA) for the main mail server, BIMI logo and VMC links.
- DNS: HTTPS record with HTTP/3 and ECH.
- Domain: RDAP for .rs, .de, .ch and .li from the registries' own servers.
- Server: IPv6 (RIR RDAP and Team Cymru), up to two IPv4 and one IPv6 address per domain; RPKI route validity and abuse contact (RIPEstat), with a warning for an RPKI-invalid route; network type and exchanges (PeeringDB, CIX first); Shodan CVE IDs checked against CISA's Known Exploited Vulnerabilities.
- Certificates: crt.sh when Certspotter is unavailable; the page shows which CT source answered.
- Website standards and reputation: security.txt (RFC 9116), verified Android and iOS apps, HSTS preload status, MDN HTTP Observatory grade, Tranco rank, green hosting, links to urlscan.io and the HAW archive (.hr).
- Blocklists: abuse.ch Feodo Tracker (botnet C&C) and Spamhaus DROP (hijacked networks), both under `NONCOMMERCIAL_SOURCES`.

### Changed
- Sources whose free tier allows only non-commercial use (Shodan InternetDB, HackerTarget, Phishing Army, Google Safe Browsing, abuse.ch URLhaus, Spamhaus DNS lists) are off by default. `NONCOMMERCIAL_SOURCES=1` turns them on; the page says why a result is missing. README has a table of sources and their licences. The hosted copy (open source, free) turns them on in `wrangler.toml`.
- The Node server and the CLI now pass the environment (`GSB_API_KEY`, `ABUSECH_AUTH_KEY`) to the checks.

- Google Safe Browsing moved from the deprecated v4 Lookup API to v5 (`urls:search`); the key is sent in the `x-goog-api-key` header.

- `sigurnost.ocjena` and `sigurnost.bodovi` are `null` when the website or the DNS could not be checked; `sigurnost.nedostaje` lists what is missing. Before, missing data could give an A.
- `extras.tranco` is `null` only when Tranco did not answer; an unranked domain has `rank: null`.

### Added (site)
- robots.txt, sitemap.xml, an icon, canonical and language links and sharing metadata; a label for the domain field and status messages for screen readers.
- Tests (`npm test`), run in GitHub Actions and before `npm run deploy`.

### Fixed
- Node server and CLI: checking a domain without a working `www.` name stopped the process.
- CLI: it did not exit after printing the report, because cancelled compressed answers kept their connections open.
- Worker: a WHOIS server that stops answering no longer holds up the check.
- "No SSL certificate" is no longer reported when the site opened over HTTPS and only the CT logs were unavailable.
- The HTTPS redirect is followed over several hops, and an error page over http is not counted as a missing redirect.
- Error pages (403, 503), often bot blocks, are no longer graded as if they were the site.
- A malformed phone link no longer loses the whole website analysis.
- Subdomains: the registry is asked for the registered domain, and DMARC, DNSSEC, CAA and name servers follow it. A registry outage no longer reads as "not registered".
- Failed DNS lookups no longer read as missing SPF, DMARC, CAA or DNSSEC.
- "Not among the top million" and "no snapshots" appear only when the source answered.
- BIMI links open only http and https addresses.
- Google Safe Browsing matches follow Google's display rules: "possibly unsafe" wording, "Advisory provided by Google" with its link, links to phishing and malware help, and no caching beyond Google's `cacheDuration`.
- "Not on the checked phishing and malware lists" is no longer shown when no list was checked.
- The domain sent to URLhaus is URL-encoded.
- Node server behind a proxy (`TRUST_PROXY=1`): limits now count the last `X-Forwarded-For` address, the one the proxy added. The first one comes from the client, and a forged value gave fresh limits on every request.
- Node server: a global cap of 30 checks a minute (`LIMIT_GLOBAL_PER_MINUTE`), as on the Worker; a full limiter drops its oldest visitors instead of resetting everyone's limits.
- Tickets and API keys are compared in constant time.
- Domains longer than DNS allows (253 characters, 63 per label) are refused.
- The registrar RDAP link from a registry's answer is followed only if it is a public https address.
- The server warns at start when Turnstile is not configured.

## [1.0.0] - 2026-12-19

The first numbered release and the first one published as open source.

### Checks
- Domain: registrar, dates, owner (when public) and DNSSEC from RDAP, and from WHOIS for `.hr`.
- Who is behind it: company or trade name, OIB (validated by its check digit), address, bank, emails, phones and social profiles from the site's home, contact, imprint and about pages and JSON-LD.
- Email: provider, SPF, DMARC, DKIM, MTA-STS, TLS-RPT, BIMI and who may send for the domain.
- DNS: name servers, CAA, DNSSEC and service verifications.
- SSL: issuer, expiry, protocol and wildcard from a live TLS connection (Node) or the CT logs.
- Subdomains from the CT logs, checked in DNS, with development, admin and remote-access names flagged.
- Server: ASN, network owner, country, CDN, open ports, known CVEs and other domains on the same IP.
- Website: technologies, outdated WordPress, PHP and jQuery, security headers and the HTTPS redirect.
- History from the Wayback Machine, and phishing and malware blocklists.
- Lighthouse through PageSpeed Insights, on request, for mobile and desktop.
- A grade from A to F, with the scoring rules shown on the page, and findings ranked critical, warning, info and OK.

### Interfaces
- A web page in Croatian and English, picked by the visitor's country or browser language, that shows each section as it arrives.
- JSON API at `/api` for API key holders, and a CLI (`node cli.js example.com`).
- Runs as a Cloudflare Worker or a Node server from the same code.

### Security and abuse protection
- Cloudflare Turnstile, signed tickets that link the page's requests for 3 minutes, limits per visitor (10 a minute and 100 a day, IPv6 per /64) and a limit for all visitors together.
- The server connects to checked sites only on ports 80 and 443 and never to private or reserved addresses. It checks again on every redirect and, in Node, at connect time.

### Privacy
- Rate limits count an HMAC of the IP address that changes daily, never the address itself. Per-request logs are off.
- The visitor's browser only queries Cloudflare's DNS resolver. The server calls every other source.
- Domain owners can opt out (`OPTOUT_DOMAINS`), and `/api` returns no phone numbers and only generic email addresses.
- A footer, terms of use and a disclaimer next to the grade. The privacy notice is on gintech.hr.
- Operator details live in `src/operator.js`, which the published code ships with placeholders.

### Versioning
- The version appears in the page footer, in the `x-tool-version` response header, as `tool_version` in `/api` and in `node cli.js --version`.

[Unreleased]: https://github.com/reactst/domene/compare/v1.6.1...HEAD
[1.6.1]: https://github.com/reactst/domene/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/reactst/domene/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/reactst/domene/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/reactst/domene/compare/v1.3.1...v1.4.0
[1.3.1]: https://github.com/reactst/domene/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/reactst/domene/compare/v1.2.1...v1.3.0
[1.2.1]: https://github.com/reactst/domene/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/reactst/domene/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/reactst/domene/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/reactst/domene/releases/tag/v1.0.0
