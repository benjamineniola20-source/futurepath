import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Activity, Bell, BookOpen, Brain, CheckCircle2, ChevronRight, Clock3, GraduationCap, LayoutDashboard, LogOut, Menu, Search, Send, ShieldCheck, Target, Trophy, X, Newspaper, MessageCircle, FileText, ClipboardList, Headphones, Download, Home, UserRound, CalendarDays, Bookmark, BellRing, Settings, MoreHorizontal, PlayCircle, Award } from "lucide-react";
import { supabase } from "./lib/supabase";
import {
  clearActiveExam, getActiveExam, getLocalAttempts, getOfflineAccount, getOfflineSnapshot, makeLocalId,
  saveActiveExam, saveOfflineAttempt, syncOfflineContent, syncPendingOfflineAttempts,
  type OfflineAttempt, type OfflineQuestion
} from "./lib/offline";

type Subject={id:string;name:string;slug:string;description:string};
type Topic={id:string;subject_id:string;title:string;slug:string;description:string;sort_order:number};
type Note={id:string;subject_id:string;topic_id?:string|null;title:string;summary:string;content:string;published?:boolean};
type Question=OfflineQuestion;
type Attempt={id:string;client_attempt_id?:string;subject_id:string|null;score_percent:number;correct_answers:number;total_questions:number;started_at:string;mode:string};
type AdminStudent={id:string;full_name:string;role:string;created_at:string};
type AdminAttempt=Attempt&{user_id:string;submitted_at:string};
type AdminQuestion={id:string;subject_id:string;topic_id:string|null;question_text:string;options:string[];correct_option:number;explanation:string;published:boolean;exam_type:string;exam_year:number|null;source_label:string;created_at:string};
type AdminNote={id:string;subject_id:string;topic_id:string|null;title:string;summary:string;content:string;published:boolean;created_at:string};
type Announcement={id:string;title:string;message:string;category:string;image_path:string|null;published:boolean;created_at:string};
type SupportRequest={id:string;subject:string;message:string;status:"open"|"in_progress"|"resolved";admin_reply:string;created_at:string};
type StudyResource={id:string;title:string;description:string;category:"PDF"|"Video lesson"|"Syllabus"|"Novel"|"Brochure"|"Admissions guide"|"Other";subject_id:string|null;storage_path:string;file_name:string;mime_type:string;file_size:number;published:boolean;created_at:string};
type CommunityPost={id:string;user_id:string;title:string;body:string;category:string;created_at:string};
type CommunityComment={id:string;post_id:string;user_id:string;body:string;created_at:string};
type Page="dashboard"|"study"|"quiz"|"exam"|"past"|"progress"|"challenges"|"challenge-play"|"news"|"community"|"settings"|"admin"|"personal"|"calendar"|"saved"|"notifications"|"admissions";
const letter=(i:number)=>String.fromCharCode(65+i);
const score=(n:number)=>Number(n||0).toFixed(1);

export default function App(){
 const [page,setPage]=useState<Page>("dashboard"),[subjects,setSubjects]=useState<Subject[]>([]),[topics,setTopics]=useState<Topic[]>([]),[notes,setNotes]=useState<Note[]>([]),[attempts,setAttempts]=useState<Attempt[]>([]);
 const [profile,setProfile]=useState<{full_name:string;role:string;target_university?:string;target_course?:string}|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [subjectId,setSubjectId]=useState(""),[search,setSearch]=useState(""),[activeNote,setActiveNote]=useState<Note|null>(null),[activeTopic,setActiveTopic]=useState<Topic|null>(null),[mobile,setMobile]=useState(false);
 const [questions,setQuestions]=useState<Question[]>([]),[answers,setAnswers]=useState<Record<string,number>>({}),[flagged,setFlagged]=useState<Record<string,boolean>>({}),[reviews,setReviews]=useState<Record<string,{correct_option:number;explanation:string}>>({}),[index,setIndex]=useState(0),[started,setStarted]=useState(false),[result,setResult]=useState<{score_percent:number;correct_answers:number;total_questions:number}|null>(null),[busy,setBusy]=useState(false);
 const [year,setYear]=useState("2023"),[pastSubject,setPastSubject]=useState("");
 const [isOnline,setIsOnline]=useState(typeof navigator==="undefined"?true:navigator.onLine),[questionBankCount,setQuestionBankCount]=useState(0),[offlineLastSync,setOfflineLastSync]=useState<string|null>(null);
 const [quizMode,setQuizMode]=useState<"quiz"|"mock">("quiz"),[examStartedAt,setExamStartedAt]=useState(0),[examDeadline,setExamDeadline]=useState(0),[secondsLeft,setSecondsLeft]=useState(0); const [quizQuestionCount,setQuizQuestionCount]=useState(10),[quizDurationMinutes,setQuizDurationMinutes]=useState(10);
 const encouragements=[{quote:"Small steps every day create remarkable progress.",tag:"Keep showing up"},{quote:"You do not have to know everything today. Learn one thing well.",tag:"One step at a time"},{quote:"A difficult question is a chance to become stronger.",tag:"Stay curious"},{quote:"Your score is feedback, not your identity. Use it to grow.",tag:"Progress over perfection"},{quote:"Every focused minute is an investment in your future.",tag:"Your effort matters"},{quote:"Mistakes are part of learning. Review them, then try again.",tag:"Learn and improve"},{quote:"You are allowed to learn at your own pace. Keep moving.",tag:"Your journey counts"}];
 const dailyEncouragement=encouragements[Math.floor(Date.now()/86400000)%encouragements.length]; const [selectedExamSubjects,setSelectedExamSubjects]=useState<string[]>([]),[isFullExam,setIsFullExam]=useState(false),[examSubjectFilter,setExamSubjectFilter]=useState("");
 const submittingRef=useRef(false);
 const submitQuizRef=useRef<()=>Promise<void>>(async()=>{});
 const [adminTab,setAdminTab]=useState<"overview"|"students"|"performance"|"questions"|"content"|"import"|"note"|"question"|"challenges"|"announcements"|"support"|"resources">("overview");
 const [specialChallenges,setSpecialChallenges]=useState<any[]>([]),[challengeAttemptedIds,setChallengeAttemptedIds]=useState<string[]>([]);
 const [challengeForm,setChallengeForm]=useState({title:"",description:"",starts_at:"",ends_at:"",duration_minutes:"30",question_count:"20",points_per_question:"1",subject_ids:[] as string[],published:true});
 const [activeChallenge,setActiveChallenge]=useState<any>(null),[challengeQuestions,setChallengeQuestions]=useState<any[]>([]),[challengeAnswers,setChallengeAnswers]=useState<Record<string,number>>({}),[challengeAttemptId,setChallengeAttemptId]=useState<string|null>(null),[challengeDeadline,setChallengeDeadline]=useState(0),[challengeSecondsLeft,setChallengeSecondsLeft]=useState(0),[challengeResult,setChallengeResult]=useState<any>(null),[challengeLeaderboard,setChallengeLeaderboard]=useState<any[]>([]),[challengeIndex,setChallengeIndex]=useState(0);
 const [adminStudents,setAdminStudents]=useState<AdminStudent[]>([]),[adminAttempts,setAdminAttempts]=useState<AdminAttempt[]>([]),[adminQuestions,setAdminQuestions]=useState<AdminQuestion[]>([]),[adminNotes,setAdminNotes]=useState<AdminNote[]>([]);
 const [announcements,setAnnouncements]=useState<Announcement[]>([]),[announcementForm,setAnnouncementForm]=useState({title:"",message:"",category:"General",published:true}),[announcementImage,setAnnouncementImage]=useState<File|null>(null);
 const [supportRequests,setSupportRequests]=useState<SupportRequest[]>([]),[supportForm,setSupportForm]=useState({subject:"",message:""});
 const [resources,setResources]=useState<StudyResource[]>([]),[resourceForm,setResourceForm]=useState({title:"",description:"",category:"PDF" as StudyResource["category"],subject_id:""}),[resourceFile,setResourceFile]=useState<File|null>(null),[resourceFilter,setResourceFilter]=useState("All");
 const [darkMode,setDarkMode]=useState(()=>typeof localStorage!=="undefined"&&localStorage.getItem("fp-dark-mode")==="true"),[notificationsEnabled,setNotificationsEnabled]=useState(()=>typeof localStorage==="undefined"||localStorage.getItem("fp-notifications-enabled")!=="false");
 const [savedResourceIds,setSavedResourceIds]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem("fp-saved-resources")||"[]")}catch{return []}}),[profileDraft,setProfileDraft]=useState({full_name:"",target_university:"",target_course:""}),[calendarTasks,setCalendarTasks]=useState<{id:string;title:string;date:string;done:boolean}[]>(()=>{try{return JSON.parse(localStorage.getItem("fp-study-calendar")||"[]")}catch{return []}}),[calendarDraft,setCalendarDraft]=useState({title:"",date:new Date().toISOString().slice(0,10)}),[onboardingDone,setOnboardingDone]=useState(()=>localStorage.getItem("fp-onboarding-complete")==="true");
 const [communityPosts,setCommunityPosts]=useState<CommunityPost[]>([]),[communityComments,setCommunityComments]=useState<Record<string,CommunityComment[]>>({}),[communityForm,setCommunityForm]=useState({title:"",body:"",category:"General"}),[commentDrafts,setCommentDrafts]=useState<Record<string,string>>({});
 const [reminderEnabled,setReminderEnabled]=useState(()=>typeof localStorage!=="undefined"&&localStorage.getItem("fp-reminder-enabled")==="true");
 const [reminderTime,setReminderTime]=useState(()=>typeof localStorage!=="undefined"?localStorage.getItem("fp-reminder-time")||"18:00":"18:00");
 const [editingQuestionId,setEditingQuestionId]=useState<string|null>(null);
 const [importText,setImportText]=useState("");
 const [importSubjectId,setImportSubjectId]=useState("");
 const [importYear,setImportYear]=useState("");
 const [importSource,setImportSource]=useState("Original FuturePath practice material — not official JAMB");
 const [importFileName,setImportFileName]=useState("");
 const [qForm,setQForm]=useState({subject_id:"",question_text:"",a:"",b:"",c:"",d:"",correct_option:"0",explanation:"",exam_type:"PRACTICE",exam_year:""});
 const [nForm,setNForm]=useState({subject_id:"",title:"",summary:"",content:""});

 async function refresh(){
  setLoading(true);
  try {
   const cached=await getOfflineSnapshot();
   if(cached.subjects.length)setSubjects(cached.subjects);
   setQuestionBankCount(cached.questions.length);setOfflineLastSync(cached.downloadedAt||null);
   if(cached.topics.length)setTopics(cached.topics);
   if(cached.notes.length)setNotes(cached.notes);
   const local=await getLocalAttempts();
   if(!navigator.onLine||!supabase){
    const account=await getOfflineAccount();
    if(account)setProfile({full_name:account.full_name||"",role:"student"});
    setAttempts(local.map(a=>({id:a.client_attempt_id,client_attempt_id:a.client_attempt_id,subject_id:a.subject_id,score_percent:a.score_percent,correct_answers:a.correct_answers,total_questions:a.total_questions,started_at:a.started_at,mode:a.mode})));
    setLoading(false);return;
   }
   try {
    const fresh=await syncOfflineContent();
    setSubjects(fresh.subjects);setTopics(fresh.topics);setNotes(fresh.notes);setQuestionBankCount(fresh.questions.length);setOfflineLastSync(fresh.downloadedAt||new Date().toISOString());
   } catch (contentError) {
    if(!cached.subjects.length)setError(contentError instanceof Error?contentError.message:"Could not download learning content.");
   }
   await syncPendingOfflineAttempts();
   const [p,a]=await Promise.all([
    supabase.from("profiles").select("full_name,role,target_university,target_course").eq("id",(await supabase.auth.getUser()).data.user?.id||"").maybeSingle(),
    supabase.from("attempts").select("id,client_attempt_id,subject_id,score_percent,correct_answers,total_questions,started_at,mode").order("started_at",{ascending:false}).limit(100)
   ]);
   if(p.data){setProfile(p.data);setProfileDraft({full_name:p.data.full_name||"",target_university:p.data.target_university||"",target_course:p.data.target_course||""})}
   const [announcementResult,resourceResult]=await Promise.all([supabase.from("announcements").select("id,title,message,category,image_path,published,created_at").eq("published",true).order("created_at",{ascending:false}).limit(10),supabase.from("study_resources").select("id,title,description,category,subject_id,storage_path,file_name,mime_type,file_size,published,created_at").eq("published",true).order("created_at",{ascending:false}).limit(100)]);
   if(!announcementResult.error)setAnnouncements((announcementResult.data||[]) as Announcement[]);if(!resourceResult.error)setResources((resourceResult.data||[]) as StudyResource[]);
   const remote=a.data||[];
   const remoteIds=new Set(remote.map(item=>item.client_attempt_id).filter(Boolean));
   const unsynced=local.filter(item=>!remoteIds.has(item.client_attempt_id)).map(item=>({
    id:item.client_attempt_id,client_attempt_id:item.client_attempt_id,subject_id:item.subject_id,
    score_percent:item.score_percent,correct_answers:item.correct_answers,total_questions:item.total_questions,
    started_at:item.started_at,mode:item.mode
   }));
   setAttempts([...unsynced,...remote]);
  } catch (e) {
   setError(e instanceof Error?e.message:"Could not load saved FuturePath data.");
  } finally {setLoading(false)}
 }
 useEffect(()=>{refresh()},[]);
 useEffect(()=>{
  getActiveExam<{questions:Question[];answers:Record<string,number>;index:number;mode:"quiz"|"mock";subjectId:string;startedAt:number;deadline:number;isFullExam?:boolean;flagged?:Record<string,boolean>}>()
   .then(exam=>{
    if(!exam)return;
    setQuestions(exam.questions);setAnswers(exam.answers||{});setFlagged(exam.flagged||{});setIndex(exam.index||0);
    setQuizMode(exam.mode);setSubjectId(exam.subjectId);setExamStartedAt(exam.startedAt);setExamDeadline(exam.deadline);setIsFullExam(Boolean(exam.isFullExam));
    setStarted(true);setPage("quiz");
   }).catch(()=>{});
 },[]);
 useEffect(()=>{
  if(started&&questions.length){
   saveActiveExam({questions,answers,flagged,index,mode:quizMode,subjectId:questions[0].subject_id,startedAt:examStartedAt,deadline:examDeadline||examStartedAt+(isFullExam?120*60:quizMode==="mock"?40*60:quizDurationMinutes*60)*1000,isFullExam}).catch(()=>{});
  }
 },[started,questions,answers,flagged,index,quizMode,examStartedAt,examDeadline,quizDurationMinutes,isFullExam]);
 useEffect(()=>{
  const syncWhenAvailable=()=>{if(navigator.onLine){setIsOnline(true);syncPendingOfflineAttempts().then(()=>refresh()).catch(()=>{})}};
  const online=()=>syncWhenAvailable();
  const offline=()=>setIsOnline(false);
  const visible=()=>{if(document.visibilityState==="visible")syncWhenAvailable()};
  window.addEventListener("online",online);window.addEventListener("offline",offline);
  window.addEventListener("focus",syncWhenAvailable);document.addEventListener("visibilitychange",visible);
  return ()=>{
   window.removeEventListener("online",online);window.removeEventListener("offline",offline);
   window.removeEventListener("focus",syncWhenAvailable);document.removeEventListener("visibilitychange",visible);
  };
 },[]);
 useEffect(()=>{if(!subjectId&&subjects.length)setSubjectId(subjects[0].id)},[subjects,subjectId]);
 const subjectName=(id:string|null)=>subjects.find(s=>s.id===id)?.name||"General";
 const avg=attempts.length?attempts.reduce((v,a)=>v+Number(a.score_percent),0)/attempts.length:0;
 const count=attempts.reduce((v,a)=>v+Number(a.total_questions||0),0);
 const bestScore=attempts.length?Math.max(...attempts.map(a=>Number(a.score_percent)||0)):0;
 const recentAttempts=[...attempts].sort((a,b)=>new Date(b.started_at).getTime()-new Date(a.started_at).getTime());
 const recentAverage=recentAttempts.length?recentAttempts.slice(0,5).reduce((v,a)=>v+Number(a.score_percent||0),0)/Math.min(5,recentAttempts.length):0;
 const subjectPerformance=subjects.map(sub=>{const rows=attempts.filter(a=>a.subject_id===sub.id);return {id:sub.id,name:sub.name,sessions:rows.length,average:rows.length?rows.reduce((v,a)=>v+Number(a.score_percent||0),0)/rows.length:0,questions:rows.reduce((v,a)=>v+Number(a.total_questions||0),0)}}).filter(x=>x.sessions>0).sort((a,b)=>a.average-b.average);
 const weakestSubject=subjectPerformance[0]||null;
 const studyStreak=(()=>{const days=new Set(attempts.map(a=>new Date(a.started_at).toLocaleDateString("en-CA")));let streak=0;const cursor=new Date();if(!days.has(cursor.toLocaleDateString("en-CA")))cursor.setDate(cursor.getDate()-1);while(days.has(cursor.toLocaleDateString("en-CA"))&&streak<365){streak++;cursor.setDate(cursor.getDate()-1)}return streak})();
 const visibleNotes=useMemo(()=>notes.filter(n=>(n.title+" "+n.summary+" "+subjectName(n.subject_id)).toLowerCase().includes(search.toLowerCase())&&(!subjectId||n.subject_id===subjectId)&&(!activeTopic||n.topic_id===activeTopic.id)),[notes,search,subjectId,subjects,activeTopic]);
 const visibleTopics=useMemo(()=>topics.filter(t=>(!subjectId||t.subject_id===subjectId)&&(t.title+" "+t.description+" "+subjectName(t.subject_id)).toLowerCase().includes(search.toLowerCase())),[topics,subjectId,search,subjects]);
 const nav=[["dashboard","Home",LayoutDashboard],["study","Study centre",BookOpen],["quiz","Take a Quiz",Brain],["exam","Exam simulator",GraduationCap],["challenges","Challenges",Trophy],["past","Question bank",Clock3],["progress","My progress",Activity],["news","Noticeboard",Newspaper],["community","Community",MessageCircle],["calendar","Study calendar",CalendarDays],["saved","Saved resources",Bookmark],["notifications","Notifications",BellRing],["admissions","Admissions guide",GraduationCap],["personal","Personal",UserRound],["settings","Settings",Target]] as const;
 function go(p:Page){setPage(p);setMobile(false);setError("");setNotice("");setActiveNote(null);if(p==="community"){void loadSupportRequests();void loadCommunity()}}
 function toggleSavedResource(id:string){setSavedResourceIds(old=>{const next=old.includes(id)?old.filter(x=>x!==id):[...old,id];localStorage.setItem("fp-saved-resources",JSON.stringify(next));return next})}
 function saveCalendarTask(e:FormEvent){e.preventDefault();if(!calendarDraft.title.trim())return;const next=[...calendarTasks,{id:crypto.randomUUID(),title:calendarDraft.title.trim(),date:calendarDraft.date,done:false}].sort((a,b)=>a.date.localeCompare(b.date));setCalendarTasks(next);localStorage.setItem("fp-study-calendar",JSON.stringify(next));setCalendarDraft(v=>({...v,title:""}))}
 function toggleCalendarTask(id:string){setCalendarTasks(old=>{const next=old.map(t=>t.id===id?{...t,done:!t.done}:t);localStorage.setItem("fp-study-calendar",JSON.stringify(next));return next})}
 function removeCalendarTask(id:string){setCalendarTasks(old=>{const next=old.filter(t=>t.id!==id);localStorage.setItem("fp-study-calendar",JSON.stringify(next));return next})}
 async function saveStudentProfile(e:FormEvent){e.preventDefault();if(!supabase)return;setBusy(true);const {error:e1}=await supabase.from("profiles").update({full_name:profileDraft.full_name.trim(),target_university:profileDraft.target_university.trim(),target_course:profileDraft.target_course.trim()}).eq("id",(await supabase.auth.getUser()).data.user?.id||"");if(e1)setError(e1.message);else{setProfile(v=>v?{...v,...profileDraft}:null);setNotice("Your personal profile has been updated.")}setBusy(false)}
 async function refreshOfflineLibrary(){
  if(!navigator.onLine){setError("Connect to the internet to refresh your offline learning library.");return;}
  setBusy(true);setError("");
  try{
   const fresh=await syncOfflineContent();
   setSubjects(fresh.subjects);setTopics(fresh.topics);setNotes(fresh.notes);setQuestionBankCount(fresh.questions.length);setOfflineLastSync(fresh.downloadedAt||new Date().toISOString());
   const syncedAttempts=await syncPendingOfflineAttempts();
   setNotice(`Offline library updated: ${fresh.subjects.length} subjects, ${fresh.notes.length} study notes and ${fresh.questions.length} questions saved. ${syncedAttempts} pending practice session(s) synced.`);
  }catch(e){setError(e instanceof Error?e.message:"Could not refresh the offline learning library.");}
  finally{setBusy(false);}
 }
 async function startQuiz(mode:"quiz"|"mock"="quiz",sid=subjectId,examYear:number|null=null,requestedCount=quizQuestionCount,requestedMinutes=quizDurationMinutes){
  if(!sid){setError("Choose a subject first.");return}
  setBusy(true);setError("");setResult(null);setAnswers({});setFlagged({});setReviews({});
  try{
   let snapshot=await getOfflineSnapshot();
   if(navigator.onLine&&supabase){
    try{snapshot=await syncOfflineContent();setSubjects(snapshot.subjects);setNotes(snapshot.notes);setQuestionBankCount(snapshot.questions.length)}catch{}
   }
   const pool=snapshot.questions.filter(q=>q.subject_id===sid&&(!examYear||(q.exam_type==="UTME"&&q.exam_year===examYear)));
   const shuffled=[...pool].sort(()=>Math.random()-.5);
   const chosen=shuffled.slice(0,Math.min(mode==="mock"?40:Math.max(1,Math.min(200,requestedCount)),shuffled.length));
   if(!chosen.length){setError(examYear?`No ${examYear} questions for this subject have been downloaded yet.`:"No bundled practice questions are available for this subject yet.");return}
   const now=Date.now();setQuestions(chosen);setFlagged({});setIndex(0);setQuizMode(mode);setExamStartedAt(now);
   setSecondsLeft(mode==="mock"?40*60:Math.max(1,Math.min(180,requestedMinutes))*60);setExamDeadline(now+(mode==="mock"?40*60:Math.max(1,Math.min(180,requestedMinutes))*60)*1000);setIsFullExam(false);setStarted(true);setPage("quiz");
   await saveActiveExam({questions:chosen,answers:{},flagged:{},index:0,mode,subjectId:sid,startedAt:now,deadline:now+(mode==="mock"?40*60:Math.max(1,Math.min(180,requestedMinutes))*60)*1000});
  }catch(e){setError(e instanceof Error?e.message:"Could not open offline questions.")}
  finally{setBusy(false)}
 }
 async function startFullExam(){
  const english=subjects.find(s=>s.name.toLowerCase().includes("use of english"));
  const others=selectedExamSubjects.filter(id=>id!==english?.id);
  if(!english){setError("Use of English is not available in the subject list.");return}
  if(others.length!==3){setError("Select exactly three additional subjects. Use of English is compulsory.");return}
  setBusy(true);setError("");setResult(null);setAnswers({});setReviews({});
  try{
   let snapshot=await getOfflineSnapshot();
   if(navigator.onLine&&supabase){try{snapshot=await syncOfflineContent();setSubjects(snapshot.subjects);setQuestionBankCount(snapshot.questions.length)}catch{}}
   const required=[{id:english.id,count:60},...others.map(id=>({id,count:40}))];
   const missing=required.map(r=>({name:subjectName(r.id),have:snapshot.questions.filter(q=>q.subject_id===r.id).length,need:r.count})).filter(x=>x.have<x.need);
   if(missing.length){setError("Not enough questions for a full UTME mock: "+missing.map(x=>x.name+" "+x.have+"/"+x.need).join("; ")+". Add more questions to the bank first.");return}
   const chosen=required.flatMap(r=>snapshot.questions.filter(q=>q.subject_id===r.id).sort(()=>Math.random()-.5).slice(0,r.count));
   const now=Date.now();setQuestions(chosen);setFlagged({});setIndex(0);setQuizMode("mock");setIsFullExam(true);setExamSubjectFilter(english.id);setExamStartedAt(now);setExamDeadline(now+7200000);setSecondsLeft(7200);setStarted(true);setPage("quiz");
   await saveActiveExam({questions:chosen,answers:{},flagged:{},index:0,mode:"mock",subjectId:english.id,startedAt:now,deadline:now+7200000,isFullExam:true});
  }catch(e){setError(e instanceof Error?e.message:"Could not prepare the UTME mock.")}
  finally{setBusy(false)}
 }
 function confirmSubmitQuiz(){const unanswered=questions.length-Object.keys(answers).filter(id=>questions.some(q=>q.id===id)).length;if(unanswered>0&&!window.confirm("You have "+unanswered+" unanswered question(s). Submit this test now?"))return;void submitQuiz()}
 async function submitQuiz(){
  if(!questions.length||submittingRef.current)return;
  submittingRef.current=true;setBusy(true);setError("");
  try{
   const clientId=makeLocalId();
   const answerRows=questions.map(q=>({question_id:q.id,selected_option:answers[q.id]??null}));
   const correct=questions.filter(q=>answers[q.id]===q.correct_option).length;
   const now=new Date().toISOString();
   const duration=Math.max(0,Math.floor((Date.now()-examStartedAt)/1000));
   const localAttempt:OfflineAttempt={
    id:clientId,client_attempt_id:clientId,subject_id:questions[0].subject_id,mode:quizMode,
    started_at:new Date(examStartedAt).toISOString(),submitted_at:now,duration_seconds:duration,
    total_questions:questions.length,correct_answers:correct,score_percent:Number((correct/questions.length*100).toFixed(2)),
    answers:answerRows,synced:false
   };
   await saveOfflineAttempt(localAttempt);
   const next:Record<string,{correct_option:number;explanation:string}>={};
   for(const q of questions)next[q.id]={correct_option:q.correct_option,explanation:q.explanation||""};
   setReviews(next);
   setResult({score_percent:localAttempt.score_percent,correct_answers:correct,total_questions:questions.length});
   setStarted(false);setIsFullExam(false);await clearActiveExam();
   if(navigator.onLine&&supabase)await syncPendingOfflineAttempts();
   const local=await getLocalAttempts();
   setAttempts(local.map(a=>({id:a.client_attempt_id,client_attempt_id:a.client_attempt_id,subject_id:a.subject_id,score_percent:a.score_percent,correct_answers:a.correct_answers,total_questions:a.total_questions,started_at:a.started_at,mode:a.mode})));
   if(navigator.onLine&&supabase)refresh();
  }catch(e){setError(e instanceof Error?e.message:"Could not save this attempt on your device.")}
  finally{setBusy(false);submittingRef.current=false}
 }
 submitQuizRef.current=submitQuiz;
 useEffect(()=>{
  if(!started)return;
  const tick=()=>{const end=examDeadline||examStartedAt+(isFullExam?120*60:quizMode==="mock"?40*60:quizDurationMinutes*60)*1000;const left=Math.max(0,Math.ceil((end-Date.now())/1000));setSecondsLeft(left);if(left===0)submitQuizRef.current()};
  tick();const timer=window.setInterval(tick,1000);return()=>window.clearInterval(timer);
 },[started,examStartedAt,examDeadline,quizMode,quizDurationMinutes,isFullExam]);
 async function refreshAdminData(){
  if(!supabase||profile?.role!=="admin")return;
  const client=supabase;
  const loadAllQuestions=async()=>{
   const all:AdminQuestion[]=[];
   for(let from=0;;from+=500){
    const {data,error}=await client.from("questions").select("id,subject_id,topic_id,question_text,options,correct_option,explanation,published,exam_type,exam_year,source_label,created_at").order("created_at",{ascending:false}).range(from,from+499);
    if(error)throw error;
    const batch=(data||[]) as AdminQuestion[];
    all.push(...batch);
    if(batch.length<500)break;
   }
   return all;
  };
  const [s,a,q,n,c,an,res]=await Promise.all([
   client.from("profiles").select("id,full_name,role,created_at").order("created_at",{ascending:false}).limit(500),
   client.from("attempts").select("id,user_id,subject_id,score_percent,correct_answers,total_questions,started_at,submitted_at,mode").order("submitted_at",{ascending:false}).limit(500),
   loadAllQuestions(),
   client.from("study_notes").select("id,subject_id,topic_id,title,summary,content,published,created_at").order("created_at",{ascending:false}).limit(300),
   client.from("special_challenges").select("*").order("starts_at",{ascending:false}).limit(100),
   client.from("announcements").select("id,title,message,category,published,created_at").order("created_at",{ascending:false}).limit(100),
   client.from("study_resources").select("id,title,description,category,subject_id,storage_path,file_name,mime_type,file_size,published,created_at").order("created_at",{ascending:false}).limit(300)
  ]);
  const err=s.error||a.error||n.error||c.error||an.error||res.error;if(err)throw err;
  setAdminStudents((s.data||[]) as AdminStudent[]);setAdminAttempts((a.data||[]) as AdminAttempt[]);setAdminQuestions(q);setAdminNotes((n.data||[]) as AdminNote[]);setSpecialChallenges(c.data||[]);setAnnouncements((an.data||[]) as Announcement[]);setResources((res.data||[]) as StudyResource[]);
 }
 async function saveAnnouncement(e:FormEvent){
  e.preventDefault();if(!supabase)return;setBusy(true);setError("");
  let imagePath:string|null=null;
  try{
   const user=(await supabase.auth.getUser()).data.user;
   if(announcementImage){
    if(!["image/jpeg","image/png","image/webp"].includes(announcementImage.type))throw new Error("Announcement posters must be JPG, PNG or WebP images.");
    const safe=announcementImage.name.replace(/[^a-zA-Z0-9._-]/g,"_");imagePath=`announcements/${Date.now()}-${safe}`;
    const {error:uploadError}=await supabase.storage.from("study-resources").upload(imagePath,announcementImage,{contentType:announcementImage.type});
    if(uploadError)throw uploadError;
   }
   const {error:e2}=await supabase.from("announcements").insert({...announcementForm,image_path:imagePath,created_by:user?.id||null});
   if(e2){if(imagePath)await supabase.storage.from("study-resources").remove([imagePath]);throw e2}
   setAnnouncementForm({title:"",message:"",category:"General",published:true});setAnnouncementImage(null);
   setNotice(announcementForm.published?"Announcement published for students.":"Announcement saved as a draft.");await refreshAdminData();await refresh();
  }catch(e){setError(e instanceof Error?e.message:"Could not save announcement.")}finally{setBusy(false)}
 }
   async function loadCommunity(){
   if(!supabase)return;
   const {data,error:e}=await supabase.from("community_posts").select("id,user_id,title,body,category,created_at").eq("published",true).order("created_at",{ascending:false}).limit(100);
   if(e){setError(e.message);return;}
   const posts=(data||[]) as CommunityPost[];setCommunityPosts(posts);
   if(posts.length){const {data:comments,error:ce}=await supabase.from("community_comments").select("id,post_id,user_id,body,created_at").in("post_id",posts.map(p=>p.id)).eq("published",true).order("created_at",{ascending:true});if(!ce){const grouped:Record<string,CommunityComment[]>={};(comments||[]).forEach((c:any)=>{(grouped[c.post_id]??=[]).push(c)});setCommunityComments(grouped)}}
  }
  async function createCommunityPost(e:FormEvent){
   e.preventDefault();if(!supabase)return;setBusy(true);setError("");
   try{const user=(await supabase.auth.getUser()).data.user;if(!user)throw new Error("Please sign in to post.");const {error:e2}=await supabase.from("community_posts").insert({user_id:user.id,...communityForm});if(e2)throw e2;setCommunityForm({title:"",body:"",category:"General"});setNotice("Your discussion has been published.");await loadCommunity()}catch(e){setError(e instanceof Error?e.message:"Could not publish your discussion.")}finally{setBusy(false)}
  }
  async function addCommunityComment(postId:string){
   if(!supabase)return;const body=(commentDrafts[postId]||"").trim();if(body.length<2)return;setBusy(true);
   try{const user=(await supabase.auth.getUser()).data.user;if(!user)throw new Error("Please sign in to reply.");const {error:e}=await supabase.from("community_comments").insert({post_id:postId,user_id:user.id,body});if(e)throw e;setCommentDrafts(v=>({...v,[postId]:""}));await loadCommunity()}catch(e){setError(e instanceof Error?e.message:"Could not add your reply.")}finally{setBusy(false)}
  }
  async function uploadStudyResource(e:FormEvent){
   e.preventDefault();if(!supabase||!resourceFile)return;setBusy(true);setError("");
   try{
    const user=(await supabase.auth.getUser()).data.user;if(!user)throw new Error("Please sign in again.");
    const safeName=resourceFile.name.replace(/[^a-zA-Z0-9._-]/g,"_");const path=`${user.id}/${Date.now()}-${safeName}`;
    const {error:uploadError}=await supabase.storage.from("study-resources").upload(path,resourceFile,{upsert:false,contentType:resourceFile.type});
    if(uploadError)throw uploadError;
    const {error:dbError}=await supabase.from("study_resources").insert({...resourceForm,subject_id:resourceForm.subject_id||null,storage_path:path,file_name:resourceFile.name,mime_type:resourceFile.type||"application/octet-stream",file_size:resourceFile.size,created_by:user.id,published:true});
    if(dbError){await supabase.storage.from("study-resources").remove([path]);throw dbError}
    setResourceForm({title:"",description:"",category:"PDF",subject_id:""});setResourceFile(null);setNotice("Study resource uploaded and published.");await refreshAdminData();await refresh();
   }catch(e){setError(e instanceof Error?e.message:"Could not upload the study resource.")}finally{setBusy(false)}
  }
  async function toggleResource(resource:StudyResource){
   if(!supabase)return;const {error:e}=await supabase.from("study_resources").update({published:!resource.published}).eq("id",resource.id);if(e)setError(e.message);else{setNotice(resource.published?"Resource unpublished.":"Resource published.");await refreshAdminData();await refresh()}
  }
  async function deleteResource(resource:StudyResource){
   if(!supabase||!window.confirm("Delete this resource and its uploaded file?"))return;
   const {error:storageError}=await supabase.storage.from("study-resources").remove([resource.storage_path]);if(storageError){setError(storageError.message);return}
   const {error:e}=await supabase.from("study_resources").delete().eq("id",resource.id);if(e)setError(e.message);else{setNotice("Resource deleted.");await refreshAdminData();await refresh()}
  }
  function resourceUrl(resource:StudyResource){return supabase?.storage.from("study-resources").getPublicUrl(resource.storage_path).data.publicUrl||"#"}
  async function loadSupportRequests(){
   if(!supabase)return;
   const {data,error:e}=await supabase.from("support_requests").select("id,subject,message,status,admin_reply,created_at").order("created_at",{ascending:false}).limit(50);
   if(e){setError(e.message);return;}
   setSupportRequests((data||[]) as SupportRequest[]);
  }
  async function updateSupportRequest(id:string,status:string,admin_reply:string){
   if(!supabase)return;
   const {error:e}=await supabase.from("support_requests").update({status,admin_reply,updated_at:new Date().toISOString()}).eq("id",id);
   if(e)setError(e.message);else{setNotice("Support request updated.");await loadSupportRequests();}
  }
  async function submitSupportRequest(e:FormEvent){
   e.preventDefault();if(!supabase)return;
   setBusy(true);setError("");
   try{
    const user=(await supabase.auth.getUser()).data.user;
    if(!user)throw new Error("Please sign in again before sending a support request.");
    const {error:e2}=await supabase.from("support_requests").insert({user_id:user.id,subject:supportForm.subject.trim(),message:supportForm.message.trim()});
    if(e2)throw e2;
    setSupportForm({subject:"",message:""});
    setNotice("Your support request has been sent. You can track its status below.");
    await loadSupportRequests();
   }catch(e){setError(e instanceof Error?e.message:"Could not send your request.");}
   finally{setBusy(false);}
  }
 async function toggleAnnouncement(a:Announcement){
  if(!supabase)return;
  const {error:e}=await supabase.from("announcements").update({published:!a.published}).eq("id",a.id);
  if(e)setError(e.message);else{setNotice(a.published?"Announcement unpublished.":"Announcement published.");await refreshAdminData();}
 }
 useEffect(()=>{
  if(typeof window==="undefined")return;
  localStorage.setItem("fp-reminder-enabled",String(reminderEnabled));
  localStorage.setItem("fp-reminder-time",reminderTime);
  if(!reminderEnabled)return;
  const checkReminder=()=>{
   const now=new Date(),today=now.toLocaleDateString("en-CA");
   const current=String(now.getHours()).padStart(2,"0")+":"+String(now.getMinutes()).padStart(2,"0");
   if(current!==reminderTime||localStorage.getItem("fp-reminder-last-fired")===today)return;
   localStorage.setItem("fp-reminder-last-fired",today);
   const title="Time for your FuturePath study session";
   const body="A little focused practice today can move you closer to your goal.";
   if("Notification" in window&&Notification.permission==="granted"){
    try{new Notification(title,{body,icon:"/icon.svg"});}catch{setNotice(body);}
   }else setNotice(body);
  };
  checkReminder();
  const timer=window.setInterval(checkReminder,30000);
  return ()=>window.clearInterval(timer);
 },[reminderEnabled,reminderTime,notificationsEnabled]);
 async function enableStudyReminder(){
  if(!("Notification" in window)){setNotice("Daily reminder is saved. Keep FuturePath open to receive the in-app reminder.");setReminderEnabled(true);return;}
  const permission=Notification.permission==="default"?await Notification.requestPermission():Notification.permission;
  if(permission==="granted"){setReminderEnabled(true);setNotice("Daily study reminder enabled. It can alert you while FuturePath is open.");}
  else if(permission==="denied"){setError("Notifications are blocked in your device settings. You can still keep the in-app reminder enabled.");setReminderEnabled(true);}
 }
 useEffect(()=>{if(page==="admin"&&profile?.role==="admin"){refreshAdminData().catch(e=>setError(e.message||"Could not load admin data."));loadSupportRequests()}},[page,profile?.role]);
 async function loadSpecialChallenges(){
  if(!supabase)return;
  const [c,a]=await Promise.all([supabase.from("special_challenges").select("*").eq("published",true).order("starts_at",{ascending:true}),supabase.from("special_challenge_attempts").select("challenge_id").eq("user_id",(await supabase.auth.getUser()).data.user?.id||"")]);
  if(c.error)throw c.error;if(a.error)throw a.error;setSpecialChallenges(c.data||[]);setChallengeAttemptedIds((a.data||[]).map(x=>x.challenge_id));
 }
 useEffect(()=>{if(page==="challenges")loadSpecialChallenges().catch(e=>setError(e.message||"Could not load challenges."))},[page]);
 async function saveSpecialChallenge(e:FormEvent){
  e.preventDefault();if(!supabase)return;
  const starts=new Date(challengeForm.starts_at),ends=new Date(challengeForm.ends_at);
  if(!Number.isFinite(starts.getTime())||!Number.isFinite(ends.getTime())||ends<=starts){setError("Choose a valid opening and closing date/time.");return}
  if(!challengeForm.subject_ids.length){setError("Choose at least one subject.");return}
  if(starts.getTime()+Number(challengeForm.duration_minutes)*60000>ends.getTime()){setError("The challenge window must be long enough for the full exam duration.");return}
  setBusy(true);setError("");
  const {data:user}=await supabase.auth.getUser();
  const {error:e1}=await supabase.from("special_challenges").insert({
   title:challengeForm.title.trim(),description:challengeForm.description.trim(),
   starts_at:starts.toISOString(),ends_at:ends.toISOString(),
   duration_minutes:Number(challengeForm.duration_minutes),question_count:Number(challengeForm.question_count),
   points_per_question:Number(challengeForm.points_per_question),subject_ids:challengeForm.subject_ids,
   published:challengeForm.published,created_by:user.user?.id
  });
  if(e1)setError(e1.message);else{setNotice("Special CBT challenge created.");setChallengeForm({title:"",description:"",starts_at:"",ends_at:"",duration_minutes:"30",question_count:"20",points_per_question:"1",subject_ids:[],published:true});await refreshAdminData()}
  setBusy(false);
 }
 async function toggleSpecialChallenge(ch:any){
  if(!supabase)return;const {error:e1}=await supabase.from("special_challenges").update({published:!ch.published}).eq("id",ch.id);
  if(e1)setError(e1.message);else{setNotice(ch.published?"Challenge unpublished.":"Challenge published.");await refreshAdminData();if(page==="challenges")await loadSpecialChallenges()}
 }
 async function startSpecialChallenge(ch:any){
  if(!supabase){setError("You must be online and signed in to join a special challenge.");return}
  setBusy(true);setError("");setChallengeResult(null);
  const {data,error:e1}=await supabase.rpc("start_special_challenge",{p_challenge_id:ch.id});
  if(e1){setError(e1.message);setBusy(false);return}
  setActiveChallenge(ch);setChallengeAttemptedIds(v=>v.includes(ch.id)?v:[...v,ch.id]);setChallengeAttemptId(data.attempt_id);setChallengeQuestions(data.questions||[]);setChallengeAnswers({});setChallengeIndex(0);setChallengeDeadline(new Date(data.deadline).getTime());setChallengeSecondsLeft(Math.max(0,Math.ceil((new Date(data.deadline).getTime()-Date.now())/1000)));setPage("challenge-play");setBusy(false);
 }
 async function submitSpecialChallenge(){
  if(!supabase||!challengeAttemptId||challengeResult||busy)return;
  setBusy(true);const {data,error:e1}=await supabase.rpc("submit_special_challenge",{p_attempt_id:challengeAttemptId,p_answers:challengeAnswers});
  if(e1)setError(e1.message);else{setChallengeResult(data);setChallengeAttemptId(null)}
  setBusy(false);
 }
 async function loadChallengeLeaderboard(ch:any){
  if(!supabase)return;setActiveChallenge(ch);
  const {data,error:e1}=await supabase.rpc("get_special_challenge_leaderboard",{p_challenge_id:ch.id});
  if(e1)setError(e1.message);else setChallengeLeaderboard(data||[]);
 }
 useEffect(()=>{
  if(page!=="challenge-play"||!challengeAttemptId||challengeResult)return;
  const tick=()=>{const left=Math.max(0,Math.ceil((challengeDeadline-Date.now())/1000));setChallengeSecondsLeft(left);if(left===0)submitSpecialChallenge()};
  tick();const timer=window.setInterval(tick,1000);return()=>window.clearInterval(timer);
 },[page,challengeAttemptId,challengeDeadline,challengeResult,challengeAnswers,busy]);
 async function saveQuestion(e:FormEvent){
  e.preventDefault();if(!supabase)return;setBusy(true);
  const payload={subject_id:qForm.subject_id,question_text:qForm.question_text,options:[qForm.a,qForm.b,qForm.c,qForm.d],correct_option:Number(qForm.correct_option),explanation:qForm.explanation,exam_type:qForm.exam_type,exam_year:qForm.exam_year?Number(qForm.exam_year):null,source_label:"Admin supplied material",published:true,...(!editingQuestionId?{created_by:(await supabase.auth.getUser()).data.user?.id}:{})};
  const response=editingQuestionId?await supabase.from("questions").update(payload).eq("id",editingQuestionId):await supabase.from("questions").insert(payload);
  if(response.error)setError(response.error.message);else{setNotice(editingQuestionId?"Question updated and published.":"Question published.");setEditingQuestionId(null);setQForm({...qForm,question_text:"",a:"",b:"",c:"",d:"",explanation:""});await refreshAdminData()}setBusy(false);
 }
 function editAdminQuestion(q:AdminQuestion){setEditingQuestionId(q.id);setQForm({subject_id:q.subject_id,question_text:q.question_text,a:q.options?.[0]||"",b:q.options?.[1]||"",c:q.options?.[2]||"",d:q.options?.[3]||"",correct_option:String(q.correct_option),explanation:q.explanation||"",exam_type:q.exam_type,exam_year:q.exam_year?String(q.exam_year):""});setAdminTab("question")}
 async function toggleQuestion(q:AdminQuestion){if(!supabase)return;const {error:e}=await supabase.from("questions").update({published:!q.published}).eq("id",q.id);if(e)setError(e.message);else{setNotice(q.published?"Question unpublished.":"Question published.");await refreshAdminData()}}
 async function deleteQuestion(q:AdminQuestion){if(!supabase||!window.confirm("Delete this question permanently?"))return;const {error:e}=await supabase.from("questions").delete().eq("id",q.id);if(e)setError(e.message);else{setNotice("Question deleted.");await refreshAdminData()}}
 async function toggleNote(n:AdminNote){if(!supabase)return;const {error:e}=await supabase.from("study_notes").update({published:!n.published}).eq("id",n.id);if(e)setError(e.message);else{setNotice(n.published?"Study note unpublished.":"Study note published.");await refreshAdminData()}}
 async function deleteNote(n:AdminNote){if(!supabase||!window.confirm("Delete this study note permanently?"))return;const {error:e}=await supabase.from("study_notes").delete().eq("id",n.id);if(e)setError(e.message);else{setNotice("Study note deleted.");await refreshAdminData()}}
 async function loadImportFile(file?:File){
  if(!file)return;
  setImportFileName(file.name);
  const text=await file.text();
  if(file.name.toLowerCase().endsWith(".json")){
   try{setImportText(JSON.stringify(JSON.parse(text),null,2))}
   catch{setError("That JSON file is not valid.")}
  }else setImportText(text);
 }
 function parseQuestionImport(raw:string){
  const trimmed=raw.trim();
  if(!trimmed)throw new Error("Paste or select a question file first.");
  if(trimmed.startsWith("[")||trimmed.startsWith("{")){
   const parsed=JSON.parse(trimmed);
   const rows=Array.isArray(parsed)?parsed:(parsed.questions||[]);
   return rows.map((r:any)=>({
    question_text:String(r.question_text||r.question||"").trim(),
    options:Array.isArray(r.options)?r.options:[r.a,r.b,r.c,r.d],
    correct_option:typeof r.correct_option==="number"?r.correct_option:"ABCD".indexOf(String(r.correct_option||r.answer||r.correct_answer||"").trim().toUpperCase()),
    explanation:String(r.explanation||""),
    exam_year:r.exam_year?Number(r.exam_year):(Number(importYear)||null)
   }));
  }
  return trimmed.split(/\n\s*---+\s*\n/g).map(block=>{
   const value=(key:string)=>block.match(new RegExp("^\\s*"+key+"\\s*:\\s*(.+)$","im"))?.[1]?.trim()||"";
   const question=(block.match(/^\\s*Question\\s*:\\s*([\\s\\S]*?)(?=^\\s*A\\s*[:.)]|$)/im)?.[1]||"").trim();
   const options=["A","B","C","D"].map(k=>value(k));
   const answer=value("Answer").toUpperCase().replace(/[^A-D]/g,"");
   return {question_text:question,options,correct_option:"ABCD".indexOf(answer[0]||""),explanation:value("Explanation"),exam_year:Number(value("Year")||importYear)||null};
  });
 }
 async function importQuestions(e:FormEvent){
  e.preventDefault();
  if(!supabase)return;
  if(!importSubjectId){setError("Choose the subject for this question batch.");return}
  setBusy(true);setError("");
  try{
   const parsed=parseQuestionImport(importText);
   if(!parsed.length)throw new Error("No questions were found in the import.");
   const {data:authData}=await supabase.auth.getUser();
   const createdBy=authData.user?.id;
   const rows=parsed.map((q:any)=>({
    subject_id:importSubjectId,question_text:q.question_text,options:q.options,
    correct_option:q.correct_option,explanation:q.explanation||'',
    exam_type:'PRACTICE',exam_year:q.exam_year||null,
    source_label:importSource,published:true,created_by:createdBy
   }));
   const invalid=rows.findIndex((q:any)=>!q.question_text||!Array.isArray(q.options)||q.options.length!==4||q.options.some((o:any)=>!String(o||"").trim())||![0,1,2,3].includes(q.correct_option));
   if(invalid>=0)throw new Error("Question "+(invalid+1)+" is incomplete. Each question needs its text, four options (A–D), and a valid answer.");
   const {error:insertError}=await supabase.from("questions").insert(rows);
   if(insertError)throw insertError;
   setNotice("Successfully imported and published "+rows.length+" questions. They will be available after the next content sync. Bundling them into a new installable app requires a new app build.");
   setImportText("");setImportFileName("");await refreshAdminData();
  }catch(err){
   setError(err instanceof Error?err.message:"Import failed. Check the file format and try again.");
  }finally{setBusy(false)}
 }
 async function saveNote(e:FormEvent){
  e.preventDefault();if(!supabase)return;setBusy(true);
  const {error:e1}=await supabase.from("study_notes").insert({...nForm,published:true,created_by:(await supabase.auth.getUser()).data.user?.id});
  if(e1)setError(e1.message);else{setNotice("Study note published.");setNForm({...nForm,title:"",summary:"",content:""});await refresh();await refreshAdminData()}setBusy(false);
 }
 const current=questions[index];
 return <div className={darkMode?"fp-shell fp-dark":"fp-shell"}>
  <aside className={mobile?"fp-sidebar open":"fp-sidebar"}><div className="fp-brand"><span className="fp-logo"><GraduationCap/></span>Future<span>Path</span><button className="fp-close" onClick={()=>setMobile(false)}><X/></button></div><small className="fp-side-label">LEARNING SPACE</small>
   <nav>{nav.map(([id,label,Icon])=><button key={id} className={page===id?"fp-nav active":"fp-nav"} onClick={()=>go(id)}><Icon size={18}/>{label}</button>)}</nav>
   {profile?.role==="admin"&&<button className={page==="admin"?"fp-nav active":"fp-nav"} onClick={()=>go("admin")}><ShieldCheck size={18}/>Admin dashboard</button>}
   <div className="fp-side-bottom"><div className="fp-side-tip"><Target/><b>Keep moving forward</b><p>Consistent practice builds confidence.</p></div><button className="fp-nav" onClick={()=>supabase?.auth.signOut()}><LogOut size={18}/>Sign out</button></div>
  </aside>{mobile&&<button className="fp-scrim" onClick={()=>setMobile(false)}/>}
  <main className="fp-main"><header className="fp-topbar"><button className="fp-menu" onClick={()=>setMobile(true)}><Menu/></button><div><small>YOUR LEARNING SPACE</small><b>{page==="dashboard"?"Dashboard":page==="study"?"Study centre":page==="quiz"?"Take a Quiz":page==="exam"?"Take UTME Exam":page==="challenges"?"Special CBT challenges":page==="challenge-play"?"Special CBT challenge":page==="news"?"News & updates":page==="community"?"Student community":page==="settings"?"Settings":page==="personal"?"Personal space":page==="calendar"?"Study calendar":page==="saved"?"Saved resources":page==="notifications"?"Notifications":page==="admissions"?"Admission guidance":page==="past"?"Question bank":page==="progress"?"My progress":"Admin dashboard"}</b></div><div className="fp-user"><span>{(profile?.full_name||"S")[0].toUpperCase()}</span><div><b>{profile?.full_name||"Student"}</b><small>{profile?.role==="admin"?"Administrator":"UTME Candidate"}</small></div></div></header>
   <div className="fp-content">
    <div className="fp-offline-tools"><span className={isOnline?"fp-online":"fp-offline"}>{isOnline?"● Online — learning library included with the app":"● Offline — learning library available on this device"}</span><span>{questionBankCount} questions saved · {offlineLastSync?`Last sync ${new Date(offlineLastSync).toLocaleString()}`:"Using the bundled offline pack"}</span><button className="fp-secondary" disabled={!isOnline||busy} onClick={refreshOfflineLibrary}>{busy?"Updating…":"Refresh offline library"}</button></div>
    {loading&&<p className="fp-loading">Loading your learning space…</p>}
    {error&&<div className="fp-alert error">{error}<button onClick={()=>setError("")}>×</button></div>}{notice&&<div className="fp-alert success">{notice}<button onClick={()=>setNotice("")}>×</button></div>}
    {!loading&&page==="challenges"&&<section className="fp-page"><small>GLOBAL COMPETITION</small><h1>Special CBT challenges.</h1><p>Compete with other FuturePath students. Each challenge allows one attempt only.</p>{specialChallenges.filter(c=>c.published).map(ch=>{const now=Date.now(),start=new Date(ch.starts_at).getTime(),end=new Date(ch.ends_at).getTime(),status=challengeAttemptedIds.includes(ch.id)?"Attempt used":now<start?"Upcoming":now>=end?"Closed":"Open";return <article className="fp-admin-panel" key={ch.id}><div className="fp-admin-panel-head"><div><h2>{ch.title}</h2><p>{ch.description}</p></div><strong>{status}</strong></div><p><b>Schedule:</b> {new Date(ch.starts_at).toLocaleString()} – {new Date(ch.ends_at).toLocaleString()}</p><p><b>Format:</b> {ch.question_count} questions · {ch.duration_minutes} minutes · {ch.points_per_question} point(s) per correct answer</p><button className="fp-primary" disabled={status!=="Open"||busy} onClick={()=>startSpecialChallenge(ch)}>{status==="Attempt used"?"Attempt already used":status==="Upcoming"?"Not open yet":status==="Closed"?"Challenge closed":"Join challenge"}</button><button className="fp-secondary" onClick={()=>loadChallengeLeaderboard(ch)}>View leaderboard</button>{challengeLeaderboard.length>0&&activeChallenge?.id===ch.id&&<div className="fp-review-list"><h3>Leaderboard</h3>{challengeLeaderboard.map(row=><p key={row.rank}><b>#{row.rank} {row.student_name}</b> — {row.points_earned} points · {row.score_percent}% · {row.duration_seconds}s</p>)}</div>}</article>})}{!specialChallenges.some(c=>c.published)&&<p className="fp-empty">There are no published challenges at the moment. Check back soon.</p>}</section>}
    {!loading&&page==="challenge-play"&&<section className="fp-page"><small>SPECIAL CBT CHALLENGE</small><h1>{activeChallenge?.title||"Challenge"}</h1>{challengeResult?<article className="fp-result"><Trophy size={40}/><small>CHALLENGE SUBMITTED</small><h2>{challengeResult.points_earned} points</h2><p>{challengeResult.correct_answers} of {challengeResult.total_questions} correct · {challengeResult.score_percent}%</p><p>Your one attempt has been recorded. Check the leaderboard to see your position.</p><button className="fp-primary" onClick={()=>{setChallengeResult(null);setChallengeQuestions([]);go("challenges")}}>Back to challenges</button></article>:<article className="fp-question-card"><div><b>Question {challengeIndex+1} of {challengeQuestions.length}</b><strong>{String(Math.floor(challengeSecondsLeft/60)).padStart(2,"0")}:{String(challengeSecondsLeft%60).padStart(2,"0")}</strong></div><div className="fp-progress-track"><span style={{width:((challengeIndex+1)/Math.max(1,challengeQuestions.length)*100)+"%"}}/></div><h2>{challengeQuestions[challengeIndex]?.question_text}</h2><div className="fp-options">{(challengeQuestions[challengeIndex]?.options||[]).map((o:string,i:number)=><button key={i} className={challengeAnswers[challengeQuestions[challengeIndex].id]===i?"chosen":""} onClick={()=>setChallengeAnswers(v=>({...v,[challengeQuestions[challengeIndex].id]:i}))}><b>{letter(i)}</b>{o}</button>)}</div><div className="fp-question-actions"><button className="fp-secondary" disabled={!challengeIndex} onClick={()=>setChallengeIndex(i=>i-1)}>Previous</button>{challengeIndex<challengeQuestions.length-1?<button className="fp-primary" onClick={()=>setChallengeIndex(i=>i+1)}>Next question</button>:<button className="fp-primary" disabled={busy} onClick={submitSpecialChallenge}>{busy?"Submitting…":"Submit challenge"}</button>}</div></article>}</section>}
    {!loading&&page==="dashboard"&&<><section className="fp-welcome"><div><small>YOUR FUTURE STARTS HERE</small><h1>Welcome back, {profile?.full_name?.split(" ")[0]||"Student"}.</h1><p>Make every study session count. Your next step starts here.</p></div><GraduationCap size={54}/></section>
     <section className="fp-reminder-panel"><div className="fp-reminder-copy"><Bell/><div><b>Daily study reminder</b><p>Choose a time to get a gentle nudge to practise.</p></div></div><div className="fp-reminder-controls"><input aria-label="Daily reminder time" type="time" value={reminderTime} onChange={e=>setReminderTime(e.target.value)}/><button className="fp-primary" onClick={enableStudyReminder}>{reminderEnabled?"Reminder enabled":"Enable reminder"}</button>{reminderEnabled&&<button className="fp-secondary" onClick={()=>{setReminderEnabled(false);setNotice("Daily study reminder turned off.")}}>Turn off</button>}</div></section>
     {<section className="fp-announcements"><div className="fp-section-head"><div><h2>News & announcements</h2><p>Admission alerts, examination updates and student notices.</p></div><button className="fp-text-link" onClick={()=>go("news")}>View all <ChevronRight size={15}/></button></div>{announcements.slice(0,3).map(a=><article key={a.id}><small className="fp-news-category">{a.category||"General"}</small><b>{a.title}</b>{a.image_path&&<img className="fp-announcement-poster" src={supabase?.storage.from("study-resources").getPublicUrl(a.image_path).data.publicUrl} alt="Announcement poster"/>}<p>{a.message}</p><small>{new Date(a.created_at).toLocaleDateString()}</small></article>)}{!announcements.length&&<p className="fp-empty">New announcements will appear here when published.</p>}</section>}
     <section className="fp-encouragement"><div><small> A LITTLE REMINDER </small><h2>{dailyEncouragement.quote}</h2><p>{dailyEncouragement.tag} · A new encouragement each day</p></div><span>✦</span></section>
     <section className="fp-quick-links"><button onClick={()=>go("past")}><ClipboardList/><b>Past questions</b><small>Practise by subject</small></button><button onClick={()=>go("study")}><FileText/><b>Study materials</b><small>Topics and notes</small></button><button onClick={()=>go("exam")}><GraduationCap/><b>Full UTME CBT</b><small>180-question simulation</small></button><button onClick={()=>go("community")}><Headphones/><b>Get support</b><small>Ask FuturePath for help</small></button></section><section className="fp-hero"><span>YOUR NEXT STEP</span><h2>Prepare with purpose.<br/>Progress with confidence.</h2><p>Practise UTME-style questions, revise key topics and follow your improvement.</p><button onClick={()=>startQuiz()}>Start a quick quiz <ChevronRight size={16}/></button></section>
     <section className="fp-stat-grid"><article><Trophy/><small>Average score</small><strong>{score(avg)}%</strong><em>Across your attempts</em></article><article><CheckCircle2/><small>Questions attempted</small><strong>{count}</strong><em>Keep practising</em></article><article><Activity/><small>Practice sessions</small><strong>{attempts.length}</strong><em>Your learning activity</em></article></section>
     <section className="fp-student-insight"><div className="fp-section-head"><div><h2>Your next best step</h2><p>Small, focused practice helps you improve.</p></div></div><div className="fp-insight-grid"><article><small>RECENT AVERAGE</small><strong>{score(recentAverage)}%</strong><p>Based on your latest five sessions</p></article><article><small>BEST SCORE</small><strong>{score(bestScore)}%</strong><p>Your highest recorded result</p></article><article><small>STUDY STREAK</small><strong>{studyStreak} day{studyStreak===1?"":"s"}</strong><p>Days with at least one completed session</p></article></div>{weakestSubject?<div className="fp-focus-card"><div><small>SUBJECT TO FOCUS ON</small><h3>{weakestSubject.name}</h3><p>Your current average is {score(weakestSubject.average)}% across {weakestSubject.sessions} session(s). Review a topic, then try a short quiz.</p></div><button className="fp-primary" onClick={()=>{setSubjectId(weakestSubject.id);go("study")}}>Study this subject</button><button className="fp-secondary" onClick={()=>startQuiz("quiz",weakestSubject.id,null,10,10)}>Practise now</button></div>:<p className="fp-empty">Complete a few practice sessions to get a subject-specific study recommendation.</p>}</section>
     <div className="fp-section-head"><div><h2>Explore your subjects</h2><p>Choose a subject to study or practise.</p></div></div><section className="fp-subject-grid">{subjects.map(s=><article key={s.id}><BookOpen/><h3>{s.name}</h3><p>{s.description}</p><div><button onClick={()=>{setSubjectId(s.id);go("study")}}>Study notes</button><button onClick={()=>{setSubjectId(s.id);startQuiz("quiz",s.id)}}>Take quiz</button></div></article>)}</section>
     <section className="fp-latest"><h2>Recent practice</h2>{attempts.slice(0,5).map(a=><div className="fp-attempt-row" key={a.id}><div><b>{subjectName(a.subject_id)} practice</b><small>{new Date(a.started_at).toLocaleDateString()}</small></div><strong>{score(Number(a.score_percent))}%</strong></div>)}{!attempts.length&&<p className="fp-empty">Your completed quizzes and scores will appear here.</p>}</section></>}
    {!loading&&page==="study"&&<section className="fp-page"><small>STUDY CENTRE</small><h1>Build your understanding.</h1><p>One organised place for your revision resources and practice.</p><div className="fp-resource-grid"><button onClick={()=>go("past")}><ClipboardList/><b>Past questions</b><small>{questionBankCount} questions saved for practice</small></button><article><FileText/><b>Study notes & topics</b><small>{notes.length} notes · {topics.length} topic areas available</small></article><article><Download/><b>Offline library</b><small>Refresh your library to save available notes and questions on this device.</small></article><article><BookOpen/><b>Syllabus & lesson library</b><small>{resources.filter(r=>r.category==="Syllabus"||r.category==="Brochure"||r.category==="Admissions guide").length} verified documents available</small></article></div><div className="fp-section-head"><div><h2>Downloadable resources & lessons</h2><p>Open or download published materials uploaded by FuturePath administrators.</p></div></div><div className="fp-resource-category-grid">{["All","PDF","Video lesson","Syllabus","Novel","Brochure","Admissions guide","Other"].map(category=><button type="button" key={category} className={resourceFilter===category?"selected":""} onClick={()=>setResourceFilter(category)}><b>{category==="All"?"All resources":category==="Video lesson"?"Video lessons":category==="Brochure"?"JAMB brochures & guides":category==="Syllabus"?"JAMB / WAEC syllabuses":category==="Admissions guide"?"JAMB Direct Entry & admissions":category==="Novel"?"Recommended novels":category}</b><small>{category==="All"?resources.length:resources.filter(r=>r.category===category).length} available</small></button>)}</div><div className="fp-resource-list">{resources.filter(r=>resourceFilter==="All"||r.category===resourceFilter).map(r=><article key={r.id}><div><small className="fp-news-category">{r.category}</small><h3>{r.title}</h3><p>{r.description||r.file_name}</p><small>{r.subject_id?subjectName(r.subject_id):"All subjects"} · {(r.file_size/1024/1024).toFixed(1)} MB</small></div><div className="fp-resource-actions"><button className="fp-secondary" onClick={()=>toggleSavedResource(r.id)}><Bookmark size={15}/>{savedResourceIds.includes(r.id)?"Saved":"Save"}</button><a className="fp-primary fp-resource-download" href={resourceUrl(r)} target="_blank" rel="noreferrer" download={r.file_name}><Download size={15}/> Open / download</a></div></article>)}{!resources.length&&<p className="fp-empty">Study PDFs, syllabuses, novels, brochures and video lessons will appear here when the FuturePath team uploads them.</p>}{resources.length>0&&!resources.some(r=>resourceFilter==="All"||r.category===resourceFilter)&&<p className="fp-empty">No resources in this category yet. Choose another category or check back later.</p>}</div><div className="fp-filter-row"><label><Search/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search notes or topics"/></label><select value={subjectId} onChange={e=>setSubjectId(e.target.value)}><option value="">All subjects</option>{subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>{activeNote?<article className="fp-note-reader"><button onClick={()=>setActiveNote(null)}>← All study materials</button><small>{subjectName(activeNote.subject_id)}</small><h2>{activeNote.title}</h2><p>{activeNote.summary}</p><div className="fp-note-content">{activeNote.content.split("\n").map((line,i)=>line.startsWith("## ")?<h3 key={i}>{line.slice(3)}</h3>:line.startsWith("- ")?<p key={i}>• {line.slice(2).replace(/\*\*/g,"")}</p>:line?<p key={i}>{line.replace(/\*\*/g,"")}</p>:null)}</div><button className="fp-primary" onClick={()=>startQuiz("quiz",activeNote.subject_id)}>Practise this subject</button></article>:activeTopic?<article className="fp-note-reader"><button onClick={()=>setActiveTopic(null)}>← All topics</button><small>{subjectName(activeTopic.subject_id)} · TOPIC</small><h2>{activeTopic.title}</h2><p>{activeTopic.description}</p><h3>Study materials</h3>{visibleNotes.length?visibleNotes.map(n=><article key={n.id}><b>{n.title}</b><p>{n.summary}</p><button onClick={()=>setActiveNote(n)}>Read this note <ChevronRight size={15}/></button></article>):<p className="fp-empty">The topic has been added to the FuturePath syllabus map. Full lesson notes and topic-specific questions are being prepared and will be added in stages.</p>}<button className="fp-primary" onClick={()=>startQuiz("quiz",activeTopic.subject_id)}>Practise this subject</button></article>:<><div className="fp-section-head"><div><h2>{subjectId?subjectName(subjectId)+" topics":"All UTME subjects and topics"}</h2><p>{subjects.length} subjects · {topics.length} syllabus topic areas</p></div></div><div className="fp-topic-grid">{visibleTopics.map(t=><article key={t.id}><small>{subjectName(t.subject_id)}</small><h3>{t.title}</h3><p>{t.description}</p><button onClick={()=>setActiveTopic(t)}>Open topic <ChevronRight size={15}/></button></article>)}{!visibleTopics.length&&<p className="fp-empty">No topics match this search.</p>}</div><div className="fp-section-head"><div><h2>Available study notes</h2><p>Read downloaded notes offline.</p></div></div><div className="fp-note-grid">{visibleNotes.map(n=><article key={n.id}><small>{subjectName(n.subject_id)}</small><h3>{n.title}</h3><p>{n.summary}</p><button onClick={()=>setActiveNote(n)}>Read notes <ChevronRight size={15}/></button></article>)}{!visibleNotes.length&&<p className="fp-empty">More complete lesson notes are being added topic by topic.</p>}</div></>}</section>}
    {!loading&&page==="exam"&&<section className="fp-page"><small>FULL CBT SIMULATION</small><h1>Take UTME Exam.</h1><p>One combined four-subject examination, just like the UTME.</p><article className="fp-quiz-start"><h2>Choose your subjects</h2><p>Use of English is compulsory (60 questions). Select exactly three other subjects (40 questions each).</p><label>Compulsory subject<input readOnly value={subjects.find(s=>s.name.toLowerCase().includes("use of english"))?.name||"Use of English"}/></label><div className="fp-topic-grid">{subjects.filter(s=>!s.name.toLowerCase().includes("use of english")).map(s=><label key={s.id} className="fp-admin-panel"><input type="checkbox" checked={selectedExamSubjects.includes(s.id)} disabled={!selectedExamSubjects.includes(s.id)&&selectedExamSubjects.length>=3} onChange={e=>setSelectedExamSubjects(v=>e.target.checked?[...v,s.id]:v.filter(id=>id!==s.id))}/>{s.name}</label>)}</div><p>{selectedExamSubjects.length} of 3 additional subjects selected.</p><div className="fp-library-note"><b>Exam format</b><p>180 questions · 2 hours · 60 English + 40 in each of your three selected subjects.</p></div><button className="fp-primary" disabled={busy||selectedExamSubjects.length!==3} onClick={startFullExam}>{busy?"Preparing exam…":"Start UTME Exam"}</button></article><p>The exam starts only when the question bank contains enough questions for every selected subject.</p></section>}
    {!loading&&page==="quiz"&&<section className="fp-page"><small>{isFullExam?"UTME COMPUTER-BASED TEST":"PRACTICE ARENA"}</small><h1>{isFullExam?"Your UTME examination.":"Challenge your knowledge."}</h1><p>{isFullExam?"180 questions · 2 hours · Four subjects in one sitting.":"Randomised questions and recorded progress."}</p>{result?<article className="fp-result"><Trophy size={40}/><small>QUIZ COMPLETED</small><h2>{score(result.score_percent)}%</h2><p>You answered {result.correct_answers} out of {result.total_questions} questions correctly.</p><div className="fp-result-encouragement"><b>{result.score_percent>=80?"Excellent progress!":result.score_percent>=60?"You are building a strong foundation.":result.score_percent>=40?"You are learning — keep going.":"This is a starting point, not the end of your journey."}</b><p>{result.score_percent>=80?"Take a moment to be proud, then review the questions you missed.":result.score_percent>=60?"Review the explanations and practise the topics that challenged you.":result.score_percent>=40?"Every mistake shows you what to work on next. Try another short practice after reviewing.":"Do not be discouraged by one result. Study the explanations, choose one topic and try again."}</p><span>“{result.score_percent>=80?"Your effort is turning into progress.":result.score_percent>=60?"Consistency matters more than one score.":result.score_percent>=40?"Improvement begins when you keep trying.":"You can grow from where you are today."}”</span></div><button className="fp-primary" onClick={()=>startQuiz()}>Try another quiz</button><button onClick={()=>go("progress")}>View progress</button><div className="fp-review-list">{questions.map((q,i)=><article key={q.id}><b>{i+1}. {q.question_text}</b><p className="fp-review-status">{reviews[q.id]&&answers[q.id]===reviews[q.id].correct_option?"Correct":"Review this answer"}</p><p>Correct answer: {letter(reviews[q.id]?.correct_option??0)}. {q.options[reviews[q.id]?.correct_option??0]}</p><small>{reviews[q.id]?.explanation||"No explanation has been added yet."}</small></article>)}</div></article>:!started?<div className="fp-quiz-start"><Brain size={34}/><h2>Ready for a quick challenge?</h2><p>Choose a subject and begin a fresh set of random questions.</p><label>Subject<select value={subjectId} onChange={e=>setSubjectId(e.target.value)}>{subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><div className="fp-quiz-settings"><label>Number of questions<select value={quizQuestionCount} onChange={e=>setQuizQuestionCount(Number(e.target.value))}>{[5,10,15,20,25,30,40,50,60,80,100,150,200].map(n=><option key={n} value={n}>{n} questions</option>)}</select></label><label>Time limit<select value={quizDurationMinutes} onChange={e=>setQuizDurationMinutes(Number(e.target.value))}>{[5,10,15,20,25,30,40,45,60,90,120,180].map(n=><option key={n} value={n}>{n} minutes</option>)}</select></label></div><button className="fp-primary" disabled={busy} onClick={()=>startQuiz("quiz",subjectId,null,quizQuestionCount,quizDurationMinutes)}>Start custom quiz</button><button className="fp-secondary" disabled={busy} onClick={()=>startQuiz("mock")}>40-question · 40-minute mock</button></div>:current?<article className="fp-question-card"><div><b>{subjectName(current.subject_id)} · {current.topic_title||"General"}</b><strong>{index+1} / {questions.length}</strong></div><div className="fp-progress-track"><span style={{width:((index+1)/questions.length*100)+"%"}}/></div><div className="fp-exam-meta"><span>{isFullExam?"UTME time remaining":"Time remaining"}</span><strong>{String(Math.floor(secondsLeft/60)).padStart(2,"0")}:{String(secondsLeft%60).padStart(2,"0")}</strong></div><button type="button" className={"fp-flag-question "+(flagged[current.id]?"selected":"")} onClick={()=>setFlagged(v=>({...v,[current.id]:!v[current.id]}))}>{flagged[current.id]?"★ Marked for review":"☆ Mark for review"}</button><h2>{current.question_text}</h2><div className="fp-options">{current.options.map((o,i)=><button key={i} className={answers[current.id]===i?"chosen":""} onClick={()=>setAnswers(a=>({...a,[current.id]:i}))}><b>{letter(i)}</b>{o}</button>)}</div><div className="fp-question-actions"><button className="fp-secondary" disabled={!index} onClick={()=>setIndex(i=>i-1)}>Previous</button>{index<questions.length-1?<button className="fp-primary" onClick={()=>setIndex(i=>i+1)}>Next question</button>:null}<button className="fp-primary" disabled={busy} onClick={confirmSubmitQuiz}>{busy?"Submitting…":"Submit test"}</button></div><div className="fp-question-palette"><div><b>Question navigator</b><span>{Object.keys(answers).filter(id=>questions.some(q=>q.id===id)).length} of {questions.length} answered</span></div><div>{questions.map((q,i)=><button type="button" key={q.id} className={(i===index?"current ":"")+(answers[q.id]!==undefined?"answered ":"unanswered ")+(flagged[q.id]?"flagged":"")} aria-label={"Go to question "+(i+1)} onClick={()=>setIndex(i)}>{i+1}</button>)}</div><small>Filled numbers are answered, outlined numbers are unanswered, and a star marks a question for review. Answers and review flags save automatically on this device.</small></div></article>:null}</section>}
    {!loading&&page==="past"&&<section className="fp-page"><small>UTME QUESTION BANK</small><h1>Practise by subject.</h1><p>Choose any of the 25 UTME subjects and practise the questions currently available in FuturePath. Current question bank: {questionBankCount} questions across {subjects.length} subjects.</p><div className="fp-past-filter"><label>Subject<select value={pastSubject||subjectId} onChange={e=>{setPastSubject(e.target.value);setSubjectId(e.target.value)}}>{subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><button className="fp-primary" onClick={()=>startQuiz("quiz",pastSubject||subjectId)}>Practise questions</button></div><div className="fp-library-note"><BookOpen/><div><b>Question bank status</b><p>The current bank contains original UTME-style practice questions with answers and explanations. These are not historical JAMB past questions. Verified year-labelled JAMB papers will appear separately when authorised source papers are available.</p></div></div></section>}
    {!loading&&page==="progress"&&<section className="fp-page"><small>YOUR PERFORMANCE</small><h1>See how far you've come.</h1><p>Understand your progress and decide what to work on next.</p><section className="fp-stat-grid"><article><Trophy/><small>Overall average</small><strong>{score(avg)}%</strong></article><article><CheckCircle2/><small>Questions in sessions</small><strong>{count}</strong></article><article><Activity/><small>Sessions completed</small><strong>{attempts.length}</strong></article></section><section className="fp-student-insight"><div className="fp-insight-grid"><article><small>RECENT AVERAGE</small><strong>{score(recentAverage)}%</strong><p>Latest five sessions</p></article><article><small>BEST SCORE</small><strong>{score(bestScore)}%</strong><p>Personal best so far</p></article><article><small>STUDY STREAK</small><strong>{studyStreak} day{studyStreak===1?"":"s"}</strong><p>Consecutive active days</p></article></div></section><section className="fp-latest"><h2>Subject performance</h2>{subjectPerformance.map(sub=><div className="fp-subject-performance" key={sub.id}><div><b>{sub.name}</b><span>{sub.sessions} session{sub.sessions===1?"":"s"} · {sub.questions} questions</span></div><strong>{score(sub.average)}%</strong><div className="fp-performance-track"><span style={{width:Math.max(0,Math.min(100,sub.average))+"%"}}/></div><button className="fp-secondary" onClick={()=>{setSubjectId(sub.id);go("study")}}>Review subject</button></div>)}{!subjectPerformance.length&&<p className="fp-empty">Complete your first quiz to see how you're doing in each subject.</p>}</section><section className="fp-latest"><h2>Score history</h2>{recentAttempts.map(a=><div className="fp-attempt-row" key={a.id}><div><b>{subjectName(a.subject_id)} · {a.mode}</b><small>{new Date(a.started_at).toLocaleString()} · {a.correct_answers}/{a.total_questions} correct</small></div><strong>{score(Number(a.score_percent))}%</strong></div>)}{!attempts.length&&<p className="fp-empty">Complete your first quiz to start seeing your growth.</p>}</section></section>}
    {!loading&&page==="news"&&<section className="fp-page"><small>STUDENT NOTICEBOARD</small><h1>News & updates.</h1><p>Important announcements from FuturePath. Check categories to find the updates that matter to you.</p><div className="fp-news-filter-row">{["All","General","JAMB/UTME","Admissions","Scholarships","Events","Platform"].map(c=><button key={c} className={resourceFilter===c?"selected":""} onClick={()=>setResourceFilter(c)}>{c}</button>)}</div><div className="fp-news-list">{announcements.filter(a=>resourceFilter==="All"||a.category===resourceFilter).map(a=><article key={a.id}><div><small className="fp-news-category">{a.category||"General"}</small><small>{new Date(a.created_at).toLocaleDateString()}</small></div><h2>{a.title}</h2>{a.image_path&&<img className="fp-announcement-poster" src={supabase?.storage.from("study-resources").getPublicUrl(a.image_path).data.publicUrl} alt="Announcement poster"/>}<p>{a.message}</p></article>)}{!announcements.length&&<p className="fp-empty">There are no published announcements yet. Check back for examination, admission and platform updates.</p>}</div><button className="fp-secondary" onClick={()=>go("dashboard")}>Back to Home</button></section>}
    {!loading&&page==="community"&&<section className="fp-page"><small>STUDENT SUPPORT</small><h1>Community & support.</h1><p>Need help using FuturePath or have a question about your learning resources? Send the team a support request and track the response here.</p><article className="fp-admin-panel"><h2>Student discussion board</h2><p>Ask study questions, share preparation tips and discuss admissions. Keep posts respectful and never share private information.</p><form className="fp-admin-form" onSubmit={createCommunityPost}><label>Discussion title<input required minLength={5} maxLength={140} value={communityForm.title} onChange={e=>setCommunityForm(v=>({...v,title:e.target.value}))} placeholder="What would you like to discuss?"/></label><label>Category<select value={communityForm.category} onChange={e=>setCommunityForm(v=>({...v,category:e.target.value}))}>{["General","Study help","UTME preparation","Admissions"].map(c=><option key={c}>{c}</option>)}</select></label><label>Your post<textarea required minLength={10} maxLength={3000} rows={4} value={communityForm.body} onChange={e=>setCommunityForm(v=>({...v,body:e.target.value}))} placeholder="Share your question or helpful advice."/></label><button className="fp-primary" disabled={busy}>Publish discussion</button></form><div className="fp-discussion-list">{communityPosts.map(p=><article key={p.id}><small className="fp-news-category">{p.category}</small><h3>{p.title}</h3><p>{p.body}</p><small>{new Date(p.created_at).toLocaleString()}</small><div className="fp-comment-list">{(communityComments[p.id]||[]).map(c=><p key={c.id}>{c.body}<small>{new Date(c.created_at).toLocaleString()}</small></p>)}</div><form onSubmit={e=>{e.preventDefault();void addCommunityComment(p.id)}}><input value={commentDrafts[p.id]||""} onChange={e=>setCommentDrafts(v=>({...v,[p.id]:e.target.value}))} placeholder="Write a reply…" maxLength={1200}/><button className="fp-secondary" disabled={busy||!(commentDrafts[p.id]||"").trim()}>Reply</button></form></article>)}{!communityPosts.length&&<p className="fp-empty">No discussions yet. Start a helpful conversation for other students.</p>}</div></article><div className="fp-community-grid"><article className="fp-admin-panel"><h2>Contact FuturePath support</h2><form className="fp-admin-form" onSubmit={submitSupportRequest}><label>What do you need help with?<input required minLength={3} maxLength={120} value={supportForm.subject} onChange={e=>setSupportForm(v=>({...v,subject:e.target.value}))} placeholder="e.g. My practice result is not syncing"/></label><label>Describe the issue<textarea required minLength={10} maxLength={2000} rows={5} value={supportForm.message} onChange={e=>setSupportForm(v=>({...v,message:e.target.value}))} placeholder="Tell us what happened and what you expected."/></label><button className="fp-primary" disabled={busy}>{busy?"Sending…":"Send support request"}</button></form></article><article className="fp-admin-panel"><h2>Helpful guidance</h2><div className="fp-help-item"><BookOpen/><div><b>Study resources</b><p>Open Study centre for topics and downloaded learning content.</p></div></div><div className="fp-help-item"><Brain/><div><b>CBT and results</b><p>Your practice is saved on this device and pending attempts sync when you reconnect.</p></div></div><div className="fp-help-item"><Bell/><div><b>Announcements</b><p>Check News & updates for important platform notices.</p></div></div></article></div><article className="fp-admin-panel"><div className="fp-admin-panel-head"><div><h2>Your support requests</h2><p>Only you and authorised FuturePath administrators can view your requests.</p></div><button className="fp-secondary" onClick={()=>loadSupportRequests()}>Refresh</button></div>{supportRequests.map(r=><div className="fp-support-ticket" key={r.id}><div><b>{r.subject}</b><small>{new Date(r.created_at).toLocaleString()}</small></div><span className={"fp-ticket-status "+r.status}>{r.status.replace("_"," ")}</span><p>{r.message}</p>{r.admin_reply&&<div className="fp-support-reply"><b>FuturePath support reply</b><p>{r.admin_reply}</p></div>}</div>)}{!supportRequests.length&&<p className="fp-empty">You haven't sent a support request yet.</p>}</article></section>}
    {!loading&&page==="settings"&&<section className="fp-page"><small>YOUR PREFERENCES</small><h1>Settings.</h1><p>Choose how FuturePath looks and how you receive study reminders and updates.</p>
      <article className="fp-settings-card"><div className="fp-settings-heading"><div><h2>Appearance</h2><p>Choose a comfortable reading theme.</p></div></div><div className="fp-settings-option"><div><b>Dark mode</b><small>Use a darker interface in low-light environments.</small></div><button className={darkMode?"fp-toggle active":"fp-toggle"} role="switch" aria-checked={darkMode} onClick={()=>{setDarkMode(v=>{localStorage.setItem("fp-dark-mode",String(!v));return !v})}}><span/></button></div></article>
      <article className="fp-settings-card"><div className="fp-settings-heading"><div><h2>Notifications</h2><p>Control study reminders and FuturePath announcements.</p></div></div><div className="fp-settings-option"><div><b>App notifications</b><small>Allow in-app announcement and study reminder messages.</small></div><button className={notificationsEnabled?"fp-toggle active":"fp-toggle"} role="switch" aria-checked={notificationsEnabled} onClick={()=>{setNotificationsEnabled(v=>{localStorage.setItem("fp-notifications-enabled",String(!v));return !v})}}><span/></button></div><div className="fp-settings-option"><div><b>Daily study reminder</b><small>{reminderEnabled?"Reminder is enabled at "+reminderTime:"Set a daily time to receive a gentle study nudge."}</small></div><button className="fp-secondary" onClick={()=>{if(reminderEnabled){setReminderEnabled(false);localStorage.setItem("fp-reminder-enabled","false");setNotice("Daily reminder turned off.")}else{setReminderEnabled(true);localStorage.setItem("fp-reminder-time",reminderTime);void enableStudyReminder()}}}>{reminderEnabled?"Turn off":"Set reminder"}</button></div><label className="fp-settings-time">Reminder time<input type="time" value={reminderTime} onChange={e=>{setReminderTime(e.target.value);localStorage.setItem("fp-reminder-time",e.target.value)}}/></label></article>
      <article className="fp-settings-card"><div className="fp-settings-heading"><div><h2>App updates</h2><p>Check whether a newer FuturePath version is available.</p></div></div><button className="fp-primary" onClick={async()=>{if(!navigator.onLine){setError("Connect to the internet to check for updates.");return}try{const registration=await navigator.serviceWorker?.getRegistration();if(registration){await registration.update();setNotice(registration.waiting||registration.installing?"An update is being prepared. Reopen FuturePath shortly.":"You're using the latest available app version.")}else{setNotice("FuturePath is up to date. Refresh the page to load the latest version.")}}catch(e){setError(e instanceof Error?e.message:"Could not check for updates.")}}}>Check for updates</button></article>
      <article className="fp-settings-card"><div className="fp-settings-heading"><div><h2>Help & information</h2><p>Get assistance and learn about the platform.</p></div></div><div className="fp-settings-links"><button onClick={()=>go("community")}><Headphones/><span><b>Contact FuturePath</b><small>Send a support request or join student discussions.</small></span><ChevronRight/></button><div><BookOpen/><span><b>About FuturePath</b><small>A learning and CBT practice platform for UTME candidates.</small></span></div><div><ShieldCheck/><span><b>Privacy & account safety</b><small>Keep your password private and avoid sharing personal information in discussions.</small></span></div></div></article>
      <p className="fp-settings-version">FuturePath · UTME learning and practice platform</p></section>}

    {!loading&&page==="personal"&&<section className="fp-page"><small>YOUR FUTUREPATH ACCOUNT</small><h1>Personal space.</h1><p>Keep your student details, goals and learning preferences in one place.</p><article className="fp-settings-card"><div className="fp-settings-heading"><h2>Student profile</h2><p>Your profile information is private to your account.</p></div><form className="fp-admin-form" onSubmit={saveStudentProfile}><label>Full name<input required maxLength={100} value={profileDraft.full_name} onChange={e=>setProfileDraft(v=>({...v,full_name:e.target.value}))}/></label><label>Target university<input maxLength={120} value={profileDraft.target_university} onChange={e=>setProfileDraft(v=>({...v,target_university:e.target.value}))} placeholder="e.g. Obafemi Awolowo University"/></label><label>Intended course<input maxLength={120} value={profileDraft.target_course} onChange={e=>setProfileDraft(v=>({...v,target_course:e.target.value}))} placeholder="e.g. Computer Science"/></label><button className="fp-primary" disabled={busy}>{busy?"Saving…":"Save personal profile"}</button></form></article><section className="fp-stat-grid"><article><Trophy/><small>Personal best</small><strong>{score(bestScore)}%</strong></article><article><Activity/><small>Study streak</small><strong>{studyStreak} days</strong></article><article><Bookmark/><small>Saved resources</small><strong>{savedResourceIds.length}</strong></article></section><div className="fp-personal-grid"><button onClick={()=>go("progress")}><Activity/><b>My progress</b><small>Scores and subject mastery</small></button><button onClick={()=>go("saved")}><Bookmark/><b>Saved resources</b><small>Your bookmarked study materials</small></button><button onClick={()=>go("calendar")}><CalendarDays/><b>Study calendar</b><small>Plan your revision sessions</small></button><button onClick={()=>go("challenges")}><Trophy/><b>Challenges & leaderboard</b><small>Join challenges and view rankings</small></button><button onClick={()=>go("admissions")}><GraduationCap/><b>Admission guidance</b><small>Browse admission and Direct Entry resources</small></button><button onClick={()=>go("notifications")}><BellRing/><b>Notifications</b><small>Announcements and reminders</small></button><button onClick={()=>go("community")}><Headphones/><b>Community & support</b><small>Get help and talk with learners</small></button><button onClick={()=>go("settings")}><Settings/><b>Settings</b><small>Appearance and notification preferences</small></button></div><button className="fp-secondary" onClick={()=>supabase?.auth.signOut()}><LogOut size={15}/> Sign out</button></section>}
    {!loading&&page==="saved"&&<section className="fp-page"><small>YOUR LIBRARY</small><h1>Saved resources.</h1><p>Keep useful learning materials close at hand.</p><div className="fp-resource-list">{resources.filter(r=>savedResourceIds.includes(r.id)).map(r=><article key={r.id}><div><small className="fp-news-category">{r.category}</small><h3>{r.title}</h3><p>{r.description}</p></div><div className="fp-resource-actions"><button className="fp-secondary" onClick={()=>toggleSavedResource(r.id)}>Remove</button><a className="fp-primary fp-resource-download" href={resourceUrl(r)} target="_blank" rel="noreferrer"><Download size={15}/> Open</a></div></article>)}{!resources.some(r=>savedResourceIds.includes(r.id))&&<p className="fp-empty">You haven't saved any resources yet. Open Study centre and tap Save on a resource.</p>}</div></section>}
    {!loading&&page==="calendar"&&<section className="fp-page"><small>PLAN YOUR REVISION</small><h1>Study calendar.</h1><p>Set simple study goals and mark them complete as you work through your plan.</p><article className="fp-settings-card"><form className="fp-admin-form" onSubmit={saveCalendarTask}><label>Study goal<input required minLength={3} maxLength={120} value={calendarDraft.title} onChange={e=>setCalendarDraft(v=>({...v,title:e.target.value}))} placeholder="e.g. Revise Organic Chemistry"/></label><label>Study date<input required type="date" value={calendarDraft.date} onChange={e=>setCalendarDraft(v=>({...v,date:e.target.value}))}/></label><button className="fp-primary">Add to study plan</button></form></article><div className="fp-calendar-list">{[...calendarTasks].sort((a,b)=>a.date.localeCompare(b.date)).map(t=><article key={t.id} className={t.done?"done":""}><label><input type="checkbox" checked={t.done} onChange={()=>toggleCalendarTask(t.id)}/><span><b>{t.title}</b><small>{new Date(t.date+"T12:00:00").toLocaleDateString(undefined,{weekday:"short",day:"numeric",month:"short",year:"numeric"})}</small></span></label><button onClick={()=>removeCalendarTask(t.id)} aria-label="Delete study goal"><X size={15}/></button></article>)}{!calendarTasks.length&&<p className="fp-empty">Your study plan is empty. Add a goal to get started.</p>}</div></section>}
    {!loading&&page==="notifications"&&<section className="fp-page"><small>YOUR UPDATES</small><h1>Notifications.</h1><p>Keep up with new announcements, admissions updates and study challenges.</p><div className="fp-notification-list">{announcements.map(a=><article key={a.id}><span><BellRing size={18}/></span><div><small>{a.category} · {new Date(a.created_at).toLocaleString()}</small><b>{a.title}</b><p>{a.message}</p></div><button onClick={()=>go("news")}>Read</button></article>)}{specialChallenges.filter(c=>c.published).map(c=><article key={c.id}><span><Trophy size={18}/></span><div><small>Challenge · {new Date(c.starts_at).toLocaleString()}</small><b>{c.title}</b><p>{c.description}</p></div><button onClick={()=>go("challenges")}>View</button></article>)}{!announcements.length&&!specialChallenges.some(c=>c.published)&&<p className="fp-empty">You're all caught up. New updates will appear here.</p>}</div></section>}
    {!loading&&page==="admissions"&&<section className="fp-page"><small>ADMISSION SUPPORT</small><h1>Admission guidance.</h1><p>Browse verified JAMB brochures, Direct Entry guides, admission notices and university-specific information uploaded by FuturePath administrators.</p><div className="fp-resource-list">{resources.filter(r=>r.category==="Admissions guide"||r.category==="Brochure"||r.category==="Syllabus").map(r=><article key={r.id}><div><small className="fp-news-category">{r.category}</small><h3>{r.title}</h3><p>{r.description}</p><small>{r.subject_id?subjectName(r.subject_id):"All students"}</small></div><a className="fp-primary fp-resource-download" href={resourceUrl(r)} target="_blank" rel="noreferrer"><Download size={15}/> Open guide</a></article>)}{!resources.some(r=>r.category==="Admissions guide"||r.category==="Brochure"||r.category==="Syllabus")&&<p className="fp-empty">Admission guides and brochures will appear here after the FuturePath team uploads verified documents.</p>}</div></section>}
    {!loading&&page==="admin"&&<section className="fp-page fp-admin-page"><small>CONTROL CENTRE</small><h1>Admin dashboard.</h1><p>Monitor student activity, learning performance and published content.</p>{profile?.role!=="admin"?<p className="fp-empty">Admin access is restricted. Assign your account the admin role securely in Supabase first.</p>:<>
      <div className="fp-admin-nav">{([["overview","Overview"],["students","Student activity"],["performance","Performance"],["questions","Question management"],["question","Add manually"],["content","Study content"],["challenges","Special CBT challenge"],["announcements","Announcements"],["support","Student support"],["resources","Resource library"]] as const).map(([id,label])=><button key={id} className={adminTab===id?"selected":""} onClick={()=>{if(id==="question"){setEditingQuestionId(null);setQForm({subject_id:"",question_text:"",a:"",b:"",c:"",d:"",correct_option:"0",explanation:"",exam_type:"UTME",exam_year:""})}setAdminTab(id)}}>{label}</button>)}</div>
      {adminTab==="challenges"&&<><div className="fp-admin-panel"><h2>Create a special CBT challenge</h2><p>Set the global competition schedule, exam format and points. Times use your device's local timezone.</p><form className="fp-admin-form" onSubmit={saveSpecialChallenge}>
<label>Challenge title<input required value={challengeForm.title} onChange={e=>setChallengeForm(v=>({...v,title:e.target.value}))}/></label>
<label>Description<textarea value={challengeForm.description} onChange={e=>setChallengeForm(v=>({...v,description:e.target.value}))}/></label>
<div className="fp-form-grid"><label>Opens<input required type="datetime-local" value={challengeForm.starts_at} onChange={e=>setChallengeForm(v=>({...v,starts_at:e.target.value}))}/></label><label>Closes<input required type="datetime-local" value={challengeForm.ends_at} onChange={e=>setChallengeForm(v=>({...v,ends_at:e.target.value}))}/></label><label>Exam duration (minutes)<input required type="number" min="1" max="240" value={challengeForm.duration_minutes} onChange={e=>setChallengeForm(v=>({...v,duration_minutes:e.target.value}))}/></label><label>Number of questions<input required type="number" min="1" max="200" value={challengeForm.question_count} onChange={e=>setChallengeForm(v=>({...v,question_count:e.target.value}))}/></label><label>Points per correct answer<input required type="number" min="0.01" step="0.01" value={challengeForm.points_per_question} onChange={e=>setChallengeForm(v=>({...v,points_per_question:e.target.value}))}/></label></div>
<label>Subjects included</label><div className="fp-topic-grid">{subjects.map(sub=><label key={sub.id} className="fp-admin-panel"><input type="checkbox" checked={challengeForm.subject_ids.includes(sub.id)} onChange={e=>setChallengeForm(v=>({...v,subject_ids:e.target.checked?[...v.subject_ids,sub.id]:v.subject_ids.filter(id=>id!==sub.id)}))}/>{sub.name}</label>)}</div>
<label><input type="checkbox" checked={challengeForm.published} onChange={e=>setChallengeForm(v=>({...v,published:e.target.checked}))}/> Publish challenge</label><button className="fp-primary" disabled={busy||!challengeForm.subject_ids.length}>{busy?"Saving…":"Save challenge"}</button></form></div>
<article className="fp-admin-panel"><h2>Existing challenges</h2>{specialChallenges.map(ch=><div className="fp-manage-row" key={ch.id}><div><b>{ch.title}</b><small>{new Date(ch.starts_at).toLocaleString()} – {new Date(ch.ends_at).toLocaleString()} · {ch.question_count} questions · {ch.points_per_question} point(s) each · {ch.published?"Published":"Draft"}</small></div><div><button onClick={()=>toggleSpecialChallenge(ch)}>{ch.published?"Unpublish":"Publish"}</button></div></div>)}{!specialChallenges.length&&<p className="fp-empty">No special challenges have been created yet.</p>}</article></>}
      {adminTab==="overview"&&<><section className="fp-stat-grid fp-admin-stats"><article><GraduationCap/><small>Registered students</small><strong>{adminStudents.filter(s=>s.role==="student").length}</strong><em>Student accounts</em></article><article><Activity/><small>Practice attempts</small><strong>{adminAttempts.length}</strong><em>Recorded submissions</em></article><article><Brain/><small>Published questions</small><strong>{adminQuestions.filter(q=>q.published).length}</strong><em>{adminQuestions.length} total in management</em></article><article><BookOpen/><small>Published study notes</small><strong>{adminNotes.filter(n=>n.published).length}</strong><em>{adminNotes.length} notes total</em></article></section>
       <div className="fp-admin-toolbar"><button className="fp-secondary" onClick={()=>refreshAdminData().then(()=>setNotice("Dashboard data refreshed.")).catch(e=>setError(e.message||"Could not refresh admin data."))}>Refresh dashboard data</button></div><div className="fp-admin-overview-grid"><article className="fp-admin-panel"><h2>Recent student activity</h2>{adminAttempts.slice(0,7).map(a=><div className="fp-admin-row" key={a.id}><div><b>{adminStudents.find(s=>s.id===a.user_id)?.full_name||"Student account"}</b><small>{subjectName(a.subject_id)} · {a.mode} · {new Date(a.submitted_at||a.started_at).toLocaleString()}</small></div><strong>{score(Number(a.score_percent))}%</strong></div>)}{!adminAttempts.length&&<p className="fp-empty">Student practice submissions will appear here.</p>}</article>
       <article className="fp-admin-panel"><h2>Question bank by subject</h2>{subjects.map(s=>{const n=adminQuestions.filter(q=>q.subject_id===s.id&&q.published).length;return <div className="fp-admin-subject" key={s.id}><span>{s.name}</span><b>{n}</b></div>})}</article></div>
      </>}
      {adminTab==="resources"&&<><article className="fp-admin-panel"><h2>Upload a study resource</h2><p>Upload verified PDFs, syllabuses, novels, brochures or lesson videos. Maximum file size: 50 MB.</p><form className="fp-admin-form" onSubmit={uploadStudyResource}><label>Resource title<input required minLength={3} maxLength={160} value={resourceForm.title} onChange={e=>setResourceForm(v=>({...v,title:e.target.value}))}/></label><label>Description<textarea value={resourceForm.description} onChange={e=>setResourceForm(v=>({...v,description:e.target.value}))}/></label><div className="fp-form-grid"><label>Category<select value={resourceForm.category} onChange={e=>setResourceForm(v=>({...v,category:e.target.value as StudyResource["category"]}))}>{["PDF","Video lesson","Syllabus","Novel","Brochure","Admissions guide","Other"].map(x=><option key={x}>{x}</option>)}</select></label><label>Subject (optional)<select value={resourceForm.subject_id} onChange={e=>setResourceForm(v=>({...v,subject_id:e.target.value}))}><option value="">All subjects</option>{subjects.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div><label>Select file<input required type="file" accept=".pdf,.mp4,.webm,.doc,.docx,.txt,application/pdf,video/mp4,video/webm" onChange={e=>setResourceFile(e.target.files?.[0]||null)}/></label>{resourceFile&&<small>{resourceFile.name} · {(resourceFile.size/1024/1024).toFixed(2)} MB</small>}<button className="fp-primary" disabled={busy||!resourceFile}>{busy?"Uploading…":"Upload and publish resource"}</button></form></article><article className="fp-admin-panel"><h2>Uploaded resources</h2>{resources.map(r=><div className="fp-manage-row" key={r.id}><div><b>{r.title}</b><small>{r.category} · {r.file_name} · {r.published?"Published":"Draft"}</small></div><div><button onClick={()=>toggleResource(r)}>{r.published?"Unpublish":"Publish"}</button><button className="danger" onClick={()=>deleteResource(r)}>Delete</button></div></div>)}{!resources.length&&<p className="fp-empty">No uploaded resources yet.</p>}</article></>}
      {adminTab==="support"&&<article className="fp-admin-panel"><h2>Student support requests</h2><p>Respond to students and update each request status.</p>{supportRequests.map(r=><form className="fp-support-ticket fp-admin-form" key={r.id} onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const reply=(form.elements.namedItem("reply") as HTMLTextAreaElement).value;const status=(form.elements.namedItem("status") as HTMLSelectElement).value;void updateSupportRequest(r.id,status,reply)}}><b>{r.subject}</b><small>{new Date(r.created_at).toLocaleString()}</small><p>{r.message}</p><label>Status<select name="status" defaultValue={r.status}><option value="open">Open</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select></label><label>Reply<textarea name="reply" rows={3} defaultValue={r.admin_reply} placeholder="Write a helpful response to the student."/></label><button className="fp-primary">Save response</button></form>)}{!supportRequests.length&&<p className="fp-empty">There are no student support requests yet.</p>}</article>}
      {adminTab==="announcements"&&<><article className="fp-admin-panel"><h2>Send an update to students</h2><p>Published announcements appear on student dashboards when they are online.</p><form className="fp-admin-form" onSubmit={saveAnnouncement}><label>Category<select value={announcementForm.category} onChange={e=>setAnnouncementForm(v=>({...v,category:e.target.value}))}>{["General","JAMB/UTME","Admissions","Scholarships","Events","Platform"].map(c=><option key={c}>{c}</option>)}</select></label><label>Announcement title<input required minLength={3} maxLength={120} value={announcementForm.title} onChange={e=>setAnnouncementForm(v=>({...v,title:e.target.value}))}/></label><label>Message<textarea required minLength={5} maxLength={2000} value={announcementForm.message} onChange={e=>setAnnouncementForm(v=>({...v,message:e.target.value}))}/></label><label>Poster image (optional)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setAnnouncementImage(e.target.files?.[0]||null)}/></label>{announcementImage&&<small>Selected poster: {announcementImage.name}</small>}<label><input type="checkbox" checked={announcementForm.published} onChange={e=>setAnnouncementForm(v=>({...v,published:e.target.checked}))}/> Publish immediately</label><button className="fp-primary" disabled={busy}><Send size={16}/> Publish announcement</button></form></article><article className="fp-admin-panel"><h2>Previous announcements</h2>{announcements.map(a=><div className="fp-manage-row" key={a.id}><div><b>{a.title}</b><small>{a.category||"General"} · {new Date(a.created_at).toLocaleString()} · {a.published?"Published":"Draft"}</small><p>{a.message}</p></div><button onClick={()=>toggleAnnouncement(a)}>{a.published?"Unpublish":"Publish"}</button></div>)}{!announcements.length&&<p className="fp-empty">No announcements yet.</p>}</article></>}
      {adminTab==="students"&&<article className="fp-admin-panel"><div className="fp-admin-panel-head"><div><h2>Student accounts</h2><p>Registration details and recent practice activity</p></div><strong>{adminStudents.filter(s=>s.role==="student").length} students</strong></div><div className="fp-admin-table-wrap"><table className="fp-admin-table"><thead><tr><th>Student</th><th>Joined</th><th>Practice sessions</th><th>Average score</th><th>Last activity</th></tr></thead><tbody>{adminStudents.filter(s=>s.role==="student").map(s=>{const list=adminAttempts.filter(a=>a.user_id===s.id);const average=list.length?list.reduce((v,a)=>v+Number(a.score_percent),0)/list.length:0;return <tr key={s.id}><td><b>{s.full_name||"Student"}</b></td><td>{new Date(s.created_at).toLocaleDateString()}</td><td>{list.length}</td><td>{score(average)}%</td><td>{list[0]?new Date(list[0].submitted_at||list[0].started_at).toLocaleDateString():"No attempts yet"}</td></tr>})}</tbody></table></div>{!adminStudents.some(s=>s.role==="student")&&<p className="fp-empty">No student accounts are available to display.</p>}</article>}
      {adminTab==="performance"&&<><section className="fp-stat-grid"><article><Trophy/><small>Overall average</small><strong>{adminAttempts.length?score(adminAttempts.reduce((v,a)=>v+Number(a.score_percent),0)/adminAttempts.length):"0.0"}%</strong><em>Across loaded submissions</em></article><article><CheckCircle2/><small>Questions answered</small><strong>{adminAttempts.reduce((v,a)=>v+Number(a.total_questions||0),0)}</strong><em>Recorded question attempts</em></article><article><Target/><small>Active learners (7 days)</small><strong>{new Set(adminAttempts.filter(a=>Date.now()-new Date(a.submitted_at||a.started_at).getTime()<=7*86400000).map(a=>a.user_id)).size}</strong><em>Students with a recent submission</em></article></section><article className="fp-admin-panel"><h2>Score distribution</h2><p>How students performed across the submissions currently loaded.</p>{[{label:"0–39%",min:0,max:40},{label:"40–59%",min:40,max:60},{label:"60–79%",min:60,max:80},{label:"80–100%",min:80,max:101}].map(b=>{const n=adminAttempts.filter(a=>Number(a.score_percent)>=b.min&&Number(a.score_percent)<b.max).length;const pct=adminAttempts.length?n/adminAttempts.length*100:0;return <div className="fp-score-band" key={b.label}><div><b>{b.label}</b><small>{n} submission{n===1?"":"s"} · {score(pct)}%</small></div><div className="fp-performance-track"><span style={{width:pct+"%"}}/></div></div>})}{!adminAttempts.length&&<p className="fp-empty">Score distribution will appear after students complete practice sessions.</p>}</article><article className="fp-admin-panel"><h2>Performance by subject</h2>{subjects.map(s=>{const list=adminAttempts.filter(a=>a.subject_id===s.id);const average=list.length?list.reduce((v,a)=>v+Number(a.score_percent),0)/list.length:0;return <div className="fp-performance-row" key={s.id}><div><b>{s.name}</b><small>{list.length} attempts · average {score(average)}%</small></div><div className="fp-performance-track"><span style={{width:Math.max(0,Math.min(100,average))+"%"}}/></div></div>})}</article></>}
      {adminTab==="questions"&&<><div className="fp-admin-toolbar"><button className="fp-primary" onClick={()=>{setEditingQuestionId(null);setQForm({subject_id:"",question_text:"",a:"",b:"",c:"",d:"",correct_option:"0",explanation:"",exam_type:"UTME",exam_year:""});setAdminTab("question")}}>Add a question</button><button className="fp-secondary" onClick={()=>setAdminTab("import")}>Bulk import</button></div><article className="fp-admin-panel"><h2>Question library</h2><p>Showing the latest 150 of {adminQuestions.length} questions. Subject totals include the full question bank.</p>{adminQuestions.slice(0,150).map(q=><div className="fp-manage-row" key={q.id}><div><b>{q.question_text}</b><small>{subjectName(q.subject_id)} · {q.exam_type} · {q.published?"Published":"Draft"}</small></div><div><button onClick={()=>editAdminQuestion(q)}>Edit</button><button onClick={()=>toggleQuestion(q)}>{q.published?"Unpublish":"Publish"}</button><button className="danger" onClick={()=>deleteQuestion(q)}>Delete</button></div></div>)}{!adminQuestions.length&&<p className="fp-empty">No questions were returned. Check your admin permissions.</p>}</article></>}
      {adminTab==="content"&&<><div className="fp-admin-toolbar"><button className="fp-primary" onClick={()=>setAdminTab("note")}>Create study note</button><button className="fp-secondary" onClick={()=>setAdminTab("note")}>Add learning material</button></div><article className="fp-admin-panel"><h2>Study notes and learning content</h2>{adminNotes.map(n=><div className="fp-manage-row" key={n.id}><div><b>{n.title}</b><small>{subjectName(n.subject_id)} · {n.published?"Published":"Draft"} · {new Date(n.created_at).toLocaleDateString()}</small></div><div><button onClick={()=>toggleNote(n)}>{n.published?"Unpublish":"Publish"}</button><button className="danger" onClick={()=>deleteNote(n)}>Delete</button></div></div>)}{!adminNotes.length&&<p className="fp-empty">No study notes have been created yet.</p>}</article><article className="fp-admin-panel"><h2>Subject and topic coverage</h2>{subjects.map(s=><div className="fp-admin-row" key={s.id}><div><b>{s.name}</b><small>{topics.filter(t=>t.subject_id===s.id).length} topics · {notes.filter(n=>n.subject_id===s.id&&n.published).length} published notes</small></div></div>)}</article></>}
      {adminTab==="question"&&<form className="fp-admin-form" onSubmit={saveQuestion}><div className="fp-admin-panel-head"><h2>{editingQuestionId?"Edit question":"Publish a question"}</h2><button type="button" className="fp-secondary" onClick={()=>{setEditingQuestionId(null);setAdminTab("questions")}}>Back to question library</button></div><label>Subject<select required value={qForm.subject_id} onChange={e=>setQForm(v=>({...v,subject_id:e.target.value}))}><option value="">Choose subject</option>{subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>Question<textarea required value={qForm.question_text} onChange={e=>setQForm(v=>({...v,question_text:e.target.value}))}/></label><div className="fp-form-grid">{(["a","b","c","d"] as const).map(k=><label key={k}>Option {k.toUpperCase()}<input required value={qForm[k]} onChange={e=>setQForm(v=>({...v,[k]:e.target.value}))}/></label>)}</div><label>Correct answer<select value={qForm.correct_option} onChange={e=>setQForm(v=>({...v,correct_option:e.target.value}))}>{[0,1,2,3].map(i=><option key={i} value={i}>{letter(i)}</option>)}</select></label><label>Explanation<textarea value={qForm.explanation} onChange={e=>setQForm(v=>({...v,explanation:e.target.value}))}/></label><div className="fp-form-grid"><label>Type<select value={qForm.exam_type} onChange={e=>setQForm(v=>({...v,exam_type:e.target.value}))}><option>UTME</option><option>POST_UTME</option><option>PRACTICE</option></select></label><label>Year<input type="number" min="1980" max="2026" value={qForm.exam_year} onChange={e=>setQForm(v=>({...v,exam_year:e.target.value}))}/></label></div><button className="fp-primary" disabled={busy}>{busy?"Saving…":editingQuestionId?"Save question":"Publish question"}</button></form>}
      {adminTab==="import"&&<form className="fp-admin-form" onSubmit={importQuestions}><h2>Bulk import questions</h2><p>Upload a .txt or .json file, or paste a batch below. Only import material you own or are authorised to use.</p><label>Subject<select required value={importSubjectId} onChange={e=>setImportSubjectId(e.target.value)}><option value="">Choose subject</option>{subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><div className="fp-form-grid"><label>Default year<input type="number" min="1980" max="2026" value={importYear} onChange={e=>setImportYear(e.target.value)}/></label><label>Source label<input required value={importSource} onChange={e=>setImportSource(e.target.value)}/></label></div><label>Choose a question file (.txt or .json)<input type="file" accept=".txt,.json,text/plain,application/json" onChange={e=>loadImportFile(e.target.files?.[0])}/></label>{importFileName&&<small>Loaded: {importFileName}</small>}<label>Question batch<textarea required rows={16} value={importText} onChange={e=>setImportText(e.target.value)} placeholder={`Question: Which organelle controls cell activities?\nA: Nucleus\nB: Ribosome\nC: Vacuole\nD: Cell wall\nAnswer: A\nExplanation: The nucleus contains genetic material and controls cell activities.\n---\nQuestion: ...`}/></label><small>Separate each question with a line containing --- . Include Question:, A:, B:, C:, D:, Answer: A/B/C/D and optionally Year: and Explanation:.</small><button className="fp-primary" disabled={busy}>{busy?"Importing…":"Validate and publish batch"}</button></form>}
      {adminTab==="note"&&<form className="fp-admin-form" onSubmit={saveNote}><div className="fp-admin-panel-head"><h2>Publish study notes</h2><button type="button" className="fp-secondary" onClick={()=>setAdminTab("content")}>Back to content</button></div><label>Subject<select required value={nForm.subject_id} onChange={e=>setNForm(v=>({...v,subject_id:e.target.value}))}><option value="">Choose subject</option>{subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>Title<input required value={nForm.title} onChange={e=>setNForm(v=>({...v,title:e.target.value}))}/></label><label>Summary<textarea value={nForm.summary} onChange={e=>setNForm(v=>({...v,summary:e.target.value}))}/></label><label>Full notes<textarea required rows={12} value={nForm.content} onChange={e=>setNForm(v=>({...v,content:e.target.value}))}/></label><button className="fp-primary" disabled={busy}>Publish notes</button></form>}
      <div className="fp-admin-refresh"><button className="fp-secondary" onClick={()=>refreshAdminData().catch(e=>setError(e.message))}>Refresh admin data</button><small>Data shown here is limited by the admin account's database permissions.</small></div>
    </>}</section>}
    <footer className="fp-footer">© 2026 FuturePath <span>Learn with purpose. Prepare with confidence.</span></footer>
   </div>
  </main>
  <nav className="fp-bottom-nav" aria-label="Main navigation"><button className={page==="dashboard"?"active":""} onClick={()=>go("dashboard")}><Home/><span>Home</span></button><button className={page==="study"?"active":""} onClick={()=>go("study")}><BookOpen/><span>Study</span></button><button className={page==="quiz"||page==="exam"?"active":""} onClick={()=>go("exam")}><ClipboardList/><span>Test</span></button><button className={page==="news"?"active":""} onClick={()=>go("news")}><Newspaper/><span>Noticeboard</span></button><button className={page==="personal"||page==="settings"||page==="progress"||page==="saved"||page==="calendar"||page==="notifications"||page==="community"||page==="challenges"||page==="admissions"?"active":""} onClick={()=>go("personal")}><UserRound/><span>Personal</span></button></nav>
 </div>
}
