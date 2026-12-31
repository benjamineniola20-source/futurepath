import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpenCheck, CalendarClock, CheckCircle2, ClipboardList, Clock3, Plus, RefreshCw, Trophy } from "lucide-react";
import { supabase } from "./lib/supabase";

// Classroom assessments are intentionally separate from weekly and Grand Final competition points.
type Assessment = {
  id: string; teacher_id: string; title: string; subject: string; class_group: string;
  instructions: string; opens_at: string; due_at: string; results_at: string;
  duration_minutes: number; status: "draft" | "published" | "archived";
  created_at: string; archived_at: string | null;
};
type QuestionDraft = { prompt: string; options: string[]; correct_option: number; explanation: string; points: number };
type SafeQuestion = { question_id: string; prompt: string; options: string[]; points: number; sort_order: number };
type Submission = { id: string; assessment_id: string; student_id: string; score: number | null; max_score: number | null; submitted_at: string };
const blankQuestion = (): QuestionDraft => ({ prompt: "", options: ["", "", "", ""], correct_option: 0, explanation: "", points: 1 });
const localDateTime = (value: Date) => { const d = new Date(value.getTime() - value.getTimezoneOffset() * 60000); return d.toISOString().slice(0,16); };

export default function ClassroomAssessments({ role, userId, isOnline }: { role: "student" | "teacher"; userId: string; isOnline: boolean }) {
  const [items, setItems] = useState<Assessment[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Assessment | null>(null);
  const [form, setForm] = useState({ title: "", subject: "", class_group: "", instructions: "", opens_at: localDateTime(new Date(Date.now()+3600000)), due_at: localDateTime(new Date(Date.now()+86400000)), results_at: localDateTime(new Date(Date.now()+86400000+3600000)), duration_minutes: "30" });
  const [questions, setQuestions] = useState<QuestionDraft[]>([blankQuestion()]);
  const [active, setActive] = useState<Assessment | null>(null);
  const [activeQuestions, setActiveQuestions] = useState<SafeQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string,number>>({});
  const [result, setResult] = useState<{score:number;max_score:number;submitted_at:string}|null>(null);
  const [myResults, setMyResults] = useState<Record<string,Submission>>({});
  const [teacherResults, setTeacherResults] = useState<Record<string,Submission[]>>({});
  const [resultView, setResultView] = useState<Assessment | null>(null);
  const [activeExpiresAt,setActiveExpiresAt]=useState<string|null>(null);
  const [secondsLeft,setSecondsLeft]=useState(0);
  const autoSubmitRef=useRef(false);
  const [reviewQuestions,setReviewQuestions]=useState<any[]>([]);
  const [reviewOpen,setReviewOpen]=useState(false);

  const load = useCallback(async () => {
    if (!supabase || !userId) return;
    setError("");
    const query = supabase.from("classroom_assessments").select("*").order("created_at", { ascending: false });
    const { data, error: loadError } = role === "teacher" ? await query.eq("teacher_id", userId) : await query.eq("status", "published");
    if (loadError) { setError(loadError.message); return; }
    const rows = (data || []) as Assessment[];
    setItems(rows);
    if (role === "student") {
      const { data: submitted, error: submissionError } = await supabase.rpc("get_my_classroom_assessment_status");
      if (submissionError) setError(submissionError.message);
      else setMyResults(Object.fromEntries((submitted || []).map((s:any) => [s.assessment_id, {
        id: s.assessment_id, assessment_id: s.assessment_id, student_id: userId,
        score: s.results_released ? s.score : null, max_score: s.results_released ? s.max_score : null,
        submitted_at: s.submitted_at
      }])));
    } else {
      const ids = rows.map(x => x.id);
      if (ids.length) {
        const { data: submitted, error: submissionError } = await supabase.from("classroom_assessment_submissions").select("id,assessment_id,student_id,score,max_score,submitted_at").in("assessment_id", ids);
        if (submissionError) setError(submissionError.message);
        else {
          const grouped: Record<string,Submission[]> = {};
          for (const s of (submitted || []) as Submission[]) (grouped[s.assessment_id] ||= []).push(s);
          setTeacherResults(grouped);
        }
      } else setTeacherResults({});
    }
  }, [role, userId]);

  useEffect(() => { void load(); }, [load]);

  const openEditor = async (item?: Assessment) => {
    setEditing(item || null);
    setForm(item ? {
      title: item.title, subject: item.subject, class_group: item.class_group || "", instructions: item.instructions || "",
      opens_at: localDateTime(new Date(item.opens_at)), due_at: localDateTime(new Date(item.due_at)),
      results_at: localDateTime(new Date(item.results_at)), duration_minutes: String(item.duration_minutes || 30)
    } : {
      title: "", subject: "", class_group: "", instructions: "",
      opens_at: localDateTime(new Date(Date.now()+3600000)), due_at: localDateTime(new Date(Date.now()+86400000)),
      results_at: localDateTime(new Date(Date.now()+86400000+3600000)), duration_minutes: "30"
    });
    setQuestions([blankQuestion()]);
    setError(""); setNotice("");
    if (item && supabase) {
      const { data, error: questionError } = await supabase.from("classroom_assessment_questions").select("prompt,options,correct_option,explanation,points,sort_order").eq("assessment_id",item.id).order("sort_order");
      if (questionError) setError(questionError.message);
      else if (data?.length) setQuestions(data.map((q:any)=>({
        prompt:q.prompt, options:[...(q.options||[]),...Array(Math.max(0,4-(q.options||[]).length)).fill("")].slice(0,4),
        correct_option:q.correct_option, explanation:q.explanation||"", points:q.points||1
      })));
    }
    setShowForm(true);
  };

  async function saveAssessment(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    const opens = new Date(form.opens_at), due = new Date(form.due_at), resultsAt = new Date(form.results_at);
    if (!(opens < due && due <= resultsAt)) { setError("Set the opening time before the deadline, and the result-release time at or after the deadline."); return; }
    if (!questions.length || questions.some(q => !q.prompt.trim() || q.options.filter(x=>x.trim()).length < 2 || !q.options[q.correct_option]?.trim())) { setError("Every question needs a prompt, at least two options and a selected correct answer."); return; }
    setBusy(true); setError("");
    const payload = { title: form.title.trim(), subject: form.subject.trim(), class_group: form.class_group.trim(), instructions: form.instructions.trim(), opens_at: opens.toISOString(), due_at: due.toISOString(), results_at: resultsAt.toISOString(), duration_minutes: Math.max(1, Number(form.duration_minutes)||30) };
    let assessmentId = editing?.id;
    if (editing) {
      const { error: updateError } = await supabase.from("classroom_assessments").update(payload).eq("id", editing.id).eq("teacher_id", userId);
      if (updateError) { setError(updateError.message); setBusy(false); return; }
      const { error: deleteError } = await supabase.from("classroom_assessment_questions").delete().eq("assessment_id", editing.id);
      if (deleteError) { setError(deleteError.message); setBusy(false); return; }
    } else {
      const { data, error: insertError } = await supabase.from("classroom_assessments").insert({ ...payload, teacher_id: userId, status: "draft" }).select("id").single();
      if (insertError || !data) { setError(insertError?.message || "Could not create assessment."); setBusy(false); return; }
      assessmentId = data.id;
    }
    const questionRows = questions.map((q, index) => ({ assessment_id: assessmentId, prompt: q.prompt.trim(), options: q.options.map(x=>x.trim()).filter(Boolean), correct_option: q.options.slice(0,q.correct_option+1).filter(x=>x.trim()).length-1, explanation: q.explanation.trim(), points: Math.max(1, Number(q.points)||1), sort_order: index }));
    const { error: questionError } = await supabase.from("classroom_assessment_questions").insert(questionRows);
    if (questionError) { setError(questionError.message); setBusy(false); return; }
    setNotice("Assessment saved as a draft. Review it, then publish when ready.");
    setShowForm(false); await load(); setBusy(false);
  }

  async function publish(item: Assessment) {
    if (!supabase) return;
    const {count,error:countError}=await supabase.from("classroom_assessment_questions").select("id",{count:"exact",head:true}).eq("assessment_id",item.id);
    if(countError){setError(countError.message);return;}
    if(!count){setError("Add at least one question before publishing.");return;}
    if (!confirm("Publish this assessment? Students will be able to see it when it opens.")) return;
    setBusy(true);
    const { error: e } = await supabase.from("classroom_assessments").update({ status: "published" }).eq("id", item.id).eq("teacher_id", userId).eq("status", "draft");
    if (e) setError(e.message); else setNotice("Assessment published.");
    await load(); setBusy(false);
  }
  async function deleteDraft(item: Assessment) {
    if(!supabase||!confirm("Delete this unpublished assessment and its questions?"))return;
    setBusy(true);setError("");
    const {error:e}=await supabase.from("classroom_assessments").delete().eq("id",item.id).eq("teacher_id",userId).eq("status","draft");
    if(e)setError(e.message);else setNotice("Draft assessment deleted.");
    await load();setBusy(false);
  }

  async function start(item: Assessment) {
    if (!supabase) return;
    setBusy(true); setError(""); setResult(null); setAnswers({}); autoSubmitRef.current=false;
    const { data: session, error: sessionError } = await supabase.rpc("start_classroom_assessment", { p_assessment_id: item.id });
    if (sessionError) { setError(sessionError.message); setBusy(false); return; }
    const sessionRow=Array.isArray(session)?session[0]:session;
    setActiveExpiresAt(sessionRow?.expires_at||null);
    const { data, error: e } = await supabase.rpc("get_classroom_assessment_questions", { p_assessment_id: item.id });
    if (e) { setError(e.message); setBusy(false); return; }
    if (!data?.length) { setError("This assessment has no available questions, or it is not currently open."); setBusy(false); return; }
    setActive(item); setActiveQuestions(data as SafeQuestion[]); setBusy(false);
  }

  async function submitNow() {
    if (!supabase || !active || busy) return;
    setBusy(true); setError("");
    const { data, error: e } = await supabase.rpc("submit_classroom_assessment", { p_assessment_id: active.id, p_answers: answers });
    if (e) setError(e.message);
    else { const r = Array.isArray(data) ? data[0] : data; setResult(r); setActiveQuestions([]); setActiveExpiresAt(null); await load(); }
    setBusy(false);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!confirm("Submit this assessment now? You can only submit once.")) return;
    await submitNow();
  }
  useEffect(() => {
    if (!activeExpiresAt || !activeQuestions.length) return;
    const tick = () => {
      const remaining = Math.max(0,Math.ceil((new Date(activeExpiresAt).getTime()-Date.now())/1000));
      setSecondsLeft(remaining);
      if (remaining===0 && !autoSubmitRef.current) { autoSubmitRef.current=true; void submitNow(); }
    };
    tick();
    const timer=window.setInterval(tick,1000);
    return ()=>window.clearInterval(timer);
  },[activeExpiresAt,activeQuestions.length]);

  const now = Date.now();
  const visible = useMemo(() => items, [items]);

  if (active && activeQuestions.length) return <section className="sc-classroom-assessments"><button className="sc-secondary" type="button" onClick={()=>{setActive(null);setActiveQuestions([])}}>← Back to assessments</button><header><small>CLASSROOM ASSESSMENT</small><h2>{active.title}</h2><p>{active.subject} · {active.class_group || "All students"}</p><p>{active.instructions}</p><span><Clock3 size={15}/> {Math.floor(secondsLeft/60)}:{String(secondsLeft%60).padStart(2,"0")} remaining</span></header><form onSubmit={submit}><div className="sc-classroom-question-list">{activeQuestions.map((q,index)=><article className="sc-classroom-question" key={q.question_id}><h3>{index+1}. {q.prompt}</h3><small>{q.points} point(s)</small>{q.options.map((option,optionIndex)=><label key={optionIndex} className={answers[q.question_id]===optionIndex?"selected":""}><input type="radio" name={q.question_id} checked={answers[q.question_id]===optionIndex} onChange={()=>setAnswers(v=>({...v,[q.question_id]:optionIndex}))}/><span>{String.fromCharCode(65+optionIndex)}. {option}</span></label>)}</article>)}</div><button className="sc-primary" disabled={busy||!isOnline}>{busy?"Submitting…":"Submit assessment"}</button></form></section>;

  if (result) return <section className="sc-classroom-assessments"><article className="sc-classroom-result"><CheckCircle2 size={30}/><small>SUBMISSION RECEIVED</small><h2>{result.score} / {result.max_score}</h2><p>Your assessment has been submitted successfully. Your score and answer review will become available at the teacher's scheduled result-release time.</p><button className="sc-primary" type="button" onClick={()=>{setResult(null);setActive(null);void load()}}>Back to assessments</button></article></section>;

  if (resultView) {
    const own = myResults[resultView.id];
    async function openReview() {
      if (!supabase) return;
      const {data,error:e}=await supabase.rpc("get_classroom_assessment_review",{p_assessment_id:resultView!.id});
      if(e){setError(e.message);return;}
      setReviewQuestions(data||[]);setReviewOpen(true);
    }
    return <section className="sc-classroom-assessments"><button className="sc-secondary" type="button" onClick={()=>{setResultView(null);setReviewOpen(false)}}>← Back to history</button><article className="sc-classroom-result"><Trophy size={28}/><small>RELEASED ASSESSMENT RESULT</small><h2>{own?.score ?? 0} / {own?.max_score ?? 0}</h2><p>{resultView.title} · {resultView.subject}</p><strong>{own?.max_score ? Math.round((own.score||0)/own.max_score*100) : 0}%</strong><p>Submitted {own ? new Date(own.submitted_at).toLocaleString() : ""}</p><p>You can review questions and explanations for seven days after results are released. Your score remains in your history afterwards.</p><button className="sc-primary" type="button" onClick={()=>void openReview()}>Review answers</button></article>{reviewOpen&&<div className="sc-classroom-question-list"><h3>Answer review</h3>{reviewQuestions.length?reviewQuestions.map((q:any,index:number)=><article className="sc-classroom-question" key={q.question_id}><h3>{index+1}. {q.prompt}</h3>{(q.options||[]).map((option:string,i:number)=><p key={i} className={i===q.correct_option?"sc-review-correct":i===q.student_option?"sc-review-wrong":""}>{String.fromCharCode(65+i)}. {option}{i===q.correct_option?" · Correct answer":i===q.student_option?" · Your answer":""}</p>)}<small>{q.explanation||"No explanation has been added yet."}</small></article>):<p>Question review is no longer available. Your result is still saved.</p>}</div>}</section>;
  }

  if (showForm && role === "teacher") return <section className="sc-classroom-assessments"><button className="sc-secondary" type="button" onClick={()=>setShowForm(false)}>← Back to assessments</button><form className="sc-form sc-assessment-builder" onSubmit={saveAssessment}><header><small>CLASSROOM ASSESSMENT</small><h2>{editing ? "Edit assessment draft" : "Create classroom assessment"}</h2><p>These assessments are separate from ScholarStep's UTME CBT and weekly competitions.</p></header><label>Assessment title<input required maxLength={140} value={form.title} onChange={e=>setForm(v=>({...v,title:e.target.value}))} placeholder="e.g. SS2 Biology Test 1"/></label><label>Subject<input required maxLength={100} value={form.subject} onChange={e=>setForm(v=>({...v,subject:e.target.value}))} placeholder="e.g. Biology"/></label><label>Class / group<input maxLength={100} value={form.class_group} onChange={e=>setForm(v=>({...v,class_group:e.target.value}))} placeholder="e.g. SS2 or Science; blank means all students"/></label><label>Instructions<textarea rows={3} value={form.instructions} onChange={e=>setForm(v=>({...v,instructions:e.target.value}))}/></label><div className="sc-form-row"><label>Opens at<input required type="datetime-local" value={form.opens_at} onChange={e=>setForm(v=>({...v,opens_at:e.target.value}))}/></label><label>Deadline<input required type="datetime-local" value={form.due_at} onChange={e=>setForm(v=>({...v,due_at:e.target.value}))}/></label></div><label>Release results at<input required type="datetime-local" value={form.results_at} onChange={e=>setForm(v=>({...v,results_at:e.target.value}))}/></label><label>Duration (minutes)<input type="number" min="1" max="240" value={form.duration_minutes} onChange={e=>setForm(v=>({...v,duration_minutes:e.target.value}))}/></label><div className="sc-assessment-questions-head"><h3>Questions</h3><button type="button" className="sc-secondary" onClick={()=>setQuestions(v=>[...v,blankQuestion()])}><Plus size={15}/> Add question</button></div>{questions.map((q,index)=><article className="sc-assessment-editor-question" key={index}><div className="sc-assessment-question-title"><b>Question {index+1}</b>{questions.length>1&&<button type="button" className="sc-secondary" onClick={()=>setQuestions(v=>v.filter((_,i)=>i!==index))}>Remove</button>}</div><label>Question prompt<textarea required rows={3} value={q.prompt} onChange={e=>setQuestions(v=>v.map((x,i)=>i===index?{...x,prompt:e.target.value}:x))}/></label>{q.options.map((option,optionIndex)=><label key={optionIndex}>Option {String.fromCharCode(65+optionIndex)}<input value={option} onChange={e=>setQuestions(v=>v.map((x,i)=>i===index?{...x,options:x.options.map((o,j)=>j===optionIndex?e.target.value:o)}:x))}/></label>)}<label>Correct answer<select value={q.correct_option} onChange={e=>setQuestions(v=>v.map((x,i)=>i===index?{...x,correct_option:Number(e.target.value)}:x))}>{q.options.map((option,i)=><option key={i} value={i}>{String.fromCharCode(65+i)}{option.trim()?": "+option:""}</option>)}</select></label><label>Explanation (optional)<textarea rows={2} value={q.explanation} onChange={e=>setQuestions(v=>v.map((x,i)=>i===index?{...x,explanation:e.target.value}:x))}/></label><label>Points<input type="number" min="1" max="100" value={q.points} onChange={e=>setQuestions(v=>v.map((x,i)=>i===index?{...x,points:Number(e.target.value)}:x))}/></label></article>)}<button className="sc-primary" disabled={busy||!isOnline}>{busy?"Saving…":"Save assessment draft"}</button></form></section>;

  return <section className="sc-classroom-assessments"><div className="sc-classroom-assessments-heading"><div><small>{role === "teacher" ? "TEACHER WORKSPACE" : "YOUR CLASSROOM TESTS"}</small><h2>{role === "teacher" ? "Classroom assessments" : "Class tests & assignments"}</h2><p>{role === "teacher" ? "Create tests for your physical classroom students, schedule deadlines and review their results." : "Take your teacher's classroom assessments and keep track of your results."}</p></div>{role === "teacher"&&<button className="sc-primary" type="button" onClick={()=>openEditor()}><Plus size={16}/> Create assessment</button>}</div>{notice&&<p className="sc-notice">{notice}</p>}{error&&<p className="sc-error">{error}</p>}<div className="sc-classroom-assessment-list">{visible.map(item=>{const submitted=myResults[item.id];const teacherSubmissions=teacherResults[item.id]||[];const open=now>=new Date(item.opens_at).getTime()&&now<=new Date(item.due_at).getTime();const released=now>=new Date(item.results_at).getTime();return <article className="sc-classroom-assessment-card" key={item.id}><div><small>{item.subject} · {item.class_group||"All students"}</small><h3>{item.title}</h3><p>{item.instructions||"Classroom assessment"}</p><div className="sc-assessment-dates"><span><CalendarClock size={14}/> Opens {new Date(item.opens_at).toLocaleString()}</span><span><Clock3 size={14}/> Deadline {new Date(item.due_at).toLocaleString()}</span></div></div>{role==="student"?<div className="sc-assessment-card-actions">{submitted?<><span className="sc-assessment-state"><CheckCircle2 size={15}/> Submitted once</span>{released?<button className="sc-secondary" type="button" onClick={()=>setResultView(item)}>View result</button>:<small>Result release: {new Date(item.results_at).toLocaleString()}</small>}</>:open?<button className="sc-primary" type="button" disabled={busy||!isOnline} onClick={()=>void start(item)}>Start assessment</button>:<span className="sc-assessment-state">{now<new Date(item.opens_at).getTime()?"Not yet open":"Deadline passed"}</span>}</div>:<div className="sc-assessment-card-actions"><span className="sc-assessment-state">{item.archived_at?"Archived":item.status}</span><small>{teacherSubmissions.length} submission(s)</small>{item.status==="draft"&&<><button className="sc-secondary" type="button" onClick={()=>openEditor(item)}>Edit draft</button><button className="sc-primary" type="button" disabled={busy||!isOnline} onClick={()=>void publish(item)}>Publish</button><button className="sc-secondary" type="button" disabled={busy||!isOnline} onClick={()=>void deleteDraft(item)}>Delete draft</button></>}{teacherSubmissions.length>0&&<div className="sc-teacher-assessment-results"><b>Student results</b>{[...teacherSubmissions].sort((a,b)=>(b.score??0)/Math.max(1,b.max_score??1)-(a.score??0)/Math.max(1,a.max_score??1)||new Date(a.submitted_at).getTime()-new Date(b.submitted_at).getTime()).map((s,index)=><p key={s.id}><b>#{index+1}</b> · {s.student_id.slice(0,8)}… · {s.score ?? "—"}/{s.max_score ?? "—"} · {Math.round((s.score ?? 0)/Math.max(1,s.max_score ?? 1)*100)}%</p>)}</div>}</div>}</article>})}{!visible.length&&<div className="sc-empty"><ClipboardList size={28}/><p>{role==="teacher"?"No classroom assessments yet. Create your first assessment.":"No classroom assessments are available right now."}</p></div>}</div><button className="sc-secondary" type="button" onClick={()=>void load()} disabled={busy}><RefreshCw size={15}/> Refresh</button></section>;
}
