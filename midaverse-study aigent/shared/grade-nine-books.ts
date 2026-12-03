export type GradeNineBookRecord = {
  id: string;
  subject: string;
  title: string;
  term: string;
  ministryPath: string;
  ictSlug: string;
};

/** Official grade-nine catalog entries and their ICT digital-reader identifiers. */
export const gradeNineOfficialBooks: GradeNineBookRecord[] = [
  { id: "g9-biology-s1-student", subject: "الأحياء", title: "كتاب الطالب", term: "الفصل الأول", ministryPath: "/ar/manaheg/206/show/276", ictSlug: "cls9_Student_P1_bio" },
  { id: "g9-biology-s1-activity", subject: "الأحياء", title: "كتاب النشاط", term: "الفصل الأول", ministryPath: "/ar/manaheg/206/show/279", ictSlug: "cls9_Activity_P1_bio" },
  { id: "g9-biology-s2-student", subject: "الأحياء", title: "كتاب الطالب", term: "الفصل الثاني", ministryPath: "/ar/manaheg/207/show/281", ictSlug: "cls9_Bio_P2_Student" },
  { id: "g9-biology-s2-activity", subject: "الأحياء", title: "كتاب النشاط", term: "الفصل الثاني", ministryPath: "/ar/manaheg/207/show/283", ictSlug: "cls9_Bio_P2_Act" },
  { id: "g9-chemistry-s1-student", subject: "الكيمياء", title: "كتاب الطالب", term: "الفصل الأول", ministryPath: "/ar/manaheg/199/show/224", ictSlug: "cls9_Student_P1_chemistry" },
  { id: "g9-chemistry-s1-activity", subject: "الكيمياء", title: "كتاب النشاط", term: "الفصل الأول", ministryPath: "/ar/manaheg/199/show/290", ictSlug: "cls9_Activity_P1_chemistry" },
  { id: "g9-chemistry-s2-student", subject: "الكيمياء", title: "كتاب الطالب", term: "الفصل الثاني", ministryPath: "/ar/manaheg/200/show/291", ictSlug: "cls9_Chem_P2_Student" },
  { id: "g9-chemistry-s2-activity", subject: "الكيمياء", title: "كتاب النشاط", term: "الفصل الثاني", ministryPath: "/ar/manaheg/200/show/292", ictSlug: "cls9_Chem_P2_Act" },
  { id: "g9-physics-s1-student", subject: "الفيزياء", title: "كتاب الطالب", term: "الفصل الأول", ministryPath: "/ar/manaheg/202/show/244", ictSlug: "cls9_Student_P1_physics" },
  { id: "g9-physics-s1-activity", subject: "الفيزياء", title: "كتاب النشاط", term: "الفصل الأول", ministryPath: "/ar/manaheg/202/show/253", ictSlug: "cls9_Activity_P1_physics" },
  { id: "g9-physics-s2-student", subject: "الفيزياء", title: "كتاب الطالب", term: "الفصل الثاني", ministryPath: "/ar/manaheg/203/show/255", ictSlug: "cls9_Phys_P2_Student" },
  { id: "g9-physics-s2-activity", subject: "الفيزياء", title: "كتاب النشاط", term: "الفصل الثاني", ministryPath: "/ar/manaheg/203/show/258", ictSlug: "cls9_Phys_P2_Act" },
  { id: "g9-math-s1-student", subject: "الرياضيات", title: "كتاب الطالب", term: "الفصل الأول", ministryPath: "/ar/manaheg/192/show/205", ictSlug: "cls9_Math_Student_S1_book" },
  { id: "g9-math-s1-activity", subject: "الرياضيات", title: "كتاب النشاط", term: "الفصل الأول", ministryPath: "/ar/manaheg/192/show/207", ictSlug: "cls9_math_ActivityBook_S1" },
  { id: "g9-math-s2-student", subject: "الرياضيات", title: "كتاب الطالب", term: "الفصل الثاني", ministryPath: "/ar/manaheg/194/show/208", ictSlug: "cls9_Math_Student_S2_book" },
  { id: "g9-math-s2-activity", subject: "الرياضيات", title: "كتاب النشاط", term: "الفصل الثاني", ministryPath: "/ar/manaheg/194/show/209", ictSlug: "cls9_MathSkills_P2" },
  { id: "g9-english-s1-student", subject: "اللغة الإنجليزية", title: "Student Book", term: "الفصل الأول", ministryPath: "/ar/manaheg/196/show/211", ictSlug: "Gold_Gxperience_Oman_StudentBook_9A" },
  { id: "g9-english-s1-workbook", subject: "اللغة الإنجليزية", title: "Workbook", term: "الفصل الأول", ministryPath: "/ar/manaheg/196/show/220", ictSlug: "Gold_Gxperience_Oman_WorkBook_9A" },
  { id: "g9-english-s2-student", subject: "اللغة الإنجليزية", title: "Student Book", term: "الفصل الثاني", ministryPath: "/ar/manaheg/197/show/221", ictSlug: "cls9_cb_9B" },
  { id: "g9-english-s2-workbook", subject: "اللغة الإنجليزية", title: "Workbook", term: "الفصل الثاني", ministryPath: "/ar/manaheg/197/show/222", ictSlug: "cls9_sb_9B" },
  { id: "g9-social-s1", subject: "الدراسات الاجتماعية", title: "كتاب الدراسات الاجتماعية", term: "الفصل الأول", ministryPath: "/ar/manaheg/363/show/264", ictSlug: "cls9_Social_Studies_P1" },
  { id: "g9-social-s2", subject: "الدراسات الاجتماعية", title: "كتاب الدراسات الاجتماعية", term: "الفصل الثاني", ministryPath: "/ar/manaheg/364/show/265", ictSlug: "cls9_Social_Studies_P2" },
];
