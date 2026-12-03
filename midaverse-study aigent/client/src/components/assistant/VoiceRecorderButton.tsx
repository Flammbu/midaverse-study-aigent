import MiniNxLoader from "@/components/ui/MiniNxLoader";
import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { friendlyRequestError } from "@/lib/friendlyError";
import { useAuth } from "@/_core/hooks/useAuth";
import { finalTranscript, getBrowserSpeechRecognition, microphoneErrorMessage, type BrowserSpeechRecognition } from "./browserSpeech";

type VoiceRecorderButtonProps = { onTranscript: (text: string) => void; onOpenAccount: () => void };

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("تعذرت قراءة التسجيل من هذا الجهاز."));
    reader.onload = () => {
      const value = typeof reader.result === "string" ? reader.result : "";
      const separator = value.indexOf(",");
      if (separator < 0) reject(new Error("تعذر تجهيز التسجيل للإرسال."));
      else resolve(value.slice(separator + 1));
    };
    reader.readAsDataURL(blob);
  });
}

function supportedMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return undefined;
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return candidates.find(type => MediaRecorder.isTypeSupported(type));
}

export function VoiceRecorderButton({ onTranscript, onOpenAccount }: VoiceRecorderButtonProps) {
  const { user } = useAuth();
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const stopTimerRef = useRef<number | null>(null);
  const disposedRef = useRef(false);
  const transcribe = trpc.assistant.transcribeAudio.useMutation();

  const releaseStream = () => {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (stopTimerRef.current !== null) window.clearTimeout(stopTimerRef.current);
    stopTimerRef.current = null;
  };

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      recognitionRef.current?.abort();
      recognitionRef.current = null;
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      releaseStream();
    };
  }, []);

  const beginBrowserDictation = () => {
    const Recognition = getBrowserSpeechRecognition();
    if (!Recognition) return false;
    try {
      const recognition = new Recognition();
      recognitionRef.current = recognition;
      recognition.lang = "ar-SA";
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onstart = () => { if (!disposedRef.current) setCapturing(true); };
      recognition.onresult = event => {
        if (disposedRef.current) return;
        const transcript = finalTranscript(event);
        if (transcript) onTranscript(transcript);
        else setError("لم ألتقط كلامًا واضحًا. تحدث بوضوح ثم أعد المحاولة.");
      };
      recognition.onerror = event => {
        if (disposedRef.current) return;
        setError(microphoneErrorMessage(event.error));
        setCapturing(false);
      };
      recognition.onend = () => {
        if (recognitionRef.current === recognition) recognitionRef.current = null;
        if (!disposedRef.current) setCapturing(false);
      };
      recognition.start();
      return true;
    } catch {
      recognitionRef.current = null;
      setCapturing(false);
      setError("تعذر بدء التعرف الصوتي في المتصفح. تحقق من إذن الميكروفون.");
      return true;
    }
  };

  const beginServerFallback = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("التعرف الصوتي غير متاح هنا. جرّب متصفحًا يدعم الإملاء الصوتي أو اكتب سؤالك.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (disposedRef.current) { stream.getTracks().forEach(track => track.stop()); return; }
      streamRef.current = stream;
      const mimeType = supportedMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = event => { if (event.data.size > 0) chunksRef.current.push(event.data); };
      recorder.onerror = () => {
        if (!disposedRef.current) {
          setError("تعذر تسجيل الصوت. تحقق من إذن الميكروفون ثم أعد المحاولة.");
          setCapturing(false);
        }
        releaseStream();
      };
      recorder.onstop = async () => {
        if (disposedRef.current) { releaseStream(); chunksRef.current = []; return; }
        setCapturing(false);
        releaseStream();
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType.split(";")[0] || "audio/webm" });
        chunksRef.current = [];
        if (!user) { setError("سجّل الدخول لاستخدام خدمة تحويل التسجيل إلى نص."); onOpenAccount(); return; }
        if (!blob.size) { setError("لم يلتقط التسجيل صوتًا واضحًا. حاول مرة أخرى."); return; }
        if (blob.size > 8 * 1024 * 1024) { setError("التسجيل طويل جدًا؛ اجعله أقصر من دقيقة ثم أعد المحاولة."); return; }
        const safeTypes = ["audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg", "audio/wav"] as const;
        const normalizedType = safeTypes.find(type => type === blob.type) ?? "audio/webm";
        try {
          const audioBase64 = await blobToBase64(blob);
          const result = await transcribe.mutateAsync({ audioBase64, mimeType: normalizedType });
          if (!disposedRef.current) onTranscript(result.text);
        } catch (cause) {
          if (disposedRef.current) return;
          const message = friendlyRequestError(cause, "تعذر تحويل التسجيل إلى نص.");
          setError(/نفاد الاستخدام|quota|usage limit/i.test(message)
            ? "نفدت حصة خدمة النسخ الصوتي. اكتب سؤالك أو استخدم متصفحًا يدعم الإملاء الصوتي مباشرة."
            : message);
        }
      };
      recorder.start();
      setCapturing(true);
      stopTimerRef.current = window.setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 60_000);
    } catch (cause) {
      releaseStream();
      const denied = cause instanceof DOMException && cause.name === "NotAllowedError";
      setError(denied ? "لم يُسمح باستخدام الميكروفون. فعّل إذنه لهذا الموقع." : "تعذر تشغيل الميكروفون. تحقق من الإذن واتصال الصوت.");
    }
  };

  const toggleCapture = async () => {
    setError("");
    if (recognitionRef.current) { recognitionRef.current.stop(); return; }
    if (recorderRef.current?.state === "recording") { recorderRef.current.stop(); return; }
    if (transcribe.isPending) return;
    const usedBrowserRecognition = beginBrowserDictation();
    if (!usedBrowserRecognition) { if (!user) { onOpenAccount(); setError("يلزم تسجيل الدخول لاستخدام تحويل التسجيل إلى نص."); return; } await beginServerFallback(); }
  };

  const pending = transcribe.isPending;
  return <div className="voice-recorder-control">
    <button type="button" className={`voice-recorder-button${capturing ? " recording" : ""}`} onClick={toggleCapture} disabled={pending} aria-label={capturing ? "إيقاف الإملاء الصوتي" : pending ? "يجري تحويل الصوت إلى نص" : "إملاء صوتي إلى حقل الكتابة"} title={capturing ? "إيقاف الإملاء الصوتي" : "تحدث ليُكتب كلامك في خانة السؤال"}>
      {pending ? <MiniNxLoader size={18} /> : capturing ? <Square size={15}/> : <Mic size={17}/>}
    </button>
    {(capturing || pending) && <small className="voice-status" aria-live="polite">{capturing ? "تحدث الآن · سيظهر النص في خانة السؤال" : "جارٍ تحويل التسجيل إلى نص…"}</small>}
    {error && <small className="voice-error" role="alert">{error}</small>}
  </div>;
}
