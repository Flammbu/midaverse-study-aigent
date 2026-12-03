export type LearningActivity = {
  id: string;
  title: string;
  subject: string;
  question: string;
  options: string[];
  correctIndex: number;
  minutes: number;
  grade: number;
};

export const POINTS_PER_ACTIVITY = 10;

export const genericActivities: LearningActivity[] = [
  { id: "math-quick-check", title: "تدريب ذهني: الأعداد", subject: "الرياضيات", question: "ما ناتج ٠٫٣ + ٠٫٢؟", options: ["٠٫٥", "٠٫٣٢", "١٫٥"], correctIndex: 0, minutes: 5, grade: 0 },
  { id: "science-quick-check", title: "نشاط: دورة الماء", subject: "العلوم", question: "ما الذي يساعد الماء على التبخر من سطح البحر؟", options: ["حرارة الشمس", "ضوء القمر", "حركة التربة"], correctIndex: 0, minutes: 6, grade: 0 },
  { id: "arabic-quick-check", title: "تدريب: مفردات اللغة", subject: "اللغة العربية", question: "أي كلمة تعني التأني والتفكير قبل الحكم؟", options: ["التسرّع", "التروّي", "الإهمال"], correctIndex: 1, minutes: 5, grade: 0 },
  { id: "social-quick-check", title: "نشاط: عُمان والمكان", subject: "الدراسات الاجتماعية", question: "تقع سلطنة عُمان في الجزء ____ من شبه الجزيرة العربية.", options: ["الشمالي الغربي", "الجنوبي الشرقي", "الشمالي الشرقي"], correctIndex: 1, minutes: 5, grade: 0 },
];

export const gradeSpecificActivities: LearningActivity[] = [
  { id: "g9-biology-check", title: "تحقق: أساسيات الأحياء", subject: "الأحياء", question: "ما الوحدة الأساسية في بناء أجسام الكائنات الحية؟", options: ["الخلية", "الصخرة", "المجرة"], correctIndex: 0, minutes: 7, grade: 9 },
  { id: "g9-chemistry-check", title: "تحقق: رموز العناصر", subject: "الكيمياء", question: "ما الرمز الكيميائي للأكسجين؟", options: ["O", "Ox", "Og"], correctIndex: 0, minutes: 6, grade: 9 },
  { id: "g9-physics-check", title: "تحقق: الحركة والسرعة", subject: "الفيزياء", question: "كيف نحسب السرعة المتوسطة؟", options: ["المسافة ÷ الزمن", "الزمن ÷ المسافة", "المسافة + الزمن"], correctIndex: 0, minutes: 7, grade: 9 },
  { id: "g9-math-check", title: "تحقق: التناسب", subject: "الرياضيات", question: "إذا كان ٣ أقلام تكلف ٦٠ بيسة، فكم تكلف ٦ أقلام بالسعر نفسه؟", options: ["٩٠ بيسة", "١٢٠ بيسة", "١٨٠ بيسة"], correctIndex: 1, minutes: 7, grade: 9 },
  { id: "g9-english-check", title: "تحقق: English vocabulary", subject: "اللغة الإنجليزية", question: "What does “ancient” mean?", options: ["Very old", "Very loud", "Very small"], correctIndex: 0, minutes: 6, grade: 9 },
  { id: "g9-social-check", title: "تحقق: عُمان جغرافيًا", subject: "الدراسات الاجتماعية", question: "على أي مسطح مائي تطل محافظة مسندم؟", options: ["مضيق هرمز", "البحر الأحمر", "بحر العرب فقط"], correctIndex: 0, minutes: 6, grade: 9 },
];

export const activities: LearningActivity[] = [...genericActivities, ...gradeSpecificActivities];
export const genericActivityIds = new Set(genericActivities.map((activity) => activity.id));
const gradeScopedActivities = Array.from({ length: 8 }, (_, index) => {
  const grade = index + 5;
  return genericActivities.map((activity) => ({ ...activity, id: `${activity.id}-g${grade}`, grade }));
}).flat();
const verifiedActivities = [...gradeSpecificActivities, ...gradeScopedActivities];

export function activitiesForGrade(grade: number): LearningActivity[] {
  return grade === 9
    ? gradeSpecificActivities
    : genericActivities.map((activity) => ({ ...activity, id: `${activity.id}-g${grade}`, grade }));
}

export function verifiedActivityForAnswer(activityId: string, answerIndex: number) {
  const match = verifiedActivities.find((activity) => activity.id === activityId);
  if (!match || match.correctIndex !== answerIndex) return null;
  return match;
}
