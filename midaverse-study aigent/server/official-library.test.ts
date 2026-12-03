import { describe, expect, it } from "vitest";
import { officialLibraryBooks, officialSubjectsForGrade } from "../shared/library";

const grades = [5, 6, 7, 8, 9, 10, 11, 12];

describe("grade-specific Ministry textbook subjects", () => {
  for (const grade of grades) {
    it(`exposes every indexed subject and book for grade ${grade}`, () => {
      const books = officialLibraryBooks.filter(book => book.grade === grade);
      const subjects = officialSubjectsForGrade(grade);

      expect(books.length).toBeGreaterThan(0);
      expect(subjects.length).toBeGreaterThan(0);
      expect(new Set(subjects).size).toBe(subjects.length);
      expect(books.every(book => subjects.includes(book.subject))).toBe(true);
    });
  }

  it("lists Grade 9 biology, chemistry, physics and art separately from general science", () => {
    const subjects = officialSubjectsForGrade(9);

    expect(subjects).toHaveLength(11);
    expect(subjects).toEqual(expect.arrayContaining([
      "التربية الإسلامية",
      "اللغة العربية",
      "الرياضيات",
      "اللغة الإنجليزية",
      "الأحياء",
      "الكيمياء",
      "الفيزياء",
      "المهارات الحياتية",
      "تقنية المعلومات",
      "الفنون التشكيلية",
      "الدراسات الاجتماعية",
    ]));
    expect(subjects).not.toContain("العلوم");
  });

  it("keeps science unified in Grades 5–8 where the official index lists it as one subject", () => {
    for (const grade of [5, 6, 7, 8]) {
      const subjects = officialSubjectsForGrade(grade);
      expect(subjects).toContain("العلوم");
      expect(subjects).not.toContain("الأحياء");
      expect(subjects).not.toContain("الكيمياء");
      expect(subjects).not.toContain("الفيزياء");
    }
  });
});
