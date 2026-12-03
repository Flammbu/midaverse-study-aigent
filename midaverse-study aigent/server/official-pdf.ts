const OFFICIAL_BOOK_HOSTS = new Set(["home.moe.gov.om", "ict.moe.gov.om"]);

export function normalizeOfficialUrl(raw: string, baseUrl: string): URL {
  const decoded = raw.trim().replace(/&amp;/gi, "&").replace(/\\\//g, "/");
  const url = new URL(decoded, baseUrl);
  if (url.protocol === "http:" && url.hostname === "home.moe.gov.om") url.protocol = "https:";
  if (url.protocol !== "https:" || !OFFICIAL_BOOK_HOSTS.has(url.hostname)) {
    throw new Error("The resolved book URL is not an HTTPS Ministry of Education resource");
  }
  return url;
}

export function normalizeOfficialPdfUrl(raw: string, baseUrl: string): string {
  const url = normalizeOfficialUrl(raw, baseUrl);
  if (!url.pathname.toLowerCase().endsWith(".pdf")) throw new Error("The Ministry URL is not a direct PDF");
  return url.toString();
}

export function extractOfficialPdfUrl(html: string, baseUrl: string): string | null {
  const decoded = html.replace(/&amp;/gi, "&").replace(/\\u002f/gi, "/").replace(/\\\//g, "/");
  const candidates = decoded.match(/(?:https?:)?\/\/(?:home\.moe\.gov\.om|ict\.moe\.gov\.om)\/[^\s"'<>\\]*?\.pdf(?:\?[^\s"'<>\\]*)?|\/(?:files|images)\/manaheg\/[^\s"'<>\\]*?\.pdf(?:\?[^\s"'<>\\]*)?/gi) ?? [];
  for (const candidate of candidates) {
    try {
      return normalizeOfficialPdfUrl(candidate, baseUrl);
    } catch {
      // Ignore malformed or non-PDF links and continue looking at official candidates.
    }
  }
  return null;
}
