import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const maxOcrPagesPerBook = 16;
const pageTimeoutMs = 30_000;

type OcrPageText = { pageNumber: number; text: string };

export async function readImageOnlyPdfPages(
  pdfBytes: Uint8Array,
  pageNumbers: number[],
): Promise<{ pages: OcrPageText[]; ocrPages: number }> {
  const candidates = pageNumbers.slice(0, maxOcrPagesPerBook);
  if (candidates.length === 0) return { pages: [], ocrPages: 0 };

  let directory: string | undefined;
  const pages: OcrPageText[] = [];
  try {
    directory = await mkdtemp(join(tmpdir(), "midaverse-textbook-ocr-"));
    const pdfPath = join(directory, "book.pdf");
    await writeFile(pdfPath, pdfBytes);

    for (const pageNumber of candidates) {
      const outputBase = join(directory, `page-${pageNumber}`);
      const imagePath = `${outputBase}.png`;
      try {
        await execFileAsync(
          "pdftoppm",
          ["-f", String(pageNumber), "-l", String(pageNumber), "-r", "180", "-png", "-singlefile", pdfPath, outputBase],
          { timeout: pageTimeoutMs, maxBuffer: 2 * 1024 * 1024 },
        );
        const result = await execFileAsync(
          "tesseract",
          [imagePath, "stdout", "-l", "ara+eng", "--psm", "6"],
          { encoding: "utf8", timeout: pageTimeoutMs, maxBuffer: 2 * 1024 * 1024 },
        );
        const text = String(result.stdout).replace(/[\f\r]+/g, "\n").split(/\n+/).map(line => line.trim()).filter(Boolean).join(" ").trim();
        if (text.replace(/\s+/g, "").length >= 20) pages.push({ pageNumber, text });
      } catch (error) {
        const detail = error instanceof Error ? error.message : "OCR command failed";
        console.warn(`[Study OCR] Could not read scanned page ${pageNumber}: ${detail.slice(0, 160)}`);
        const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
        if (code === "ENOENT") break;
      } finally {
        await rm(imagePath, { force: true }).catch(() => undefined);
      }
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : "OCR setup failed";
    console.warn(`[Study OCR] Scanned-page reading was unavailable: ${detail.slice(0, 160)}`);
  } finally {
    if (directory) await rm(directory, { recursive: true, force: true }).catch(() => undefined);
  }

  return { pages, ocrPages: pages.length };
}
