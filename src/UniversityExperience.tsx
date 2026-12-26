import { useEffect, useMemo, useState } from "react";
import { BookOpen, Building2, CalendarDays, Calculator, CheckCircle2, ChevronRight, ClipboardList, GraduationCap, Laptop, Lightbulb, Map, Presentation, Search, ShieldCheck, Sparkles, Users, ArrowLeft } from "lucide-react";
import { supabase } from "./lib/supabase";

type Props = { profile: { full_name?: string; target_university?: string; target_course?: string } | null };
type University = { id:string; name:string; abbreviation:string|null; slug:string; ownership_type:string; state:string|null; overview:string; known_for:string; admission_process:string; official_url:string|null; admission_url:string|null; active:boolean };
type UniversityCourse = { id:string; university_id:string; course_name:string; faculty:string|null; utme_subjects:string[]; olevel_requirements:string|null; additional_requirements:string|null; active:boolean };
type Formula = { id:string; university_id:string; admission_session:string; formula_type:"weighted_percentage"|"oau_div8"; utme_weight:number; post_utme_weight:number; olevel_weight:number; utme_max:number; post_utme_max:number; olevel_max:number; total_max:number; formula_note:string; source_url:string|null; verified:boolean; active:boolean };
const modules = [
 {id:"academic",title:"A university learning week",category:"Academic life",icon:BookOpen,duration:"15 min",description:"Understand lectures, course outlines, independent study and weekly learning routines.",lessons:["What a course and credit unit mean","How lectures and tutorials work","Turning a course outline into a study plan"]},
 {id:"assignments",title:"Assignments and assessment",category:"Academic life",icon:ClipboardList,duration:"12 min",description:"Plan assignments, prepare for continuous assessment and review feedback.",lessons:["Read and break down an assignment brief","Plan research and organise your sources","Prepare for tests and semester examinations"]},
 {id:"campus",title:"Finding your way around campus",category:"Campus life",icon:Map,duration:"10 min",description:"Learn how faculties, departments, libraries and student support services fit together.",lessons:["Faculty, department and course adviser","Library, ICT centre and student services","Where to ask for help"]},
 {id:"digital",title:"Digital university skills",category:"Practical skills",icon:Laptop,duration:"15 min",description:"Build confidence with email, learning platforms, online research and file organisation.",lessons:["Write a clear academic email","Organise files and use a learning portal","Find and evaluate reliable information"]},
 {id:"independence",title:"Managing time and money",category:"Practical skills",icon:CalendarDays,duration:"12 min",description:"Practise a balanced timetable, simple budgeting and responsible decision-making.",lessons:["Build a realistic weekly timetable","Plan a simple student budget","Balance study, rest and responsibilities"]},
 {id:"communication",title:"Communication and teamwork",category:"Campus life",icon:Users,duration:"10 min",description:"Prepare for group projects, class presentations and respectful campus communication.",lessons:["Contribute to a group project","Prepare a short class presentation","Handle disagreement respectfully"]}
] as const;
const simulations = [
 {id:"lecture",title:"Your first lecture",prompt:"You receive a course outline. What is the best first step?",options:["Ignore it until exams","Read the learning outcomes, topics and assessment dates","Only ask classmates what to study"],answer:1,explanation:"A course outline explains expectations, topics and assessment deadlines."},
 {id:"assignment",title:"An assignment is due",prompt:"You have one week to submit an assignment. What should you do?",options:["Start the night before","Break it into research, drafting and review sessions","Copy an online answer"],answer:1,explanation:"Breaking work into stages gives you time to research, write and review."},
 {id:"support",title:"You need academic help",prompt:"You do not understand a topic after class. What is a responsible next step?",options:["Stay silent","Ask the lecturer, tutor or course adviser","Pay someone to complete the work"],answer:1,explanation:"Lecturers, tutors and course advisers can guide you towards understanding."}
] as const;
type Section = "overview"|"directory"|"course-search"|"learning"|"simulation"|"calculator";

export default function UniversityExperience({profile}:Props){
 const [section,setSection]=useState<Section>("overview");
 const [universities,setUniversities]=useState<University[]>([]);
 const [courses,setCourses]=useState<UniversityCourse[]>([]);
 const [formulas,setFormulas]=useState<Formula[]>([]);
 const [selectedUniversity,setSelectedUniversity]=useState<string|null>(null);
 const [universitySearch,setUniversitySearch]=useState("");
 const [courseSearch,setCourseSearch]=useState(profile?.target_course||"");
 const [loading,setLoading]=useState(true);
 const [loadError,setLoadError]=useState("");
 const [completed,setCompleted]=useState<string[]>([]);
 const [activeModule,setActiveModule]=useState<string|null>(null);
 const [answers,setAnswers]=useState<Record<string,number>>({});
 const [showResults,setShowResults]=useState(false);
 const [formulaId,setFormulaId]=useState("");
 const [utme,setUtme]=useState("");
 const [postUtme,setPostUtme]=useState("");
 const [olevel,setOlevel]=useState("");
 async function loadDirectory(){
  if(!supabase){setLoading(false);setLoadError("University information is temporarily unavailable.");return}
  setLoading(true);setLoadError("");
  const [u,c,f]=await Promise.all([
   supabase.from("universities").select("id,name,abbreviation,slug,ownership_type,state,overview,known_for,admission_process,official_url,admission_url,active").eq("active",true).order("name"),
   supabase.from("university_courses").select("id,university_id,course_name,faculty,utme_subjects,olevel_requirements,additional_requirements,active").eq("active",true).order("course_name"),
   supabase.from("university_aggregate_formulas").select("id,university_id,admission_session,formula_type,utme_weight,post_utme_weight,olevel_weight,utme_max,post_utme_max,olevel_max,total_max,formula_note,source_url,verified,active").eq("active",true).order("admission_session",{ascending:false})
  ]);
  const error=u.error||c.error||f.error;
  if(error)setLoadError(error.message);
  setUniversities((u.data||[]) as University[]);setCourses((c.data||[]) as UniversityCourse[]);setFormulas((f.data||[]) as Formula[]);
  setLoading(false);
 }
 useEffect(()=>{void loadDirectory();try{const saved=JSON.parse(localStorage.getItem("scholarstep-university-experience-v2")||"{}");if(Array.isArray(saved.completed))setCompleted(saved.completed)}catch{}},[]);
 useEffect(()=>{try{localStorage.setItem("scholarstep-university-experience-v2",JSON.stringify({completed}))}catch{}},[completed]);
 const selected=universities.find(u=>u.id===selectedUniversity)||null;
 const selectedCourses=courses.filter(c=>c.university_id===selectedUniversity);
 const filteredUniversities=universities.filter(u=>(u.name+" "+(u.abbreviation||"")+" "+(u.state||"")).toLowerCase().includes(universitySearch.toLowerCase()));
 const filteredCourses=useMemo(()=>courses.filter(c=>!courseSearch.trim()||(c.course_name+" "+(c.faculty||"")).toLowerCase().includes(courseSearch.toLowerCase())),[courses,courseSearch]);
 const selectedFormula=formulas.find(f=>f.id===formulaId)||formulas[0]||null;
 const parsed=(v:string)=>v.trim()===""?null:Number(v);
 const a=parsed(utme),b=parsed(postUtme),c=parsed(olevel);
 const valid=(v:number|null,max:number)=>v!==null&&Number.isFinite(v)&&v>=0&&v<=max;
 const validUtme=!!selectedFormula&&valid(a,Number(selectedFormula.utme_max));
 const validPost=!!selectedFormula&&valid(b,Number(selectedFormula.post_utme_max));
 const validOlevel=!!selectedFormula&&valid(c,Number(selectedFormula.olevel_max));
 const part1=selectedFormula&&validUtme?(selectedFormula.formula_type==="oau_div8"?a!/8:a!/Number(selectedFormula.utme_max)*Number(selectedFormula.utme_weight)):null;
 const part2=selectedFormula&&validPost?(selectedFormula.formula_type==="oau_div8"?b!:b!/Number(selectedFormula.post_utme_max)*Number(selectedFormula.post_utme_weight)):null;
 const part3=selectedFormula&&validOlevel?(selectedFormula.formula_type==="oau_div8"?c!:c!/Number(selectedFormula.olevel_max)*Number(selectedFormula.olevel_weight)):null;
 const total=(part1||0)+(part2||0)+(part3||0);
 const ready=part1!==null&&part2!==null&&part3!==null;
 const simulationScore=simulations.filter(s=>answers[s.id]===s.answer).length;
 const open=(s:Section)=>{setSection(s);setSelectedUniversity(null);setActiveModule(null);};
 return <section className="fp-page fp-university-page">
  <header className="fp-university-hero"><div className="fp-university-hero-copy"><span className="fp-university-eyebrow"><Sparkles size={14}/> YOUR NEXT CHAPTER STARTS HERE</span><h1>University Life & Admission Guide</h1><p>Explore Nigerian universities, discover where your course is offered, understand admission steps and prepare for campus life.</p><div className="fp-university-target"><GraduationCap size={17}/><span>{profile?.target_university?("Your target: "+profile.target_university):"Start by exploring your university options"}{profile?.target_course?(" · "+profile.target_course):""}</span></div></div><div className="fp-university-hero-art"><Building2 size={54}/><BookOpen size={28}/></div></header>
  <div className="fp-university-quick-grid">
   <button onClick={()=>open("directory")}><Building2/><span><b>Explore universities</b><small>Read school profiles and admission guides</small></span><ChevronRight/></button>
   <button onClick={()=>open("course-search")}><Search/><span><b>Find my course</b><small>See which universities offer it</small></span><ChevronRight/></button>
   <button onClick={()=>open("calculator")}><Calculator/><span><b>Aggregate calculator</b><small>Calculate using a published school formula</small></span><ChevronRight/></button>
  </div>
  <nav className="fp-university-tabs" aria-label="University Life sections">{([["overview","Overview"],["directory","Universities"],["course-search","Find a course"],["learning","Preparation"],["simulation","Practice"],["calculator","Aggregate"]] as [Section,string][]).map(([id,label])=><button key={id} className={section===id?"active":""} onClick={()=>open(id)}>{label}</button>)}</nav>
  {section==="overview"&&<><div className="fp-university-section-heading"><div><small>EXPLORE YOUR OPTIONS</small><h2>Choose where you may want to study</h2></div><button onClick={()=>open("directory")}>Browse schools <ChevronRight size={16}/></button></div><div className="fp-university-feature-grid"><article><Building2/><b>University profiles</b><p>Location, what the institution is known for and its admission process.</p></article><article><Search/><b>Course finder</b><p>Search your intended course and see the schools that list it.</p></article><article><Calculator/><b>Admission aggregate</b><p>Check the current formula entered for each university and session.</p></article></div><div className="fp-university-callout"><ShieldCheck/><div><b>Use official admission information</b><p>Course availability and admission rules can change. Each profile should be checked against the university and JAMB sources before students rely on it.</p></div></div><div className="fp-university-next"><Presentation/><div><b>Prepare for university life</b><p>Lectures, assignments, campus services, digital learning and student responsibilities.</p></div><button onClick={()=>open("learning")}>Start</button></div></>}
  {section==="directory"&&(
   <div className="fp-university-directory">
    <div className="fp-university-section-heading">
     <div><small>UNIVERSITY DIRECTORY</small><h2>{selected?"University profile":"Explore Nigerian universities"}</h2></div>
     <button onClick={()=>selected?setSelectedUniversity(null):open("overview")}>{selected?<><ArrowLeft size={15}/> All schools</>:"Back"}</button>
    </div>
    {selected ? (
     <div className="fp-university-profile">
      <div className="fp-university-profile-top">
       <span>{selected.ownership_type}{selected.state?" · "+selected.state:""}</span>
       <h2>{selected.name}{selected.abbreviation?" ("+selected.abbreviation+")":""}</h2>
       <p>{selected.overview||"University profile information is being completed by ScholarStep administrators."}</p>
      </div>
      <div className="fp-university-profile-grid">
       <article><b>What the school is known for</b><p>{selected.known_for||"Check the institution's official website for current faculty and programme information."}</p></article>
       <article><b>Admission process</b><p>{selected.admission_process||"Confirm the current entry requirements, screening steps and deadlines on the official admission portal."}</p></article>
      </div>
      <div className="fp-university-profile-links">
       {selected.official_url&&<a href={selected.official_url} target="_blank" rel="noreferrer">Official university website ↗</a>}
       {selected.admission_url&&<a href={selected.admission_url} target="_blank" rel="noreferrer">Official admission portal ↗</a>}
      </div>
      <div className="fp-university-section-heading"><div><small>COURSES OFFERED</small><h3>{selectedCourses.length} listed programmes</h3></div><button onClick={()=>{setCourseSearch("");open("course-search")}}>Search all courses <ChevronRight size={15}/></button></div>
      <div className="fp-university-course-list">
       {selectedCourses.map(course=><article key={course.id}><div><b>{course.course_name}</b><small>{course.faculty||"Faculty not specified"}</small>{course.utme_subjects.length>0&&<p><b>UTME subjects:</b> {course.utme_subjects.join(", ")}</p>}{course.olevel_requirements&&<p><b>O'Level:</b> {course.olevel_requirements}</p>}{course.additional_requirements&&<p>{course.additional_requirements}</p>}</div><button onClick={()=>{setCourseSearch(course.course_name);open("course-search")}}>Find this course</button></article>)}
       {!selectedCourses.length&&<p className="fp-empty">Course listings are being added and checked. Ask an administrator to add this university's verified programmes.</p>}
      </div>
     </div>
    ) : (
     <div className="fp-university-directory-list">
      <label className="fp-university-search"><Search/><input value={universitySearch} onChange={e=>setUniversitySearch(e.target.value)} placeholder="Search university name, abbreviation or state"/></label>
      <div className="fp-university-school-grid">
       {filteredUniversities.map(u=><button key={u.id} onClick={()=>setSelectedUniversity(u.id)}><span>{u.abbreviation||u.name.slice(0,2).toUpperCase()}</span><div><b>{u.name}</b><small>{u.ownership_type}{u.state?" · "+u.state:""} · {courses.filter(c=>c.university_id===u.id).length} listed courses</small></div><ChevronRight/></button>)}
      </div>
      {!loading&&!filteredUniversities.length&&<p className="fp-empty">No universities match that search yet.</p>}
     </div>
    )}
   </div>
  )}
  {section==="course-search"&&<div className="fp-university-course-search"><div className="fp-university-section-heading"><div><small>COURSE FINDER</small><h2>Which universities offer your course?</h2></div></div><label className="fp-university-search"><Search/><input value={courseSearch} onChange={e=>setCourseSearch(e.target.value)} placeholder="Search e.g. Computer Science, Nursing, Law"/></label><div className="fp-university-course-results">{filteredCourses.map(course=>{const school=universities.find(u=>u.id===course.university_id);return school?<article key={course.id}><div><b>{course.course_name}</b><small>{school.name}{school.state?" · "+school.state:""}{course.faculty?" · "+course.faculty:""}</small>{course.utme_subjects.length>0&&<p><b>UTME subjects:</b> {course.utme_subjects.join(", ")}</p>}</div><button onClick={()=>{setSelectedUniversity(school.id);setSection("directory")}}>School profile <ChevronRight size={15}/></button></article>:null})}{!loading&&!filteredCourses.length&&<p className="fp-empty">No matching course listing yet. Try another course name or ask an administrator to add a verified course entry.</p>}</div></div>}
  {section==="calculator"&&<div className="fp-aggregate-calculator"><div className="fp-aggregate-intro"><span>ADMISSION SUPPORT</span><h2>Calculate your admission aggregate</h2><p>Select a university and admission session. Only formulas entered and activated by ScholarStep administrators appear here.</p></div>{loading?<p>Loading published formulas…</p>:<><label className="fp-aggregate-field"><span>University and session</span><select value={formulaId||selectedFormula?.id||""} onChange={e=>{setFormulaId(e.target.value);setUtme("");setPostUtme("");setOlevel("");}}><option value="">Choose a published formula</option>{formulas.map(f=><option key={f.id} value={f.id}>{universities.find(u=>u.id===f.university_id)?.name||"University"} · {f.admission_session}</option>)}</select></label>{selectedFormula?<><div className="fp-aggregate-weight-row"><span>UTME <b>{selectedFormula.formula_type==="oau_div8"?"÷ 8":selectedFormula.utme_weight+"%"}</b></span><span>Post-UTME <b>{selectedFormula.formula_type==="oau_div8"?"/ "+selectedFormula.post_utme_max:selectedFormula.post_utme_weight+"%"}</b></span><span>O'Level <b>{selectedFormula.formula_type==="oau_div8"?"/ "+selectedFormula.olevel_max:selectedFormula.olevel_weight+"%"}</b></span></div><div className="fp-aggregate-input-grid"><label className="fp-aggregate-field"><span>UTME / JAMB <small>out of {selectedFormula.utme_max}</small></span><input type="number" min="0" max={selectedFormula.utme_max} value={utme} onChange={e=>setUtme(e.target.value)} placeholder="Enter score"/></label><label className="fp-aggregate-field"><span>Post-UTME <small>out of {selectedFormula.post_utme_max}</small></span><input type="number" min="0" max={selectedFormula.post_utme_max} value={postUtme} onChange={e=>setPostUtme(e.target.value)} placeholder="Enter score"/></label><label className="fp-aggregate-field"><span>O'Level <small>out of {selectedFormula.olevel_max}</small></span><input type="number" min="0" max={selectedFormula.olevel_max} value={olevel} onChange={e=>setOlevel(e.target.value)} placeholder="Enter score / points"/></label></div><div className="fp-aggregate-result"><small>{ready?"CALCULATED AGGREGATE":"YOUR SCORE SO FAR"}</small><strong>{total.toFixed(2)} / {selectedFormula.total_max}</strong><p>{ready?"Calculated using the selected institution's published formula.":"Enter all three components to complete the calculation."}</p></div><div className="fp-aggregate-breakdown"><span>UTME contribution <b>{part1===null?"—":part1.toFixed(2)}</b></span><span>Post-UTME contribution <b>{part2===null?"—":part2.toFixed(2)}</b></span><span>O'Level contribution <b>{part3===null?"—":part3.toFixed(2)}</b></span></div><div className="fp-aggregate-source"><ShieldCheck/><div><p>{selectedFormula.formula_note||"Use this result as a guide only. Confirm the formula with the institution."}</p>{selectedFormula.source_url&&<a href={selectedFormula.source_url} target="_blank" rel="noreferrer">Check the source notice ↗</a>}<small>{selectedFormula.verified?"Source marked as verified by an administrator.":"Not yet independently verified; treat as provisional."}</small></div></div></>:<p className="fp-empty">No aggregate formulas have been published yet. The calculator will appear here as soon as an administrator adds the official session formula.</p>}</>}</div>}
  {section==="learning"&&<>{activeModule?(()=>{const item=modules.find(m=>m.id===activeModule)!;return <article className="fp-university-module-detail"><button className="fp-university-back" onClick={()=>setActiveModule(null)}>← All modules</button><small>{item.category} · {item.duration}</small><h2>{item.title}</h2><p>{item.description}</p><h3>In this module</h3><ol>{item.lessons.map((l,i)=><li key={l}><span>{i+1}</span>{l}</li>)}</ol><div className="fp-university-callout"><Lightbulb/><div><b>Put it into practice</b><p>Write down one action you can try in your current school routine.</p></div></div><button className="fp-university-complete" onClick={()=>{setCompleted(old=>old.includes(item.id)?old:[...old,item.id]);setActiveModule(null)}}><CheckCircle2 size={17}/>{completed.includes(item.id)?"Completed":"Mark module complete"}</button></article>})():<div className="fp-university-module-grid">{modules.map(item=>{const Icon=item.icon;return <button className="fp-university-module-card" key={item.id} onClick={()=>setActiveModule(item.id)}><span className="fp-university-module-icon"><Icon/></span><small>{item.category} · {item.duration}</small><b>{item.title}</b><p>{item.description}</p><span className="fp-university-open">{completed.includes(item.id)?"Completed":"Explore module"} <ChevronRight size={15}/></span></button>})}</div>}</>}
  {section==="simulation"&&<div className="fp-university-simulation"><div><small>UNIVERSITY LIFE PRACTICE</small><h2>What would you do?</h2><p>Choose the most responsible response in each situation.</p></div>{simulations.map((item,i)=><article key={item.id}><span>SCENARIO {i+1}</span><h3>{item.title}</h3><p>{item.prompt}</p><div>{item.options.map((option,j)=><label key={option} className={answers[item.id]===j?"selected":""}><input type="radio" name={item.id} checked={answers[item.id]===j} onChange={()=>{setAnswers(old=>({...old,[item.id]:j}));setShowResults(false)}}/>{option}</label>)}</div>{showResults&&<p className="fp-university-explanation">{item.explanation}</p>}</article>)}<button className="fp-university-complete" disabled={Object.keys(answers).length!==simulations.length} onClick={()=>setShowResults(true)}>Check my responses</button>{showResults&&<div className="fp-university-result"><b>{simulationScore} of {simulations.length} suggested responses</b></div>}</div>}
  {loadError&&<p className="fp-alert error">{loadError}</p>}
  <div className="fp-university-footnote">University course listings and admission guidance are reference information, not an admission guarantee. Always confirm current requirements through JAMB and the institution's official portal.</div>
 </section>;
}
