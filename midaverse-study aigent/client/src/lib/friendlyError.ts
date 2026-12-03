export function friendlyRequestError(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : "";
  if (/unexpected token|not valid json|<!doctype|returned invalid json/i.test(message)) {
    return "وصلت استجابة غير متوقعة بدل بيانات الخدمة. قد يكون مصدر الكتاب أو خدمة الذكاء غير متاح الآن؛ حاول مجددًا لاحقًا.";
  }
  return message || fallback;
}
