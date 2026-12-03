import MiniNxLoader from "@/components/ui/MiniNxLoader";
import { useRef, useState } from "react";
import { AlertTriangle, Eye, FileText, LogIn, Plus, ShieldCheck, Sparkles, X } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import "./study-pages.css";

type Props = { onOpenAccount: () => void };
type StudyFile = { id: string; fileName: string; contentType: "application/pdf"; sizeBytes: number; createdAt: string | Date };
const MAX_BYTES = 25 * 1024 * 1024;
const sizeLabel = (size: number) => `${(size / (1024 * 1024)).toFixed(2)} MiB`;
const dateLabel = (date: string | Date) => new Date(date).toLocaleDateString("ar", { year: "numeric", month: "short", day: "numeric" });
function toBase64(file: File): Promise<string> { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => { const value = String(reader.result ?? ""); resolve(value.slice(value.indexOf(",") + 1)); }; reader.onerror = () => reject(new Error("تعذّرت قراءة الملف.")); reader.readAsDataURL(file); }); }

export function StudyFilesPage({ onOpenAccount }: Props) {
  const { user, loading: authLoading } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [selected, setSelected] = useState<StudyFile | null>(null);
  const [modal, setModal] = useState<"upload" | "reader" | "summary" | null>(null);
  const [readerUrl, setReaderUrl] = useState("");
  const [summary, setSummary] = useState("");
  const [error, setError] = useState("");
  const files = trpc.files.list.useQuery(undefined, { enabled: Boolean(user) });
  const upload = trpc.files.upload.useMutation({ onSuccess: async () => { await files.refetch(); setPickedFile(null); setModal(null); } });
  const reader = trpc.files.reader.useMutation({ onSuccess: result => { setReaderUrl(result.url); setModal("reader"); }, onError: e => setError(e.message) });
  const summarize = trpc.files.summarize.useMutation({ onSuccess: result => { setSummary(result.summary); setModal("summary"); }, onError: e => setError(e.message) });
  const hide = trpc.files.hide.useMutation({ onSuccess: () => files.refetch(), onError: e => setError(e.message) });

  function chooseFile(file?: File) {
    setError("");
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) { setError("يمكن اختيار ملفات PDF فقط."); return; }
    if (file.size > MAX_BYTES) { setError("حجم الملف يتجاوز الحد المسموح وهو 25 MiB."); return; }
    setPickedFile(file); setModal("upload");
  }
  async function confirmUpload() {
    if (!pickedFile || !user || upload.isPending) return;
    try { const contentBase64 = await toBase64(pickedFile); await upload.mutateAsync({ fileName: pickedFile.name, mimeType: "application/pdf", contentBase64 }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "تعذّر رفع الملف."); }
  }
  function readFile(file: StudyFile) { if (!user) { setError("سجّل الدخول للوصول إلى ملفات حسابك."); return; } setError(""); setSelected(file); setReaderUrl(""); reader.mutate({ fileId: file.id }); }
  function summarizeFile(file: StudyFile) { if (!user) { setError("سجّل الدخول قبل طلب تلخيص الملف."); return; } setError(""); setSelected(file); setSummary(""); setModal("summary"); }

  return <main className="study-pages" dir="rtl">
    <header className="study-pages-header"><span className="study-pages-mark"><FileText size={20}/></span><div><p className="study-pages-eyebrow">مكتبتك الدراسية الخاصة بحسابك</p><h1>ملفات الدراسة</h1><p className="study-pages-lead">ارفع ملفات PDF واطّلع عليها أو اطلب تلخيصها عند الحاجة.</p></div></header>
    <section className="study-pages-notice"><ShieldCheck size={20}/><div><strong>قبل إضافة ملف</strong><p>يُرفع الملف إلى التخزين المُدار بعد موافقتك. محتوى الملف لا يُرسل إلى الذكاء الاصطناعي إلا عند طلب التلخيص وموافقتك المنفصلة.</p></div></section>
    {!user && !authLoading && <section className="study-pages-login"><LogIn size={20}/><div><strong>سجّل الدخول للمتابعة</strong><p>يلزم الدخول قبل رفع أي ملف أو إرسال محتواه للتلخيص.</p></div><button className="study-pages-button" onClick={onOpenAccount}>تسجيل الدخول</button></section>}
    <section className="study-pages-card"><div className="study-pages-section-heading"><div><h2>ملفات الحساب</h2><p>PDF فقط، بحد أقصى 5 MiB لكل ملف.</p></div><button className="study-pages-button" disabled={!user || authLoading} onClick={() => inputRef.current?.click()}><Plus size={17}/> اختيار ملف</button><input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={e => { chooseFile(e.target.files?.[0]); e.currentTarget.value = ""; }}/></div>
      {error && <div className="study-pages-error" role="alert">{error}</div>}
      {!user ? <div className="study-pages-empty"><FileText size={27}/><span>سجّل الدخول لعرض ملفات حسابك.</span></div> : files.isLoading ? <div className="study-pages-loading"><MiniNxLoader size={18}/>جارٍ تحميل الملفات…</div> : files.isError ? <div className="study-pages-error" role="alert">تعذّر تحميل القائمة. <button className="study-pages-text-button" onClick={() => files.refetch()}>إعادة المحاولة</button></div> : (files.data?.length ?? 0) === 0 ? <div className="study-pages-empty"><FileText size={27}/><strong>لا توجد ملفات بعد</strong><span>اختر ملف PDF للبدء.</span></div> : <div className="study-pages-file-list">{(files.data as StudyFile[]).map(file => <article className="study-pages-file" key={file.id}><span className="study-pages-file-icon"><FileText size={20}/></span><div className="study-pages-file-info"><strong>{file.fileName}</strong><span>{sizeLabel(file.sizeBytes)} · {dateLabel(file.createdAt)}</span></div><div className="study-pages-file-actions"><button className="study-pages-icon-button" aria-label={`فتح ${file.fileName}`} title="قراءة" onClick={() => readFile(file)}><Eye size={17}/></button><button className="study-pages-icon-button" title="تلخيص" onClick={() => summarizeFile(file)}><Sparkles size={17}/><span>تلخيص</span></button><button className="study-pages-text-button" onClick={() => { if (window.confirm(`إخفاء «${file.fileName}» من القائمة؟ هذا لا يحذف الملف ماديًا من التخزين.`)) hide.mutate({ fileId: file.id }); }} disabled={hide.isPending}>إخفاء</button></div></article>)}</div>}
    </section>
    <button className="study-pages-link" onClick={onOpenAccount}>إعدادات الحساب</button>
    {modal && <div className="study-pages-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setModal(null); }}><section className="study-pages-modal" role="dialog" aria-modal="true" aria-labelledby="study-modal-title"><button className="study-pages-modal-close" aria-label="إغلاق" onClick={() => setModal(null)}><X size={19}/></button>
      {modal === "upload" && <><p className="study-pages-eyebrow">موافقة مطلوبة</p><h2 id="study-modal-title">رفع الملف إلى التخزين المُدار؟</h2><p>اخترت <strong>{pickedFile?.name}</strong> ({pickedFile ? sizeLabel(pickedFile.size) : ""}). لن يُرسل محتوى الملف إلى الذكاء الاصطناعي بمجرد رفعه؛ يتطلب التلخيص موافقة منفصلة.</p><div className="study-pages-modal-actions"><button className="study-pages-button secondary" onClick={() => { setModal(null); setPickedFile(null); }}>إلغاء</button><button className="study-pages-button" onClick={confirmUpload} disabled={upload.isPending}>{upload.isPending ? <MiniNxLoader size={16}/> : <ShieldCheck size={16}/>} أوافق، ارفع الملف</button></div>{upload.isError && <p className="study-pages-error" role="alert">{upload.error.message}</p>}</>}
      {modal === "reader" && <><h2 id="study-modal-title">قراءة: {selected?.fileName}</h2>{reader.isPending ? <div className="study-pages-loading"><MiniNxLoader size={18}/>جارٍ فتح الملف…</div> : readerUrl ? <iframe className="study-pages-reader" title={`قراءة ${selected?.fileName}`} src={readerUrl}/> : <div className="study-pages-error">تعذّر فتح الملف. <button className="study-pages-text-button" onClick={() => selected && readFile(selected)}>إعادة المحاولة</button></div>}</>}
      {modal === "summary" && <><p className="study-pages-eyebrow">إرسال إلى الذكاء الاصطناعي</p><h2 id="study-modal-title">تلخيص: {selected?.fileName ?? "الملف"}</h2>{summarize.isPending ? <div className="study-pages-loading"><MiniNxLoader size={18}/>جارٍ إعداد التلخيص…</div> : summary ? <div className="study-pages-summary">{summary}</div> : <><div className="study-pages-notice study-pages-warning"><AlertTriangle size={20}/><p>بالموافقة والمتابعة، يُرسل محتوى هذا الملف إلى Manus AI لإنشاء ملخص. هل توافق؟</p></div><div className="study-pages-modal-actions"><button className="study-pages-button secondary" onClick={() => setModal(null)}>لا، إلغاء</button><button className="study-pages-button" disabled={!user} onClick={() => selected && summarize.mutate({ fileId: selected.id })}><Sparkles size={16}/> أوافق، لخّص الملف</button></div>{summarize.isError && <p className="study-pages-error" role="alert">{summarize.error.message} <button className="study-pages-text-button" onClick={() => selected && summarize.mutate({ fileId: selected.id })}>إعادة المحاولة</button></p>}</>}</>}
    </section></div>}
  </main>;
}
export default StudyFilesPage;
