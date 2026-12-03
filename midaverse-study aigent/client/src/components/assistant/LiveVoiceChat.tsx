import MiniNxLoader from "@/components/ui/MiniNxLoader";
import { useEffect, useRef, useState } from "react";
import { AudioLines, Mic, Square } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { officialLibraryBooks } from "@shared/library";
import { finalTranscript, getBrowserSpeechRecognition, microphoneErrorMessage, type BrowserSpeechRecognition } from "./browserSpeech";

type VoiceStatus = "idle" | "listening" | "thinking" | "speaking" | "error";
type ChatTurn = { role: "user" | "assistant"; content: string };

function userFacingError(error: unknown): string {
  const raw = error instanceof Error ? error.message : "";
  if (/usage exhausted|usage limit|quota exceeded|insufficient credits|نفاد الاستخدام|الحصة/i.test(raw)) {
    return "حصة الذكاء الاصطناعي غير متاحة الآن، لذلك تعذر على المساعد الرد. يمكنك استخدام الإملاء في خانة الكتابة، وتحتاج إجابات AI إلى تجدد الحصة.";
  }
  if (/unexpected token|<!doctype|returned html|invalid json/i.test(raw)) {
    return "وصل رد غير متوقع من خدمة الذكاء الاصطناعي. جرّب المحادثة النصية لاحقًا.";
  }
  return raw || "تعذر الحصول على إجابة صوتية الآن. يمكنك كتابة سؤالك في المحادثة النصية.";
}

export default function LiveVoiceChat({ grade }: { grade: number }) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [sessionActive, setSessionActive] = useState(false);
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [error, setError] = useState("");
  const [turnsHeard, setTurnsHeard] = useState(0);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const activeRef = useRef(false);
  const sessionTokenRef = useRef(0);
  const handlingTurnRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);
  const gradeRef = useRef(grade);
  const historyRef = useRef<ChatTurn[]>([]);
  const ask = trpc.assistant.ask.useMutation();

  useEffect(() => { gradeRef.current = grade; }, [grade]);

  const clearRestart = () => {
    if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
    restartTimerRef.current = null;
  };

  const playSpeech = (text: string) => new Promise<void>(resolve => {
    if (!("speechSynthesis" in window)) { resolve(); return; }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "ar-SA";
    utterance.rate = 0.95;
    const arabicVoice = window.speechSynthesis.getVoices().find(voice => voice.lang.toLowerCase().startsWith("ar"));
    if (arabicVoice) utterance.voice = arabicVoice;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(fallbackTimer);
      resolve();
    };
    const fallbackTimer = window.setTimeout(finish, 60_000);
    utterance.onend = finish;
    utterance.onerror = finish;
    window.speechSynthesis.speak(utterance);
  });

  const closeSession = () => {
    sessionTokenRef.current += 1;
    activeRef.current = false;
    handlingTurnRef.current = false;
    clearRestart();
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      recognition.onend = null;
      recognition.onerror = null;
      recognition.onresult = null;
      try { recognition.abort(); } catch { /* recognition may already be stopped */ }
    }
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setSessionActive(false);
    setPanelOpen(false);
    setStatus("idle");
    setError("");
  };

  const stopForError = (message: string) => {
    sessionTokenRef.current += 1;
    activeRef.current = false;
    clearRestart();
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      recognition.onend = null;
      recognition.onerror = null;
      try { recognition.abort(); } catch { /* recognition may already be stopped */ }
    }
    setSessionActive(false);
    setStatus("error");
    setError(message);
  };

  const handleTurn = async (text: string) => {
    if (!activeRef.current || handlingTurnRef.current) return;
    const sessionToken = sessionTokenRef.current;
    const spokenText = text.trim().slice(0, 1500);
    if (!spokenText) return;
    handlingTurnRef.current = true;
    setStatus("thinking");
    setError("");
    setTurnsHeard(count => count + 1);
    const prior = historyRef.current.slice(-8);
    try {
      const result = await ask.mutateAsync({
        question: `أجب بإيجاز وبالعربية لتكون الإجابة مناسبة للاستماع. سؤال الطالب: ${spokenText}`,
        grade: gradeRef.current,
        subject: officialLibraryBooks[0]?.subject ?? "عام",
        bookId: officialLibraryBooks[0]?.id ?? "",
        history: prior,
      });
      if (!activeRef.current || sessionToken !== sessionTokenRef.current) return;
      const completedTurns: ChatTurn[] = [...prior, { role: "user", content: spokenText }, { role: "assistant", content: result.text }];
      historyRef.current = completedTurns.slice(-12);
      setStatus("speaking");
      await playSpeech(result.text);
      handlingTurnRef.current = false;
      if (activeRef.current) {
        setStatus("listening");
        restartTimerRef.current = window.setTimeout(beginListening, 350);
      }
    } catch (cause) {
      if (sessionToken !== sessionTokenRef.current) return;
      const message = userFacingError(cause);
      handlingTurnRef.current = false;
      stopForError(message);
      void playSpeech(message);
    }
  };

  function beginListening() {
    if (!activeRef.current || handlingTurnRef.current) return;
    const Recognition = getBrowserSpeechRecognition();
    if (!Recognition) {
      stopForError("التعرف الصوتي غير مدعوم في هذا المتصفح. استخدم الإملاء الصوتي في خانة الكتابة أو اكتب سؤالك.");
      return;
    }
    const sessionToken = sessionTokenRef.current;
    try {
      const recognition = new Recognition();
      recognitionRef.current = recognition;
      recognition.lang = "ar-SA";
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onstart = () => { if (sessionToken === sessionTokenRef.current) setStatus("listening"); };
      recognition.onresult = event => {
        if (sessionToken !== sessionTokenRef.current) return;
        const transcript = finalTranscript(event);
        if (transcript) void handleTurn(transcript);
      };
      recognition.onerror = event => {
        if (sessionToken !== sessionTokenRef.current) return;
        if (event.error === "no-speech" || (event.error === "aborted" && !activeRef.current)) return;
        const message = microphoneErrorMessage(event.error);
        stopForError(message);
      };
      recognition.onend = () => {
        if (sessionToken !== sessionTokenRef.current) return;
        if (recognitionRef.current === recognition) recognitionRef.current = null;
        if (activeRef.current && !handlingTurnRef.current) {
          clearRestart();
          restartTimerRef.current = window.setTimeout(beginListening, 450);
        }
      };
      recognition.start();
    } catch {
      stopForError("تعذر بدء الميكروفون. تحقق من إذنه لهذا الموقع ثم أعد المحاولة.");
    }
  }

  const startSession = () => {
    sessionTokenRef.current += 1;
    setPanelOpen(true);
    setError("");
    setTurnsHeard(0);
    const Recognition = getBrowserSpeechRecognition();
    if (!Recognition) {
      setStatus("error");
      setError("المحادثة الصوتية غير مدعومة في هذا المتصفح. استخدم زر الإملاء المجاور ليظهر كلامك في خانة الكتابة.");
      return;
    }
    if (!("speechSynthesis" in window)) {
      setStatus("error");
      setError("الرد الصوتي غير مدعوم في هذا المتصفح. يمكنك استخدام المحادثة النصية.");
      return;
    }
    activeRef.current = true;
    handlingTurnRef.current = false;
    historyRef.current = [];
    setSessionActive(true);
    setStatus("listening");
    beginListening();
  };

  const toggleSession = () => {
    if (sessionActive) closeSession();
    else startSession();
  };

  const statusText: Record<VoiceStatus, string> = {
    idle: "المحادثة الصوتية متوقفة",
    listening: "أستمع إليك الآن — تحدث بوضوح",
    thinking: "وصل كلامك؛ أجهّز الرد",
    speaking: "المساعد يجيب بصوت عربي",
    error: "توقفت المحادثة الصوتية",
  };

  useEffect(() => () => {
    sessionTokenRef.current += 1;
    activeRef.current = false;
    clearRestart();
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    window.speechSynthesis?.cancel();
  }, []);

  return <div className="live-voice-control">
    <button type="button" className={`live-voice-button${sessionActive ? " active" : ""}`} onClick={toggleSession} aria-label={sessionActive ? "إنهاء المحادثة الصوتية" : "بدء المحادثة الصوتية"} title={sessionActive ? "إنهاء المحادثة الصوتية" : "تحدث مع المساعد بصوتك واستمع إلى رده"}>
      {status === "thinking" ? <MiniNxLoader size={18} /> : sessionActive ? <Square size={13}/> : <AudioLines size={17}/>}
      <span>{sessionActive ? "إنهاء الصوت" : panelOpen && error ? "إعادة المحاولة" : "محادثة صوتية"}</span>
    </button>
    {panelOpen && <div className={`live-voice-popover status-${status}`} role="status" aria-live="polite">
      <strong><i className="live-voice-dot"/> {statusText[status]}</strong>
      <small>تحدث، وانتظر اكتمال الجملة؛ سيقرأ المساعد رده ثم يستمع مجددًا. استخدم الإملاء للكتابة بدل الرد الصوتي.</small>
      {turnsHeard > 0 && <small className="live-voice-turn-count">عدد الأدوار الصوتية: {turnsHeard}</small>}
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={closeSession}>إغلاق <Mic size={13}/></button>
    </div>}
  </div>;
}
