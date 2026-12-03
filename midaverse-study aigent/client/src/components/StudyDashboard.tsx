import { useEffect, useMemo, useRef, useState } from "react";
import { AlarmClock, BookOpen, Check, CirclePlay, Download, Flame, Heart, Pause, Plus, RotateCcw, Shield, Sparkles, Swords, Target, Trophy, X } from "lucide-react";
import "./study-dashboard.css";

type StudySession = { subject: string; durationMinutes: number; completed: boolean; completedAt: string };
type Task = { id: string; text: string; done: boolean };
type Deadline = { id: string; title: string; date: string };
type Saved = { focusSeconds: number; gold: number; streak: number; lastFocusDay: string; sessions: StudySession[]; tasks: Task[]; deadlines: Deadline[]; notes: string; focusMinutes: number; breakMinutes: number };
const KEY = "midaverse-study-dashboard-v1";
function dateKey(d: Date) { return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
function todayKey() { return dateKey(new Date()); }
function previousDayKey() { const d = new Date(); d.setDate(d.getDate() - 1); return dateKey(d); }
function readSaved(): Saved {
  const defaults: Saved = { focusSeconds: 0, gold: 0, streak: 0, lastFocusDay: "", sessions: [], tasks: [], deadlines: [], notes: "", focusMinutes: 25, breakMinutes: 5 };
  try { const raw = localStorage.getItem(KEY); if (!raw) return defaults; const saved = JSON.parse(raw) as Partial<Saved>; return { ...defaults, ...saved, focusMinutes: Number.isFinite(saved.focusMinutes) ? Math.max(5, Math.min(90, saved.focusMinutes!)) : defaults.focusMinutes, breakMinutes: Number.isFinite(saved.breakMinutes) ? Math.max(1, Math.min(30, saved.breakMinutes!)) : defaults.breakMinutes, sessions: Array.isArray(saved.sessions) ? saved.sessions : [], tasks: Array.isArray(saved.tasks) ? saved.tasks : [], deadlines: Array.isArray(saved.deadlines) ? saved.deadlines : [] }; } catch { return defaults; }
}
function formatTime(seconds: number) { const minutes = Math.floor(seconds / 60); const rest = seconds % 60; return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`; }
function createId() { return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; }

export default function StudyDashboard() {
  const [saved, setSaved] = useState<Saved>(readSaved);
  const [remaining, setRemaining] = useState(saved.focusMinutes * 60);
  const [duration, setDuration] = useState(saved.focusMinutes * 60);
  const [running, setRunning] = useState(false);
  const [mode, setMode] = useState<"focus" | "break" | "sprint">("focus");
  const [message, setMessage] = useState("");
  const [taskText, setTaskText] = useState("");
  const [deadlineTitle, setDeadlineTitle] = useState("");
  const [deadlineDate, setDeadlineDate] = useState("");
  const [bullets, setBullets] = useState<string[]>([]);
  const [cards, setCards] = useState<string[]>([]);
  const [cardIndex, setCardIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [bossHp, setBossHp] = useState(100);
  const [playerHp, setPlayerHp] = useState(100);
  const completionRef = useRef(false);
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(saved)); }, [saved]);
  useEffect(() => {
    const refreshCaughtBotReward = (event: Event) => {
      const detail = (event as CustomEvent<Partial<Saved>>).detail;
      if (!detail) return;
      setSaved((current) => ({ ...current, gold: typeof detail.gold === "number" ? detail.gold : current.gold }));
      setMessage("أمسكت الروبوت! أُضيفت ٥ XP إلى رصيدك.");
    };
    window.addEventListener("midaverse-study-state-update", refreshCaughtBotReward);
    return () => window.removeEventListener("midaverse-study-state-update", refreshCaughtBotReward);
  }, []);
  function completeTimer() {
    if (completionRef.current) return;
    completionRef.current = true;
    setRunning(false);
    if (mode === "break") { setMessage("استراحة جميلة! خذ نفسًا، ثم عد بتركيز جديد."); setDuration(saved.focusMinutes * 60); setRemaining(saved.focusMinutes * 60); setMode("focus"); return; }
    const today = todayKey();
    const minutes = Math.round(duration / 60);
    setSaved((current) => ({ ...current, focusSeconds: current.focusSeconds + duration, gold: current.gold + (mode === "sprint" ? 10 : 25), streak: current.lastFocusDay === today ? current.streak : current.lastFocusDay === previousDayKey() ? current.streak + 1 : Math.max(1, current.streak), lastFocusDay: today, sessions: [...current.sessions, { subject: mode === "sprint" ? "دفعة تركيز" : "جلسة تركيز", durationMinutes: minutes, completed: true, completedAt: new Date().toISOString() }].slice(-200) }));
    setMessage(mode === "sprint" ? "انتهت الدفعة! خمس دقائق بطولها، وأنت أنجزتها." : "أتممت جلسة تركيز كاملة — ذهب ميدا لك!");
    setDuration(saved.breakMinutes * 60); setRemaining(saved.breakMinutes * 60); setMode("break");
  }
  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(() => remaining > 1 ? setRemaining(remaining - 1) : completeTimer(), 1000);
    return () => window.clearTimeout(id);
  }, [running, remaining, mode, duration]);
  const totalMinutes = Math.floor(saved.focusSeconds / 60);
  const deadlineItems = useMemo(() => [...saved.deadlines].sort((a, b) => a.date.localeCompare(b.date)), [saved.deadlines]);
  function startTimer(seconds: number, timerMode: "focus" | "break" | "sprint") { completionRef.current = false; setDuration(seconds); setRemaining(seconds); setMode(timerMode); setMessage(""); setRunning(true); }
  function resetTimer() { completionRef.current = false; setRunning(false); setRemaining(duration); setMessage(""); }
  function updateTimerLength(kind: "focusMinutes" | "breakMinutes", value: number) {
    const minimum = kind === "focusMinutes" ? 5 : 1;
    const maximum = kind === "focusMinutes" ? 90 : 30;
    const minutes = Number.isFinite(value) ? Math.max(minimum, Math.min(maximum, value)) : minimum;
    setSaved((current) => ({ ...current, [kind]: minutes }));
    if (!running && ((kind === "focusMinutes" && mode === "focus") || (kind === "breakMinutes" && mode === "break"))) {
      setDuration(minutes * 60);
      setRemaining(minutes * 60);
    }
  }
  function addTask(event: React.FormEvent) { event.preventDefault(); const text = taskText.trim(); if (!text || saved.tasks.length >= 100) return; setSaved((s) => ({ ...s, tasks: [...s.tasks, { id: createId(), text, done: false }] })); setTaskText(""); }
  function addDeadline(event: React.FormEvent) { event.preventDefault(); const title = deadlineTitle.trim(); if (!title || !deadlineDate || saved.deadlines.length >= 100) return; setSaved((s) => ({ ...s, deadlines: [...s.deadlines, { id: createId(), title, date: deadlineDate }] })); setDeadlineTitle(""); setDeadlineDate(""); }
  function makeStudyDeck() {
    const sentences = saved.notes.split(/\n+|(?<=[.!؟])\s+/).map((line) => line.replace(/^[-•\d.)\s]+/, "").trim()).filter((line) => line.length > 16);
    const units = sentences.slice(0, 20);
    setBullets(units.slice(0, 5)); setCards(units); setCardIndex(0); setRevealed(false); setBossHp(100); setPlayerHp(100); setMessage(units.length ? "استخرجنا أهم الأفكار من ملاحظاتك — حان وقت المواجهة!" : "أضف ملاحظات أكثر (جملًا أو نقاطًا) لنصنع منها بطاقات مفيدة.");
  }
  function answerCard(known: boolean) { if (known) { const next = Math.max(0, bossHp - 25); setBossHp(next); setMessage(next === 0 ? "هزمت الزعيم! المعرفة سلاحك الأقوى." : "ضربة موفقة! أكمل الهجوم."); } else { const next = Math.max(0, playerHp - 20); setPlayerHp(next); setMessage(next === 0 ? "تحتاج جرعة استراحة صغيرة؛ راجع الملخص وحاول مجددًا." : "لا بأس، راجع ظهر البطاقة ثم جرّب التالية."); } setCardIndex((i) => (i + 1) % cards.length); setRevealed(false); }
  function downloadReceipt() {
    const canvas = document.createElement("canvas"); canvas.width = 780; canvas.height = 540; const ctx = canvas.getContext("2d"); if (!ctx) return;
    ctx.fillStyle = "#f7f2e7"; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = "#161719"; ctx.fillRect(20, 20, 740, 500);
    ctx.fillStyle = "#e3bd69"; ctx.font = "bold 34px sans-serif"; ctx.textAlign = "center"; ctx.fillText("MIDAVERSE · STUDY RECEIPT", 390, 93);
    ctx.fillStyle = "#f5f2ea"; ctx.font = "26px sans-serif"; ctx.fillText(new Date().toLocaleDateString(), 390, 143);
    const crushed = saved.tasks.filter((task) => task.done).length; const lines = [["FOCUS TIME", `${totalMinutes} min`], ["TASKS CRUSHED", String(crushed)], ["MIDA GOLD EARNED", String(saved.gold)], ["FOCUS STREAK", `${saved.streak} day${saved.streak === 1 ? "" : "s"}`]];
    lines.forEach(([label, value], index) => { const y = 230 + index * 62; ctx.textAlign = "left"; ctx.fillStyle = "#c9c5ba"; ctx.font = "20px sans-serif"; ctx.fillText(label, 90, y); ctx.textAlign = "right"; ctx.fillStyle = "#f5f2ea"; ctx.font = "bold 25px sans-serif"; ctx.fillText(value, 690, y); ctx.strokeStyle = "#45413a"; ctx.beginPath(); ctx.moveTo(90, y + 20); ctx.lineTo(690, y + 20); ctx.stroke(); });
    ctx.textAlign = "center"; ctx.fillStyle = "#e3bd69"; ctx.font = "italic 20px sans-serif"; ctx.fillText("Small steps. Serious progress.", 390, 492);
    const link = document.createElement("a"); link.download = "midaverse-study-receipt.png"; link.href = canvas.toDataURL("image/png"); link.click();
  }
  const taskCount = saved.tasks.filter((task) => task.done).length;
  return <section className="study-dashboard" aria-labelledby="study-dash-title">
    <div className="study-dash-heading"><div><span className="study-kicker"><Sparkles size={14}/> مساحة دراسة بلا تشتيت</span><h2 id="study-dash-title">كل خطوة صغيرة <em>تُحسب.</em></h2><p>ركّز قليلًا، اجمع ذهب ميدا، واحتفل بما أنجزت — تقدّمك محفوظ على هذا الجهاز.</p></div><div className="study-xp"><span><Trophy size={17}/> ذهب ميدا</span><strong>{saved.gold.toLocaleString("ar")}</strong><small><Flame size={13}/> سلسلة {saved.streak.toLocaleString("ar")} يوم</small></div></div>
    <div className="study-dash-grid">
      <article className="study-panel timer-panel"><header><span className="study-panel-icon"><Target size={18}/></span><div><h3>مؤقّت التركيز</h3><p>{saved.focusMinutes} دقيقة تركيز · {saved.breakMinutes} دقائق راحة</p></div><span className="study-mode-pill">{mode === "focus" ? "تركيز" : mode === "break" ? "استراحة" : "Micro‑Sprint"}</span></header><div className="timer-ring" style={{ "--timer-progress": `${Math.max(0, Math.min(100, (remaining / duration) * 100))}%` } as React.CSSProperties}><div><strong>{formatTime(remaining)}</strong><span>{running ? "أنت في إيقاعك" : "ابدأ بخطوة"}</span></div></div><div className="timer-controls"><button className="study-button study-button-primary" onClick={() => running ? setRunning(false) : setRunning(true)}>{running ? <><Pause size={16}/> إيقاف مؤقت</> : <><CirclePlay size={16}/> {remaining < duration ? "تابع" : "ابدأ التركيز"}</>}</button><button className="study-button study-button-quiet" onClick={resetTimer} aria-label="إعادة ضبط المؤقت"><RotateCcw size={16}/></button></div><div className="timer-duration-controls"><label>التركيز بالدقائق<input type="number" min={5} max={90} step={1} value={saved.focusMinutes} disabled={running} onChange={(event) => updateTimerLength("focusMinutes", Number(event.currentTarget.value))} /></label><label>الاستراحة بالدقائق<input type="number" min={1} max={30} step={1} value={saved.breakMinutes} disabled={running} onChange={(event) => updateTimerLength("breakMinutes", Number(event.currentTarget.value))} /></label></div><button className="micro-sprint" onClick={() => startTimer(5 * 60, "sprint")}><span>⚡</span><span><strong>دفعة 5 دقائق</strong><small>لما تكون البداية أصعب شيء</small></span><span>+10 XP</span></button>{mode !== "break" && <button className="break-link" onClick={() => startTimer(saved.breakMinutes * 60, "break")}>ابدأ استراحة {saved.breakMinutes} دقائق</button>}</article>
      <article className="study-panel panic-panel"><header><span className="study-panel-icon"><Swords size={18}/></span><div><h3>وضع الإنقاذ · معركة البطاقات</h3><p>ألصق ملاحظاتك، وحوّلها إلى مراجعة سريعة</p></div></header><textarea aria-label="ملاحظات الدراسة" maxLength={15000} value={saved.notes} onChange={(e) => setSaved((s) => ({ ...s, notes: e.target.value.slice(0, 15000) }))} placeholder="الصق هنا ملاحظاتك أو نقاط الدرس. تبقى على جهازك فقط…" rows={4}/><button className="study-button study-button-primary generate-deck" onClick={makeStudyDeck} disabled={!saved.notes.trim()}><Sparkles size={16}/> اصنع ورقة غش وبطاقات</button>{bullets.length > 0 && <div className="cheat-sheet"><div><BookOpen size={15}/><strong>ورقة مراجعتك · {bullets.length} نقاط</strong></div><ul>{bullets.map((bullet, i) => <li key={`${i}-${bullet}`}>{bullet}</li>)}</ul></div>}{cards.length > 0 && <div className="boss-arena"><div className="boss-header"><span><Shield size={16}/> الزعيم · {bossHp}%</span><span><Heart size={15}/> أنت · {playerHp}%</span></div><div className="hp-bars"><span style={{ width: `${bossHp}%` }}/><span style={{ width: `${playerHp}%` }}/></div><button className="flashcard" onClick={() => setRevealed((value) => !value)}><small>بطاقة {cardIndex + 1} من {cards.length} · اضغط لإظهار {revealed ? "السؤال" : "الإجابة"}</small><strong>{revealed ? cards[cardIndex] : `ما الفكرة الأساسية في: «${cards[cardIndex].slice(0, 75)}${cards[cardIndex].length > 75 ? "…" : ""}»؟`}</strong></button><div className="boss-actions"><button onClick={() => answerCard(true)}><Check size={15}/> أتقنتها · ضربة</button><button onClick={() => answerCard(false)}><Heart size={15}/> أراجعها · حاولت</button></div></div>}</article>
      <article className="study-panel task-panel"><header><span className="study-panel-icon"><Check size={18}/></span><div><h3>قائمة جلسة اليوم</h3><p>{taskCount} من {saved.tasks.length} مهام أُنجزت</p></div></header><form className="study-inline-form" onSubmit={addTask}><input value={taskText} onChange={(e) => setTaskText(e.target.value)} placeholder="أضف خطوة صغيرة…" aria-label="مهمة جديدة" maxLength={100}/><button aria-label="إضافة المهمة" type="submit"><Plus size={18}/></button></form><ul className="study-task-list">{saved.tasks.map((task) => <li key={task.id} className={task.done ? "task-done" : ""}><button className="task-check" onClick={() => setSaved((s) => ({ ...s, tasks: s.tasks.map((item) => item.id === task.id ? { ...item, done: !item.done } : item) }))} aria-label={task.done ? "إلغاء الإنجاز" : "إنجاز المهمة"}><Check size={14}/></button><span>{task.text}</span><button className="task-remove" onClick={() => setSaved((s) => ({ ...s, tasks: s.tasks.filter((item) => item.id !== task.id) }))} aria-label="حذف المهمة"><X size={14}/></button></li>)}{!saved.tasks.length && <li className="study-empty">ابدأ بمهمة واحدة، وستتبعها البقية.</li>}</ul><div className="deadline-heading"><AlarmClock size={15}/><strong>مواعيد الاختبارات</strong></div><form className="deadline-form" onSubmit={addDeadline}><input value={deadlineTitle} onChange={(e) => setDeadlineTitle(e.target.value)} placeholder="اسم الاختبار" aria-label="اسم الاختبار" maxLength={60}/><input type="date" value={deadlineDate} onChange={(e) => setDeadlineDate(e.target.value)} aria-label="موعد الاختبار"/><button type="submit" aria-label="إضافة موعد"><Plus size={17}/></button></form><div className="deadline-list">{deadlineItems.map((item) => { const days = Math.ceil((new Date(`${item.date}T23:59:59`).getTime() - Date.now()) / 86400000); return <div key={item.id}><span>{item.title}</span><strong>{days < 0 ? "انتهى" : days === 0 ? "اليوم" : `بعد ${days} يوم`}</strong><button onClick={() => setSaved((s) => ({ ...s, deadlines: s.deadlines.filter((d) => d.id !== item.id) }))} aria-label="حذف الموعد"><X size={13}/></button></div>; })}</div></article>
      <article className="study-panel receipt-panel"><div className="receipt-ticket"><span className="receipt-perforation"/><div className="receipt-brand">MIDAVERSE <Sparkles size={15}/></div><h3>إيصال إنجازك</h3><p>ليس وقتًا مضى؛ هذا تقدّم صنعته.</p><div className="receipt-line"><span>وقت التركيز</span><strong>{totalMinutes} د</strong></div><div className="receipt-line"><span>مهام منجزة</span><strong>{taskCount}</strong></div><div className="receipt-line"><span>ذهب ميدا</span><strong>{saved.gold} XP</strong></div><div className="receipt-line"><span>جلسات مكتملة</span><strong>{saved.sessions.length}</strong></div><button onClick={downloadReceipt}><Download size={15}/> نزّل إيصال الدراسة</button></div></article>
    </div>{message && <div className="study-toast" role="status"><Sparkles size={17}/>{message}<button aria-label="إغلاق" onClick={() => setMessage("")}><X size={15}/></button></div>}
    <div className="study-session-foot"><span><Target size={14}/> {saved.sessions.length} جلسة مسجلة محليًا</span><span>{totalMinutes} دقيقة تركيز إجمالية</span></div>
  </section>;
}
