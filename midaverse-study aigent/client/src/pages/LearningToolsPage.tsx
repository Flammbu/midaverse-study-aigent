import { useEffect, useMemo, useState } from "react";
import { Award, BookOpen, CalendarDays, Check, CheckCircle2, Clock3, Flame, Moon, Play, Settings2, Sparkles, Sun, Target, Trophy } from "lucide-react";
import { GradePicker } from "@/components/GradePicker";
import { officialLibraryBooks, officialSubjectsForGrade } from "@shared/library";
import "./learning-tools.css";
import { ENCOURAGEMENT_ENABLED_KEY, ENCOURAGEMENT_END_KEY } from "./encouragement";

export type Activity = {
  id: string;
  grade: number;
  title: string;
  subject: string;
  minutes: number;
  question: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
};

type LearningToolsProps = {
  section: "tests" | "review" | "study-plan" | "achievements" | "preferences";
  grade: number;
  activities: Activity[];
  verifiedActivityIds: string[];
  points: number;
  dark: boolean;
  accent: string;
  onAccentChange: (accent: string) => void;
  onStartActivity: (activity: Activity) => void;
  onGradeChange: (grade: number) => void;
  onToggleTheme: () => void;
};

type LocalPlan = { subjects: string[]; goalMinutes: number };
const PLAN_KEY = "midaverse-learning-tools-plan-v1";
const SUBJECTS = [...new Set(["الرياضيات", "العلوم", "اللغة العربية", "اللغة الإنجليزية", "الدراسات الاجتماعية", "الأحياء", "الكيمياء", "الفيزياء", ...officialLibraryBooks.map((book) => book.subject)])];
const FOCUS_DEFAULT = "#d4ac57";
const ACCENT_PALETTE = [
  "#d4ac57", "#365f91", "#4f7b72", "#6b8068",
  "#5b5f97", "#6d597a", "#586b7a", "#29465f",
  "#9a7b4f", "#7a6250", "#9a6f73", "#a27b46",
];
const ACCENT_NAMES: Record<string, string> = {
  "#d4ac57": "ذهبي Midaverse", "#365f91": "أزرق تركيز", "#4f7b72": "نعناعي متزن", "#6b8068": "أخضر حكيم",
  "#5b5f97": "نيلي هادئ", "#6d597a": "بنفسجي هادئ", "#586b7a": "رمادي أزرق", "#29465f": "كحلي عميق",
  "#9a7b4f": "رملي دافئ", "#7a6250": "بني أرضي", "#9a6f73": "وردي غباري", "#a27b46": "ذهبي هادئ",
};
function swatchInk(hex: string) {
  const rgb = hex.slice(1).match(/.{2}/g)?.map((part) => parseInt(part, 16) / 255) ?? [0.8, 0.7, 0.4];
  return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) > 0.58 ? "#141414" : "#fff";
}
const SECTION_COPY = {
  tests: { eyebrow: "تدرّب وتحقّق", title: "اختبارات قصيرة", description: "اختر نشاطًا مناسبًا لصفك وابدأ التدريب. تُحتسب النتائج في مكانها المخصص بعد التحقق منها." },
  review: { eyebrow: "خطوة كل يوم", title: "جدول المراجعة", description: "أنشطة غير منجزة موزعة على سبعة أيام، وفق الصف ومواد التركيز التي اخترتها." },
  "study-plan": { eyebrow: "على إيقاعك", title: "خطة المذاكرة", description: "خصّص المواد والوقت الذي يناسبك؛ تُحفظ اختياراتك على هذا الجهاز فقط." },
  achievements: { eyebrow: "تقدّم حقيقي", title: "إنجازاتك", description: "إنجازات مستمدة من الأنشطة المتحققة والنقاط المسجلة فعلًا." },
  preferences: { eyebrow: "إعدادات التعلّم", title: "التفضيلات", description: "اضبط الصف والمظهر والهدف اليومي المحفوظ محليًا." },
};

function readPlan(): LocalPlan {
  const fallback = { subjects: [...SUBJECTS], goalMinutes: 30 };
  try {
    const raw = localStorage.getItem(PLAN_KEY);
    if (!raw) return fallback;
    const saved = JSON.parse(raw) as Partial<LocalPlan>;
    return {
      subjects: Array.isArray(saved.subjects) ? saved.subjects.filter((s): s is string => typeof s === "string" && SUBJECTS.includes(s)) : fallback.subjects,
      goalMinutes: typeof saved.goalMinutes === "number" && saved.goalMinutes >= 5 && saved.goalMinutes <= 240 ? saved.goalMinutes : fallback.goalMinutes,
    };
  } catch { return fallback; }
}

const dateLabel = (date: Date) => new Intl.DateTimeFormat("ar", { weekday: "long", day: "numeric", month: "long" }).format(date);

export function LearningToolsPage({ section, grade, activities, verifiedActivityIds, points, dark, accent, onAccentChange, onStartActivity, onGradeChange, onToggleTheme }: LearningToolsProps) {
  const [plan, setPlan] = useState<LocalPlan>(readPlan);
  const [encouragementEnabled, setEncouragementEnabled] = useState(() => { try { return localStorage.getItem(ENCOURAGEMENT_ENABLED_KEY) === "true"; } catch { return false; } });
  const [timerActive, setTimerActive] = useState(() => { try { return Number(localStorage.getItem(ENCOURAGEMENT_END_KEY)) > Date.now(); } catch { return false; } });
  useEffect(() => {
    try { localStorage.setItem(PLAN_KEY, JSON.stringify(plan)); } catch { /* التخزين المحلي غير متاح */ }
  }, [plan]);

  useEffect(() => {
    try { localStorage.setItem(ENCOURAGEMENT_ENABLED_KEY, String(encouragementEnabled)); if (!encouragementEnabled) { localStorage.removeItem(ENCOURAGEMENT_END_KEY); setTimerActive(false); } } catch { /* التخزين المحلي غير متاح */ }
  }, [encouragementEnabled]);

  function toggleStudyTimer() {
    try {
      if (timerActive) { localStorage.removeItem(ENCOURAGEMENT_END_KEY); setTimerActive(false); }
      else { localStorage.setItem(ENCOURAGEMENT_END_KEY, String(Date.now() + 15 * 60 * 1000)); setTimerActive(true); }
      window.dispatchEvent(new Event("midaverse-study-timer-change"));
    } catch { /* التخزين المحلي غير متاح */ }
  }

  const verified = useMemo(() => new Set(verifiedActivityIds), [verifiedActivityIds]);
  const gradeActivities = useMemo(() => activities.filter((activity) => activity.grade === grade), [activities, grade]);
  const gradeSubjects = useMemo(() => officialSubjectsForGrade(grade), [grade]);
  const pendingActivities = useMemo(() => gradeActivities.filter((activity) => !verified.has(activity.id)), [gradeActivities, verified]);
  const reviewActivities = useMemo(() => pendingActivities.filter((activity) => plan.subjects.includes(activity.subject)), [pendingActivities, plan.subjects]);
  const copy = SECTION_COPY[section];
  const toggleSubject = (subject: string) => setPlan((current) => ({ ...current, subjects: current.subjects.includes(subject) ? current.subjects.filter((item) => item !== subject) : [...current.subjects, subject] }));

  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date(); date.setHours(0, 0, 0, 0); date.setDate(date.getDate() + index);
    return { date, activity: reviewActivities[index] };
  }), [reviewActivities]);

  const completedCount = verifiedActivityIds.filter((id) => activities.some((activity) => activity.id === id && activity.grade === grade)).length;
  const achievements = [
    { title: "أول خطوة", detail: "تحقّق من نشاط واحد على الأقل", unlocked: completedCount >= 1, icon: CheckCircle2 },
    { title: "مثابر", detail: "تحقّق من 5 أنشطة", unlocked: completedCount >= 5, icon: Flame },
    { title: "عشر محطات", detail: "تحقّق من 10 أنشطة", unlocked: completedCount >= 10, icon: Trophy },
    { title: "رصيد المعرفة", detail: "اجمع 50 نقطة تراكمية أو أكثر عبر صفوفك", unlocked: points >= 50, icon: Award },
  ];

  return <main className="learning-tools" dir="rtl">
    <header className="learning-tools__header">
      <div><p className="learning-tools__eyebrow"><span />{copy.eyebrow}</p><h1>{copy.title}</h1><p className="learning-tools__description">{copy.description}</p></div>
      <div className="learning-tools__grade"><span>الصف</span><strong>{grade}</strong><span>الأساسي</span></div>
    </header>

    {section === "tests" && <section aria-label="أنشطة الاختبار">
      <div className="learning-tools__section-head"><div><h2>أنشطة الصف {grade}</h2><p>اختر تدريبًا لبدء النشاط</p></div><span className="learning-tools__count">{gradeActivities.length} أنشطة</span></div>
      {gradeActivities.length ? <div className="learning-tools__grid">{gradeActivities.map((activity) => {
        const done = verified.has(activity.id);
        return <article className={`learning-tools__card ${done ? "is-done" : ""}`} key={activity.id}>
          <div className="learning-tools__card-top"><span className="learning-tools__subject">{activity.subject}</span>{done && <span className="learning-tools__done"><Check size={14} /> مكتمل</span>}</div>
          <h3>{activity.title}</h3><p className="learning-tools__question">{activity.question}</p>
          <div className="learning-tools__card-foot"><span><Clock3 size={15} /> {activity.minutes} دقائق</span><button type="button" onClick={() => onStartActivity(activity)}><Play size={15} /> {done ? "أعد التدريب" : "ابدأ النشاط"}</button></div>
        </article>;
      })}</div> : <EmptyState text="لا توجد أنشطة متاحة لهذا الصف حاليًا." />}
    </section>}

    {section === "review" && <section><div className="learning-tools__section-head"><div><h2>الأيام السبعة المقبلة</h2><p>أنشطة غير منجزة موزعة على أيام الأسبوع</p></div><span className="learning-tools__count">{pendingActivities.length} متبقية</span></div>
      {reviewActivities.length ? <div className="learning-tools__week">{weekDays.map(({ date, activity }, index) => <article className="learning-tools__day" key={date.toISOString()}><div className="learning-tools__day-date"><span>{index === 0 ? "اليوم" : dateLabel(date).split("،")[0]}</span><strong>{new Intl.DateTimeFormat("ar", { day: "numeric", month: "short" }).format(date)}</strong></div>{activity ? <div className="learning-tools__day-task"><span className="learning-tools__subject">{activity.subject}</span><h3>{activity.title}</h3><span className="learning-tools__meta"><Clock3 size={14} /> {activity.minutes} دقائق</span></div> : <div className="learning-tools__rest"><CheckCircle2 size={18} /><span>مراجعة مرنة أو استراحة</span></div>}{activity && <button type="button" className="learning-tools__day-action" onClick={() => onStartActivity(activity)}>ابدأ <Play size={14} /></button>}</article>)}</div> : <EmptyState text={pendingActivities.length ? "لا توجد أنشطة غير منجزة ضمن مواد التركيز المحددة. غيّر اختياراتك في خطة المذاكرة." : "أحسنت! لا توجد أنشطة غير منجزة لهذا الصف لمراجعتها."} />}
    </section>}

    {section === "study-plan" && <section className="learning-tools__plan-layout"><div className="learning-tools__panel"><div className="learning-tools__section-head"><div><h2>مواد تركيزك</h2><p>مواد المنهج الرسمي للصف {grade}؛ اختر مادة أو أكثر</p></div><BookOpen size={20} /></div><div className="learning-tools__subjects">{gradeSubjects.map((subject) => <label className={`learning-tools__subject-option ${plan.subjects.includes(subject) ? "selected" : ""}`} key={subject}><input type="checkbox" checked={plan.subjects.includes(subject)} onChange={() => toggleSubject(subject)} /><span className="learning-tools__check"><Check size={13} /></span>{subject}</label>)}</div></div>
      <div className="learning-tools__panel learning-tools__goal-panel"><div className="learning-tools__goal-icon"><Target size={22} /></div><h2>هدفك اليومي</h2><p>كم دقيقة تود تخصيصها للمذاكرة كل يوم؟</p><div className="learning-tools__range-row"><input aria-label="الهدف اليومي بالدقائق" type="range" min="5" max="120" step="5" value={plan.goalMinutes} onChange={(event) => setPlan((current) => ({ ...current, goalMinutes: Number(event.target.value) }))} /><strong>{plan.goalMinutes}<small>دقيقة</small></strong></div><div className="learning-tools__range-labels"><span>٥ دقائق</span><span>ساعتان</span></div><div className="learning-tools__saved-note"><CheckCircle2 size={16} /> يُحفظ هدفك واختياراتك على هذا الجهاز فقط.</div></div>
    </section>}

    {section === "achievements" && <section><div className="learning-tools__achievement-summary"><div className="learning-tools__trophy"><Trophy size={25} /></div><div><span>رصيدك التراكمي</span><strong>{points}<small> نقطة</small></strong></div><div className="learning-tools__summary-divider" /><div><span>أنشطة تحققت منها</span><strong>{completedCount}<small> نشاط</small></strong></div></div><div className="learning-tools__section-head"><div><h2>محطات التعلّم</h2><p>تُفتح الشارات عند تحقق شروطها</p></div></div><div className="learning-tools__grid learning-tools__badges">{achievements.map(({ title, detail, unlocked, icon: Icon }) => <article className={`learning-tools__badge ${unlocked ? "unlocked" : "locked"}`} key={title}><div className="learning-tools__badge-icon"><Icon size={23} /></div><div><h3>{title}</h3><p>{detail}</p></div><span className="learning-tools__badge-status">{unlocked ? "مفتوحة" : "لم تُفتح بعد"}</span></article>)}</div></section>}

    {section === "preferences" && <section className="learning-tools__preferences"><div className="learning-tools__panel"><div className="learning-tools__section-head"><div><h2>الصف الدراسي</h2><p>تتغير الأنشطة وجدول المراجعة بحسب اختيارك</p></div><Settings2 size={20} /></div><div className="learning-tools__select-label"><span>اختر صفك</span><GradePicker variant="preferences" grade={grade} onChange={onGradeChange} /></div></div>
      <div className="learning-tools__panel learning-tools__appearance-panel"><div className="learning-tools__section-head"><div><h2>مظهر الواجهة</h2><p>ألوان هادئة تساعدك على التركيز أثناء التعلّم</p></div>{dark ? <Moon size={20} /> : <Sun size={20} />}</div><div className="learning-tools__theme-choice"><span>{dark ? "الوضع الداكن" : "الوضع الفاتح"}</span><button type="button" className={`learning-tools__switch ${dark ? "on" : ""}`} role="switch" aria-checked={dark} aria-label="تبديل المظهر" onClick={onToggleTheme}><span /></button></div><div className="learning-tools__palette-heading"><span>ألوان التركيز · {ACCENT_PALETTE.length} لونًا</span><output><i style={{ backgroundColor: accent }} />{ACCENT_NAMES[accent.toLowerCase()] ?? accent.toUpperCase()}</output></div><div className="learning-tools__accent-picker" role="group" aria-label="اختر لونًا يساعد على التركيز">{ACCENT_PALETTE.map((color) => <button key={color} type="button" className={`learning-tools__accent-chip ${accent.toLowerCase() === color ? "selected" : ""}`} style={{ backgroundColor: color, color: swatchInk(color) }} aria-label={`لون التركيز: ${ACCENT_NAMES[color]}`} title={ACCENT_NAMES[color]} aria-pressed={accent.toLowerCase() === color} onClick={() => onAccentChange(color)}>{accent.toLowerCase() === color && <Check size={14} strokeWidth={3} aria-hidden="true" />}</button>)}</div><label className="learning-tools__custom-color"><span>اختر لونًا مخصصًا عند الحاجة</span><input type="color" value={/^#[0-9a-f]{6}$/i.test(accent) ? accent : FOCUS_DEFAULT} aria-label="اختر لونًا مخصصًا" onChange={(event) => onAccentChange(event.target.value.toLowerCase())} /><output>{accent.toUpperCase()}</output></label><p className="learning-tools__palette-note">تستخدم هذه الدرجات تشبعًا منخفضًا وتباينًا واضحًا لتقليل التشتيت. يُحفظ اختيارك على هذا الجهاز.</p></div>
      <div className="learning-tools__panel"><div className="learning-tools__section-head"><div><h2>الهدف اليومي</h2><p>وقت مذاكرة مستهدف، محفوظ محليًا فقط</p></div><Target size={20} /></div><div className="learning-tools__range-row"><input aria-label="الهدف اليومي بالدقائق" type="range" min="5" max="120" step="5" value={plan.goalMinutes} onChange={(event) => setPlan((current) => ({ ...current, goalMinutes: Number(event.target.value) }))} /><strong>{plan.goalMinutes}<small>دقيقة</small></strong></div><div className="learning-tools__range-labels"><span>٥ دقائق</span><span>ساعتان</span></div></div>
      <div className="learning-tools__panel encouragement-panel"><div className="learning-tools__section-head"><div><h2>تشجيعات أثناء المراجعة</h2><p>رسالة داخل الموقع بعد جلسة مراجعة مدتها 15 دقيقة</p></div><Sparkles size={20} /></div><div className="learning-tools__theme-choice"><span>تفعيل التشجيعات الاختيارية</span><button type="button" className={`learning-tools__switch ${encouragementEnabled ? "on" : ""}`} role="switch" aria-checked={encouragementEnabled} aria-label="تفعيل التشجيعات" onClick={() => setEncouragementEnabled((value) => !value)}><span /></button></div><p className="encouragement-privacy">لا تُرسل إشعارات خارج الموقع. تبقى عبارة التشجيع داخل هذه الصفحة وعلى هذا الجهاز.</p><button type="button" className="encouragement-timer-button" disabled={!encouragementEnabled} onClick={toggleStudyTimer}>{timerActive ? "إيقاف مؤقت الـ15 دقيقة" : "ابدأ مراجعة 15 دقيقة"}</button></div></section>}
  </main>;
}

function EmptyState({ text }: { text: string }) { return <div className="learning-tools__empty"><CalendarDays size={24} /><p>{text}</p></div>; }

export default LearningToolsPage;
