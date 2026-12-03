import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, BookOpen, Check, ExternalLink, FileText, Info, LogIn, LockKeyhole, Mic, Plus, Send, Sparkles, Square, X } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { officialLibraryBooks, officialSubjectsForGrade } from "@shared/library";
import { finalTranscript, getBrowserSpeechRecognition, microphoneErrorMessage, type BrowserSpeechRecognition } from "@/components/assistant/browserSpeech";
import "./study-pages.css";

type Message = { role: "user" | "assistant"; content: string };
type ReaderInfo = { bookId: string; url: string; availability: "allowed" | "blocked" | "unavailable"; embeddable: boolean; officialUrl: string };
type Props = { grade: number; subjects: string[]; onOpenAccount: () => void; onExit: () => void };

const suggestionCards = [
  { title: "اشرح لي الفكرة خطوة بخطوة", detail: "حوّل المفاهيم الصعبة إلى خطوات بسيطة.", icon: BookOpen },
  { title: "لخّص أهم نقاط هذا الدرس", detail: "رتّب أهم الأفكار في نقاط واضحة.", icon: Sparkles },
  { title: "اختبرني بسؤال قصير", detail: "تدرّب على استرجاع ما تعلمته.", icon: Check },
];
const suggestions = suggestionCards.map(card => card.title);
const availableGrades = [5, 6, 7, 8, 9, 10, 11, 12] as const;

export function StudentAssistantPage({ grade, subjects, onOpenAccount, onExit }: Props) {
  const { user, loading: authLoading } = useAuth();
  const [selectedGrade, setSelectedGrade] = useState(grade);
  const sourceGradeRef = useRef(grade);
  const gradeSubjects = useMemo(
    () => selectedGrade === grade ? subjects : officialSubjectsForGrade(selectedGrade),
    [grade, selectedGrade, subjects],
  );
  const [subject, setSubject] = useState(subjects[0] ?? "");
  const books = officialLibraryBooks.filter((book) => book.grade === selectedGrade && book.subject === subject);
  const [bookId, setBookId] = useState("");
  const [bookConsent, setBookConsent] = useState(false);
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<Message[]>([]);
  const [fileId, setFileId] = useState("");
  const [fileConsent, setFileConsent] = useState(false);
  const [error, setError] = useState("");
  const [sendError, setSendError] = useState("");
  const [voiceError, setVoiceError] = useState("");
  const [isDictating, setIsDictating] = useState(false);
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerInfo, setReaderInfo] = useState<ReaderInfo | null>(null);
  const [readerError, setReaderError] = useState("");
  const [readerLoaded, setReaderLoaded] = useState(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const filesQuery = trpc.files.list.useQuery(undefined, { enabled: Boolean(user) });
  const ask = trpc.assistant.ask.useMutation();
  const readerRequest = trpc.books.resolveReader.useMutation({
    onSuccess: result => { setReaderInfo(result); setReaderError(""); },
    onError: cause => { setReaderInfo(null); setReaderError(cause.message); },
  });
  const historyQuery = trpc.assistant.history.useQuery({ bookId }, { enabled: Boolean(user && bookId), refetchOnWindowFocus: false });
  useEffect(() => { setHistory(historyQuery.data ?? []); }, [bookId, historyQuery.data]);
  const chatRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, []);

  useEffect(() => () => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try { recognition.abort(); } catch { /* recognition may already be stopped */ }
    }
  }, []);

  useEffect(() => {
    if (grade === sourceGradeRef.current) return;
    sourceGradeRef.current = grade;
    const nextSubjects = officialSubjectsForGrade(grade);
    setSelectedGrade(grade);
    setSubject(nextSubjects[0] ?? "");
    setBookId("");
    setBookConsent(false);
    setHistory([]);
    setError("");
    setSendError("");
    setReaderOpen(false);
    setReaderInfo(null);
    setReaderError("");
    setReaderLoaded(false);
  }, [grade]);

  useEffect(() => {
    if (!gradeSubjects.includes(subject)) {
      setSubject(gradeSubjects[0] ?? "");
      setBookId("");
      setBookConsent(false);
    }
  }, [gradeSubjects, subject]);

  useEffect(() => {
    if (!books.some((book) => book.id === bookId)) setBookId(books[0]?.id ?? "");
  }, [books, bookId]);

  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" });
  }, [history, ask.isPending, error]);

  async function sendQuestion(event: React.FormEvent) {
    event.preventDefault();
    const prompt = question.trim();
    if (!prompt || !subject || ask.isPending) return;
    if (!bookId || !bookConsent) { setSendError("اختر كتابًا رسميًا ووافق على إرساله للمساعد قبل طرح السؤال."); return; }
    if (!user) { setSendError("سجّل الدخول أولًا لاستخدام المساعد وإرسال سؤالك."); return; }
    if (fileId && !fileConsent) { setSendError("وافق على إرسال ملف PDF إلى Manus AI قبل المتابعة."); return; }

    setSendError("");
    setError("");
    setQuestion("");
    const previousHistory = history;
    const next = [...previousHistory, { role: "user" as const, content: prompt }];
    setHistory(next);
    try {
      const result = await ask.mutateAsync({ grade: selectedGrade, subject, bookId, question: prompt, history: previousHistory, ...(fileId && fileConsent ? { fileId } : {}) });
      setHistory([...next, { role: "assistant", content: result.text }]);
    } catch (cause) {
      setHistory(previousHistory);
      setQuestion(prompt);
      setError(cause instanceof Error ? cause.message : "تعذّر إرسال السؤال. حاول مجددًا.");
    }
  }

  function toggleSpeechInput() {
    setVoiceError("");
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }
    const Recognition = getBrowserSpeechRecognition();
    if (!Recognition) {
      setVoiceError("الإملاء الصوتي غير مدعوم في هذا المتصفح. جرّب متصفحًا يدعم التعرف الصوتي أو اكتب سؤالك.");
      return;
    }
    try {
      const recognition = new Recognition();
      recognitionRef.current = recognition;
      recognition.lang = "ar-SA";
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onstart = () => setIsDictating(true);
      recognition.onresult = event => {
        const transcript = finalTranscript(event);
        if (transcript) setQuestion(current => `${current.trim()} ${transcript}`.trim().slice(0, 2500));
      };
      recognition.onerror = event => {
        if (event.error !== "aborted") setVoiceError(microphoneErrorMessage(event.error));
        setIsDictating(false);
      };
      recognition.onend = () => {
        if (recognitionRef.current === recognition) recognitionRef.current = null;
        setIsDictating(false);
      };
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setIsDictating(false);
      setVoiceError("تعذر بدء الإملاء الصوتي. تحقق من إذن الميكروفون لهذا الموقع ثم أعد المحاولة.");
    }
  }

  function openBookInsideSite() {
    if (!bookId) return;
    setReaderOpen(true);
    setReaderInfo(null);
    setReaderError("");
    setReaderLoaded(false);
    readerRequest.mutate({ bookId });
  }

  function submitOnEnter(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return <main className="study-pages assistant-fullscreen" dir="rtl" aria-label="مساعد الدراسة">
    <header className="assistant-screen-header">
      <div className="assistant-screen-brand">
        <span className="assistant-screen-mark"><Sparkles size={21} /></span>
        <div><span className="assistant-screen-eyebrow">Midaverse AI · مساحة تعلّم شخصية</span><h1>مساعد الدراسة</h1></div>
      </div>
      <div className="assistant-screen-actions">
        <span className="assistant-privacy-pill"><LockKeyhole size={14} /> محادثتك محفوظة بحسابك</span>
        <button className="assistant-exit-button" onClick={onExit}><X size={17} /><span>إنهاء الجلسة</span></button>
      </div>
    </header>

    <div className="assistant-screen-layout">
      <aside className="assistant-context-panel">
        <div className="assistant-context-heading"><span><BookOpen size={18} /></span><div><strong>سياق دراستك</strong><small>خصص الإجابة لما تدرسه</small></div></div>
        <div className="assistant-context-fields">
          <label>الصف الدراسي
            <select value={selectedGrade} onChange={(event) => {
              const nextGrade = Number(event.target.value);
              const nextSubjects = officialSubjectsForGrade(nextGrade);
              setSelectedGrade(nextGrade);
              setSubject(nextSubjects[0] ?? "");
              setBookId("");
              setBookConsent(false);
              setHistory([]);
              setReaderOpen(false);
              setError("");
              setSendError("");
            }}>
              {availableGrades.map((item) => <option key={item} value={item}>الصف {item}</option>)}
            </select>
          </label>
          <label>المادة
            <select value={subject} onChange={(event) => {
              setSubject(event.target.value);
              setBookId("");
              setBookConsent(false);
              setHistory([]);
              setReaderOpen(false);
              setError("");
              setSendError("");
            }} disabled={!gradeSubjects.length}>
              {gradeSubjects.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
            <small>مواد الصف {selectedGrade} الرسمية المتاحة: {gradeSubjects.length}</small>
          </label>
          <label>كتاب الوزارة الذي سيستند إليه المساعد
            <select value={bookId} onChange={(event) => { setBookId(event.target.value); setBookConsent(false); setReaderOpen(false); }} disabled={!books.length}>
              {books.length ? books.map((book) => <option key={book.id} value={book.id}>{book.title} · {book.term}</option>) : <option value="">لا توجد كتب مفهرسة لهذه المادة في هذا الصف</option>}
            </select>
          </label>
          <button className="assistant-read-book-button" type="button" onClick={openBookInsideSite} disabled={!bookId || readerRequest.isPending}><BookOpen size={15} /> اقرأ الكتاب داخل الموقع</button>
          <label>ملف PDF اختياري
            <select value={fileId} onChange={event => { setFileId(event.target.value); setFileConsent(false); }} disabled={!user}>
              <option value="">بدون ملف</option>
              {(filesQuery.data ?? []).map(file => <option key={file.id} value={file.id}>{file.fileName}</option>)}
            </select>
          </label>
        </div>
        {bookId && <label className="assistant-file-consent"><input type="checkbox" checked={bookConsent} onChange={(event) => { setBookConsent(event.target.checked); setSendError(""); }} /><span>أوافق على إرسال كتاب الوزارة المختار إلى Manus AI، وستُبنى الإجابات على محتواه فقط.</span></label>}
        {fileId && user && <label className="assistant-file-consent"><input type="checkbox" checked={fileConsent} onChange={event => { setFileConsent(event.target.checked); setSendError(""); }} /><span>أوافق على إرسال الملف المحدد إلى Manus AI لمعالجة هذا السؤال.</span></label>}
        {filesQuery.error && <p className="study-pages-error" role="alert">تعذّر تحميل قائمة ملفات الحساب.</p>}
        {fileId && <div className="assistant-file-warning"><Info size={16} /><p>لن يُرسل هذا الملف إلا مع تفعيل الموافقة أعلاه؛ نص المحادثة يُحفظ في حسابك.</p></div>}

        {!user && !authLoading && <section className="assistant-login-card"><span><LogIn size={18} /></span><div><strong>افتح المساعد بحسابك</strong><p>التصفح متاح بلا تسجيل؛ يلزم حساب لاستخدام المساعد.</p></div><button className="assistant-login-button" onClick={onOpenAccount}>إنشاء حساب أو دخول</button></section>}
        {authLoading && <p className="assistant-auth-loading" role="status">جارٍ التحقق من الحساب…</p>}
        {user && <button className="assistant-account-link" onClick={onOpenAccount}>إعدادات الحساب <ArrowRight size={14} /></button>}

        <div className="assistant-context-divider" />
        <div className="assistant-suggestions-heading"><span>بداية مقترحة</span><Sparkles size={14} /></div>
        <div className="assistant-prompt-list">{suggestions.map(prompt => <button key={prompt} onClick={() => { setQuestion(prompt); composerRef.current?.focus(); }}>{prompt}<Plus size={14} /></button>)}</div>
        <div className="assistant-private-note"><LockKeyhole size={15} /><span>تُحفظ محادثتك في حسابك وتظهر عبر أجهزتك؛ نحتفظ بأحدث 500 تفاعل دراسي (سؤال وإجابة) ونحذف الأقدم تلقائيًا.</span></div>
      </aside>

      <section className="assistant-conversation-panel">
        <div className="assistant-conversation-toolbar">
          <div><span className="assistant-online-dot" /><strong>{subject || "مساعد الدراسة"}</strong><span className="assistant-grade-chip">الصف {selectedGrade}</span></div>
          <button className="assistant-new-chat" onClick={() => { setHistory([]); setQuestion(""); setError(""); setSendError(""); }} disabled={!history.length && !question}><Plus size={15} /> مسح العرض</button>
        </div>
        <div className="assistant-message-list" ref={chatRef} role="log" aria-live="polite" aria-label="محتوى المحادثة">
          {history.length === 0 && <div className="assistant-empty-state">
            <div className="assistant-welcome-card"><span className="assistant-empty-orbit"><Sparkles size={27} /></span><div><p className="assistant-screen-eyebrow">مساعدك الدراسي · الصف {selectedGrade}</p><h2>خلّنا نفهمها معًا.</h2><p>{user ? "اختر بداية تناسبك، أو اكتب سؤالك مباشرة في الأسفل." : authLoading ? "جارٍ التحقق من حسابك…" : "تصفّح طرق المساعدة، ثم افتح حسابك لبدء المحادثة."}</p><span className="assistant-subject-pill"><BookOpen size={13} /> {subject || "اختر مادة للبدء"}</span>{!user && !authLoading && <button className="assistant-login-nudge" onClick={onOpenAccount}><LogIn size={13} /> إنشاء حساب أو دخول</button>}</div></div>
            <div className="assistant-start-heading"><strong>كيف أقدر أساعدك اليوم؟</strong><span>اختر أحد المسارات أو اكتب ما يشغلك</span></div>
            <div className="assistant-start-grid">{suggestionCards.map(({ title, detail, icon: Icon }) => <button className="assistant-start-card" key={title} onClick={() => { setQuestion(title); composerRef.current?.focus(); }}><span className="assistant-start-icon"><Icon size={18} /></span><span className="assistant-start-copy"><strong>{title}</strong><small>{detail}</small></span><Plus size={15} className="assistant-start-plus" /></button>)}</div>
            <div className="assistant-welcome-note"><Info size={15} /><span>اسأل بلغتك وبالقدر الذي يناسبك. قد يخطئ المساعد؛ راجع المعلومات المهمة مع كتابك.</span></div>
          </div>}
          {history.map((message, index) => <article key={`${index}-${message.role}`} className={`assistant-bubble assistant-bubble-${message.role}`}><span>{message.role === "user" ? "أنت" : "مساعد الدراسة"}</span><p>{message.content}</p></article>)}
          {ask.isPending && <div className="assistant-thinking" role="status"><span className="assistant-thinking-dots"><i /><i /><i /></span><span>أرتب لك إجابة واضحة…</span></div>}
          {error && <div className="assistant-send-error" role="alert"><p>{error}</p><span>احتفظنا بسؤالك؛ عدّل السياق أو أعد إرساله.</span></div>}
          <div className="assistant-chat-end" />
        </div>

        {sendError && <p className="study-pages-error assistant-form-error" role="alert">{sendError}</p>}
        {voiceError && <p className="study-pages-error assistant-form-error" role="status">{voiceError}</p>}
        <form className="assistant-screen-compose" onSubmit={sendQuestion}>
          <div className="assistant-compose-surface">
            <textarea ref={composerRef} value={question} onChange={event => { setQuestion(event.target.value); setSendError(""); }} onKeyDown={submitOnEnter} placeholder={user ? "اكتب سؤالك أو استخدم الميكروفون… (Enter للإرسال، Shift + Enter لسطر جديد)" : "سجّل الدخول لبدء المحادثة…"} aria-label="سؤالك الدراسي" maxLength={2500} disabled={!user || ask.isPending} />
            <button className={`assistant-mic-button ${isDictating ? "assistant-mic-button-active" : ""}`} type="button" aria-label={isDictating ? "إيقاف الإملاء الصوتي" : "إملاء السؤال بالصوت"} aria-pressed={isDictating} title={isDictating ? "إيقاف الإملاء الصوتي" : "إملاء السؤال بالصوت"} onClick={toggleSpeechInput} disabled={!user || ask.isPending}>{isDictating ? <Square size={17} /> : <Mic size={19} />}</button>
            <button type="submit" aria-label="إرسال السؤال" disabled={!user || ask.isPending || !question.trim() || !subject || !bookId || !bookConsent || Boolean(fileId && !fileConsent)}><Send size={18} /></button>
          </div>
          <div className="assistant-compose-foot"><span><FileText size={13} /> {isDictating ? "جارٍ الاستماع؛ سيُضاف الكلام إلى حقل السؤال" : fileId ? "إرسال الملف يتطلب موافقتك" : "الإملاء يحول كلامك إلى نص قابل للتعديل قبل الإرسال"}</span><span><kbd>Enter</kbd> إرسال</span></div>
        </form>
      </section>
    </div>
    {readerOpen && <div className="assistant-reader-overlay" role="presentation" onClick={event => { if (event.target === event.currentTarget) setReaderOpen(false); }}>
      <section className="assistant-reader-dialog" role="dialog" aria-modal="true" aria-labelledby="assistant-reader-title">
        <header><div><span>قارئ كتب الوزارة · داخل Midaverse AI</span><strong id="assistant-reader-title">{books.find(book => book.id === bookId)?.title ?? "الكتاب المحدد"} · الصف {selectedGrade}</strong></div><button type="button" onClick={() => setReaderOpen(false)} aria-label="إغلاق الكتاب"><X size={19} /></button></header>
        <div className="assistant-reader-content">
          {readerRequest.isPending && <p className="assistant-reader-status" role="status">جارٍ تجهيز عرض الكتاب داخل الموقع…</p>}
          {readerError && <div className="assistant-reader-status assistant-reader-error" role="alert"><strong>تعذّر تجهيز قارئ الكتاب الآن</strong><span>{readerError}</span><a href={books.find(book => book.id === bookId)?.officialUrl} target="_blank" rel="noreferrer">صفحة الكتاب الرسمية <ExternalLink size={14} /></a></div>}
          {readerInfo?.bookId === bookId && readerInfo.availability === "blocked" && <div className="assistant-reader-status assistant-reader-error" role="status"><strong>هذا الملف لا يسمح مصدره بعرضه داخل موقع آخر</strong><span>لا نتجاوز حماية الوزارة. يمكن قراءة الكتب التي يسمح مصدرها بالتضمين هنا مباشرة.</span><a href={readerInfo.officialUrl} target="_blank" rel="noreferrer">صفحة الكتاب الرسمية <ExternalLink size={14} /></a></div>}
          {readerInfo?.bookId === bookId && readerInfo.availability === "unavailable" && <div className="assistant-reader-status assistant-reader-error" role="alert"><strong>تعذّر الاتصال بمصدر الوزارة</strong><span>أعد المحاولة لاحقًا أو افتح صفحة الكتاب الرسمية.</span><a href={readerInfo.officialUrl} target="_blank" rel="noreferrer">صفحة الكتاب الرسمية <ExternalLink size={14} /></a></div>}
          {readerInfo?.bookId === bookId && readerInfo.embeddable && <>
            {!readerLoaded && <p className="assistant-reader-status" role="status">جارٍ فتح صفحات الكتاب…</p>}
            <iframe className="assistant-reader-frame" src={readerInfo.url} title={`${subject} — ${books.find(book => book.id === bookId)?.title ?? "كتاب الوزارة"}`} loading="eager" onLoad={() => setReaderLoaded(true)} referrerPolicy="strict-origin-when-cross-origin" allow="fullscreen" allowFullScreen />
          </>}
        </div>
      </section>
    </div>}
  </main>;
}

export default StudentAssistantPage;
