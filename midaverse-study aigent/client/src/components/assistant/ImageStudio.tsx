import MiniNxLoader from "@/components/ui/MiniNxLoader";
import { useState, type FormEvent } from "react";
import { CircleHelp, Download, Image as ImageIcon, Sparkles, WandSparkles } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { friendlyRequestError } from "@/lib/friendlyError";
import { useAuth } from "@/_core/hooks/useAuth";

export default function ImageStudio({ onOpenAccount }: { onOpenAccount: () => void }) {
  const { user, loading: authLoading } = useAuth();
  const [prompt, setPrompt] = useState("");
  const [image, setImage] = useState<{ dataUrl?: string; imageUrl?: string; mimeType: string } | null>(null);
  const [error, setError] = useState("");
  const mutation = trpc.assistant.generateImage.useMutation();
  const src = image?.dataUrl || image?.imageUrl;

  const generate = async (event: FormEvent) => {
    event.preventDefault();
    if (prompt.trim().length < 8 || mutation.isPending) return;
    if (!user) { setError("يلزم تسجيل الدخول قبل إنشاء صورة باستخدام الخدمة."); onOpenAccount(); return; }
    setError("");
    setImage(null);
    try {
      setImage(await mutation.mutateAsync({ prompt: prompt.trim() }));
    } catch (cause) {
      setError(friendlyRequestError(cause, "تعذر إنشاء الصورة الآن. حاول مرة أخرى."));
    }
  };

  return <section className="assistant-feature-panel image-studio-panel">
    <div className="assistant-feature-heading"><span className="study-form-icon"><ImageIcon size={19}/></span><div><strong>استوديو الصور</strong><small>حوّل فكرتك إلى صورة تعليمية أو إبداعية بوصف قصير.</small></div></div>
    <form className="image-studio-form" onSubmit={generate}>
      <label className="topic-quiz-topic"><span>صف الصورة التي تريدها</span><textarea value={prompt} onChange={event => setPrompt(event.target.value)} maxLength={700} rows={4} placeholder="مثال: رسم تعليمي مبسّط لدورة الماء، بأسلوب كتاب مدرسي وألوان هادئة…" required minLength={8}/></label>
      {error && <div className="study-error" role="alert"><CircleHelp size={16}/><span>{error}</span></div>}
      {!user && !authLoading && <button type="button" className="button-outline" onClick={onOpenAccount}>تسجيل الدخول لإنشاء صورة</button>}
      <button className="button-gold study-create-button" disabled={authLoading || !user || mutation.isPending || prompt.trim().length < 8}><WandSparkles size={16}/>{mutation.isPending ? "يجري إنشاء الصورة…" : "إنشاء صورة"}</button>
      <p className="fine-print">قد يستغرق الإنشاء بعض الوقت ويستخدم رصيد خدمة الذكاء الاصطناعي. لا يضيف Midaverse الصورة إلى التخزين الدائم؛ إذا أعاد مزود التوليد رابطًا فستُعرض من استضافته. نزّل نسخة للاحتفاظ بها.</p>
    </form>
    {mutation.isPending && <div className="panel study-loading"><MiniNxLoader size={32} /><div><strong>نرسم فكرتك</strong><small>قد يحتاج إنشاء الصورة إلى لحظات.</small></div></div>}
    {src && image && <article className="generated-image-card"><div className="generated-image-preview"><img src={src} alt={prompt} /><span className="generated-image-label"><Sparkles size={13}/> صورة أنشأها Midaverse AI</span></div><div className="generated-image-actions"><a href={src} download={`midaverse-ai-image.${image.mimeType.split("/")[1] || "png"}`} target={image.imageUrl ? "_blank" : undefined} rel={image.imageUrl ? "noopener noreferrer" : undefined}><Download size={15}/> تنزيل الصورة</a><button type="button" className="button-outline" onClick={() => setImage(null)}>إزالة المعاينة</button></div></article>}
  </section>;
}
