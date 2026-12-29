import { FormEvent, useEffect, useMemo, useState } from "react";
import { CheckCircle2, ClipboardList, Send, BookOpen, MessageCircle, Clock3, Brain, Plus, X } from "lucide-react";
import { supabase } from "./lib/supabase";

type Plan = { id:string; title:string; subjects:string[]; exam_date:string|null; study_days:string[]; minutes_per_day:number; daily_tasks:any[]; created_at:string };
type PlanRequest = { id:string; subjects:string[]; status:string; admin_response:string|null; created_at:string; goal:string };
type Level = "needs_work" | "fair" | "confident";
type SubjectAssessment = { level:Level; weakTopics:string[]; strongTopics:string[] };
const days=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const levelLabels:Record<Level,string>={needs_work:"Needs more practice",fair:"Fairly comfortable",confident:"Confident"};
const levelWeights:Record<Level,number>={needs_work:3,fair:2,confident:1};

export default function StudyPlanner({ profile }: { profile:{full_name:string;role:string}|null }) {
 const [mode,setMode]=useState<"create"|"request"|"saved">("create");
 const [subjects,setSubjects]=useState<string[]>([]);
 const [subjectInput,setSubjectInput]=useState("");
 const [studyDays,setStudyDays]=useState<string[]>(["Monday","Wednesday","Friday","Saturday"]);
 const [minutes,setMinutes]=useState(45),[examDate,setExamDate]=useState("");
 const [difficulty,setDifficulty]=useState(""),[goal,setGoal]=useState("Prepare for my exams");
 const [studyStyle,setStudyStyle]=useState<"focused"|"mixed">("focused");
 const [assessments,setAssessments]=useState<Record<string,SubjectAssessment>>({});
 const [topicDrafts,setTopicDrafts]=useState<Record<string,{weak:string;strong:string}>>({});
 const [plan,setPlan]=useState<Plan|null>(null),[saved,setSaved]=useState<Plan[]>([]),[requests,setRequests]=useState<PlanRequest[]>([]);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
 const [loading,setLoading]=useState(true);
 const toggle=(value:string)=>setStudyDays(old=>old.includes(value)?old.filter(x=>x!==value):[...old,value]);
 const assessmentFor=(subject:string):SubjectAssessment=>assessments[subject]||{level:"fair",weakTopics:[],strongTopics:[]};
 const updateAssessment=(subject:string,patch:Partial<SubjectAssessment>)=>setAssessments(old=>({...old,[subject]:{...assessmentFor(subject),...patch}}));
 const addSubject=()=>{const v=subjectInput.trim();if(v&&!subjects.some(x=>x.toLowerCase()===v.toLowerCase())){setSubjects(old=>[...old,v]);setAssessments(old=>({...old,[v]:{level:"fair",weakTopics:[],strongTopics:[]}}));}setSubjectInput("");};
 const removeSubject=(subject:string)=>{setSubjects(old=>old.filter(x=>x!==subject));setAssessments(old=>{const next={...old};delete next[subject];return next;});};
 const addTopic=(subject:string,kind:"weak"|"strong")=>{const value=(topicDrafts[subject]?.[kind]||"").trim();if(!value)return;const current=assessmentFor(subject);const key=kind==="weak"?"weakTopics":"strongTopics";if(!current[key].some(x=>x.toLowerCase()===value.toLowerCase()))updateAssessment(subject,{[key]:[...current[key],value]});setTopicDrafts(old=>({...old,[subject]:{weak:old[subject]?.weak||"",strong:old[subject]?.strong||"",[kind]:""}}));};
 async function load(){if(!supabase){setError("Study plans are temporarily unavailable. Please try again later.");setLoading(false);return;}try{const {data:userData,error:userError}=await supabase.auth.getUser();if(userError)throw userError;if(!userData.user)throw new Error("Please sign in to view your study plans.");const [p,r]=await Promise.all([supabase.from("study_plans").select("*").eq("student_id",userData.user.id).order("created_at",{ascending:false}),supabase.from("study_plan_requests").select("id,subjects,status,admin_response,created_at,goal").eq("student_id",userData.user.id).order("created_at",{ascending:false})]);if(p.error)throw p.error;if(r.error)throw r.error;setSaved((p.data||[]) as Plan[]);setRequests((r.data||[]) as PlanRequest[]);}catch(e){setError(e instanceof Error?e.message:"Could not load your study plans.");}finally{setLoading(false);}}
 useEffect(()=>{void load()},[]);
 const weights=useMemo(()=>subjects.map(s=>levelWeights[assessmentFor(s).level]),[subjects,assessments]);
 function makeTasks(){
  const slots=studyDays.length?studyDays:[ "Saturday" ];
  const focus=subjects.length?subjects:["Choose a subject"];
  const subjectWeight=(s:string)=>levelWeights[assessmentFor(s).level];
  const totalWeight=focus.reduce((sum,s)=>sum+subjectWeight(s),0);
  const used=Object.fromEntries(focus.map(s=>[s,0])) as Record<string,number>;
  return slots.flatMap((day,dayIndex)=>{
   let chosen=focus[0];
   if(studyStyle==="focused"){
    let best=-Infinity;
    for(const subject of focus){const score=(dayIndex+1)*subjectWeight(subject)-used[subject]*totalWeight;if(score>best){best=score;chosen=subject;}}
    used[chosen]+=1;
    const a=assessmentFor(chosen);
    const topic=a.weakTopics.length?a.weakTopics[dayIndex%a.weakTopics.length]:(a.strongTopics.length?a.strongTopics[dayIndex%a.strongTopics.length]:"Choose a topic from your syllabus");
    const learn=Math.round(minutes*.55),practice=Math.round(minutes*.3),review=minutes-learn-practice;
    return [{day,subject:chosen,task:"Learn or revise a topic",topic,priority:levelLabels[a.level],minutes:learn,activity:"learn"},{day,subject:chosen,task:"Answer practice questions",topic,priority:levelLabels[a.level],minutes:practice,activity:"practice"},{day,subject:chosen,task:"Review mistakes and key points",topic,priority:levelLabels[a.level],minutes:review,activity:"review"}].filter(t=>t.minutes>0);
   }
   const base=focus.map(s=>({subject:s,weight:subjectWeight(s)}));
   const raw=base.map(x=>minutes*x.weight/totalWeight);
   const allocated=raw.map(Math.floor);
   let remaining=minutes-allocated.reduce((sum,n)=>sum+n,0);
   const order=raw.map((n,i)=>({i,frac:n-allocated[i]})).sort((a,b)=>b.frac-a.frac);
   for(let i=0;i<remaining;i++)allocated[order[i%order.length].i]++;
   return base.map((item,i)=>{const a=assessmentFor(item.subject);const topic=a.weakTopics.length?a.weakTopics[dayIndex%a.weakTopics.length]:(a.strongTopics.length?a.strongTopics[dayIndex%a.strongTopics.length]:"Choose a topic from your syllabus");return {day,subject:item.subject,task:"Topic review and practice",topic,priority:levelLabels[a.level],minutes:allocated[i],activity:"mixed"};}).filter(t=>t.minutes>0);
  });
 }
 function assessmentSummary(){return subjects.map(s=>{const a=assessmentFor(s);return s+" ("+levelLabels[a.level]+"); topics to improve: "+(a.weakTopics.join(", ")||"not specified")+"; stronger topics: "+(a.strongTopics.join(", ")||"not specified");}).join("\n");}
 async function createPlan(e:FormEvent){e.preventDefault();setError("");setMessage("");if(!subjects.length){setError("Add at least one subject to continue.");return;}if(!studyDays.length){setError("Choose at least one day to study.");return;}setBusy(true);try{const {data:userData}=supabase?await supabase.auth.getUser():{data:{user:null}};if(!supabase||!userData.user)throw new Error("Please sign in and connect to the internet to save your plan.");const tasks=makeTasks();const draft={title:goal.trim()||"My study plan",subjects,exam_date:examDate||null,study_days:studyDays,minutes_per_day:minutes,daily_tasks:tasks,study_style:studyStyle,subject_assessments:assessments};const {data,error:saveError}=await supabase.from("study_plans").insert({...draft,student_id:userData.user.id}).select("*").single();if(saveError)throw saveError;setPlan(data as Plan);setMessage("Your timetable has been created and saved.");await load();}catch(e){setError(e instanceof Error?e.message:"Could not save your plan. Please try again.");}finally{setBusy(false);}}
 async function requestPlan(e:FormEvent){e.preventDefault();setError("");setMessage("");if(!subjects.length||!difficulty.trim()){setError("Add your subjects and tell us what you need help with.");return;}setBusy(true);try{const {data:userData}=supabase?await supabase.auth.getUser():{data:{user:null}};if(!supabase||!userData.user)throw new Error("Please sign in and connect to the internet to send a request.");const detail=assessmentSummary()+"\n\nAdditional request: "+difficulty;const {error:requestError}=await supabase.from("study_plan_requests").insert({student_id:userData.user.id,student_name:profile?.full_name||"Student",subjects,exam_date:examDate||null,study_days:studyDays,minutes_per_day:minutes,goal,difficulty:detail,status:"pending"});if(requestError)throw requestError;setMessage("Your request has been sent. You can check the reply under My plans & replies.");await load();}catch(e){setError(e instanceof Error?e.message:"Your request could not be sent. Please try again.");}finally{setBusy(false);}}
 return <section className="fp-page fp-studyplan-page">
  <small>PERSONAL STUDY SUPPORT</small><h1>Make a study plan</h1><p>Choose your subjects, tell us where you need more practice, and get a timetable that gives your weaker areas more attention.</p>
  <div className="fp-studyplan-tabs" aria-label="Study plan options"><button type="button" className={mode==="create"?"active":""} onClick={()=>{setMode("create");setError("");setMessage("");}}> <BookOpen size={16}/> Make my own plan</button><button type="button" className={mode==="request"?"active":""} onClick={()=>{setMode("request");setError("");setMessage("");}}><MessageCircle size={16}/> Ask for help</button><button type="button" className={mode==="saved"?"active":""} onClick={()=>{setMode("saved");setError("");setMessage("");void load();}}><ClipboardList size={16}/> My plans & replies</button></div>
  {message&&<div className="fp-alert success"><CheckCircle2 size={16}/> {message}</div>}{error&&<div className="fp-alert error">{error}</div>}
  {mode!=="saved"&&<form className="fp-studyplan-card" onSubmit={mode==="create"?createPlan:requestPlan}>
   <div className="fp-studyplan-step"><span>1</span><div><b>Which subjects are you studying?</b><small>Add the subjects you want to include.</small></div></div>
   <div className="fp-studyplan-add"><input value={subjectInput} onChange={e=>setSubjectInput(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();addSubject();}}} placeholder="Type a subject, e.g. Mathematics"/><button type="button" onClick={addSubject}>Add subject</button></div><div className="fp-studyplan-chips">{subjects.map(s=><button type="button" key={s} onClick={()=>removeSubject(s)} aria-label={"Remove "+s}>{s} ×</button>)}</div>
   {subjects.length>0&&<><div className="fp-studyplan-step"><span>2</span><div><b>How confident are you in each subject?</b><small>Be honest. Subjects needing more practice will receive more study time.</small></div></div><div className="fp-studyplan-assessments">{subjects.map(subject=>{const a=assessmentFor(subject);const drafts=topicDrafts[subject]||{weak:"",strong:""};return <article className="fp-studyplan-assessment" key={subject}><div className="fp-studyplan-assessment-head"><b>{subject}</b><select aria-label={"Confidence in "+subject} value={a.level} onChange={e=>updateAssessment(subject,{level:e.target.value as Level})}><option value="needs_work">Needs more practice</option><option value="fair">Fairly comfortable</option><option value="confident">Confident</option></select></div><div className="fp-studyplan-topic-columns"><div><label>Topics I find difficult</label><div className="fp-studyplan-topic-add"><input value={drafts.weak} onChange={e=>setTopicDrafts(old=>({...old,[subject]:{...drafts,weak:e.target.value}}))} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();addTopic(subject,"weak");}}} placeholder="e.g. Trigonometry"/><button type="button" aria-label={"Add difficult topic for "+subject} onClick={()=>addTopic(subject,"weak")}><Plus size={15}/></button></div><div className="fp-studyplan-topic-chips">{a.weakTopics.map(topic=><button type="button" key={topic} onClick={()=>updateAssessment(subject,{weakTopics:a.weakTopics.filter(x=>x!==topic)})}>{topic} <X size={12}/></button>)}</div></div><div><label>Topics I understand well</label><div className="fp-studyplan-topic-add"><input value={drafts.strong} onChange={e=>setTopicDrafts(old=>({...old,[subject]:{...drafts,strong:e.target.value}}))} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();addTopic(subject,"strong");}}} placeholder="e.g. Algebra"/><button type="button" aria-label={"Add strong topic for "+subject} onClick={()=>addTopic(subject,"strong")}><Plus size={15}/></button></div><div className="fp-studyplan-topic-chips">{a.strongTopics.map(topic=><button type="button" key={topic} onClick={()=>updateAssessment(subject,{strongTopics:a.strongTopics.filter(x=>x!==topic)})}>{topic} <X size={12}/></button>)}</div></div></div></article>;})}</div></>}
   <div className="fp-studyplan-step"><span>3</span><div><b>What are you working towards?</b><small>Set a goal. Add your exam date if you know it.</small></div></div>
   <label>My goal<input value={goal} onChange={e=>setGoal(e.target.value)} placeholder="e.g. Prepare for UTME"/></label><label>Exam date (optional)<input type="date" value={examDate} onChange={e=>setExamDate(e.target.value)}/></label>
   <div className="fp-studyplan-step"><span>4</span><div><b>When can you study?</b><small>Select the days that work for you.</small></div></div>
   <div className="fp-studyplan-days">{days.map(d=><button type="button" key={d} className={studyDays.includes(d)?"active":""} onClick={()=>toggle(d)}>{d.slice(0,3)}</button>)}</div>
   <div className="fp-studyplan-step"><span>5</span><div><b>How would you like to study?</b><small>Choose how your daily time should be organised.</small></div></div><div className="fp-studyplan-style"><button type="button" className={studyStyle==="focused"?"active":""} onClick={()=>setStudyStyle("focused")}><b>One main subject per day</b><small>Give weaker subjects more days, while rotating through the others.</small></button><button type="button" className={studyStyle==="mixed"?"active":""} onClick={()=>setStudyStyle("mixed")}><b>Mix subjects each day</b><small>Share daily time by priority, giving weaker subjects a larger share.</small></button></div>
   <label className="fp-studyplan-time-label"><Clock3 size={16}/> Study time each day: <b>{minutes} minutes</b></label><input type="range" min="20" max="120" step="5" value={minutes} onChange={e=>setMinutes(Number(e.target.value))}/>
   {mode==="request"&&<><div className="fp-studyplan-step"><span>6</span><div><b>What else do you need help with?</b><small>Tell the team about your exam preparation or timetable needs.</small></div></div><textarea value={difficulty} onChange={e=>setDifficulty(e.target.value)} rows={3} placeholder="For example: I need extra help with Physics calculations and a weekly revision timetable."/></>}
   <button className="fp-primary" type="submit" disabled={busy}>{busy?"Please wait…":mode==="create"?"Create my timetable":"Send request to ScholarStep"} <Send size={16}/></button>
  </form>}
  {mode==="create"&&plan&&<div className="fp-studyplan-card"><h2>Your timetable is ready</h2><p>{plan.subjects.join(" · ")} · {plan.minutes_per_day} minutes per selected day</p>{plan.study_days.map(day=><article className="fp-studyplan-task fp-studyplan-day" key={day}><b>{day}</b><div>{plan.daily_tasks.filter((t:any)=>t.day===day).map((t:any,i:number)=><div className="fp-studyplan-session" key={day+"-"+i}><span><b>{t.subject}</b> — {t.task}{t.topic&&<small className="fp-studyplan-topic-line">Topic: {t.topic}</small>}</span><small>{t.minutes} min</small></div>)}</div><strong>{plan.minutes_per_day} min total</strong></article>)}</div>}
  {mode==="saved"&&(loading?<div className="fp-studyplan-card">Loading your plans…</div>:<><div className="fp-studyplan-card"><h2>My saved timetables</h2>{saved.length?saved.map(item=><article className="fp-studyplan-task" key={item.id}><b>{item.title}</b><span>{item.subjects.join(" · ")}</span><small>{item.study_days.length} days/week · {item.minutes_per_day} min/day</small></article>):<p>You haven't created a timetable yet. Choose “Make my own plan” to start.</p>}</div><div className="fp-studyplan-card"><h2>My requests and replies</h2>{requests.length?requests.map(item=><article className="fp-studyplan-task" key={item.id}><b>{item.goal}</b><span>{item.subjects.join(" · ")}</span><small>Status: {item.status.replace(/_/g," ")}</small>{item.admin_response&&<p><b>Reply from ScholarStep</b><br/>{item.admin_response}</p>}</article>):<p>No requests yet. Choose “Ask for help” if you'd like the team to prepare a plan.</p>}</div></>)}
 </section>;
}
