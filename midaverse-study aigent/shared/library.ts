import { OMAN_OFFICIAL_BOOKS } from "./oman-library";
import { gradeNineOfficialBooks } from "./grade-nine-books";

export type OfficialLibraryBook = {
  id: string;
  grade: number;
  title: string;
  subject: string;
  term: string;
  description: string;
  officialUrl: string;
  pdfUrl?: string;
  readerUrl?: string;
  ictSlug?: string;
  isOfficial: true;
};

const normalizeSubject = (subject: string) => {
  const value = subject.trim().replace(/\s+/g, " ");
  if (["ديني قيمي", "التربية الاسلامية", "التربية الإسلامية", "التريية الاسلامية"].includes(value)) return "التربية الإسلامية";
  if (["الدراسات", "الدراسات الإجتماعية", "الدراسات الأجتماعية", "الدراسات الاجتماعية"].includes(value)) return "الدراسات الاجتماعية";
  if (["اللغة الانجليزية", "اللغة الإنجليزية", "الانجليزية", "الإنجليزية"].includes(value)) return "اللغة الإنجليزية";
  if (["لغتي الجميلة", "اللغة العربية"].includes(value)) return "اللغة العربية";
  return value;
};

const gradeNineByPath = new Map(gradeNineOfficialBooks.map((book) => [book.ministryPath, book]));

export const officialLibraryBooks: OfficialLibraryBook[] = OMAN_OFFICIAL_BOOKS.map((entry) => {
  const ministryPath = new URL(entry.officialUrl).pathname;
  const gradeNine = entry.grade === 9 ? gradeNineByPath.get(ministryPath) : undefined;
  const pdfUrl = gradeNine?.ictSlug
    ? `https://ict.moe.gov.om/book/PDF/9/${encodeURIComponent(gradeNine.ictSlug)}/files/downloads/${encodeURIComponent(gradeNine.ictSlug)}.pdf`
    : entry.officialUrl.toLowerCase().endsWith(".pdf")
      ? entry.officialUrl
      : undefined;
  const readerUrl = gradeNine?.ictSlug
    ? `https://ict.moe.gov.om/book/PDF/9/${encodeURIComponent(gradeNine.ictSlug)}/index.html`
    : undefined;

  return {
    id: gradeNine?.id ?? entry.id,
    grade: entry.grade,
    title: gradeNine?.title ?? entry.title,
    subject: gradeNine?.subject ?? normalizeSubject(entry.subject),
    term: gradeNine?.term ?? entry.term,
    description: `كتاب رسمي من وزارة التربية والتعليم · الصف ${entry.grade} · ${gradeNine?.term ?? entry.term}`,
    officialUrl: entry.officialUrl,
    pdfUrl,
    readerUrl,
    ictSlug: gradeNine?.ictSlug,
    isOfficial: true,
  };
});

export const officialSubjectsForGrade = (grade: number) => [
  ...new Set(officialLibraryBooks.filter((book) => book.grade === grade).map((book) => book.subject)),
];
