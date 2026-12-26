import { FormEvent, useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock3, FilePlus2, ShieldCheck } from "lucide-react";
import { supabase } from "./lib/supabase";

type Subject = { id: string; name: string };
type Topic = { id: string; subject_id: string; title: string };
type Submission = {
  id: string; teacher_id: string; subject_id: string; topic_id: string | null;
  question_text: string; options: string[]; correct_option: number; explanation: string;
  exam_type: "UTME" | "POST_UTME" | "PRACTICE"; exam_year: number | null;
  source_label: string; status: "pending" | "approved" | "rejected";
  review_feedback: string | null; created_at: string;
};
type Props = { isAdmin?: boolean };

const emptyForm = {
  subject_id: "", topic_id: "", question_text: "", a: "", b: "", c: "", d: "",
  correct_option: "0", explanation: "", exam_type: "UTME" as "UTME" | "POST_UTME" | "PRACTICE",
  exam_year: "", source_label: ""
};

export default function TeacherQuestionPanel({ isAdmin = false }: Props) {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!supabase) return;
    const [subjectResult, topicResult] = await Promise.all([
      supabase.from("subjects").select("id,name").order("name"),
      supabase.from("topics").select("id,subject_id,title").order("title")
    ]);
    if (subjectResult.error) setError(subjectResult.error.message);
    else setSubjects((subjectResult.data || []) as Subject[]);
    if (topicResult.error) setError(topicResult.error.message);
    else setTopics((topicResult.data || []) as Topic[]);
    const query = supabase.from("teacher_question_submissions")
      .select("id,teacher_id,subject_id,topic_id,question_text,options,correct_option,explanation,exam_type,exam_year,source_label,status,review_feedback,created_at")
      .order("created_at", { ascending: false }).limit(200);
    const { data, error: listError } = isAdmin ? await query.eq("status", "pending") : await query;
    if (listError) setError(listError.message);
    else setSubmissions((data || []) as Submission[]);
  }, [isAdmin]);

  useEffect(() => { void load(); }, [load]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true); setError(""); setNotice("");
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { setError("Sign in before submitting a question."); setBusy(false); return; }
    const { error: submitError } = await supabase.from("teacher_question_submissions").insert({
      teacher_id: auth.user.id,
      subject_id: form.subject_id,
      topic_id: form.topic_id || null,
      question_text: form.question_text.trim(),
      options: [form.a.trim(), form.b.trim(), form.c.trim(), form.d.trim()],
      correct_option: Number(form.correct_option),
      explanation: form.explanation.trim(),
      exam_type: form.exam_type,
      exam_year: form.exam_type === "UTME" && form.exam_year ? Number(form.exam_year) : null,
      source_label: form.source_label.trim(),
      status: "pending"
    });
    if (submitError) setError(submitError.message);
    else {
      setForm(emptyForm);
      setNotice("Question submitted. It will enter the published question bank only after admin approval.");
      await load();
    }
    setBusy(false);
  }

  async function review(item: Submission, approve: boolean) {
    if (!supabase || busy) return;
    setBusy(true); setError(""); setNotice("");
    const { error: reviewError } = await supabase.rpc("review_teacher_question_submission", {
      p_submission_id: item.id,
      p_approve: approve,
      p_feedback: feedback[item.id] || null
    });
    if (reviewError) setError(reviewError.message);
    else {
      setNotice(approve ? "Question approved and added to the published bank." : "Question submission rejected.");
      await load();
    }
    setBusy(false);
  }

  const subjectName = (id: string) => subjects.find(s => s.id === id)?.name || "Subject";

  return <section className="sc-question-contributions">
    <div className="sc-section-heading"><div><h3>{isAdmin ? "Teacher question review" : "Contribute questions to the question bank"}</h3><p>{isAdmin ? "Check each submission before it becomes available to students." : "Submit original or properly sourced questions. An administrator checks every question before publication."}</p></div><ShieldCheck size={22}/></div>
    {!isAdmin && <form className="sc-form" onSubmit={submit}>
      <h4><FilePlus2 size={17}/> Submit a question</h4>
      <label>Subject<select required value={form.subject_id} onChange={e=>setForm(v=>({...v,subject_id:e.target.value,topic_id:""}))}><option value="">Choose subject</option>{subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>Topic (optional)<select value={form.topic_id} onChange={e=>setForm(v=>({...v,topic_id:e.target.value}))}><option value="">General topic</option>{topics.filter(t=>!form.subject_id||t.subject_id===form.subject_id).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
      <label>Question<textarea required minLength={8} value={form.question_text} onChange={e=>setForm(v=>({...v,question_text:e.target.value}))}/></label>
      <div className="sc-form-row">{(["a","b","c","d"] as const).map(k=><label key={k}>Option {k.toUpperCase()}<input required value={form[k]} onChange={e=>setForm(v=>({...v,[k]:e.target.value}))}/></label>)}</div>
      <div className="sc-form-row"><label>Correct option<select value={form.correct_option} onChange={e=>setForm(v=>({...v,correct_option:e.target.value}))}><option value="0">A</option><option value="1">B</option><option value="2">C</option><option value="3">D</option></select></label><label>Question type<select value={form.exam_type} onChange={e=>setForm(v=>({...v,exam_type:e.target.value as typeof form.exam_type,exam_year:""}))}><option value="UTME">UTME</option><option value="POST_UTME">Post-UTME</option><option value="PRACTICE">General practice</option></select></label>{form.exam_type==="UTME"&&<label>Year (optional)<input type="number" min="1980" max="2026" value={form.exam_year} onChange={e=>setForm(v=>({...v,exam_year:e.target.value}))}/></label>}</div>
      <label>Explanation (optional)<textarea rows={3} value={form.explanation} onChange={e=>setForm(v=>({...v,explanation:e.target.value}))}/></label>
      <label>Source / attribution (optional)<input value={form.source_label} onChange={e=>setForm(v=>({...v,source_label:e.target.value}))} placeholder="e.g. Teacher-created practice question"/></label>
      <button className="sc-primary" disabled={busy || !form.subject_id}>{busy ? "Submitting…" : "Submit for admin review"}</button>
    </form>}
    <div className="sc-question-submission-list"><h4>{isAdmin ? "Pending submissions" : "Your submissions"}</h4>
      {submissions.map(item=><article className="sc-question-submission" key={item.id}>
        <div className="sc-section-heading"><div><b>{subjectName(item.subject_id)} · {item.exam_type}{item.exam_year ? " · "+item.exam_year : ""}</b><small>{new Date(item.created_at).toLocaleString()}</small></div><span className={"sc-question-status "+item.status}>{item.status==="pending" ? <Clock3 size={14}/> : <CheckCircle2 size={14}/>} {item.status}</span></div>
        <p>{item.question_text}</p><ol type="A">{(item.options || []).map((option,i)=><li key={i}>{option}</li>)}</ol>
        <p><b>Correct answer:</b> {String.fromCharCode(65+item.correct_option)}</p>
        {item.explanation && <p><b>Explanation:</b> {item.explanation}</p>}
        {item.source_label && <small>Source: {item.source_label}</small>}
        {isAdmin && <div className="sc-question-review-actions"><label>Feedback (optional)<textarea rows={2} value={feedback[item.id]||""} onChange={e=>setFeedback(v=>({...v,[item.id]:e.target.value}))}/></label><div><button className="sc-primary" disabled={busy} onClick={()=>void review(item,true)}>Approve & publish</button><button className="sc-secondary" disabled={busy} onClick={()=>void review(item,false)}>Reject</button></div></div>}
        {!isAdmin && item.review_feedback && <p className="sc-info">Admin feedback: {item.review_feedback}</p>}
      </article>)}
      {!submissions.length && <p className="sc-empty">{isAdmin ? "There are no pending teacher question submissions." : "You have not submitted any questions yet."}</p>}
    </div>
    {error && <div className="sc-error">{error}</div>}
    {notice && <div className="sc-notice">{notice}</div>}
    <div className="sc-refresh"><button onClick={()=>void load()}>Refresh questions</button></div>
  </section>;
}
