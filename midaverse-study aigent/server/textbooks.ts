import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { readImageOnlyPdfPages } from "./ocr";
import { omanTextbooks } from "../client/src/data/omanTextbooks";

const trustedDomains = ["moe.gov.om", "lib.moe.gov.om", "ict.moe.gov.om"];
const maxPdfBytes = 28 * 1024 * 1024;
const maxExtractedCharacters = 240_000;
const minimumExtractedCharacters = 1_000;
type ExtractedText = { text: string; pages: number; extractedPages: number; ocrPages: number };
const extractedTextCache = new Map<string, ExtractedText>();
const pendingExtractions = new Map<string, Promise<ExtractedText>>();

export type OfficialTextbook = {
  grade: number;
  subject: string;
  term: string;
  title: string;
  sourceUrl: string;
  edition: string;
  editionEvidence: string;
};

export function findOfficialTextbook(grade: number, sourceUrl: string): OfficialTextbook | undefined {
  const gradeGroup = omanTextbooks.find(group => group.grade === grade);
  const book = gradeGroup?.books.find(row => row[3] === sourceUrl);
  if (!book) return undefined;

  return {
    grade,
    subject: book[0] || "المادة غير محددة في الفهرس",
    term: book[1] || "الفصل غير محدد في الفهرس",
    title: book[2],
    sourceUrl: book[3],
    edition: book[4] || "سنة الإصدار غير معلنة في المصدر الرسمي",
    editionEvidence: book[5] || "لم يذكر سجل الكتاب سنة إصدار أو طبعة محددة.",
  };
}

function assertMinistryUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("رابط الكتاب غير صالح.");
  }
  const trusted = trustedDomains.some(domain => url.hostname === domain || url.hostname.endsWith(`.${domain}`));
  if (url.protocol !== "https:" || !trusted || url.username || url.password) {
    throw new Error("يُسمح بمعالجة ملفات الكتب من نطاقات وزارة التعليم العُمانية الرسمية فقط.");
  }
  return url;
}

async function fetchMinistryResource(value: string, init: RequestInit): Promise<Response> {
  let current = assertMinistryUrl(value);
  for (let redirects = 0; redirects <= 4; redirects += 1) {
    let response: Response | undefined;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        response = await fetch(current.href, { ...init, redirect: "manual" });
        break;
      } catch (error) {
        if (attempt === 1 || init.signal?.aborted) throw error;
        await new Promise(resolve => setTimeout(resolve, 350));
      }
    }
    if (!response) throw new Error("تعذر الاتصال بمصدر وزارة التعليم.");
    if (response.status < 300 || response.status >= 400) return response;
    const location = response.headers.get("location");
    if (!location || redirects === 4) throw new Error("رفض النظام تحويل ملف الكتاب إلى مصدر غير معتمد.");
    current = assertMinistryUrl(new URL(location, current).href);
  }
  throw new Error("تجاوز رابط الكتاب عدد التحويلات المسموح به.");
}

async function resolvePdfUrl(sourceUrl: string): Promise<string> {
  const source = assertMinistryUrl(sourceUrl);
  if (/\.pdf$/i.test(source.pathname)) return source.href;

  let pageResponse: Response;
  try {
    pageResponse = await fetchMinistryResource(source.href, {
      headers: { "User-Agent": "MidaverseAI/1.0 (student textbook reader)" },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("مصدر غير معتمد")) throw error;
    throw new Error("تعذر الوصول إلى صفحة الكتاب الرسمية الآن. جرّب مرة أخرى لاحقًا.");
  }
  if (!pageResponse.ok) throw new Error("لم تفتح صفحة الكتاب في بوابة وزارة التعليم.");

  const html = await pageResponse.text();
  const baseMatch = html.match(/<base\b[^>]*href\s*=\s*["']([^"']+)["']/i);
  const linkBase = baseMatch ? new URL(baseMatch[1], source) : source;
  const pdfLinks = [...html.matchAll(/(?:href|src|data-file|data-url)\s*=\s*["']([^"'<>]+\.pdf(?:\?[^"'<>]*)?)["']/gi)]
    .map(match => match[1].replace(/&amp;/g, "&"));
  for (const link of pdfLinks) {
    try {
      const candidate = assertMinistryUrl(new URL(link, linkBase).href);
      if (/\.pdf$/i.test(candidate.pathname)) return candidate.href;
    } catch {
      // Ignore links outside the approved ministry hosts.
    }
  }
  throw new Error("لم أجد ملف PDF قابلًا للقراءة في صفحة الكتاب الرسمية، لذلك لم أنشئ ملخصًا أو اختبارًا تخمينيًا.");
}

async function fetchAndExtract(pdfUrl: string): Promise<ExtractedText> {
  let response: Response;
  try {
    response = await fetchMinistryResource(pdfUrl, {
      headers: { "User-Agent": "MidaverseAI/1.0 (student textbook reader)" },
      signal: AbortSignal.timeout(150_000),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("مصدر غير معتمد")) throw error;
    throw new Error("تعذر الاتصال بملف PDF الوزاري الآن؛ أعد المحاولة بعد قليل.");
  }
  if (!response.ok) throw new Error("تعذر تنزيل ملف الكتاب الرسمي من وزارة التعليم.");

  const contentLength = Number(response.headers.get("content-length") || 0);
  if (contentLength > maxPdfBytes) throw new Error("ملف هذا الكتاب أكبر من حد المعالجة المتاح حاليًا.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > maxPdfBytes) throw new Error("ملف هذا الكتاب أكبر من حد المعالجة المتاح حاليًا.");
  if (bytes.byteLength < 5 || new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") {
    throw new Error("لم يرجع رابط الوزارة ملف PDF صالحًا.");
  }

  const ocrBytes = bytes.slice();
  const loadingTask = getDocument({ data: bytes, verbosity: 0 });
  try {
    const pdf = await loadingTask.promise;
    if (pdf.numPages > 600) throw new Error("عدد صفحات الكتاب يتجاوز حد المعالجة المتاح حاليًا.");

    const pageText = new Map<number, { text: string; scanned: boolean }>();
    const imageOnlyPages: number[] = [];
    let characterCount = 0;
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items.map(item => "str" in item ? item.str : "").join(" ").replace(/\s+/g, " ").trim();
      if (!text) {
        imageOnlyPages.push(pageNumber);
        continue;
      }
      pageText.set(pageNumber, { text, scanned: false });
      characterCount += text.length;
      if (characterCount > maxExtractedCharacters) {
        throw new Error("نص الكتاب أطول من حد المعالجة الكامل المتاح حاليًا؛ لم يُختصر حتى لا يصبح الملخص ناقصًا.");
      }
    }

    const ocr = await readImageOnlyPdfPages(ocrBytes, imageOnlyPages);
    for (const page of ocr.pages) {
      pageText.set(page.pageNumber, { text: page.text, scanned: true });
      characterCount += page.text.length;
      if (characterCount > maxExtractedCharacters) {
        throw new Error("نص الكتاب أطول من حد المعالجة الكامل المتاح حاليًا؛ لم يُختصر حتى لا يصبح الملخص ناقصًا.");
      }
    }

    const text = [...pageText.entries()]
      .sort(([a], [b]) => a - b)
      .map(([pageNumber, page]) => `[صفحة ${pageNumber}] ${page.scanned ? "[OCR] " : ""}${page.text}`)
      .join("\n\n");
    if (text.length < minimumExtractedCharacters) {
      throw new Error("تعذر استخراج نص مقروء من هذا الملف. تبدو صفحاته صورًا ممسوحة وتعذرت قراءتها آليًا، فلم أنشئ محتوى غير موثق.");
    }
    return { text, pages: pdf.numPages, extractedPages: pageText.size, ocrPages: ocr.ocrPages };
  } finally {
    await loadingTask.destroy();
  }
}

export async function readOfficialTextbook(sourceUrl: string): Promise<{ pdfUrl: string; text: string; pages: number; extractedPages: number; ocrPages: number }> {
  assertMinistryUrl(sourceUrl);
  const pdfUrl = await resolvePdfUrl(sourceUrl);
  let extracted = extractedTextCache.get(pdfUrl);

  if (!extracted) {
    let pending = pendingExtractions.get(pdfUrl);
    if (!pending) {
      pending = fetchAndExtract(pdfUrl);
      pendingExtractions.set(pdfUrl, pending);
    }
    try {
      extracted = await pending;
      extractedTextCache.set(pdfUrl, extracted);
      if (extractedTextCache.size > 5) {
        const oldestKey = extractedTextCache.keys().next().value;
        if (oldestKey) extractedTextCache.delete(oldestKey);
      }
    } finally {
      pendingExtractions.delete(pdfUrl);
    }
  }

  return { pdfUrl, text: extracted.text, pages: extracted.pages, extractedPages: extracted.extractedPages, ocrPages: extracted.ocrPages };
}
