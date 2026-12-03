import { describe, expect, it } from "vitest";
import { extractOfficialPdfUrl, normalizeOfficialPdfUrl, normalizeOfficialUrl } from "./official-pdf";

describe("official textbook PDF URL handling", () => {
  const ministryPage = "https://home.moe.gov.om/ar/manaheg/174/show/192";

  it("extracts a current /files/manaheg PDF link", () => {
    const html = '<a href="https://home.moe.gov.om/files/manaheg/ict-g09-cls9-islamic-s1-book.pdf">قراءة الكتاب</a>';
    expect(extractOfficialPdfUrl(html, ministryPage)).toBe("https://home.moe.gov.om/files/manaheg/ict-g09-cls9-islamic-s1-book.pdf");
  });

  it("continues to recognize the older /images/manaheg/file PDF links", () => {
    const html = '<a href="/images/manaheg/file/Book123.pdf">تحميل</a>';
    expect(extractOfficialPdfUrl(html, ministryPage)).toBe("https://home.moe.gov.om/images/manaheg/file/Book123.pdf");
  });

  it("rejects non-Ministry hosts and non-PDF URLs", () => {
    expect(extractOfficialPdfUrl('<a href="https://evil.example/book.pdf">book</a>', ministryPage)).toBeNull();
    expect(() => normalizeOfficialPdfUrl("https://home.moe.gov.om/ar/manaheg/book", ministryPage)).toThrow("not a direct PDF");
  });

  it("rejects non-HTTPS resources and unapproved hosts", () => {
    expect(() => normalizeOfficialUrl("https://attacker.example/book.pdf", ministryPage)).toThrow("not an HTTPS Ministry");
    expect(() => normalizeOfficialUrl("http://ict.moe.gov.om/book.pdf", ministryPage)).toThrow("not an HTTPS Ministry");
  });
});
