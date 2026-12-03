import MiniNxLoader from "@/components/ui/MiniNxLoader";
import { useMemo, useState, type FormEvent } from "react";
import { CheckCircle2, CircleHelp, ListChecks, Plus, Trophy } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { friendlyRequestError } from "@/lib/friendlyError";

type Question = { question: string; type: "multiple_choice" | "true_false"; options: string[]; correctIndex: number; explanation: string };

export default function TopicQuiz({ grade }: { grade: number }) {
  const [topic, setTopic] = useState("");
  const [questionCount, setQuestionCount] = useState(5);
  const [questionType, setQuestionType] = useState<"mixed" | "multiple_choice" | "true_false">("mixed");
  const [difficulty, setDifficulty] = useState<"سهل" | "متوسط" | "متقدم">("متوسط");
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [index, setIndex] = useState(0);
  const [checked, setChecked] = useState(false);
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState("");
  const mutation = trpc.assistant.generateTopicQuiz.useMutation();
  const score = useMemo(() => questions?.reduce((sum, question, i) => sum + (answers[i] === question.correctIndex ? 1 : 0), 0) ?? 0, [questions, answers]);

  const createQuiz = async (event: FormEvent) => {
    event.preventDefault();
    const cleanTopic = topic.trim();
    if (cleanTopic.length < 3 || mutation.isPending) return;
    setError("");
    setQuestions(null);
    setFinished(false);
    setChecked(false);
    try {
      const result = await mutation.mutateAsync({ topic: cleanTopic, grade, questionCount, questionType, difficulty });
      setQuestions(result.questions);
      setAnswers(Array(result.questions.length).fill(-1));
      setIndex(0);
    } catch (cause) {
      setError(friendlyRequestError(cause, "تعذر إنشاء الاختبار الآن. حاول مرة أخرى."));
    }
  };

  const startOver = () => {
    setQuestions(null);
    setAnswers([]);
    setFinished(false);
    setChecked(false);
    setIndex(0);
    setError("");
  };

  const advance = () => {
    if (!checked) {
      setChecked(true);
      return;
    }
    if (index + 1 === (questions?.length ?? 0)) setFinished(true);
    else {
      setIndex(current => current + 1);
      setChecked(false);
    }
  };

  return <section className="assistant-feature-panel">
    <div className="assistant-feature-heading"><span className="study-form-icon"><ListChecks size={19}/></span><div><strong>اختبار سريع من موضوع</strong><small>اكتب موضوعًا، وسيُنشأ اختبار جديد مناسب للصف {grade}.</small></div></div>
    {!questions && <form className="topic-quiz-form" onSubmit={createQuiz}>
      <label className="topic-quiz-topic"><span>موضوع الاختبار</span><textarea value={topic} onChange={event => setTopic(event.target.value)} maxLength={500} rows={3} placeholder="مثال: حالات المادة، الكسور الاعتيادية، أو المفعول به…" required minLength={3}/></label>
      <div className="study-option-grid">
        <label><span>عدد الأسئلة</span><select value={questionCount} onChange={event => setQuestionCount(Number(event.target.value))}><option value={5}>٥ أسئلة</option><option value={10}>١٠ أسئلة</option></select></label>
        <label><span>النوع</span><select value={questionType} onChange={event => setQuestionType(event.target.value as typeof questionType)}><option value="mixed">متنوع</option><option value="multiple_choice">اختيار من متعدد</option><option value="true_false">صح أو خطأ</option></select></label>
        <label><span>الصعوبة</span><select value={difficulty} onChange={event => setDifficulty(event.target.value as typeof difficulty)}><option>سهل</option><option>متوسط</option><option>متقدم</option></select></label>
      </div>
      {error && <div className="study-error" role="alert"><CircleHelp size={16}/><span>{error}</span></div>}
      <button className="button-gold study-create-button" disabled={mutation.isPending || topic.trim().length < 3}><ListChecks size={16}/>{mutation.isPending ? "يجري إنشاء الأسئلة…" : "إنشاء اختبار"}</button>
      <p className="fine-print">هذا اختبار عام من الموضوع الذي تكتبه، وليس اختبارًا موثقًا من كتاب وزارة. إنشاء المحتوى يستخدم خدمة الذكاء الاصطناعي.</p>
    </form>}
    {mutation.isPending && <div className="panel study-loading"><MiniNxLoader size={32} /><div><strong>نعد اختبارك</strong><small>نكتب أسئلة مناسبة للصف ونتحقق من الإجابات قبل عرضها.</small></div></div>}
    {questions && !finished && questions[index] && <div className="topic-quiz-active">
      <div className="generated-result-head"><div><span className="eyebrow">اختبار عام · {topic}</span><h2>السؤال {index + 1} من {questions.length}</h2></div><span className="generated-page-count">الصف {grade}</span></div>
      <div className="quiz-generated-question"><div className="quiz-generated-progress"><span>التقدم</span><div className="progress-track"><i style={{width:`${((index + 1) / questions.length) * 100}%`}}/></div></div><h3>{questions[index].question}</h3><div className="quiz-generated-options">{questions[index].options.map((option, optionIndex) => {
        const correct = checked && optionIndex === questions[index].correctIndex;
        const incorrect = checked && answers[index] === optionIndex && !correct;
        return <button type="button" key={`${optionIndex}-${option}`} className={`${answers[index] === optionIndex ? "selected" : ""}${correct ? " answer-correct" : ""}${incorrect ? " answer-incorrect" : ""}`} disabled={checked} onClick={() => setAnswers(current => current.map((answer, i) => i === index ? optionIndex : answer))}><span>{questions[index].type === "true_false" ? "" : ["أ", "ب", "ج", "د"][optionIndex]}</span>{option}</button>;
      })}</div>{checked && <div className={`topic-quiz-feedback ${answers[index] === questions[index].correctIndex ? "correct" : "incorrect"}`} role="status"><strong>{answers[index] === questions[index].correctIndex ? "إجابة صحيحة" : "الإجابة غير صحيحة"}</strong><span>{questions[index].explanation}</span></div>}<button type="button" className="button-gold study-create-button" disabled={!checked && answers[index] < 0} onClick={advance}>{checked ? index + 1 === questions.length ? "عرض النتيجة" : "السؤال التالي" : "تحقق من إجابتي"}</button></div>
    </div>}
    {questions && finished && <div className="quiz-generated-results"><div className="quiz-score-banner"><span className="result-medal"><Trophy size={24}/></span><div><span className="eyebrow">نتيجتك في الاختبار</span><h3>{score} من {questions.length}</h3></div><CheckCircle2 size={18} className="topic-quiz-check"/></div>{questions.map((question, i) => <article className={`quiz-review-item ${answers[i] === question.correctIndex ? "correct" : "incorrect"}`} key={`${i}-${question.question}`}><strong>{i + 1}. {question.question}</strong><span>إجابتك: {question.options[answers[i]]}</span><span>الإجابة الصحيحة: {question.options[question.correctIndex]}</span><p>{question.explanation}</p></article>)}<button type="button" className="button-outline" onClick={startOver}>إنشاء اختبار آخر <Plus size={15}/></button></div>}
  </section>;
}
