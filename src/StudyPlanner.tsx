import { FormEvent, useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, ClipboardList, Send } from "lucide-react";
import { supabase } from "./lib/supabase";

type Plan = { id:string; title:string; subjects:string[]; exam_date:string|null; study_days:string[]; minutes_per_day:number; daily_tasks:any[]; created_at:string };
type PlanRequest = { id:string; subjects:string[]; status:string; admin_response:string|null; created_at:string; goal:string };
const days=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
export default function StudyPlanner({ profile }: { profile:{full_name:string;role:string}|null }) {
 const [mode,setMode]=useState<"create"|"request"|"saved">("create");
 const [subjects,setSubjects]=useState<string[]>([]);
 const [subjectInput,setSubjectInput]=useState("");
 const [studyDays,setStudyDays]=useState<string[]>(["Monday","Wednesday","Friday","Saturday"]);
 const [minutes,setMinutes]=useState(45);
 const [examDate,setExamDate]=useState("");
 const [difficulty,setDifficulty]=useState("");
 const [goal,setGoal]=useState("Prepare for my exams");
 const [plan,setPlan]=useState<Plan|null>(null);
 const [saved,setSaved]=useState<Plan[]>([]);
 const [requests,setRequests]=useState<PlanRequest[]>([]);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 const toggle=(value:string)=>setStudyDays(old=>old.includes(value)?old.filter(x=>x!==value):[...old,value]);
 const addSubject=()=>{const v=subjectInput.trim();if(v&&!subjects.some(x=>x.toLowerCase()===v.toLowerCase()))setSubjects(old=>[...old,v]);setSubjectInput("");};
 async function load(){if(!supabase)return;const {data:userData}=await supabase.auth.getUser();if(!userData.user)return;const {data}=await supabase.from("study_plans").select("*").eq("student_id",userData.user.id).order("created_at",{ascending:false});setSaved((data||[]) as Plan[]);const {data:requestData}=await supabase.from("study_plan_requests").select("id,subjects,status,admin_response,created_at,goal").eq("student_id",userData.user.id).order("created_at",{ascending:false});setRequests((requestData||[]) as PlanRequest[]);}
 useEffect(()=>{void load()},[]);
 function makeTasks(){const slots=studyDays.length?studyDays:["Saturday"];const focus=subjects.length?subjects:["Choose a subject"];return slots.map((day,i)=>({day,subject:focus[i%focus.length],task:"Study one topic, then answer practice questions",minutes}));}
 async function createPlan(e:FormEvent){e.preventDefault();setError("");setMessage("");if(!subjects.length){setError("Add at least one subject.");return;}if(!studyDays.length){setError("Choose at least one study day.");return;}setBusy(true);const tasks=makeTasks();const draft={title:goal,subjects,exam_date:examDate||null,study_days:studyDays,minutes_per_day:minutes,daily_tasks:tasks};const {data:userData}=supabase?await supabase.auth.getUser():{data:{user:null}};if(!supabase||!userData.user){setError("Please sign in and connect to the internet to save your plan.");setBusy(false);return;}const {data,error:saveError}=await supabase.from("study_plans").insert({...draft,student_id:userData.user.id}).select("*").single();if(saveError){setError("Could not save your plan. Please try again.");}else{setPlan(data as Plan);setMessage("Your study plan has been created and saved.");await load();}setBusy(false);}
 async function requestPlan(e:FormEvent){e.preventDefault();setError("");setMessage("");if(!subjects.length||!difficulty.trim()){setError("Add your subjects and explain what you find difficult.");return;}setBusy(true);const {data:userData}=supabase?await supabase.auth.getUser():{data:{user:null}};if(!supabase||!userData.user){setError("Please sign in and connect to the internet to send a request.");setBusy(false);return;}const {error:requestError}=await supabase.from("study_plan_requests").insert({student_id:userData.user.id,student_name:profile?.full_name||"Student",subjects,exam_date:examDate||null,study_days:studyDays,minutes_per_day:minutes,goal,difficulty, status:"pending"});setError(requestError?"Your request could not be sent. Please try again.":"");if(!requestError){setMessage("Your request has been sent. It is awaiting review.");await load();}setBusy(false);}
 return <section className="fp-page"><small>PERSONAL STUDY SUPPORT</small><h1>Study Plan</h1><p>Create a timetable that fits your school week, or request help preparing one.</p>
 <div className="fp-studyplan-tabs"><button className={mode==="create"?"active":""} onClick={()=>setMode("create")}>Create my plan</button><button className={mode==="request"?"active":""} onClick={()=>setMode("request")}>Request a plan</button><button className={mode==="saved"?"active":""} onClick={()=>{setMode("saved");void load()}}>My plans</button></div>
 {message&&<div className="fp-alert success"><CheckCircle2 size={16}/> {message}</div>}{error&&<div className="fp-alert error">{error}</div>}
 {mode!=="saved"&&<form className="fp-studyplan-card" onSubmit={mode==="create"?createPlan:requestPlan}>
 <label>Subjects</label><div className="fp-studyplan-add"><input value={subjectInput} onChange={e=>setSubjectInput(e.target.value)} placeholder="e.g. Mathematics"/><button type="button" onClick={addSubject}>Add</button></div><div className="fp-studyplan-chips">{subjects.map(s=><button type="button" key={s} onClick={()=>setSubjects(old=>old.filter(x=>x!==s))}>{s} ×</button>)}</div>
 <label>Study goal</label><input value={goal} onChange={e=>setGoal(e.target.value)} placeholder="e.g. Prepare for UTME"/>
 <label>Exam date (optional)</label><input type="date" value={examDate} onChange={e=>setExamDate(e.target.value)}/>
 <label>Days available</label><div className="fp-studyplan-days">{days.map(d=><button type="button" key={d} className={studyDays.includes(d)?"active":""} onClick={()=>toggle(d)}>{d.slice(0,3)}</button>)}</div>
 <label>Study time per day: {minutes} minutes</label><input type="range" min="20" max="120" step="5" value={minutes} onChange={e=>setMinutes(Number(e.target.value))}/>
 {mode==="request"&&<><label>What topics or subjects do you find difficult?</label><textarea value={difficulty} onChange={e=>setDifficulty(e.target.value)} rows={4} placeholder="Tell us what you need help planning."/></>}
 <button className="fp-primary" type="submit" disabled={busy}>{busy?"Please wait…":mode==="create"?"Create and save plan":"Send study-plan request"} <Send size={16}/></button></form>}
 {mode==="create"&&plan&&<div className="fp-studyplan-card"><h2>{plan.title}</h2><p>{plan.subjects.join(" · ")}</p>{plan.daily_tasks.map((t:any)=><article className="fp-studyplan-task" key={t.day}><b>{t.day}</b><span>{t.subject} — {t.task}</span><small>{t.minutes} min</small></article>)}</div>}
 {mode==="saved"&&<><div className="fp-studyplan-card"><h2>My saved plans</h2>{saved.length?saved.map(item=><article className="fp-studyplan-task" key={item.id}><b>{item.title}</b><span>{item.subjects.join(" · ")}</span><small>{item.study_days.length} days/week</small></article>):<p>No saved plans yet. Create your first plan to see it here.</p>}</div><div className="fp-studyplan-card"><h2>My plan requests</h2>{requests.length?requests.map(item=><article className="fp-studyplan-task" key={item.id}><b>{item.goal}</b><span>{item.subjects.join(" · ")}</span><small>Status: {item.status.replace("_"," ")}</small>{item.admin_response&&<p><b>ScholarStep response</b><br/>{item.admin_response}</p>}</article>):<p>You have not requested a prepared plan yet.</p>}</div></>}
 </section>;
}
