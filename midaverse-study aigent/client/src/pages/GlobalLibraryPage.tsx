import MiniNxLoader from "@/components/ui/MiniNxLoader";
import { useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, BookOpen, ExternalLink, Globe2, LibraryBig, Search, ShieldCheck, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import "./global-library.css";

type Props = { onOpenLocalLibrary: () => void };
type Availability = "all" | "readable";
type GlobalBook = {
  id: string;
  title: string;
  authors: string[];
  year: number | null;
  language: string | null;
  coverUrl: string | null;
  source: "openlibrary" | "googlebooks";
  sourceLabel: string;
  sourceUrl: string;
  previewUrl: string | null;
  availability: "readable" | "preview" | "catalog";
};
type ReadingPreview = { title: string; url: string | null; sourceUrl: string; sourceLabel: string; availability: GlobalBook["availability"] };

const languageLabels: Record<string, string> = {
  ar: "العربية", ara: "العربية", en: "الإنجليزية", eng: "الإنجليزية", fr: "الفرنسية", fre: "الفرنسية", fra: "الفرنسية",
  de: "الألمانية", ger: "الألمانية", deu: "الألمانية", es: "الإسبانية", spa: "الإسبانية", tr: "التركية", tur: "التركية",
  fa: "الفارسية", per: "الفارسية", ur: "الأردية", hin: "الهندية", it: "الإيطالية", ita: "الإيطالية", ru: "الروسية", rus: "الروسية",
};

const availabilityCopy: Record<GlobalBook["availability"], { label: string; className: string }> = {
  readable: { label: "قراءة متاحة من المصدر", className: "global-library-status-readable" },
  preview: { label: "معاينة أو استعارة", className: "global-library-status-preview" },
  catalog: { label: "بيانات فهرس فقط", className: "global-library-status-catalog" },
};

const externalCatalogs = [
  { name: "WorldCat", description: "فهرس عالمي لمعرفة الكتب الموجودة في المكتبات القريبة والدولية.", href: "https://search.worldcat.org/", action: "ابحث في WorldCat", icon: "W" },
  { name: "الفهرس العربي الموحد", description: "قاعدة ببليوغرافية عربية ومكتبة رقمية للبحث في مصادر عربية متنوعة.", href: "https://www.aruc.org/ar/bibliographic-search", action: "ابحث في الفهرس العربي", icon: "ع" },
  { name: "مكتبة الكونغرس", description: "فهرس مكتبة الكونغرس الأمريكي، ويضم سجلات بلغات وموضوعات متعددة.", href: "https://search.catalog.loc.gov/", action: "افتح الفهرس", icon: "L" },
  { name: "Project Gutenberg", description: "كتب إلكترونية مجانية، مع تركيز على الأعمال المتاحة قانونيًا في الملكية العامة.", href: "https://www.gutenberg.org/", action: "اقرأ الكتب المجانية", icon: "G" },
  { name: "Internet Archive", description: "مكتبة رقمية للنصوص والكتب القابلة للقراءة أو الاستعارة وفق شروط كل مادة.", href: "https://archive.org/", action: "استكشف الأرشيف", icon: "IA" },
];

const appGrades = [5, 6, 7, 8, 9, 10, 11, 12];

function languageLabel(code: string | null) {
  if (!code) return "لغة غير محددة";
  return languageLabels[code.toLowerCase()] ?? code.toUpperCase();
}

function authorsLabel(authors: string[]) {
  return authors.length ? authors.join("، ") : "المؤلف غير مذكور";
}

function bookReaderEmbedUrl(book: GlobalBook) {
  if (!book.previewUrl || book.availability === "catalog") return null;
  try {
    const url = new URL(book.previewUrl);
    if (url.protocol !== "https:") return null;
    if (book.source === "googlebooks" && url.hostname === "books.google.com") {
      url.searchParams.set("output", "embed");
      return url.toString();
    }
    if (book.source === "openlibrary" && url.hostname === "archive.org" && /^\/stream\/[A-Za-z0-9._-]+$/.test(url.pathname)) { url.searchParams.set("ui", "embed"); return url.toString(); }
    return null;
  } catch {
    return null;
  }
}

function GlobalBookCard({ book, onRead }: { book: GlobalBook; onRead: (preview: ReadingPreview) => void }) {
  const availability = availabilityCopy[book.availability];
  const embedUrl = bookReaderEmbedUrl(book);
  return <article className="global-book-card">
    <div className="global-book-cover-wrap">
      {book.coverUrl ? <img className="global-book-cover" src={book.coverUrl} alt={`غلاف ${book.title}`} loading="lazy" /> : <div className="global-book-cover-placeholder" aria-hidden="true"><BookOpen size={26} /><span>{book.source === "openlibrary" ? "OL" : "GB"}</span></div>}
      <span className={`global-library-status ${availability.className}`}>{availability.label}</span>
    </div>
    <div className="global-book-card-body">
      <span className="global-book-source"><Globe2 size={12} /> {book.sourceLabel}</span>
      <h3 dir="auto">{book.title}</h3>
      <p className="global-book-authors" dir="auto">{authorsLabel(book.authors)}</p>
      <div className="global-book-meta"><span>{languageLabel(book.language)}</span><span>{book.year ?? "سنة غير محددة"}</span></div>
      <div className="global-book-actions">
        <button type="button" className="global-library-action global-library-action-primary" onClick={() => onRead({ title: book.title, url: embedUrl, sourceUrl: book.sourceUrl, sourceLabel: book.sourceLabel, availability: book.availability })}>افتح القارئ داخل الموقع <BookOpen size={14} /></button>
        <a className="global-library-action" href={book.sourceUrl} target="_blank" rel="noreferrer noopener">فتح المصدر <ExternalLink size={13} /></a>
      </div>
    </div>
  </article>;
}

function PartnerSourceCard({ name, description, href, action, icon }: { name: string; description: string; href: string; action: string; icon: string }) {
  return <article className="global-partner-card">
    <div className="global-partner-mark" aria-hidden="true">{icon}</div>
    <div><span className="global-book-source">مكتبة تعليمية عُمانية</span><h3>{name}</h3><p>{description}</p></div>
    <a className="global-library-action" href={href} target="_blank" rel="noreferrer noopener">{action} <ExternalLink size={13} /></a>
  </article>;
}

export function GlobalLibraryPage({ onOpenLocalLibrary }: Props) {
  const [query, setQuery] = useState("الأدب");
  const [submittedQuery, setSubmittedQuery] = useState("الأدب");
  const [page, setPage] = useState(1);
  const [availability, setAvailability] = useState<Availability>("all");
  const [formError, setFormError] = useState("");
  const [readingPreview, setReadingPreview] = useState<ReadingPreview | null>(null);
  const search = trpc.books.searchGlobal.useQuery(
    { query: submittedQuery, page, availability },
    { enabled: submittedQuery.length >= 2, staleTime: 5 * 60 * 1000, refetchOnWindowFocus: false },
  );

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    if (value.length < 2) {
      setFormError("اكتب كلمتين على الأقل للبحث في الفهرس العالمي.");
      return;
    }
    setFormError("");
    setPage(1);
    setSubmittedQuery(value);
  }

  function changeAvailability(value: Availability) {
    setAvailability(value);
    setPage(1);
  }

  const results = (search.data?.results ?? []) as GlobalBook[];
  const hasSearch = submittedQuery.length >= 2;
  const hasNextPage = results.length >= 10;

  useEffect(() => {
    if (!readingPreview) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setReadingPreview(null); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [readingPreview]);

  return <main className="global-library-page" dir="rtl">
    <section className="global-library-hero">
      <div className="global-library-hero-copy">
        <span className="global-library-eyebrow"><Globe2 size={15} /> فهرس عالمي مفتوح</span>
        <h1>المكتبة العالمية</h1>
        <p>ابحث عن الكتب والأعمال من مكتبات العالم. يفتح كل سجل قارئًا داخل Midaverse؛ وتظهر الصفحات عندما يوفّر المصدر معاينة قابلة للتضمين، وإلا نوضح حدود الإتاحة ونترك رابط المصدر الرسمي.</p>
        <div className="global-library-hero-actions"><button className="global-library-outline-button" onClick={onOpenLocalLibrary}><LibraryBig size={15} /> مكتبتي الدراسية</button><span><ShieldCheck size={14} /> نعرض المعاينات التي يتيحها المصدر فقط</span></div>
      </div>
      <div className="global-library-globe-art" aria-hidden="true"><Globe2 size={68} strokeWidth={1} /><span>WORLD<br />BOOKS</span></div>
    </section>

    <section className="global-platform-announcement" aria-labelledby="platform-announcement-title">
      <div className="global-platform-announcement-copy"><span className="global-library-eyebrow">إعلان تعليمي رسمي</span><h2 id="platform-announcement-title">إصرار وهمم داخل مكتبتك</h2><p>استكشف الدورات والموارد العامة من المنصتين عبر روابطهما الرسمية. لا يستضيف Midaverse كتبًا أو ملخصات خاصة بهما، ولا يطلب منك مشاركة كلمة المرور؛ القراءة والمواد المدفوعة أو المحمية تبقى في منصة صاحبها.</p></div>
      <div className="global-platform-announcement-actions"><a className="button button-primary" href="https://esraracademy.com/courses/" target="_blank" rel="noreferrer noopener">إعلان إصرار والدورات <ExternalLink size={14} /></a><a className="global-library-outline-button" href="https://himameducation.com/courses-ar.html" target="_blank" rel="noreferrer noopener">إعلان همم والدورات <ExternalLink size={14} /></a></div>
    </section>

    <section className="global-library-search-panel" aria-labelledby="global-library-search-title">
      <div className="global-library-section-heading"><div><p className="global-library-eyebrow">اكتشاف بلا حدود</p><h2 id="global-library-search-title">ابحث في ملايين السجلات</h2></div><span className="global-library-source-count">مصدران عامّان</span></div>
      <form className="global-library-search-form" onSubmit={submitSearch}>
        <label className="global-library-search-box"><Search size={19} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="العنوان أو المؤلف أو الموضوع…" aria-label="البحث في المكتبة العالمية" /></label>
        <button className="button button-primary global-library-search-button" type="submit" disabled={search.isFetching}>{search.isFetching ? <MiniNxLoader size={17} /> : <Search size={17} />} بحث</button>
      </form>
      {formError && <p className="global-library-form-error" role="alert"><AlertCircle size={15} /> {formError}</p>}
      <div className="global-library-filters" role="group" aria-label="تصفية إتاحة الكتب">
        <span>الإتاحة:</span>
        <button type="button" className={availability === "all" ? "global-library-filter-active" : ""} onClick={() => changeAvailability("all")}>كل النتائج</button>
        <button type="button" className={availability === "readable" ? "global-library-filter-active" : ""} onClick={() => changeAvailability("readable")}>المتاح للقراءة أو المعاينة</button>
      </div>
    </section>

    {hasSearch && <section className="global-library-results" aria-live="polite">
      <div className="global-library-section-heading"><div><p className="global-library-eyebrow">نتائج البحث عن «{submittedQuery}»</p><h2>{search.isLoading ? "جارٍ جمع النتائج…" : `${(search.data?.total ?? results.length).toLocaleString("ar")} سجلًا متاحًا`}</h2></div><span className="global-library-source-count">الصفحة {page.toLocaleString("ar")}</span></div>
      {search.isLoading && <div className="global-library-loading"><MiniNxLoader size={22} /> جارٍ البحث في مكتبات العالم…</div>}
      {search.isError && <div className="global-library-error" role="alert"><AlertCircle size={20} /><div><strong>تعذّر تحميل النتائج الآن</strong><p>{search.error.message}</p><button type="button" onClick={() => search.refetch()}>إعادة المحاولة</button></div></div>}
      {!search.isLoading && !search.isError && results.length === 0 && <div className="global-library-empty"><BookOpen size={25} /><strong>لم نجد نتائج بهذه الصيغة</strong><span>جرّب اسمًا أقصر أو ابحث بالعربية والإنجليزية.</span></div>}
      {!search.isLoading && !search.isError && results.length > 0 && <>
        <div className="global-book-grid">{results.map((book) => <GlobalBookCard key={book.id} book={book} onRead={setReadingPreview} />)}</div>
        <div className="global-library-pagination"><button type="button" disabled={page <= 1 || search.isFetching} onClick={() => setPage((current) => Math.max(1, current - 1))}>السابق</button><span>صفحة {page.toLocaleString("ar")}</span><button type="button" disabled={!hasNextPage || search.isFetching} onClick={() => setPage((current) => current + 1)}>التالي</button></div>
      </>}
    </section>}

    {!hasSearch && <section className="global-library-start-card"><div className="global-library-start-icon"><Search size={22} /></div><div><h2>ابدأ بعنوان تعرفه</h2><p>ابحث عن «الأمير الصغير»، «الفيزياء»، أو اسم مؤلف. ليست كل نتيجة مجانية؛ الحالة على كل بطاقة توضّح ما يتيحه المصدر.</p></div></section>}

    <section className="global-catalogs-section">
      <div className="global-library-section-heading"><div><p className="global-library-eyebrow">امتداد البحث العالمي</p><h2>فهارس ومكتبات موثوقة</h2><p className="global-library-heading-note">لا يمكن تحميل جميع كتب العالم في صفحة واحدة. هذه روابط بحث مباشرة إلى فهارس كبرى؛ أما البطاقات أعلاه فتجمع نتائج بحث محدد من المصادر المفتوحة.</p></div></div>
      <div className="global-catalog-grid">{externalCatalogs.map((catalog) => <article className="global-catalog-card" key={catalog.name}><div className="global-catalog-mark" aria-hidden="true">{catalog.icon}</div><div><h3>{catalog.name}</h3><p>{catalog.description}</p><a className="global-library-action" href={catalog.href} target="_blank" rel="noreferrer noopener">{catalog.action} <ExternalLink size={13} /></a></div></article>)}</div>
    </section>

    <section className="global-grades-section">
      <div className="global-library-section-heading"><div><p className="global-library-eyebrow">صفوف Midaverse 5–12</p><h2>الوصول إلى المنصتين بحسب الصف</h2><p className="global-library-heading-note">هذه روابط رسمية للبحث عن الدورة المتاحة لكل صف. ظهور الصف في الجدول لا يعني أن كتابًا أو ملفًا مجانيًا منشور داخل Midaverse.</p></div></div>
      <div className="global-grade-grid">{appGrades.map((grade) => <article className="global-grade-card" key={grade}><strong>الصف {grade}</strong><span>إصرار: تحقق من الدورات العامة</span><a href="https://esraracademy.com/courses/" target="_blank" rel="noreferrer noopener">إصرار <ExternalLink size={12} /></a><span>همم: برامج الصفوف 5–12</span><a href="https://himameducation.com/courses-ar.html" target="_blank" rel="noreferrer noopener">همم <ExternalLink size={12} /></a></article>)}</div>
    </section>

    <section className="global-partners-section">
      <div className="global-library-section-heading"><div><p className="global-library-eyebrow">مصادر تعليمية قريبة</p><h2>إصرار وهمم</h2><p className="global-library-heading-note">أدرجنا الروابط الرسمية العامة. صفحات الأكاديميتين الحالية تعرض الدورات أو بوابة الطالب، ولا تنشر فهرس كتب عامًّا يمكن نسخه إلى Midaverse.</p></div></div>
      <div className="global-partner-grid">
        <PartnerSourceCard name="أكاديمية إصرار التعليمية" description="الصفحات العامة الموثقة تعرض دورات الصفين 11 و12 ودورات أخرى. افتح صفحة الدورات لاستكشاف ما تعلنه الأكاديمية حاليًا." href="https://esraracademy.com/courses/" action="استكشف الدورات" icon="إ" />
        <PartnerSourceCard name="أكاديمية همم التعليمية" description="الموقع الرسمي يعلن برامج للصفوف 5–12. المواد الخاصة بالطالب تظهر عبر الحساب أو التسجيل، لذلك لا نسحبها أو نعيد نشرها هنا." href="https://himameducation.com/courses-ar.html" action="استكشف الدورات" icon="هـ" />
      </div>
      <p className="global-library-legal-note"><ShieldCheck size={15} /> لإضافة «كل كتب إصرار وهمم» داخل الفهرس نفسه، يلزم كتالوج عام رسمي أو روابط مباشرة صرّحت الأكاديمية بإتاحتها؛ لن نتحايل على تسجيل الدخول أو حقوق النشر.</p>
    </section>
    {readingPreview && <div className="global-reader-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setReadingPreview(null); }}>
      <section className="global-reader-dialog" role="dialog" aria-modal="true" aria-labelledby="global-reader-title">
        <header className="global-reader-header"><div><span className="global-library-eyebrow"><BookOpen size={14} /> قارئ رسمي من {readingPreview.sourceLabel}</span><h2 id="global-reader-title" dir="auto">{readingPreview.title}</h2><p>{readingPreview.url ? "يُعرض الكتاب هنا من المصدر الرسمي؛ وقد يقيّد الناشر بعض الصفحات أو يتطلب استعارة." : "لم يوفّر المصدر لهذا السجل معاينة قابلة للتضمين داخل الموقع؛ افتح المصدر لمعرفة خيارات القراءة أو الاستعارة المتاحة."}</p></div><button type="button" className="global-reader-close" onClick={() => setReadingPreview(null)} aria-label="إغلاق القارئ"><X size={19} /></button></header>
        {readingPreview.url ? <iframe className="global-reader-frame" src={readingPreview.url} title={`قراءة ${readingPreview.title}`} loading="eager" allow="fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /> : <div className="global-reader-unavailable" role="status"><BookOpen size={30} /><strong>{readingPreview.availability === "catalog" ? "المصدر يعرض بيانات فهرس فقط" : "لا توجد معاينة مضمّنة لهذا السجل"}</strong><span>لا يستضيف Midaverse نسخًا محمية ولا يتجاوز قيود المصدر. قد تتوفر قراءة أو استعارة على صفحة المصدر الرسمية.</span><a className="global-library-action global-library-action-primary" href={readingPreview.sourceUrl} target="_blank" rel="noreferrer noopener">استكشف خيارات القراءة الرسمية <ExternalLink size={13} /></a></div>}
        <footer className="global-reader-footer"><span><ShieldCheck size={14} /> {readingPreview.url ? "يعرض الموقع نسخة القراءة التي يتيحها المصدر دون استضافة الكتاب." : "لا توجد نسخة من الكتاب معروضة داخل Midaverse لهذا السجل."}</span><a href={readingPreview.sourceUrl} target="_blank" rel="noreferrer noopener">فتح {readingPreview.sourceLabel} <ExternalLink size={13} /></a></footer>
      </section>
    </div>}
  </main>;
}

export default GlobalLibraryPage;
