import MiniNxLoader from "@/components/ui/MiniNxLoader";
import MiniNxFlight from "@/components/ui/MiniNxFlight";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpLeft, Atom, BookMarked, BookOpen, BookText, Calculator, ChartNoAxesCombined, CalendarDays, ClipboardCheck, CircleHelp, Check, CircleCheck, Clock3, Compass, CreditCard, ExternalLink, Flame, FlaskConical, FolderOpen, Globe2, Home, Landmark, Languages, LibraryBig, Mail, LockKeyhole, LogIn, Menu, MessagesSquare, NotebookPen, Monitor, Moon, Palette, Search, School, Send, Settings2, ShieldCheck, Sparkles, Star, Sun, Target, Trophy, UserRound, X,  } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { activities, activitiesForGrade, genericActivityIds, POINTS_PER_ACTIVITY, type LearningActivity } from "@shared/learning-activities";
import { GradePicker } from "@/components/GradePicker";
import MidaBackground from "@/components/MidaBackground";
const GradientWaves = lazy(() => import("@/components/GradientWaves"));
const GradientASCII = lazy(() => import("@/components/GradientASCII"));
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { officialLibraryBooks, officialSubjectsForGrade } from "@shared/library";
import { ENCOURAGEMENT_ENABLED_KEY, ENCOURAGEMENT_END_KEY, ENCOURAGEMENT_PHRASES } from "./encouragement";
import "./points-page.css";

const AccountPage = lazy(() => import("./AccountPage"));
const StudyDashboard = lazy(() => import("@/components/StudyDashboard"));
const LearningToolsPage = lazy(() => import("./LearningToolsPage"));
const StudentAssistantPage = lazy(() => import("./StudentAssistantPage").then((page) => ({ default: page.StudentAssistantPage })));
const StudyFilesPage = lazy(() => import("./StudyFilesPage"));
const GlobalLibraryPage = lazy(() => import("./GlobalLibraryPage"));
const RoomsChatPage = lazy(() => import("./RoomsChatPage"));
type Section = "home" | "library" | "global-library" | "summaries" | "tracker" | "points" | "assistant" | "chats" | "files" | "tests" | "review" | "study-plan" | "achievements" | "preferences" | "account" | "help";
type BookMode = "choices" | "summary" | "browse";
type Activity = LearningActivity;
type PointsDetail = { username: string; grade: number; points: number; activityCount: number; rank: number | null; isSelf: boolean; localPoints?: number; schoolName?: string | null };
type Book = {
  id: string;
  title: string;
  subject: string;
  description: string;
  grade: number;
  accent: string;
  mark: string;
  minutes: number;
  term?: string;
  officialUrl?: string;
  readerUrl?: string;
  pdfUrl?: string;
  isOfficial?: boolean;
  activity?: Activity;
};
type SavedState = { verifiedActivityIds: string[]; grade: number; dark: boolean; darkPreferenceSet: boolean; accent: string };
type HeroEffect = "ascii" | "waves";
type ReaderInfo = { bookId: string; url: string; embeddable: boolean; availability: "allowed" | "blocked" | "unavailable"; officialUrl: string };

const STORAGE_KEY = "midaverse-learning-v2";
const PENDING_BOOK_SUMMARY_KEY = "midaverse-pending-book-summary";
const PENDING_ACCOUNT_REDIRECT_KEY = "midaverse-pending-account-return";
const PENDING_SECTION_REDIRECT_KEY = "midaverse-pending-section-return";
const FOCUS_DEFAULT = "#d4ac57";
const LEGACY_ACCENTS: Record<string, string> = { gold: FOCUS_DEFAULT, blue: "#365f91", sky: "#4f7b72", red: "#9a6f73", gray: "#586b7a" };

function normalizeAccent(value: unknown): string {
  if (typeof value !== "string") return FOCUS_DEFAULT;
  const normalized = value.trim().toLowerCase();
  if (normalized === "#2f5d62") return FOCUS_DEFAULT;
  if (LEGACY_ACCENTS[normalized]) return LEGACY_ACCENTS[normalized];
  return /^#[0-9a-f]{6}$/.test(normalized) ? normalized : FOCUS_DEFAULT;
}

function blendHex(color: string, target: string, amount: number): string {
  const parse = (value: string) => value.slice(1).match(/.{2}/g)?.map((part) => parseInt(part, 16)) ?? [212, 172, 87];
  const [r, g, b] = parse(color);
  const [tr, tg, tb] = parse(target);
  return `#${[r, g, b].map((channel, index) => Math.round(channel + ([tr, tg, tb][index] - channel) * amount).toString(16).padStart(2, "0")).join("")}`;
}

function contrastInk(color: string): string {
  const channels = color.slice(1).match(/.{2}/g)?.map((part) => parseInt(part, 16) / 255) ?? [0.83, 0.67, 0.34];
  const luminance = channels.map((channel) => channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * luminance[0] + 0.7152 * luminance[1] + 0.0722 * luminance[2] > 0.48 ? "#101114" : "#ffffff";
}

const demoBooks: Book[] = [
  { id: "demo-water", title: "رحلة قطرة ماء", subject: "العلوم", description: "اكتشف دورة الماء في الطبيعة خطوة بخطوة.", grade: 5, accent: "sea", mark: "ماء", minutes: 8, activity: activities[1] },
  { id: "demo-numbers", title: "أسرار الأعداد", subject: "الرياضيات", description: "مغامرة قصيرة لفهم الكسور والأنماط.", grade: 5, accent: "sand", mark: "١٢٣", minutes: 10, activity: activities[0] },
  { id: "demo-oman", title: "حكايات من عُمان", subject: "الدراسات الاجتماعية", description: "تعرف على معالم وتقاليد من وطننا.", grade: 6, accent: "olive", mark: "عُمان", minutes: 12, activity: activities[3] },
  { id: "demo-words", title: "حديقة الكلمات", subject: "اللغة العربية", description: "اقرأ، لاحظ، وابنِ جملة أجمل.", grade: 6, accent: "rose", mark: "أبجد", minutes: 7, activity: activities[2] },
  { id: "demo-planet", title: "كوكبنا الأخضر", subject: "العلوم", description: "أفكار عملية لفهم الأنظمة البيئية.", grade: 7, accent: "olive", mark: "نُمُو", minutes: 11, activity: activities[1] },
  { id: "demo-geometry", title: "هندسة حولنا", subject: "الرياضيات", description: "أشكال وزوايا نكتشفها في الحياة اليومية.", grade: 8, accent: "sea", mark: "△", minutes: 9, activity: activities[0] },
];

const officialBooks: Book[] = officialLibraryBooks.map((record, index) => ({
  id: record.id,
  title: record.title,
  subject: record.subject,
  description: record.description,
  grade: record.grade,
  accent: ["olive", "sand", "sea", "rose"][index % 4],
  mark: record.subject === "اللغة الإنجليزية" ? "EN" : record.subject.slice(0, 2),
  minutes: 0,
  term: record.term,
  officialUrl: record.officialUrl,
  readerUrl: record.readerUrl,
  pdfUrl: record.pdfUrl,
  isOfficial: true,
}));

const books: Book[] = [...demoBooks, ...officialBooks];
const officialGradeHasBooks = (grade: number) => officialBooks.some((book) => book.grade === grade);
const navigationGroups: { label: string; items: { id: Section; label: string; icon: LucideIcon }[]; themeToggle?: boolean }[] = [
  { label: "الصفحة الرئيسية", items: [
    { id: "home", label: "الصفحة الرئيسية", icon: Home },
    { id: "library", label: "مكتبتي", icon: LibraryBig },
    { id: "global-library", label: "المكتبة العالمية", icon: Globe2 },
  ] },
  { label: "الحوار والاستكشاف", items: [
    { id: "assistant", label: "المساعد الذكي", icon: Sparkles },
    { id: "chats", label: "الرومات والدردشة", icon: MessagesSquare },
  ] },
  { label: "التعلّم والمعرفة", items: [
    { id: "summaries", label: "الملخصات الذكية", icon: BookOpen },
    { id: "files", label: "الملفات الدراسية", icon: FolderOpen },
    { id: "tests", label: "الاختبارات", icon: ClipboardCheck },
  ] },
  { label: "التعلّم والإنجاز", items: [
    { id: "tracker", label: "متتبّع الأداء", icon: ChartNoAxesCombined },
    { id: "points", label: "المراكز والنقاط", icon: CreditCard },
    { id: "review", label: "جدول المراجعة", icon: CalendarDays },
    { id: "study-plan", label: "خطة الدراسة", icon: NotebookPen },
    { id: "achievements", label: "الإنجازات", icon: Trophy },
  ] },
  { label: "التفضيلات", themeToggle: true, items: [
    { id: "preferences", label: "التفضيلات", icon: Settings2 },
    { id: "account", label: "ملف الطالب", icon: UserRound },
  ] },
  { label: "المساعدة", items: [
    { id: "help", label: "مركز المساعدة", icon: CircleHelp },
  ] },
];
const navigation = navigationGroups.flatMap((group) => group.items);
const mobileNavigation = navigation.filter((item) => ["home", "library", "chats", "assistant", "account"].includes(item.id));

function normalizeTrackerSubject(subject: string): string {
  const value = subject.trim().replace(/\s+/g, " ").replace(/[إأآ]/g, "ا");
  if (/دراسات/.test(value)) return "الدراسات الاجتماعية";
  if (/لغتي|عربي/.test(value)) return "اللغة العربية";
  if (/انجليزي/.test(value)) return "اللغة الإنجليزية";
  if (/اسلام|ديني/.test(value)) return "التربية الإسلامية";
  return subject.trim().replace(/\s+/g, " ");
}

function initialSection(): Section {
  if (typeof window === "undefined") return "home";
  const requestedSection = new URLSearchParams(window.location.search).get("section");
  return navigation.some((item) => item.id === requestedSection) ? (requestedSection as Section) : "home";
}

function readSavedState(): SavedState {
  const fallback: SavedState = { verifiedActivityIds: [], grade: 5, dark: true, darkPreferenceSet: false, accent: FOCUS_DEFAULT };
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (!value) return fallback;
    const parsed = JSON.parse(value) as Partial<SavedState>;
    const grade = typeof parsed.grade === "number" && parsed.grade >= 5 && parsed.grade <= 12 ? parsed.grade : 5;
    const savedActivityIds = Array.isArray(parsed.verifiedActivityIds) ? parsed.verifiedActivityIds.filter((id): id is string => typeof id === "string") : [];
    const darkPreferenceSet = parsed.darkPreferenceSet === true;
    return {
      verifiedActivityIds: savedActivityIds.map((id) => genericActivityIds.has(id) ? `${id}-g${grade}` : id),
      grade,
      dark: darkPreferenceSet ? Boolean(parsed.dark) : true,
      darkPreferenceSet,
      accent: normalizeAccent(parsed.accent),
    };
  } catch {
    return fallback;
  }
}

function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand-lockup ${compact ? "brand-lockup-compact" : ""}`}>
      <img src="/assets/midaverse-app-logo.png" alt="شعار تطبيق Midaverse AI" />
      {!compact && <span className="brand-wordmark">Midaverse<span>-AI</span></span>}
    </div>
  );
}

function SchoolIdentityCard() {
  return (
    <section className="school-identity-card" aria-label="المدرسة المرتبطة بالتطبيق">
      <div className="school-logo-frame">
        <img src="/assets/sheikh-saeed-school-logo.webp" alt="شعار مدرسة الشيخ سعيد بن حمد الحارثي" />
      </div>
      <div className="school-identity-copy">
        <p className="eyebrow"><School size={14} /> مدرستي</p>
        <div className="school-name-row">
          <h2>مدرسة الشيخ سعيد بن حمد الحارثي</h2>
          <a className="school-poster-thumb" href="/assets/midaverse-elite-qr-poster.png" target="_blank" rel="noreferrer" aria-label="فتح ملصق MidaVerse بالحجم الكامل" title="عرض الملصق بالحجم الكامل">
            <img src="/assets/midaverse-elite-qr-poster.png" alt="ملصق MidaVerse" loading="lazy" decoding="async" />
          </a>
        </div>
        <p>التعليم الأساسي (٧–٩) · للبنين · السيب، مسقط</p>
      </div>
      <span className="school-identity-badge">مدرسة حكومية</span>
    </section>
  );
}

function SectionHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="section-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
        {description && <p className="section-description">{description}</p>}
      </div>
      {action}
    </div>
  );
}

function SectionFallback() {
  return <div className="section-loading" role="status"><MiniNxLoader size={30} /> جارٍ تجهيز مساحتك…</div>;
}

function bookCoverTheme(subject: string) {
  if (/أحياء|علوم|biology/i.test(subject)) return "biology";
  if (/كيمياء|chemistry/i.test(subject)) return "chemistry";
  if (/فيزياء|physics/i.test(subject)) return "physics";
  if (/رياضيات|math/i.test(subject)) return "math";
  if (/إنجليزية|انجليزية|english/i.test(subject)) return "english";
  if (/عربية|لغتي|arabic/i.test(subject)) return "arabic";
  if (/إسلامية|اسلامية|ديني/i.test(subject)) return "islamic";
  if (/اجتماعية|الدراسات|social/i.test(subject)) return "social";
  if (/تقنية|معلومات|computer/i.test(subject)) return "technology";
  if (/فنون|art/i.test(subject)) return "arts";
  return "knowledge";
}

function bookCoverIcon(subject: string): LucideIcon {
  const theme = bookCoverTheme(subject);
  if (theme === "biology" || theme === "physics") return Atom;
  if (theme === "chemistry") return FlaskConical;
  if (theme === "math") return Calculator;
  if (theme === "english") return Languages;
  if (theme === "arabic") return BookText;
  if (theme === "islamic") return Landmark;
  if (theme === "social") return Globe2;
  if (theme === "technology") return Monitor;
  if (theme === "arts") return Palette;
  return BookOpen;
}

function BookCard({ book, onOpen }: { book: Book; onOpen: (book: Book) => void }) {
  const CoverIcon = bookCoverIcon(book.subject);
  return (
    <button className="book-card" onClick={() => onOpen(book)} aria-label={`${book.officialUrl ? "اختر إجراء للكتاب" : "افتح"} ${book.subject} ${book.title}`}>
      <div className={`book-art book-cover book-cover-${bookCoverTheme(book.subject)} book-art-${book.accent}`} aria-hidden="true">
        <span className="book-cover-orbit book-cover-orbit-one" />
        <span className="book-cover-orbit book-cover-orbit-two" />
        <span className="book-cover-seal"><CoverIcon size={23} strokeWidth={1.6} /></span>
        <span className="book-cover-subject">{book.subject}</span>
        <strong className="book-cover-title" dir="auto">{book.title}</strong>
        <span className="book-cover-grade">الصف {book.grade}{book.term ? ` · ${book.term}` : ""}</span>
        <span className="book-cover-mark" dir="auto">{book.mark}</span>
      </div>
      <div className="book-card-content">
        <div className="book-meta"><span>{book.officialUrl ? "كتاب رسمي" : "رحلة تفاعلية"}</span><span>{book.officialUrl ? `الصف ${book.grade}` : `${book.minutes} دقائق`}</span></div>
        <span className="book-open-label">{book.officialUrl ? "اختر إجراء الكتاب" : "افتح النشاط"} {book.officialUrl ? <BookOpen size={14} /> : <ArrowLeft size={15} />}</span>
      </div>
    </button>
  );
}

export default function HomePage() {
  const appRef = useRef<HTMLDivElement | null>(null);
  const [saved, setSaved] = useState<SavedState>(readSavedState);
  const [section, setSection] = useState<Section>(initialSection);
  const [pointsGrade, setPointsGrade] = useState(() => readSavedState().grade);
  const [pointsDetail, setPointsDetail] = useState<PointsDetail | null>(null);
  const [leaderboardSearch, setLeaderboardSearch] = useState("");
  const [leaderboardSort, setLeaderboardSort] = useState<"rank" | "points" | "activities">("rank");
  const [pageTransition, setPageTransition] = useState(0);
  const [subjectFilter, setSubjectFilter] = useState("الكل");
  const [heroEffect] = useState<HeroEffect>("ascii");
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [bookMode, setBookMode] = useState<BookMode>("choices");
  const [bookSummaries, setBookSummaries] = useState<Record<string, string>>({});
  const [summaryError, setSummaryError] = useState("");
  const [summarySlow, setSummarySlow] = useState(false);
  const [readerLoaded, setReaderLoaded] = useState(false);
  const [readerSlow, setReaderSlow] = useState(false);
  const [readerInfo, setReaderInfo] = useState<ReaderInfo | null>(null);
  const [readerError, setReaderError] = useState("");
  const [activeQuiz, setActiveQuiz] = useState<Activity | null>(null);
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [quizFeedback, setQuizFeedback] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [focusMessage, setFocusMessage] = useState("");
  const [encouragementMessage, setEncouragementMessage] = useState("");
  const [contactOpen, setContactOpen] = useState(false);
  const [contactMessage, setContactMessage] = useState("");
  const [contactStatus, setContactStatus] = useState("");
  const { user, loading: authLoading } = useAuth();
  const accountGrade = typeof user?.grade === "number" && Number.isInteger(user.grade) && user.grade >= 5 && user.grade <= 12 ? user.grade : null;
  const leaderboardQuery = trpc.points.leaderboard.useQuery({ grade: pointsGrade }, { enabled: Boolean(user && section === "points"), retry: false, refetchOnWindowFocus: false });
  const submitLeaderboardScore = trpc.points.recordActivity.useMutation({ onSuccess: () => { void leaderboardQuery.refetch(); } });
  const visibleLeaderboardEntries = useMemo(() => {
    const term = leaderboardSearch.trim().toLocaleLowerCase();
    return [...(leaderboardQuery.data?.entries ?? [])]
      .filter((entry) => !term || entry.username.toLocaleLowerCase().includes(term))
      .sort((a, b) => leaderboardSort === "points"
        ? b.points - a.points || a.rank - b.rank
        : leaderboardSort === "activities"
          ? b.activityCount - a.activityCount || a.rank - b.rank
          : a.rank - b.rank);
  }, [leaderboardQuery.data?.entries, leaderboardSearch, leaderboardSort]);
  const { mutate: requestBookSummary, isPending: summaryLoading } = trpc.books.summarize.useMutation({
    onSuccess: (result) => setBookSummaries((current) => ({ ...current, [result.bookId]: result.summary })),
    onError: (error) => setSummaryError(error.message),
  });
  const { mutate: requestBookReader, isPending: readerResolving } = trpc.books.resolveReader.useMutation({
    onSuccess: (result) => { setReaderInfo(result); setReaderError(""); },
    onError: (error) => { setReaderInfo(null); setReaderError(error.message); },
  });
  const sendContactMessage = trpc.contact.send.useMutation();
  const { mutate: notifyVisitorEntry } = trpc.visitor.enter.useMutation();

  useEffect(() => {
    if (accountGrade !== null) setPointsGrade(accountGrade);
  }, [accountGrade]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    document.documentElement.classList.toggle("dark-mode", saved.dark);
  }, [saved]);

  useEffect(() => {
    try { localStorage.setItem("midaverse-hero-effect", heroEffect); } catch { /* التخزين المحلي غير متاح */ }
  }, [heroEffect]);

  useEffect(() => {
    const noticeKey = "midaverse-visitor-entry-notified";
    try {
      if (sessionStorage.getItem(noticeKey) === "1") return;
      sessionStorage.setItem(noticeKey, "1");
    } catch {
      // Continue without browser storage; the server still rate-limits the notice.
    }
    notifyVisitorEntry(undefined, {
      onError: () => {
        try { sessionStorage.removeItem(noticeKey); } catch { /* التخزين المحلي غير متاح */ }
      },
    });
  }, [notifyVisitorEntry]);

  useEffect(() => {
    const scope = appRef.current;
    if (!scope) return;
    scope.classList.add("motion-ready");
    return () => scope.classList.remove("motion-ready");
  }, []);

  useEffect(() => {
    if (section !== "home" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const scope = appRef.current;
    if (!scope) return;
    let cancelled = false;
    let revert = () => {};
    void Promise.all([
      import("gsap"),
      import("gsap/ScrollTrigger"),
      import("gsap/SplitText"),
      import("gsap/MotionPathPlugin"),
    ]).then(([gsapModule, scrollTriggerModule, splitTextModule, motionPathModule]) => {
      if (cancelled || !scope.isConnected) return;
      const gsap = gsapModule.default;
      const { ScrollTrigger } = scrollTriggerModule;
      const { SplitText } = splitTextModule;
      const { MotionPathPlugin } = motionPathModule;
      gsap.registerPlugin(ScrollTrigger, SplitText, MotionPathPlugin);
      const animation = gsap.context(() => {
        gsap.fromTo(".welcome-copy > *", { y: 30, autoAlpha: 0, scale: 0.96 }, {
          y: 0, autoAlpha: 1, scale: 1, duration: 1.2, stagger: 0.16,
          ease: "power3.out", clearProps: "all",
        });
        gsap.fromTo(".welcome-art-frame", { y: 0, rotate: 0, scale: 1 }, {
          y: -26, rotate: 2.4, scale: 1.035, ease: "none",
          scrollTrigger: { trigger: ".welcome-row", start: "top bottom", end: "bottom top", scrub: 1.2 },
        });
        gsap.fromTo(".welcome-art-wrap", { scale: 0.94, autoAlpha: 0 }, {
          scale: 1, autoAlpha: 1, ease: "none",
          scrollTrigger: { trigger: ".welcome-row", start: "top 85%", end: "center 45%", scrub: 1.2 },
        });
        gsap.fromTo(".quick-stats .stat-card", { y: 28, autoAlpha: 0, scale: 0.94 }, {
          y: 0, autoAlpha: 1, scale: 1, duration: 1.2, stagger: 0.14,
          ease: "back.out(1.2)", clearProps: "all",
          scrollTrigger: { trigger: ".quick-stats", start: "top 88%", once: true },
        });
        gsap.fromTo(".box", { x: -42, y: 18, autoAlpha: 0, scale: 0.92 }, {
          x: 0, y: 0, autoAlpha: 1, scale: 1, duration: 1.2,
          ease: "power3.out", stagger: 0.14,
          scrollTrigger: { trigger: ".quick-stats", start: "top 88%", once: true },
        });

        const splitInstances = Array.from(scope.querySelectorAll<HTMLElement>(".split")).map((target) => SplitText.create(target, {
          type: "lines, words", mask: "lines", autoSplit: true,
          onSplit: (self) => gsap.from(self.words, {
            duration: 1.2, y: 36, rotateX: -12, autoAlpha: 0, stagger: 0.08,
            ease: "power3.out", clearProps: "transform,opacity,visibility",
          }),
        }));

        gsap.to("#midaverse-motion-dot", {
          duration: 18, repeat: -1, ease: "none",
          onUpdate: function () {
            const progress = this.progress();
            const behindCentralM = progress > 0.04 && progress < 0.48;
            gsap.set("#midaverse-motion-dot", { autoAlpha: behindCentralM ? 0 : 1 });
          },
          motionPath: { path: "#midaverse-motion-path", align: "#midaverse-motion-path", alignOrigin: [0.5, 0.5] },
        });
        return () => splitInstances.forEach((instance) => instance.revert());
      }, scope);
      revert = () => animation.revert();
    }).catch((error: unknown) => {
      console.warn("Homepage motion enhancement could not be loaded", error);
    });
    return () => { cancelled = true; revert(); };
  }, [section]);

  useEffect(() => {
    const scope = appRef.current;
    if (!scope) return;
    const revealSelectors = [
      ".page-content .panel-card",
      ".page-content .stat-card",
      ".page-content .metric-card",
      ".page-content .book-card",
      ".page-content .help-card",
      ".page-content .library-intro-strip",
      ".page-content .global-library-entry",
      ".page-content .official-source",
      ".page-content .tracker-hero",
      ".page-content .contact-help-cta",
      ".page-content .assistant-screen",
      ".page-content .study-files-card",
    ];
    scope.querySelectorAll<HTMLElement>(revealSelectors.join(",")).forEach((item) => item.setAttribute("data-scroll-reveal", ""));
    const revealItems = Array.from(scope.querySelectorAll<HTMLElement>("[data-scroll-reveal]"));
    if (!revealItems.length) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      revealItems.forEach((item) => item.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -10% 0px" });
    revealItems.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [section]);

  useEffect(() => {
    const checkTimer = () => {
      try {
        if (localStorage.getItem(ENCOURAGEMENT_ENABLED_KEY) !== "true") return;
        const endAt = Number(localStorage.getItem(ENCOURAGEMENT_END_KEY));
        if (endAt > 0 && Date.now() >= endAt) {
          localStorage.removeItem(ENCOURAGEMENT_END_KEY);
          setEncouragementMessage(ENCOURAGEMENT_PHRASES[Math.floor(Date.now() / 60000) % ENCOURAGEMENT_PHRASES.length]);
        }
      } catch { /* التخزين المحلي غير متاح */ }
    };
    checkTimer();
    const timer = window.setInterval(checkTimer, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    let pendingBookId: string | null = null;
    try {
      pendingBookId = sessionStorage.getItem(PENDING_BOOK_SUMMARY_KEY);
      if (pendingBookId) sessionStorage.removeItem(PENDING_BOOK_SUMMARY_KEY);
    } catch {
      return;
    }
    const pendingBook = books.find((book) => book.id === pendingBookId && book.isOfficial);
    if (!pendingBook) return;
    setSelectedBook(pendingBook);
    setBookMode("summary");
    setSummaryError("");
    setReaderLoaded(false);
    requestBookSummary({ bookId: pendingBook.id });
  }, [authLoading, user?.username, requestBookSummary]);

  useEffect(() => {
    if (authLoading || !user) return;
    try {
      if (sessionStorage.getItem(PENDING_ACCOUNT_REDIRECT_KEY) !== "1") return;
      sessionStorage.removeItem(PENDING_ACCOUNT_REDIRECT_KEY);
      setSection("account");
    } catch {
      return;
    }
  }, [authLoading, user?.username]);

  useEffect(() => {
    if (authLoading || !user) return;
    try {
      const pendingSection = sessionStorage.getItem(PENDING_SECTION_REDIRECT_KEY);
      if (!pendingSection) return;
      sessionStorage.removeItem(PENDING_SECTION_REDIRECT_KEY);
      const target = navigation.find((item) => item.id === pendingSection);
      if (target) setSection(target.id);
    } catch {
      return;
    }
  }, [authLoading, user?.username]);

  useEffect(() => {
    const readerIsEmbeddable = Boolean(readerInfo?.embeddable && readerInfo.bookId === selectedBook?.id);
    if (bookMode !== "browse" || !readerIsEmbeddable || readerLoaded) {
      setReaderSlow(false);
      return;
    }
    const timeoutId = window.setTimeout(() => setReaderSlow(true), 12000);
    return () => window.clearTimeout(timeoutId);
  }, [bookMode, selectedBook?.id, readerInfo?.bookId, readerInfo?.embeddable, readerLoaded]);

  useEffect(() => {
    if (!summaryLoading || bookMode !== "summary") {
      setSummarySlow(false);
      return;
    }
    const timeoutId = window.setTimeout(() => setSummarySlow(true), 10000);
    return () => window.clearTimeout(timeoutId);
  }, [summaryLoading, bookMode, selectedBook?.id]);

  const filteredBooks = useMemo(() => (officialBooks.length ? officialBooks : demoBooks).filter((book) =>
    book.grade === saved.grade &&
    (subjectFilter === "الكل" || book.subject === subjectFilter) &&
    `${book.title} ${book.subject} ${book.description} ${book.term ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()),
  ), [saved.grade, subjectFilter, search]);

  const currentActivities = useMemo(() => activitiesForGrade(saved.grade), [saved.grade]);
  const completedIds = new Set(saved.verifiedActivityIds);
  const visibleTasks = currentActivities.map((activity) => ({ ...activity, done: completedIds.has(activity.id) }));
  const completedTasks = visibleTasks.filter((task) => task.done).length;
  const pointsGradeActivities = useMemo(() => activitiesForGrade(pointsGrade), [pointsGrade]);
  const pointsGradeCompleted = pointsGradeActivities.filter((activity) => completedIds.has(activity.id)).length;
  const gradePoints = pointsGradeCompleted * POINTS_PER_ACTIVITY;
  const gradeLevelNumber = Math.floor(gradePoints / 50) + 1;
  const gradeLevelName = gradePoints >= 150 ? "صانع معرفة" : gradePoints >= 50 ? "مستكشف فضولي" : "بداية الاكتشاف";
  const totalProgress = currentActivities.length ? Math.round(completedTasks / currentActivities.length * 100) : 0;
  const points = saved.verifiedActivityIds.length * POINTS_PER_ACTIVITY;
  const levelNumber = Math.floor(points / 50) + 1;
  const levelName = points >= 150 ? "صانع معرفة" : points >= 50 ? "مستكشف فضولي" : "بداية الاكتشاف";
  const focusTask = visibleTasks.find((task) => !task.done);
  const progress = Object.fromEntries(Array.from(new Set(currentActivities.map((activity) => activity.subject))).map((subject) => {
    const subjectActivities = currentActivities.filter((activity) => activity.subject === subject);
    const completed = subjectActivities.filter((activity) => completedIds.has(activity.id)).length;
    return [subject, subjectActivities.length ? Math.round(completed / subjectActivities.length * 100) : 0];
  })) as Record<string, number>;
  const trackerSubjectProgress = officialSubjectsForGrade(saved.grade).map((subject) => {
    const canonicalSubject = normalizeTrackerSubject(subject);
    const subjectActivities = currentActivities.filter((activity) => normalizeTrackerSubject(activity.subject) === canonicalSubject);
    const completed = subjectActivities.filter((activity) => completedIds.has(activity.id)).length;
    return {
      subject,
      activityCount: subjectActivities.length,
      value: subjectActivities.length ? Math.round(completed / subjectActivities.length * 100) : 0,
    };
  });
  const subjects = ["الكل", ...Array.from(new Set(books.map((book) => book.subject)))];

  function chooseSection(id: Section) {
    if (id === "points" && accountGrade !== null) setPointsGrade(accountGrade);
    setSection(id);
    setPageTransition((current) => current + 1);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openSearch() {
    chooseSection("library");
    window.setTimeout(() => searchRef.current?.focus(), 140);
  }

  function openBook(book: Book) {
    setSelectedBook(book.activity ? { ...book, activity: { ...book.activity, id: `${book.activity.id}-g${saved.grade}`, grade: saved.grade } } : book);
    setBookMode("choices");
    setSummaryError("");
    setSummarySlow(false);
    setReaderLoaded(false);
    setReaderSlow(false);
    setReaderInfo(null);
    setReaderError("");
    setQuizChoice(null);
    setQuizFeedback("");
  }

  function closeBook() {
    setSelectedBook(null);
    setBookMode("choices");
    setSummaryError("");
    setSummarySlow(false);
    setReaderLoaded(false);
    setReaderSlow(false);
    setReaderInfo(null);
    setReaderError("");
  }

  function summarizeBook(book: Book) {
    setBookMode("summary");
    setSummaryError("");
    setSummarySlow(false);
    setReaderLoaded(false);
    if (!book.isOfficial) {
      setBookSummaries((current) => ({
        ...current,
        [book.id]: `ملخص تمهيدي تجريبي\n\n${book.description}\n\nهذا وصف لنشاط تجريبي، وليس ملخصًا لكتاب رسمي.`,
      }));
      return;
    }
    if (!user) {
      try {
        sessionStorage.setItem(PENDING_BOOK_SUMMARY_KEY, book.id);
        setSelectedBook(book);
        setSection("account");
      } catch {
        setSummaryError("يتطلب تلخيص الكتاب إنشاء حساب أو تسجيل الدخول أولًا.");
      }
      return;
    }
    if (!bookSummaries[book.id]) requestBookSummary({ bookId: book.id });
  }

  function browseBook() {
    if (!selectedBook) return;
    setBookMode("browse");
    setReaderLoaded(false);
    setReaderSlow(false);
    setReaderInfo(null);
    setReaderError("");
    setSummaryError("");
    setQuizChoice(null);
    setQuizFeedback("");
    if (selectedBook.isOfficial) requestBookReader({ bookId: selectedBook.id });
  }

  function startActivity(activity: Activity) {
    setActiveQuiz(activity);
    setQuizChoice(null);
    setQuizFeedback("");
  }

  async function submitAnswer(activity: Activity, answerIndex: number) {
    if (answerIndex !== activity.correctIndex) {
      setQuizChoice(null);
      setQuizFeedback("ليست الإجابة الصحيحة بعد. جرّب مرة أخرى؛ لا تُمنح نقاط على هذه المحاولة.");
      return;
    }
    setQuizChoice(answerIndex);
    const alreadyVerified = saved.verifiedActivityIds.includes(activity.id);
    if (!alreadyVerified) {
      setSaved((current) => ({ ...current, verifiedActivityIds: [...current.verifiedActivityIds, activity.id] }));
      setQuizFeedback(`إجابة صحيحة — تحقّق الموقع من النشاط وأُضيفت ${POINTS_PER_ACTIVITY} نقاط.`);
    } else {
      setQuizFeedback("إجابة صحيحة. سبق تسجيل هذا النشاط، لذلك لن تتكرر نقاطه.");
    }
    const leaderboardGrade = accountGrade ?? pointsGrade;
    if (user && leaderboardGrade === activity.grade) {
      try {
        await submitLeaderboardScore.mutateAsync({ activityId: activity.id, answerIndex, grade: leaderboardGrade });
        setQuizFeedback(alreadyVerified
          ? "إجابة صحيحة. تم تأكيد النشاط في ترتيب الصف دون تكرار النقاط."
          : `إجابة صحيحة — تم التحقق من النشاط وإضافة ${POINTS_PER_ACTIVITY} نقاط إلى ترتيب الصف.`);
      } catch (error) {
        const message = error instanceof Error ? error.message : "تعذرت مزامنة النقاط الآن.";
        setQuizFeedback(`${alreadyVerified ? "النشاط محفوظ محليًا بالفعل؛ " : "سُجّل الإنجاز محليًا؛ "}${message}`);
      }
    } else if (user) {
      setQuizFeedback("إجابة صحيحة وسُجلت محليًا؛ لا تُضاف للترتيب إلا إذا طابق النشاط صف الحساب أو الصف الذي اخترته.");
    }
    setFocusMessage("رائع! سجّل الموقع إجابتك الصحيحة.");
    window.setTimeout(() => setFocusMessage(""), 3200);
  }

  async function submitContactMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = contactMessage.trim();
    if (!message || sendContactMessage.isPending) return;
    setContactStatus("");
    try {
      await sendContactMessage.mutateAsync({ message });
      setContactMessage("");
      setContactStatus("تم إرسال رسالتك بنجاح. شكرًا لتواصلك معنا.");
    } catch (error) {
      setContactStatus(error instanceof Error ? error.message : "تعذر إرسال الرسالة الآن. حاول مرة أخرى بعد قليل.");
    }
  }

  const pageTitles: Record<Section, string> = {
    home: "الصفحة الرئيسية", library: "مكتبتي", "global-library": "المكتبة العالمية", summaries: "الملخصات الذكية", tracker: "متتبّع الأداء", points: "المراكز والنقاط",
    assistant: "المساعد الذكي", chats: "الرومات والدردشة", files: "الملفات الدراسية", tests: "الاختبارات", review: "جدول المراجعة",
    "study-plan": "خطة الدراسة", achievements: "الإنجازات", preferences: "التفضيلات", account: "ملف الطالب", help: "مركز المساعدة",
  };
  const pageTitle = pageTitles[section];
  const themeAccent = saved.dark ? blendHex(saved.accent, "#ffffff", 0.28) : blendHex(saved.accent, "#000000", 0.12);
  const themeAccentDeep = saved.dark ? blendHex(saved.accent, "#ffffff", 0.42) : blendHex(saved.accent, "#000000", 0.34);
  const accentText = contrastInk(themeAccent);
  let navSequence = 0;

  return (
    <div ref={appRef} className={`app-shell ${saved.dark ? "dark-mode" : ""}`} data-accent={saved.accent} style={{ "--theme-accent": saved.accent, "--gold": themeAccent, "--gold-deep": themeAccentDeep, "--accent-ink": accentText } as React.CSSProperties} dir="rtl">
      <div className="mida-site-background" aria-hidden="true" />
      <MidaBackground accent={themeAccent} darkMode={saved.dark} />
      <MiniNxFlight />
      {encouragementMessage && <div className="encouragement-toast" role="status"><Sparkles size={18} /><span>{encouragementMessage}</span><button type="button" aria-label="إغلاق التشجيع" onClick={() => setEncouragementMessage("")}>×</button></div>}
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-brand">
          <button type="button" className="brand-home-button" aria-label="العودة إلى الصفحة الرئيسية" onClick={() => chooseSection("home")}>
            <BrandMark />
          </button>
        </div>
        <div className="side-label">مساحة التعلّم</div>
        <nav className="side-nav" aria-label="التنقل الرئيسي">
          {navigationGroups.map((group) => (
            <div className="nav-group" key={group.label}>
              <span className="nav-group-title">{group.label}</span>
              {group.items.map(({ id, label, icon: Icon }) => (
                <button key={id} className={`nav-item ${section === id ? "nav-item-active" : ""}`} onClick={() => chooseSection(id)}>
                  <span className="nav-icon"><Icon size={17} strokeWidth={1.8} /></span>
                  <span>{label}</span>
                  {id === "tracker" && saved.verifiedActivityIds.length > 0 && <span className="nav-dot" />}
                  <span className="nav-index">{String(++navSequence).padStart(2, "0")}</span>
                </button>
              ))}
              {group.themeToggle && <button className="nav-item nav-theme-action" aria-pressed={saved.dark} onClick={() => setSaved((current) => ({ ...current, dark: !current.dark, darkPreferenceSet: true }))}>
                <span className="nav-icon">{saved.dark ? <Sun size={17} /> : <Moon size={17} />}</span>
                <span>مظهر الواجهة</span>
                <span className="nav-theme-state">{saved.dark ? "داكن" : "فاتح"}</span>
              </button>}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-quote">
            <span className="quote-star"><Sparkles size={15} /></span>
            <strong>حان وقت خطوتك التالية</strong>
            <p>نشاط قصير يقرّبك من هدفك اليوم.</p>
            <button className="sidebar-start-button" onClick={() => chooseSection("tests")}>ابدأ الآن <ArrowLeft size={14} /></button>
          </div>
          <div className="founder-signatures sidebar-signatures" aria-label="تواقيع مؤسسي الموقع">
            <img src="/assets/ali-signature.png" alt="توقيع علي" loading="lazy" decoding="async" />
            <img src="/assets/mbrs1-0er-signature.png" alt="توقيع MbrS1_0er" loading="lazy" decoding="async" />
          </div>
          <button className="sidebar-profile" onClick={() => chooseSection("account")} aria-label="فتح الحساب">
            <div className="profile-avatar">{user?.name?.trim().charAt(0) || "ح"}</div>
            <div><strong>{user?.name || "حسابك"}</strong><span>{user ? user.username || user.schoolName || "حساب الطالب" : "تصفح كزائر"}</span></div>
            {user ? <Settings2 size={17} className="profile-settings" /> : <LogIn size={17} className="profile-settings" />}
          </button>
        </div>
      </aside>

      {menuOpen && <button className="mobile-scrim" aria-label="إغلاق القائمة" onClick={() => setMenuOpen(false)} />}

      <main className="main-area">
        <header className={`topbar ${section === "account" ? "topbar-account" : ""}`}>
          <button className="mobile-menu-button" aria-label="فتح القائمة" onClick={() => setMenuOpen(true)}><Menu size={21} /></button>
          <div className="breadcrumb"><span>مساحة التعلّم</span><span className="breadcrumb-divider">/</span><strong>{pageTitle}</strong></div>
          <button type="button" className="topbar-brand brand-home-button" aria-label="العودة إلى الصفحة الرئيسية" onClick={() => chooseSection("home")}>
            <BrandMark compact /><span>𝑀𝑖𝑑𝑎𝑣𝑒𝑟𝑠𝑒</span>
          </button>
          <div className="topbar-actions">
            {user?.username?.toLowerCase() !== "mbrs1_0er" && <GradePicker grade={saved.grade} profileIndependent={user?.role === "admin"} onChange={(grade) => { setSaved((current) => ({ ...current, grade })); setSubjectFilter("الكل"); }} />}
            <button className="account-topbar-button" onClick={() => chooseSection("account")} aria-label={user ? "فتح الحساب" : "تسجيل الدخول"}><span className="account-topbar-icon">{user ? <UserRound size={16} /> : <LogIn size={16} />}</span><span>{user ? "حسابي" : "دخول"}</span></button>
            <button className="icon-button search-shortcut" aria-label="بحث في الكتب" onClick={openSearch}><Search size={17} /></button>
            <button className="icon-button theme-toggle" aria-label="تغيير المظهر" onClick={() => setSaved((current) => ({ ...current, dark: !current.dark, darkPreferenceSet: true }))}>{saved.dark ? <Sun size={18} /> : <Moon size={18} />}</button>
            <button className="top-points" onClick={() => chooseSection("points")} aria-label={`فتح صفحة المراكز والنقاط، رصيدك ${points.toLocaleString("ar")} نقطة`}><span className="points-icon"><Star size={15} fill="currentColor" /></span><span>{points.toLocaleString("ar")} نقطة</span></button>
          </div>
        </header>

        <div className={`page-content page-transition-${pageTransition % 2}`}>
          {section === "home" && <>
            <SchoolIdentityCard />
            <Suspense fallback={<SectionFallback />}><StudyDashboard /></Suspense>
            <section className="welcome-row">
              {heroEffect === "ascii" ? <Suspense fallback={<div className="hero-gradient-ascii hero-ascii-fallback" aria-hidden="true" />}>
                <GradientASCII
                  className="hero-gradient-ascii"
                  colors={[blendHex(saved.accent, "#101522", 0.62), saved.accent, blendHex(saved.accent, "#ffffff", 0.32)]}
                  shape="eclipse"
                  characters=" .:-=+*#@"
                  cellSize={23}
                  density={typeof window !== "undefined" && window.matchMedia("(max-width: 640px)").matches ? 0.5 : 0.64}
                  glyphOpacity={0.76}
                  glow={0.14}
                  flicker={0.08}
                  softness={0.32}
                  flow={0.35}
                  speed={0.42}
                  gradientOpacity={0.62}
                  grain={0.025}
                  mouseInteraction
                  clickEffect="wave"
                  intro
                  dpr={typeof window !== "undefined" && window.matchMedia("(max-width: 640px)").matches ? 0.8 : 1.05}
                />
              </Suspense> : <GradientWaves
                className="hero-gradient-waves"
                horizonColor={blendHex(saved.accent, "#101522", 0.62)}
                waveColor={saved.accent}
                crestColor={blendHex(saved.accent, "#ffffff", 0.78)}
                speed={0.24}
                amplitude={1.25}
                relief={0.8}
                lightAngle={120}
                quality="low"
                mouseInteraction
                swellOnClick
                dpr={1}
                style={{ height: "100%" }}
              />}
              <div className="welcome-copy">
                <p className="eyebrow"><span className="eyebrow-line" /> رحلة التعلّم تبدأ بخطوة</p>
                <h1 className="split">أهلًا بك في<br /><span>مساحة تعلّمك.</span></h1>
                <p className="welcome-subtitle">كل يوم فرصة تكتشف فيها شيئًا جديدًا. اختر خطوتك التالية وامضِ بثقة.</p>
                <div className="welcome-actions">
                  <button className="button button-primary" onClick={() => chooseSection("library")}>تصفّح المكتبة <ArrowLeft size={17} /></button>
                  <button className="text-link" onClick={() => chooseSection("tracker")}>تابع تقدّمك <ArrowUpLeft size={16} /></button>
                </div>
              </div>
              <div className="welcome-art-wrap">
                <div className="welcome-art-frame"><img src="/assets/midaverse-identity-web.jpg" alt="Midaverse AI — تعلّم، نمُ، أنجز" fetchPriority="high" decoding="async" /></div>
                <svg className="motion-path-orbit" viewBox="0 0 1200 800" preserveAspectRatio="none" aria-hidden="true">
                  <defs>
                    <radialGradient id="midaverse-electron-gradient" cx="32%" cy="28%" r="72%"><stop offset="0" stopColor="#fff8d9" /><stop offset="0.18" stopColor="#f5d780" /><stop offset="0.58" stopColor="#d4ac57" /><stop offset="1" stopColor="#765018" /></radialGradient>
                    <filter id="midaverse-electron-glow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="4" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
                  </defs>
                  <path id="midaverse-motion-path" d="M 402 352 C 420 282, 514 210, 632 193 C 750 176, 817 215, 798 285 C 780 355, 686 427, 568 444 C 450 461, 383 422, 402 352" fill="none" />
                  <g id="midaverse-motion-dot"><circle r="13" fill="url(#midaverse-electron-gradient)" filter="url(#midaverse-electron-glow)" /><circle r="4" cx="-4" cy="-5" fill="#fff" opacity=".92" /><circle r="18" fill="none" stroke="#d4ac57" strokeOpacity=".32" strokeWidth="2.5" /></g>
                </svg>
                <div className="art-caption"><span className="caption-dot" /> <span>تعلّم · نمُ · أنجز</span></div>
                <div className="art-corner-note">رحلتك<br />تبدأ هنا</div>
              </div>
            </section>

            <section className="quick-stats" aria-label="ملخص التقدم">
              <div className="stat-card box stat-level"><div className="stat-icon stat-icon-gold"><Compass size={19} /></div><div className="stat-copy"><span>مستواك الحالي</span><strong>{levelName}</strong></div><span className="stat-trend">المستوى {levelNumber.toLocaleString("ar")}</span></div>
              <div className="stat-card box"><div className="stat-icon stat-icon-ink"><Trophy size={18} /></div><div className="stat-copy"><span>الرصيد التراكمي</span><strong>{points.toLocaleString("ar")} <small>نقطة</small></strong></div><button className="stat-arrow" onClick={() => chooseSection("tracker")} aria-label="عرض النقاط"><ArrowLeft size={15} /></button></div>
              <div className="stat-card box"><div className="stat-icon stat-icon-peach"><Flame size={19} /></div><div className="stat-copy"><span>إجابات صحيحة إجمالًا</span><strong>{saved.verifiedActivityIds.length.toLocaleString("ar")} <small>أنشطة مسجلة</small></strong></div><span className="streak-spark">✳</span></div>
              <div className="stat-card box"><div className="stat-icon stat-icon-sage"><CircleCheck size={18} /></div><div className="stat-copy"><span>إنجازات الصف {saved.grade}</span><strong>{completedTasks} <small>من {currentActivities.length} نشاط</small></strong></div><button className="stat-arrow" onClick={() => chooseSection("tracker")} aria-label="عرض الإنجازات"><ArrowLeft size={15} /></button></div>
            </section>

            <section className="focus-section" data-scroll-reveal>
              <div className="focus-header"><div><p className="eyebrow">محطّتك التالية</p><h2 className="split">ما يستحق تركيزك اليوم</h2></div></div>
              <div className="focus-card">
                <div className="focus-main">
                  <div className="focus-symbol"><Target size={21} /></div>
                  <div className="focus-detail"><div className="focus-label-row"><span className="focus-tag">نشاط مقترح</span><span className="focus-subject">{focusTask?.subject ?? "خطة اليوم"}</span></div><h3>{focusTask ? focusTask.title : "أكملت أنشطة هذا الصف!"}</h3><p>{focusTask ? "ابدأ النشاط، وسيقيّم الموقع إجابتك قبل تسجيل الإنجاز والنقاط." : "أحسنت! اختر صفًا آخر أو استكشف المكتبة."}</p></div>
                </div>
                <div className="focus-side"><span className="focus-time"><Clock3 size={15} /> {focusTask?.minutes ?? 0} دقائق</span>{focusTask ? <button className="button button-dark" onClick={() => startActivity(focusTask)}>ابدأ النشاط <ArrowLeft size={16} /></button> : <button className="button button-outline" onClick={() => chooseSection("library")}>استكشف المكتبة <BookOpen size={15} /></button>}</div>
              </div>
              {focusMessage && <div className="toast-success"><CircleCheck size={17} />{focusMessage}</div>}
            </section>

            <section className="progress-book-row" data-scroll-reveal>
              <div className="progress-panel panel-card">
                <div className="panel-heading"><div><p className="eyebrow">صورة أوسع</p><h2>تقدّمك في الأنشطة</h2></div><button className="icon-button subtle-button" aria-label="عرض كل التقدم" onClick={() => chooseSection("tracker")}><ArrowLeft size={17} /></button></div>
                <div className="overall-progress"><div><span>أنشطة الصف المكتملة</span><strong>{totalProgress}<small>%</small></strong></div><div className="overall-track"><span style={{ width: `${totalProgress}%` }} /></div><p><Sparkles size={14} /> لا نقاط إلا بعد إجابة صحيحة يسجلها الموقع.</p></div>
                <div className="subject-progress-list">{Object.entries(progress).map(([subject, value], index) => <div className="subject-progress" key={subject}><span className={`subject-dot subject-dot-${index % 4}`} /><span className="subject-name">{subject}</span><div className="subject-track"><span style={{ width: `${value}%` }} /></div><strong>{value.toLocaleString("ar")}٪</strong></div>)}</div>
              </div>
              <div className="daily-note"><div className="note-ornament">“</div><div className="note-content"><p className="eyebrow">تذكير لك</p><h3>التقدّم لا يحتاج إلى قفزة كبيرة، بل إلى خطوة صادقة كل يوم.</h3><span>من رحلة تعلّمك</span></div><div className="note-stars">✦</div></div>
            </section>

            <section className="library-preview" data-scroll-reveal>
              <SectionHeading eyebrow="من مكتبتك" title={officialGradeHasBooks(saved.grade) ? `كتب الصف ${saved.grade}` : "كتاب صغير، فكرة كبيرة"} description={`مختارات للصف ${saved.grade} — اختر كتابًا أو ابدأ نشاطًا.`} action={<button className="text-link" onClick={() => chooseSection("library")}>كل الكتب <ArrowLeft size={15} /></button>} />
              <div className="book-grid book-grid-preview">{books.filter((book) => book.grade === saved.grade).slice(0, 2).map((book) => <BookCard key={book.id} book={book} onOpen={openBook} />)}</div>
              <p className="demo-disclaimer">تُفتح الكتب الرسمية داخل عارض وزارة التعليم؛ تظل الملفات مستضافة لدى الوزارة.</p>
            </section>
          </>}

          {section === "summaries" && <section className="content-section library-page" data-scroll-reveal>
            <SectionHeading eyebrow={`ملخصات الكتب · الصف ${saved.grade}`} title="ملخصك يبدأ من المصدر" description="اختر كتابًا رسميًا لتلخيصه من ملف الوزارة. تظهر النتيجة داخل Midaverse AI ولا تمنح نقاطًا." />
            <div className="library-intro-strip"><div className="intro-icon"><Sparkles size={20} /></div><div><strong>تلخيص أمين من PDF الرسمي</strong><span>يتطلب حساب الطالب. يُلخّص الموقع ملف الكتاب الرسمي المختار فقط.</span></div><span className="intro-grade">{officialBooks.filter((book) => book.grade === saved.grade).length} كتاب</span></div>
            <div className="book-grid">{officialBooks.filter((book) => book.grade === saved.grade).map((book) => <BookCard key={book.id} book={book} onOpen={openBook} />)}</div>
            <p className="demo-disclaimer">تظل الكتب في مصدر الوزارة. إذا منع المصدر تضمين القراءة، يظهر رابط رسمي اختياري ويظل التلخيص داخل المنصة.</p>
          </section>}

          {section === "library" && <section className="content-section library-page" data-scroll-reveal>
            <SectionHeading eyebrow={officialGradeHasBooks(saved.grade) ? `فهرس وزارة التربية والتعليم · الصف ${saved.grade}` : "المكتبة العمانية"} title={officialGradeHasBooks(saved.grade) ? `كتب الصف ${saved.grade}` : "افتح بابًا جديدًا للمعرفة"} description={officialGradeHasBooks(saved.grade) ? "اختر كتابًا رسميًا؛ ستجد التلخيص والتصفح من المصدر داخل المنصة." : `كتب تجريبية وأنشطة قصيرة مصممة لرحلتك في الصف ${saved.grade}.`} />
            <div className="library-intro-strip"><div className="intro-icon"><BookOpen size={22} /></div><div><strong>{officialGradeHasBooks(saved.grade) ? `${filteredBooks.length} كتابًا رسميًا في الفهرس` : "مساحة آمنة للاستكشاف"}</strong><span>{officialGradeHasBooks(saved.grade) ? "تصفح العارض الرسمي أو لخّص الكتاب المختار دون مغادرة Midaverse AI." : "اختر موضوعًا يثير فضولك، وتعلّم بالسرعة التي تناسبك."}</span></div><span className="intro-grade">الصف {saved.grade}</span></div>
            <div className="global-library-entry"><div><strong><Globe2 size={17} /> هل تبحث عن كتاب خارج المنهج العماني؟</strong><span>افتح فهرس المكتبة العالمية للبحث في Open Library وGoogle Books ومصادر تعليمية عُمانية عامة.</span></div><button className="text-link" onClick={() => chooseSection("global-library")}>المكتبة العالمية <ArrowLeft size={15} /></button></div>
            <div className="library-tools"><div className="subject-filters">{subjects.map((subject) => <button key={subject} className={`filter-chip ${subjectFilter === subject ? "filter-chip-active" : ""}`} onClick={() => setSubjectFilter(subject)}>{subject}</button>)}</div><label className="search-field"><Search size={17} /><input ref={searchRef} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث في الكتب..." /></label></div>
            <div className="book-grid">{filteredBooks.length ? filteredBooks.map((book) => <BookCard key={book.id} book={book} onOpen={openBook} />) : <div className="empty-state"><BookMarked size={23} /><strong>لا توجد كتب بهذا البحث</strong><span>جرّب تغيير المادة أو كلمات البحث.</span></div>}</div>
            <div className="official-source"><div className="official-icon"><ExternalLink size={18} /></div><div><strong>{saved.grade === 9 ? "المصدر الرسمي للصف التاسع" : "تبحث عن الكتب الرسمية؟"}</strong><span>الكتب الرسمية تُعرض عبر مكتبة المناهج الرقمية التابعة لوزارة التعليم، وتبقى الملفات مستضافة لديها.</span></div><a href="https://ict.moe.gov.om/book/" target="_blank" rel="noreferrer">مكتبة الوزارة الرقمية <ArrowUpLeft size={15} /></a></div>
            <p className="demo-disclaimer">الأنشطة التفاعلية أصلية وتجريبية. فتح كتاب رسمي أو زيارته لا يمنح نقاطًا.</p>
          </section>}

          {section === "tracker" && <section className="content-section tracker-page" data-scroll-reveal>
            <SectionHeading eyebrow="متتبّعك الشخصي" title="شاهد كم قطعت من الطريق" description="رصيد نقاطك تراكمي عبر الصفوف؛ أما مؤشرات التقدم والإنجاز هنا فتخص الصف المختار." />
            <div className="tracker-hero"><div className="tracker-hero-copy"><div className="tracker-hero-badge"><Sparkles size={15} /> نقاط على إنجاز حقيقي</div><h2>خطوة بعد خطوة،<br /><span>تصنع إنجازًا.</span></h2><p>أنجزت {completedTasks} من {currentActivities.length} أنشطة الصف {saved.grade}. اختر نشاطًا، وأجب بنفسك؛ الموقع هو من يتحقق ويسجل النقاط.</p><button className="button button-primary" onClick={() => focusTask && startActivity(focusTask)} disabled={!focusTask}>{focusTask ? "ابدأ نشاطك التالي" : "أكملت أنشطة هذا الصف"}<ArrowLeft size={16} /></button></div><div className="tracker-orbit"><div className="orbit-ring orbit-ring-one" /><div className="orbit-ring orbit-ring-two" /><div className="orbit-center"><Trophy size={28} /><strong>{points.toLocaleString("ar")}</strong><span>نقطة</span></div><span className="orbit-star orbit-star-one">✦</span><span className="orbit-star orbit-star-two">✧</span></div></div>
            <div className="tracker-metrics"><div className="metric-card"><span className="metric-icon metric-icon-gold"><Star size={18} /></span><span className="metric-label">الرصيد التراكمي</span><strong>{points.toLocaleString("ar")}</strong><span className="metric-foot">١٠ نقاط لكل نشاط صحيح فريد · عبر الصفوف</span></div><div className="metric-card"><span className="metric-icon metric-icon-peach"><Flame size={18} /></span><span className="metric-label">إجابات صحيحة إجمالًا</span><strong>{saved.verifiedActivityIds.length.toLocaleString("ar")}</strong><span className="metric-foot">أنشطة سجّلها الموقع</span></div><div className="metric-card"><span className="metric-icon metric-icon-sage"><ChartNoAxesCombined size={18} /></span><span className="metric-label">المستوى الحالي</span><strong>{levelName} <small>{levelNumber.toLocaleString("ar")}</small></strong><span className="metric-foot">يتغير تلقائيًا مع نقاطك</span></div><div className="metric-card"><span className="metric-icon metric-icon-ink"><CircleCheck size={18} /></span><span className="metric-label">أنشطة الصف</span><strong>{completedTasks}<small> / {currentActivities.length}</small></strong><span className="metric-foot">الصف {saved.grade}</span></div></div>
            <div className="tracker-lower-grid"><div className="panel-card tracker-subjects"><div className="panel-heading"><div><p className="eyebrow">توازن التعلّم</p><h2>رحلتك في المواد</h2></div><span className="small-note">الصف {saved.grade}</span></div>{trackerSubjectProgress.map(({ subject, value, activityCount }, index) => <div className="tracker-subject-row" key={subject}><div className={`subject-emblem subject-emblem-${index % 4}`}>{subject.slice(0, 1)}</div><div className="tracker-subject-info"><div><strong>{subject}</strong><span>{activityCount === 0 ? "لا يوجد نشاط متاح بعد" : value === 100 ? "أُنجزت الأنشطة" : value > 0 ? "تقدّم رائع" : "نشاط بانتظارك"}</span></div><div className="subject-track"><span style={{ width: `${value}%` }} /></div></div><strong className="tracker-percent">{value.toLocaleString("ar")}٪</strong></div>)}</div><div className="panel-card weekly-panel"><div className="panel-heading"><div><p className="eyebrow">طريقة احتساب النقاط</p><h2>تقدّم يلاحظه الموقع</h2></div><span className="weekly-range">١٠ نقاط للنشاط</span></div><div className="points-proof-list"><div><span>١</span><p>اختر نشاطًا من خطة الصف.</p></div><div><span>٢</span><p>أجب عن السؤال داخل الموقع.</p></div><div><span>٣</span><p>الإجابة الصحيحة تُسجّل مرة واحدة وتضيف النقاط.</p></div><div><span>×</span><p>لا نقاط على الادعاء أو فتح كتاب رسمي أو سؤال المساعد.</p></div></div></div></div>
            <div className="panel-card focus-list-panel"><div className="panel-heading"><div><p className="eyebrow">أنشطة الصف {saved.grade}</p><h2>نشاطك التالي يبدأ من هنا</h2></div><span className="verified-only-label"><LockKeyhole size={14} /> التقييم داخل الموقع</span></div><div className="tracker-task-list">{visibleTasks.map((task) => <div className={`tracker-task ${task.done ? "tracker-task-done" : ""}`} key={task.id}><span className="task-check">{task.done ? <Check size={15} /> : <Clock3 size={15} />}</span><div className="task-info"><strong>{task.title}</strong><span>{task.subject} · {task.minutes} دقائق</span></div>{task.done ? <span className="task-completed-label">تحقّق الموقع</span> : <button className="task-action" onClick={() => startActivity(task)}>ابدأ النشاط <ArrowLeft size={14} /></button>}</div>)}</div><p className="local-data-note"><LockKeyhole size={14} /> التقدم الشخصي محفوظ محليًا؛ نقاط الترتيب المشترك تُضاف بعد تحقق الخادم من إجابة صحيحة أثناء تسجيل الدخول. لا تُرفع الإنجازات القديمة تلقائيًا.</p></div>
          </section>}

          {section === "points" && <section className="content-section points-page">
            <SectionHeading eyebrow={`الصف ${pointsGrade} · رصيدك التعليمي`} title="المراكز والنقاط" description={accountGrade !== null ? "بطاقتك وترتيبك يتبعان الصف المسجل في حسابك." : "اختر الصف لعرض بطاقتك وترتيبك دون تعديل صف الملف الشخصي."} />
            {accountGrade === null
              ? <div className="points-grade-picker" role="group" aria-label="اختر الصف لعرض نقاطه">{[5, 6, 7, 8, 9, 10, 11, 12].map((grade) => <button key={grade} type="button" className={pointsGrade === grade ? "points-grade-active" : ""} aria-pressed={pointsGrade === grade} onClick={() => setPointsGrade(grade)}>الصف {grade.toLocaleString("ar-EG")}</button>)}</div>
              : <div className="points-account-grade"><ShieldCheck size={16} /> الصف {accountGrade.toLocaleString("ar-EG")} مرتبط بحسابك</div>}
            <div className="points-page-layout">
              <article className="student-points-card" aria-label={`بطاقة نقاط ${user?.username || user?.name || "طالب زائر"} للصف ${pointsGrade}`}>
                <div className="student-points-card-top"><span className="points-card-brand"><span className="points-card-brand-mark">M</span><span>MidaVerse <small>STUDENT REWARDS</small></span></span><CreditCard size={23} aria-hidden="true" /></div>
                <div className="points-card-chip" aria-hidden="true"><span /><span /><span /><span /></div>
                <div className="points-card-balance"><span>رصيد الصف {pointsGrade.toLocaleString("ar-EG")}</span><strong>{gradePoints.toLocaleString("ar-EG")}</strong><small>نقطة تعليمية على هذا الجهاز</small></div>
                <div className="points-card-bottom"><div><span>اسم الطالب</span><strong dir="auto">{user?.username || user?.name || "طالب زائر"}</strong></div><div className="points-card-level"><span>الصف · المستوى</span><strong>{pointsGrade.toLocaleString("ar-EG")} · {gradeLevelName}</strong></div></div>
                <button type="button" className="points-card-details-button" onClick={() => setPointsDetail({ username: user?.username || user?.name || "طالب زائر", grade: pointsGrade, points: leaderboardQuery.data?.self.points ?? 0, activityCount: leaderboardQuery.data?.self.activityCount ?? 0, rank: leaderboardQuery.data?.self.rank ?? null, isSelf: true, localPoints: gradePoints, schoolName: user?.schoolName ?? null })}><UserRound size={15} /> معلومات البطاقة</button>
                <span className="points-card-orbit points-card-orbit-one" aria-hidden="true" /><span className="points-card-orbit points-card-orbit-two" aria-hidden="true" />
              </article>
              <div className="points-page-summary">
                <article className="points-summary-card"><span className="points-summary-icon"><Trophy size={19} /></span><div><span>مستواك في الصف {pointsGrade.toLocaleString("ar-EG")}</span><strong>{gradeLevelName}</strong><small>المستوى {gradeLevelNumber.toLocaleString("ar-EG")}</small></div></article>
                <article className="points-summary-card"><span className="points-summary-icon"><CircleCheck size={19} /></span><div><span>أنشطة صحيحة على هذا الجهاز</span><strong>{pointsGradeCompleted.toLocaleString("ar-EG")}</strong><small>كل نشاط صحيح فريد يُحتسب مرة واحدة</small></div></article>
                <article className="points-summary-card"><span className="points-summary-icon"><Star size={19} /></span><div><span>قيمة النشاط</span><strong>{POINTS_PER_ACTIVITY.toLocaleString("ar-EG")} نقاط</strong><small>بعد التحقق من الإجابة الصحيحة</small></div></article>
              </div>
            </div>
            <section className="points-leaderboard" aria-labelledby="points-leaderboard-title">
              <div className="points-leaderboard-heading"><div><p className="eyebrow">ترتيب خاص بالصف {pointsGrade.toLocaleString("ar-EG")}</p><h2 id="points-leaderboard-title">لوحة المتصدرين</h2></div><Trophy size={22} aria-hidden="true" /></div>
              <p className="points-leaderboard-privacy">تظهر للمستخدمين المسجلين في هذا الترتيب أسماء الحسابات ونقاط الأنشطة التي تحقّق منها الخادم فقط؛ لا تظهر المدرسة أو البريد أو كلمة المرور.</p>
              {user && leaderboardQuery.data?.entries.length ? <div className="points-leaderboard-controls">
                <label className="points-leaderboard-search"><Search size={16} /><input value={leaderboardSearch} onChange={(event) => setLeaderboardSearch(event.target.value)} placeholder="ابحث باسم المستخدم…" aria-label="ابحث عن طالب في لوحة المتصدرين" /><button type="button" onClick={() => setLeaderboardSearch("")} disabled={!leaderboardSearch} aria-label="مسح البحث">مسح</button></label>
                <label className="points-leaderboard-sort">ترتيب حسب
                  <select value={leaderboardSort} onChange={(event) => setLeaderboardSort(event.target.value as "rank" | "points" | "activities")} aria-label="ترتيب المتصدرين">
                    <option value="rank">المركز الرسمي</option><option value="points">النقاط الأعلى</option><option value="activities">الأنشطة الأكثر</option>
                  </select>
                </label>
                <span className="points-leaderboard-count">{visibleLeaderboardEntries.length} من {leaderboardQuery.data.entries.length} طالبًا</span>
                <button type="button" className="points-leaderboard-refresh" onClick={() => void leaderboardQuery.refetch()} disabled={leaderboardQuery.isFetching}><ArrowRight size={14} /> {leaderboardQuery.isFetching ? "جارٍ التحديث" : "تحديث"}</button>
              </div> : null}
              {!user
                ? <div className="points-leaderboard-empty"><p>سجّل الدخول لعرض الترتيب المشترك. تبقى نقاط الزائر على هذا الجهاز.</p><button className="button button-outline" onClick={() => chooseSection("account")}>فتح ملف الطالب <ArrowLeft size={15} /></button></div>
                : leaderboardQuery.isLoading
                  ? <div className="points-leaderboard-empty" role="status"><MiniNxLoader size={24} /> جارٍ تحميل ترتيب الصف…</div>
                  : leaderboardQuery.error
                    ? <div className="points-leaderboard-empty" role="alert"><p>تعذر تحميل ترتيب هذا الصف.</p><button className="button button-outline" onClick={() => void leaderboardQuery.refetch()}>إعادة المحاولة</button></div>
                    : leaderboardQuery.data?.entries.length
                      ? visibleLeaderboardEntries.length
                        ? <ol className="points-leaderboard-list">{visibleLeaderboardEntries.map((entry) => <li className={entry.isCurrentUser ? "points-leaderboard-self" : ""} key={`${entry.rank}-${entry.username}`}><span className="points-rank-number">{entry.rank.toLocaleString("ar-EG")}</span><span className="points-leaderboard-name"><strong dir="auto">{entry.username}</strong><small>{entry.points.toLocaleString("ar-EG")} نقطة · {entry.activityCount.toLocaleString("ar-EG")} نشاط</small></span><button type="button" className="points-row-details-button" onClick={() => setPointsDetail({ username: entry.username, grade: pointsGrade, points: entry.points, activityCount: entry.activityCount, rank: entry.rank, isSelf: entry.isCurrentUser, localPoints: entry.isCurrentUser ? gradePoints : undefined })}>التفاصيل</button></li>)}</ol>
                        : <div className="points-leaderboard-empty"><p>لا توجد نتائج تطابق «{leaderboardSearch}».</p><button type="button" className="button button-outline" onClick={() => setLeaderboardSearch("")}>مسح البحث</button></div>
                      : <div className="points-leaderboard-empty"><p>لا توجد نتائج متحققة لهذا الصف بعد. أجب عن نشاط صحيح أثناء تسجيل الدخول لتظهر نتيجتك.</p><small>النقاط القديمة المحفوظة محليًا لا تُرفع تلقائيًا؛ أعد الإجابة الصحيحة لمزامنتها بأمان.</small></div>}
              {user && leaderboardQuery.data && <div className="points-current-standing"><strong>رصيدك المتحقق على الخادم: {leaderboardQuery.data.self.points.toLocaleString("ar-EG")} نقطة</strong><span>{leaderboardQuery.data.self.rank ? `مركزك ${leaderboardQuery.data.self.rank.toLocaleString("ar-EG")}` : leaderboardQuery.data.self.points ? "أنت خارج قائمة أول ٥٠ حاليًا" : "أجب عن نشاط صحيح لتدخل الترتيب"}</span></div>}
            </section>
            <div className="points-ranking-note"><ShieldCheck size={18} /><div><strong>كل مركز داخل صفه فقط</strong><p>يُتحقق من الإجابة الصحيحة على الخادم، وتُسجل كل مرة فريدة مرة واحدة. الحساب ذو الصف المسجل يضيف نقاطه لذلك الصف فقط؛ الحساب الذي لا يملك صفًا يستطيع اختيار صف يدويًا دون تعديل ملفه. الرصيد المحلي لا يُحتسب في الترتيب إلا بعد إعادة التحقق من الإجابة.</p></div></div>
            <button className="button button-primary points-open-tracker" onClick={() => chooseSection("tracker")}>عرض تفاصيل التقدّم <ArrowLeft size={16} /></button>
          </section>}

          {section === "global-library" && <Suspense fallback={<SectionFallback />}><GlobalLibraryPage onOpenLocalLibrary={() => chooseSection("library")} /></Suspense>}
          {section === "assistant" && <Suspense fallback={<SectionFallback />}><StudentAssistantPage grade={saved.grade} subjects={officialSubjectsForGrade(saved.grade)} onOpenAccount={() => { try { sessionStorage.setItem(PENDING_SECTION_REDIRECT_KEY, "assistant"); } catch { /* session storage unavailable */ } chooseSection("account"); }} onExit={() => chooseSection("home")} /></Suspense>}
          {section === "chats" && <Suspense fallback={<SectionFallback />}><RoomsChatPage onOpenAccount={() => chooseSection("account")} /></Suspense>}
          {section === "files" && <Suspense fallback={<SectionFallback />}><StudyFilesPage onOpenAccount={() => chooseSection("account")} /></Suspense>}
          {(section === "tests" || section === "review" || section === "study-plan" || section === "achievements" || section === "preferences") && <Suspense fallback={<SectionFallback />}><LearningToolsPage section={section} grade={saved.grade} activities={currentActivities} verifiedActivityIds={saved.verifiedActivityIds} points={points} dark={saved.dark} accent={saved.accent} onAccentChange={(accent) => setSaved((current) => ({ ...current, accent }))} onStartActivity={startActivity} onGradeChange={(grade) => setSaved((current) => ({ ...current, grade }))} onToggleTheme={() => setSaved((current) => ({ ...current, dark: !current.dark, darkPreferenceSet: true }))} /></Suspense>}
          {section === "help" && <section className="content-section help-page"><SectionHeading eyebrow="مساندة واضحة" title="مركز المساعدة" description="إجابات سريعة عن الكتب والأنشطة والخصوصية." /><div className="help-grid"><article className="panel-card help-card"><BookOpen size={21} /><h2>كيف أفتح الكتاب؟</h2><p>اختر البطاقة ثم اختر «تصفّح» أو «لخّص». يحاول الموقع تضمين عارض ICT إن سمح المصدر؛ بعض ملفات الوزارة تحظر التضمين، لذلك يظهر رابطها الرسمي كخيار يدوي فقط.</p></article><article className="panel-card help-card"><Trophy size={21} /><h2>كيف تُحتسب نقاطي؟</h2><p>يمنح الموقع ١٠ نقاط بعد تحقق الإجابة الصحيحة في نشاط. فتح كتاب، أو سؤال المساعد، أو قولك إنك أنهيت شيئًا لا يمنح نقاطًا.</p></article><article className="panel-card help-card"><ShieldCheck size={21} /><h2>أين ملفاتي ومحادثاتي؟</h2><p>ملفات PDF خاصة بحسابك. لا تُرسل للذكاء الاصطناعي إلا بعد طلبك. محادثات المساعد لا تُحفظ ولا تُزامن، والتقدم والخطة محليان على هذا الجهاز.</p></article><article className="panel-card help-card"><CircleHelp size={21} /><h2>هل تحتاج مساعدة بالدخول؟</h2><p>يستخدم الدخول Manus OAuth؛ لا تنشئ Midaverse كلمة مرور منفصلة. من صفحة الحساب يمكنك بدء الدخول أو إنشاء حساب جديد عبر Manus.</p><button className="text-link" onClick={() => chooseSection("account")}>فتح الحساب <ArrowLeft size={15} /></button></article></div></section>}

          {section === "help" && <section className="contact-help-cta">
            <div className="contact-help-icon"><Mail size={21} /></div>
            <div className="contact-help-copy"><p className="eyebrow">نحن هنا للمساعدة</p><h2>تواصل معنا</h2><p>اكتب رسالتك هنا وستصل خادميًا إلى فريق Midaverse AI دون فتح تطبيق بريد.</p></div>
            <button className="button button-primary" onClick={() => { setContactOpen(true); setContactStatus(""); setContactMessage(""); }}><Mail size={16} /> اكتب رسالة</button>
          </section>}

          {section === "account" && <Suspense fallback={<SectionFallback />}><AccountPage onOpenLibrary={() => chooseSection("library")} onOpenTracker={() => chooseSection("tracker")} onOpenFiles={() => chooseSection("files")} onOpenAssistant={() => chooseSection("assistant")} /></Suspense>}

          <footer className="page-footer"><span>© Midaverse AI</span><span><span className="footer-star">✦</span> تعلّم · نمُ · أنجز</span><span className="footer-disclaimer">النقاط للأنشطة الصحيحة التي يسجلها الموقع.</span></footer>
        </div>
      </main>

      <nav className="mobile-bottom-nav" aria-label="التنقل على الهاتف">{mobileNavigation.map(({ id, label, icon: Icon }) => <button key={id} className={section === id ? "mobile-nav-active" : ""} onClick={() => chooseSection(id)}><Icon size={19} /><span>{label}</span></button>)}</nav>

      {contactOpen && <div className="modal-backdrop contact-modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setContactOpen(false); }}>
        <article className="contact-modal" role="dialog" aria-modal="true" aria-labelledby="contact-modal-title" aria-describedby="contact-modal-note">
          <div className="contact-modal-heading"><span className="contact-modal-icon"><Mail size={20} /></span><div><p className="eyebrow">Midaverse AI · تواصل مباشر</p><h2 id="contact-modal-title">أرسل لنا رسالتك</h2></div><button className="icon-button" onClick={() => setContactOpen(false)} aria-label="إغلاق نافذة التواصل"><X size={18} /></button></div>
          <p id="contact-modal-note" className="contact-modal-note">تُرسل رسالتك خادميًا إلى فريق Midaverse AI، ولا تظهر عناوين المستلمين ولا يُفتح تطبيق بريد من جهازك.</p>
          <form className="contact-form" onSubmit={submitContactMessage}>
            <label htmlFor="contact-message">رسالتك</label>
            <textarea id="contact-message" value={contactMessage} onChange={(event) => setContactMessage(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} maxLength={3000} placeholder="اكتب سؤالك أو ملاحظتك هنا…" autoFocus />
            <div className="contact-form-foot"><span>{contactMessage.length.toLocaleString("ar")} / ٣٬٠٠٠</span><span><kbd>Enter</kbd> محاولة الإرسال · <kbd>Shift + Enter</kbd> سطر جديد</span></div>
            <button className="button button-primary contact-send-button" type="submit" disabled={!contactMessage.trim() || sendContactMessage.isPending}>{sendContactMessage.isPending ? <MiniNxLoader size={16} /> : <Send size={16} />} {sendContactMessage.isPending ? "جارٍ الإرسال…" : "إرسال الرسالة"}</button>
          </form>
          {contactStatus && <div className={`contact-feedback ${contactStatus.startsWith("تم إرسال") ? "contact-feedback-success" : "contact-feedback-error"}`} role="status"><strong>{contactStatus.startsWith("تم إرسال") ? "تم الإرسال" : "لم يتم الإرسال"}</strong><span>{contactStatus}</span></div>}
        </article>
      </div>}

      {pointsDetail && <div className="modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setPointsDetail(null); }}>
        <article className="reader-modal points-details-modal" role="dialog" aria-modal="true" aria-labelledby="points-details-title">
          <div className="reader-topline"><span className="reader-badge"><UserRound size={15} /> {pointsDetail.isSelf ? "تفاصيل بطاقة الطالب" : "معلومات الترتيب الظاهرة"}</span><button className="icon-button" onClick={() => setPointsDetail(null)} aria-label="إغلاق المعلومات"><X size={19} /></button></div>
          <h2 id="points-details-title" dir="auto">{pointsDetail.username}</h2>
          <dl className="points-detail-grid">
            <div><dt>الصف</dt><dd>{pointsDetail.grade.toLocaleString("ar-EG")}</dd></div>
            <div><dt>النقاط المتحققة المشتركة</dt><dd>{pointsDetail.points.toLocaleString("ar-EG")}</dd></div>
            <div><dt>أنشطة تحقّق منها الخادم</dt><dd>{pointsDetail.activityCount.toLocaleString("ar-EG")}</dd></div>
            <div><dt>المركز</dt><dd>{pointsDetail.rank ? pointsDetail.rank.toLocaleString("ar-EG") : pointsDetail.points ? "خارج أول ٥٠" : "لا يوجد ترتيب بعد"}</dd></div>
            {pointsDetail.isSelf && <div><dt>النقاط المحفوظة على هذا الجهاز</dt><dd>{(pointsDetail.localPoints ?? 0).toLocaleString("ar-EG")}</dd></div>}
            {pointsDetail.isSelf && pointsDetail.schoolName && <div><dt>المدرسة (تظهر لك أنت فقط)</dt><dd>{pointsDetail.schoolName}</dd></div>}
          </dl>
          <p className="points-details-privacy">لا تظهر للطلاب الآخرين إلا بيانات الترتيب: اسم العرض والصف والنقاط والأنشطة والمركز. تظهر مدرستك في تفاصيلك أنت فقط؛ ولا نعرض البريد الإلكتروني أو كلمة المرور.</p>
          <button className="button button-primary points-details-close" onClick={() => setPointsDetail(null)}>إغلاق</button>
        </article>
      </div>}

      {activeQuiz && <div className="modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setActiveQuiz(null); }}><article className="reader-modal quiz-modal" role="dialog" aria-modal="true" aria-labelledby="activity-title"><div className="reader-topline"><span className="reader-badge"><Target size={15} /> نشاط يقيّمه الموقع</span><button className="icon-button" onClick={() => setActiveQuiz(null)} aria-label="إغلاق النشاط"><X size={19} /></button></div><div className="activity-subject-chip">{activeQuiz.subject} · الصف {saved.grade} · {activeQuiz.minutes} دقائق</div><h2 id="activity-title">{activeQuiz.title}</h2><p className="quiz-question">{activeQuiz.question}</p><div className="quiz-options">{activeQuiz.options.map((option, index) => <button key={option} className={`quiz-option ${quizChoice === index ? "quiz-option-correct" : ""}`} onClick={() => submitAnswer(activeQuiz, index)} disabled={quizChoice === activeQuiz.correctIndex}><span className="quiz-option-marker">{String.fromCharCode(65 + index)}</span>{option}{quizChoice === index && <Check size={17} />}</button>)}</div>{quizFeedback && <p className={`quiz-feedback ${quizChoice === activeQuiz.correctIndex ? "quiz-feedback-correct" : "quiz-feedback-retry"}`} role="status">{quizChoice === activeQuiz.correctIndex ? <CircleCheck size={17} /> : <Target size={17} />}{quizFeedback}</p>}<p className="local-data-note"><LockKeyhole size={14} /> لا يكفي الضغط على زر إنجاز؛ تُضاف النقاط فقط بعد اختيار الإجابة الصحيحة.</p>{quizChoice === activeQuiz.correctIndex && <button className="button button-primary quiz-close-button" onClick={() => setActiveQuiz(null)}>متابعة الرحلة <ArrowLeft size={16} /></button>}</article></div>}

      {selectedBook && <div className="modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) closeBook(); }}>
        <article className={`reader-modal ${bookMode === "browse" ? "reader-modal-wide" : ""}`} role="dialog" aria-modal="true" aria-labelledby="reader-title">
          <div className="reader-topline">
            <span className="reader-badge">{selectedBook.isOfficial ? <><BookOpen size={15} /> كتاب رسمي · الصف {selectedBook.grade}</> : <><BookOpen size={15} /> نشاط تفاعلي تجريبي</>}</span>
            <div className="reader-top-actions">
              {bookMode !== "choices" && <button className="reader-back-button" onClick={() => { setBookMode("choices"); setSummaryError(""); setReaderLoaded(false); }}><ArrowRight size={15} /> خيارات الكتاب</button>}
              <button className="icon-button" onClick={closeBook} aria-label="إغلاق الكتاب"><X size={19} /></button>
            </div>
          </div>
          <div className={`reader-cover book-art-${selectedBook.accent}`}><span className="book-mark" dir="auto">{selectedBook.mark}</span></div>
          <span className="reader-subject">{selectedBook.subject} · الصف {selectedBook.grade}{selectedBook.term ? ` · ${selectedBook.term}` : ""}</span>
          <h2 id="reader-title" dir="auto">{selectedBook.isOfficial ? `${selectedBook.subject} — ${selectedBook.title}` : selectedBook.title}</h2>

          {bookMode === "choices" && <>
            <p className="reader-paragraph">{selectedBook.isOfficial ? "اختر ما تريد فعله بهذا الكتاب. يفتح الكتاب داخل نافذة Midaverse AI على الهاتف واللابتوب عندما يسمح المصدر الرسمي بالتضمين؛ ويبقى الملخص داخل المنصة." : `${selectedBook.description} يمكنك قراءة النموذج أو طلب ملخص تمهيدي.`}</p>
            <div className="reader-choice-list">
              <button className="reader-choice" onClick={() => summarizeBook(selectedBook)} disabled={authLoading || summaryLoading}>
                <span className="reader-choice-icon"><Sparkles size={19} /></span>
                <span><strong>لخّص هذا الكتاب</strong><small>{selectedBook.isOfficial ? "من ملف الكتاب الرسمي · يتطلب تسجيل الدخول" : "ملخص تمهيدي للنموذج التجريبي"}</small></span>
                <ArrowLeft size={16} />
              </button>
              <button className="reader-choice" onClick={browseBook}>
                <span className="reader-choice-icon reader-choice-icon-ink"><BookOpen size={19} /></span>
                <span><strong>تصفّح هذا الكتاب</strong><small>{selectedBook.isOfficial ? "فتح داخل التطبيق على الهاتف واللابتوب عند السماح · دون نسخ الملف" : "قراءة النشاط التفاعلي داخل النافذة"}</small></span>
                <ArrowLeft size={16} />
              </button>
              <button className="button button-outline reader-close-action" onClick={closeBook}>إغلاق</button>
            </div>
            <p className="reader-demo-note">فتح الكتاب أو تلخيصه لا يمنح نقاطًا؛ النقاط للأنشطة التي يقيّم الموقع إجاباتها.</p>
          </>}

          {bookMode === "summary" && <section className="book-summary-panel" aria-live="polite">
            <div className="summary-heading"><Sparkles size={17} /><strong>ملخص الكتاب داخل Midaverse AI</strong></div>
            {summaryLoading && <div className="summary-loading" role="status"><MiniNxLoader size={30} /><span>{summarySlow ? "ما زال يجري جلب ملف الوزارة وتحليله. أبقِ هذه النافذة مفتوحة؛ ستظهر النتيجة هنا عند اكتمالها." : "نتحقق من رابط الكتاب الرسمي ثم نقرأ محتواه ونجهّز ملخصًا أمينًا…"}</span></div>}
            {summaryError && <div className="summary-error" role="alert"><p>{summaryError}</p><button className="button button-outline" onClick={() => summarizeBook(selectedBook)}>إعادة المحاولة</button></div>}
            {bookSummaries[selectedBook.id] && <div className="summary-content">{bookSummaries[selectedBook.id]}</div>}
            {!summaryLoading && !summaryError && !bookSummaries[selectedBook.id] && <p className="reader-paragraph">سيظهر الملخص هنا بعد معالجة ملف الكتاب المختار.</p>}
            <p className="reader-demo-note">الملخص لا يمنح نقاطًا، ويُنشأ من ملف PDF الرسمي الذي اختاره الطالب.</p>
          </section>}

          {bookMode === "browse" && <section className="book-reader-panel" aria-label="عارض الكتاب">
            {selectedBook.isOfficial ? <>
              {readerResolving && <div className="reader-loading" role="status"><MiniNxLoader size={30} /><span>نتحقق من سماح مصدر الوزارة بعرض الكتاب داخل نافذة Midaverse AI…</span></div>}
              {readerError && <div className="reader-source-blocked" role="alert"><LockKeyhole size={20} /><h3>تعذر تجهيز عارض المصدر الرسمي</h3><p>{readerError}</p><a href={selectedBook.officialUrl} target="_blank" rel="noreferrer">فتح صفحة الوزارة الرسمية <ExternalLink size={14} /></a></div>}
              {readerInfo?.bookId === selectedBook.id && readerInfo.availability === "blocked" && <div className="reader-source-blocked" role="status"><LockKeyhole size={20} /><h3>هذا الملف محمي من التضمين</h3><p>حماية الوزارة تمنع عرضه داخل أي تطبيق آخر، لذلك لا يمكن لـMidaverse AI تجاوزها أو إعادة بث الملف. أما الكتب التي تسمح بالتضمين فتفتح هنا داخل التطبيق على الهاتف واللابتوب.</p><button className="button button-primary" onClick={() => summarizeBook(selectedBook)}><Sparkles size={16} /> لخّص داخل المنصة</button><a href={readerInfo.officialUrl || selectedBook.officialUrl} target="_blank" rel="noreferrer">فتح المصدر الرسمي عند الحاجة <ExternalLink size={14} /></a></div>}
              {readerInfo?.bookId === selectedBook.id && readerInfo.availability === "unavailable" && <div className="reader-source-blocked" role="alert"><ExternalLink size={20} /><h3>تعذّر الاتصال بمصدر الوزارة</h3><p>لم نستطع التحقق من العارض الآن؛ هذا لا يعني أن الوزارة منعت التضمين. أعد المحاولة أو افتح صفحة المصدر الرسمية.</p><button className="button button-outline" onClick={browseBook}>إعادة المحاولة</button><a href={readerInfo.officialUrl || selectedBook.officialUrl} target="_blank" rel="noreferrer">فتح صفحة الوزارة <ExternalLink size={14} /></a></div>}
              {readerInfo?.bookId === selectedBook.id && readerInfo.embeddable && <>
                {!readerLoaded && <div className="reader-loading" role="status"><MiniNxLoader size={30} /><span>{readerSlow ? "ما زال العارض الرسمي يحمّل الملف الكبير. يمكنك الانتظار أو تجربة التلخيص." : "جارٍ فتح العارض الرسمي داخل النافذة…"}</span>{readerSlow && <button className="text-link" onClick={() => summarizeBook(selectedBook)}>لخّص هنا <ArrowLeft size={14} /></button>}</div>}
                <iframe className="official-reader-frame" src={readerInfo.url} title={`${selectedBook.subject} — ${selectedBook.title}`} loading="eager" onLoad={() => { setReaderLoaded(true); setReaderSlow(false); }} referrerPolicy="strict-origin-when-cross-origin" allow="fullscreen" allowFullScreen />
              </>}
            </> : <div className="demo-reader-content"><p className="reader-paragraph">{selectedBook.description} في هذه الرحلة القصيرة، خذ وقتك للملاحظة والتفكير.</p><div className="reader-insight"><Sparkles size={17} /><span>تذكّر: النقاط تُمنح على الإجابة الصحيحة فقط.</span></div>{selectedBook.activity && <div className="book-quiz"><strong>{selectedBook.activity.question}</strong><div className="quiz-options">{selectedBook.activity.options.map((option, index) => <button key={option} className={`quiz-option ${quizChoice === index ? "quiz-option-correct" : ""}`} onClick={() => submitAnswer(selectedBook.activity!, index)} disabled={quizChoice === selectedBook.activity!.correctIndex && saved.verifiedActivityIds.includes(selectedBook.activity!.id)}><span className="quiz-option-marker">{String.fromCharCode(65 + index)}</span>{option}{quizChoice === index && <Check size={16} />}</button>)}</div>{quizFeedback && <p className={`quiz-feedback ${quizChoice === selectedBook.activity.correctIndex ? "quiz-feedback-correct" : "quiz-feedback-retry"}`} role="status">{quizChoice === selectedBook.activity.correctIndex ? <CircleCheck size={16} /> : <Target size={16} />}{quizFeedback}</p>}</div>}</div>}
          </section>}
        </article>
      </div>}
    </div>
  );
}
