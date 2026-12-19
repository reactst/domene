// Data protection measures applied to results before they leave the server (and before they are cached).
//
// - Opt-out: domains whose owners objected (GDPR Art. 21) are listed in OPTOUT_DOMAINS (comma separated,
//   a listed domain covers its subdomains too). For them the contacts scraped from the site (emails,
//   phones, social profiles) are removed. Company name, OIB and address stay: an online trader must
//   publish them by law (Croatian Electronic Commerce Act, Art. 6).
// - API (/api, for other systems): only generic role addresses (info@, kontakt@…) and no phone numbers,
//   so the API cannot be used to harvest personal contacts.
import { ROLE_EMAIL } from "./web.js";

export function parseOptOut(value) {
  return new Set(String(value || "").split(/[,\s]+/).map((d) => d.trim().toLowerCase().replace(/^www\./, "").replace(/\.$/, "")).filter(Boolean));
}

export function isOptedOut(set, domain) {
  if (!set.size) return false;
  const parts = domain.toLowerCase().split(".");
  for (let i = 0; i < parts.length - 1; i++) if (set.has(parts.slice(i).join("."))) return true;
  return false;
}

// body: the result of serverPart or lookup (both carry web.identity). Returns a new object.
export function protectContacts(body, { optedOut = false, api = false } = {}) {
  const id = body?.web?.identity;
  if (!id || (!optedOut && !api)) return body;
  let out = { ...id };
  if (optedOut) out = { ...out, emails: [], phones: [], socials: [], contacts_hidden: true };
  else if (api) {
    out.emails = (id.emails || []).filter((e) => ROLE_EMAIL.test(e));
    out.phones = [];
    out.contacts_limited = "API returns only generic email addresses and no phone numbers.";
  }
  return { ...body, web: { ...body.web, identity: out } };
}
