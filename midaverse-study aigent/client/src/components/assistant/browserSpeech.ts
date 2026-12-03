export type BrowserSpeechResult = ArrayLike<{ transcript: string }> & { isFinal: boolean };
export type BrowserSpeechResultEvent = {
  resultIndex: number;
  results: ArrayLike<BrowserSpeechResult>;
};
export type BrowserSpeechErrorEvent = { error: string };

export interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: BrowserSpeechErrorEvent) => void) | null;
  onresult: ((event: BrowserSpeechResultEvent) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

type SpeechWindow = Window & {
  SpeechRecognition?: BrowserSpeechRecognitionConstructor;
  webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor;
};

export function getBrowserSpeechRecognition(): BrowserSpeechRecognitionConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  const speechWindow = window as SpeechWindow;
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
}

export function finalTranscript(event: BrowserSpeechResultEvent): string {
  const parts: string[] = [];
  for (let index = Math.max(0, event.resultIndex); index < event.results.length; index += 1) {
    const result = event.results[index];
    const transcript = result?.[0]?.transcript?.trim();
    if (result?.isFinal && transcript) parts.push(transcript);
  }
  return parts.join(" ").trim();
}

export function microphoneErrorMessage(error: string): string {
  if (error === "not-allowed" || error === "service-not-allowed") return "لم يُسمح باستخدام الميكروفون. فعّل إذنه لهذا الموقع من إعدادات المتصفح.";
  if (error === "audio-capture") return "لم يُعثر على ميكروفون متاح في هذا الجهاز.";
  if (error === "network") return "تعذر الاتصال بخدمة التعرف الصوتي في المتصفح. اكتب سؤالك أو أعد المحاولة لاحقًا.";
  if (error === "no-speech") return "لم ألتقط كلامًا؛ تحدث بوضوح ثم أعد المحاولة.";
  return "تعذر تشغيل التعرف الصوتي. تحقق من إذن الميكروفون أو اكتب سؤالك.";
}
