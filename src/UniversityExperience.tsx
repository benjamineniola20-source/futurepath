import { useEffect, useMemo, useState } from "react";
import { BookOpen, Building2, CalendarDays, Calculator, Info, CheckCircle2, ChevronRight, ClipboardList, GraduationCap, Laptop, Lightbulb, Map, Presentation, ShieldCheck, Sparkles, Users } from "lucide-react";

type Props = { profile: { full_name?: string; target_university?: string; target_course?: string } | null };

const modules = [
  { id: "academic", title: "A university learning week", category: "Academic life", icon: BookOpen, duration: "15 min", description: "Understand lectures, course outlines, independent study and weekly learning routines.", lessons: ["What a course and credit unit mean", "How lectures and tutorials work", "Turning a course outline into a study plan"] },
  { id: "assignments", title: "Assignments and assessment", category: "Academic life", icon: ClipboardList, duration: "12 min", description: "Practise planning an assignment, preparing for continuous assessment and reviewing feedback.", lessons: ["Read and break down an assignment brief", "Plan research and organise your sources", "Prepare for tests and semester examinations"] },
  { id: "campus", title: "Finding your way around campus", category: "Campus life", icon: Map, duration: "10 min", description: "Learn how faculties, departments, libraries, student affairs and support services fit together.", lessons: ["Faculty, department and course adviser", "Library, ICT centre and student services", "Where to ask for help"] },
  { id: "digital", title: "Digital university skills", category: "Practical skills", icon: Laptop, duration: "15 min", description: "Build confidence with email, learning platforms, online research and file organisation.", lessons: ["Write a clear academic email", "Organise files and use a learning portal", "Find and evaluate reliable information"] },
  { id: "independence", title: "Managing time and money", category: "Practical skills", icon: CalendarDays, duration: "12 min", description: "Practise a balanced weekly timetable, simple budgeting and responsible decision-making.", lessons: ["Build a realistic weekly timetable", "Plan a simple student budget", "Balance study, rest and responsibilities"] },
  { id: "communication", title: "Communication and teamwork", category: "Campus life", icon: Users, duration: "10 min", description: "Prepare for group projects, class presentations and respectful campus communication.", lessons: ["Contribute to a group project", "Prepare a short class presentation", "Handle disagreement respectfully"] }
] as const;

const simulations = [
  { id: "lecture", title: "Your first lecture", prompt: "You arrive at a lecture and receive a course outline. What is the best first step?", options: ["Ignore it until exams", "Read the learning outcomes, topics and assessment dates", "Only ask classmates what to study"], answer: 1, explanation: "A course outline helps you understand expectations, topics and assessment deadlines." },
  { id: "assignment", title: "An assignment is due", prompt: "You have one week to submit an assignment. What should you do?", options: ["Start the night before", "Break it into research, drafting and review sessions", "Copy an online answer"], answer: 1, explanation: "Breaking work into stages gives you time to research, write and check your work honestly." },
  { id: "support", title: "You need academic help", prompt: "You do not understand a topic after class. What is a responsible next step?", options: ["Stay silent and hope it goes away", "Ask the lecturer, tutor or course adviser for guidance", "Pay someone to complete the work"], answer: 1, explanation: "University support staff and lecturers can guide you towards understanding the topic." }
] as const;

type ModuleId = typeof modules[number]["id"];

type AggregateSchool = {
  id: string;
  name: string;
  session: string;
  weights: { utme: number; postUtme: number; olevel: number };
  sourceUrl: string;
  note: string;
};

const aggregateSchools: AggregateSchool[] = [
  {
    id: "unilorin-2026-27",
    name: "University of Ilorin",
    session: "2026/2027",
    weights: { utme: 50, postUtme: 30, olevel: 20 },
    sourceUrl: "https://www.unilorin.edu.ng/wp-content/uploads/2026/06/Pre-admission-screening-2026.pdf",
    note: "The official notice confirms the 50:30:20 weighting but does not publish the grade-to-point conversion for the five O'Level subjects. Enter the O'Level percentage from an official screening result if available; otherwise the calculator will show only the confirmed UTME + Post-UTME subtotal."
  },
  {
    id: "unilag-2025-26",
    name: "University of Lagos",
    session: "2025/2026",
    weights: { utme: 50, postUtme: 30, olevel: 20 },
    sourceUrl: "https://counselling.unilag.edu.ng/notices.html",
    note: "This is the published 2025/2026 weighting. UNILAG's 2026/2027 screening notice does not state a new weighting, so do not assume this is the current session's formula. Use an O'Level percentage only if it appears on an official screening result."
  }
];
const storageKey = "scholarstep-university-experience-v1";

export default function UniversityExperience({ profile }: Props) {
  const [completed, setCompleted] = useState<string[]>([]);
  const [activeModule, setActiveModule] = useState<ModuleId | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [showResults, setShowResults] = useState(false);
  const [section, setSection] = useState<"overview" | "learning" | "simulation" | "calculator">("overview");
  const [aggregateSchoolId, setAggregateSchoolId] = useState("unilorin-2026-27");
  const [aggregateUtme, setAggregateUtme] = useState("");
  const [aggregatePostUtme, setAggregatePostUtme] = useState("");
  const [aggregateOlevel, setAggregateOlevel] = useState("");

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
      if (Array.isArray(saved.completed)) setCompleted(saved.completed.filter((id: string) => modules.some(m => m.id === id)));
    } catch { /* Start with fresh progress if local data is unavailable. */ }
  }, []);

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify({ completed, updated_at: new Date().toISOString() })); } catch { /* Progress remains available for this session. */ }
  }, [completed]);

  const active = useMemo(() => modules.find(m => m.id === activeModule) || null, [activeModule]);
  const progress = Math.round((completed.length / modules.length) * 100);
  const simulationScore = simulations.filter(item => answers[item.id] === item.answer).length;

  function markComplete(id: ModuleId) {
    setCompleted(old => old.includes(id) ? old : [...old, id]);
    setActiveModule(null);
    setSection("overview");
  }

  return <section className="fp-page fp-university-page">
    <header className="fp-university-hero">
      <div className="fp-university-hero-copy">
        <span className="fp-university-eyebrow"><Sparkles size={14}/> YOUR NEXT CHAPTER STARTS HERE</span>
        <h1>Experience university before you get there.</h1>
        <p>Build the knowledge, confidence and practical habits that help make the transition to university easier.</p>
        <div className="fp-university-target"><GraduationCap size={17}/><span>{profile?.target_university ? `Your target: ${profile.target_university}` : "Your university journey starts with preparation"}{profile?.target_course ? ` · ${profile.target_course}` : ""}</span></div>
      </div>
      <div className="fp-university-hero-art"><Building2 size={54}/><BookOpen size={28}/></div>
    </header>

    <nav className="fp-university-tabs" aria-label="University experience sections">
      <button className={section === "overview" ? "active" : ""} onClick={() => { setSection("overview"); setActiveModule(null); }}>Overview</button>
      <button className={section === "learning" ? "active" : ""} onClick={() => { setSection("learning"); setActiveModule(null); }}>Learning modules</button>
      <button className={section === "simulation" ? "active" : ""} onClick={() => { setSection("simulation"); setActiveModule(null); }}>Try a simulation</button>
      <button className={section === "calculator" ? "active" : ""} onClick={() => { setSection("calculator"); setActiveModule(null); }}><Calculator size={14}/> Aggregate calculator</button>
    </nav>

    {section === "overview" && <>
      <div className="fp-university-progress">
        <div><span>YOUR UNIVERSITY READINESS JOURNEY</span><b>{completed.length} of {modules.length} modules completed</b></div>
        <strong>{progress}%</strong>
        <div className="fp-university-progress-track"><span style={{ width: progress + "%" }}/></div>
      </div>
      <div className="fp-university-section-heading"><div><small>START WITH THE BASICS</small><h2>What university life involves</h2></div><button onClick={() => setSection("learning")}>View modules <ChevronRight size={16}/></button></div>
      <div className="fp-university-feature-grid">
        <article><BookOpen/><b>Academic life</b><p>Lectures, assignments, course outlines and examinations.</p></article>
        <article><Building2/><b>Campus life</b><p>Faculties, departments, libraries and student support.</p></article>
        <article><Laptop/><b>Practical skills</b><p>Digital learning, research, time management and budgeting.</p></article>
      </div>
      <div className="fp-university-callout"><ShieldCheck/><div><b>Learn how to navigate university responsibly</b><p>This is a guided preview, not an official university handbook. Always confirm admission, fees, dates and campus rules with your chosen institution.</p></div></div>
      <div className="fp-university-section-heading"><div><small>TAKE YOUR FIRST STEP</small><h2>Continue your preparation</h2></div><button onClick={() => setSection("simulation")}>Try simulation <ChevronRight size={16}/></button></div>
      <div className="fp-university-next"><Presentation/><div><b>Try a sample university situation</b><p>Make decisions about lectures, assignments and asking for academic help.</p></div><button onClick={() => setSection("simulation")}>Start</button></div>
    </>}

    {section === "learning" && <>{active ? <article className="fp-university-module-detail">
      <button className="fp-university-back" onClick={() => setActiveModule(null)}>← All modules</button>
      <small>{active.category} · {active.duration}</small><h2>{active.title}</h2><p>{active.description}</p>
      <h3>In this module</h3><ol>{active.lessons.map((lesson, i) => <li key={lesson}><span>{i + 1}</span>{lesson}</li>)}</ol>
      <div className="fp-university-callout"><Lightbulb/><div><b>Put it into practice</b><p>Write down one action you can try in your current school routine. Small habits make the transition easier.</p></div></div>
      <button className="fp-university-complete" onClick={() => markComplete(active.id)}><CheckCircle2 size={17}/>{completed.includes(active.id) ? "Completed — mark again" : "Mark module complete"}</button>
    </article> : <div className="fp-university-module-grid">{modules.map(item => { const Icon = item.icon; const done = completed.includes(item.id); return <button className="fp-university-module-card" key={item.id} onClick={() => setActiveModule(item.id)}><span className="fp-university-module-icon"><Icon/></span><small>{item.category} · {item.duration}</small><b>{item.title}</b><p>{item.description}</p><span className={done ? "fp-university-done" : "fp-university-open"}>{done ? "Completed" : "Explore module"} <ChevronRight size={15}/></span></button>; })}</div>}</>}

    {section === "calculator" && <div className="fp-aggregate-calculator">
      <div className="fp-aggregate-intro"><span>ADMISSION SUPPORT</span><h2>Estimate your admission aggregate</h2><p>Choose your institution and enter your screening scores. Each institution has its own formula and admission year.</p></div>
      <label className="fp-aggregate-field"><span>University</span><select value={aggregateSchoolId} onChange={event => { setAggregateSchoolId(event.target.value); setAggregateUtme(""); setAggregatePostUtme(""); setAggregateOlevel(""); }}>
        <option value="unilorin-2026-27">University of Ilorin · 2026/2027</option>
        <option value="unilag-2025-26">University of Lagos · 2025/2026 published formula</option>
        <option value="oau-indicative">Obafemi Awolowo University (OAU) · indicative only</option>
      </select></label>
      {aggregateSchoolId === "oau-indicative" ? <div className="fp-oau-indicative">
        <div className="fp-aggregate-warning"><ShieldCheck size={20}/><div><b>Provisional OAU estimate — not an official university formula</b><p>A Faculty of Computing student association page publishes an indicative model: UTME ÷ 8 (up to 50) + Post-UTME (up to 50) + O'Level points (up to 10), total 110. The page contains inconsistent Post-UTME input guidance, and OAU's central 2026/2027 notice does not confirm this calculation. We are showing it only as a clearly labelled estimate until you obtain OAU's official breakdown.</p><a href="https://nacos.oauife.edu.ng/aspirants" target="_blank" rel="noreferrer">View the published indicative model ↗</a></div></div>
        {(() => {
          const jamb = aggregateUtme.trim()===""?null:Number(aggregateUtme);
          const post = aggregatePostUtme.trim()===""?null:Number(aggregatePostUtme);
          const olevel = aggregateOlevel.trim()===""?null:Number(aggregateOlevel);
          const validJamb = jamb!==null&&Number.isFinite(jamb)&&jamb>=0&&jamb<=400;
          const validPost = post!==null&&Number.isFinite(post)&&post>=0&&post<=50;
          const validOlevel = olevel!==null&&Number.isFinite(olevel)&&olevel>=0&&olevel<=10;
          const total = (validJamb?jamb!/8:0)+(validPost?post!:0)+(validOlevel?olevel!:0);
          const complete = validJamb&&validPost&&validOlevel;
          return <><div className="fp-aggregate-weight-row"><span>UTME <b>÷ 8</b></span><span>Post-UTME <b>/ 50</b></span><span>O'Level <b>/ 10</b></span></div>
            <div className="fp-aggregate-input-grid">
              <label className="fp-aggregate-field"><span>UTME / JAMB score <small>out of 400</small></span><input type="number" inputMode="numeric" min="0" max="400" placeholder="e.g. 280" value={aggregateUtme} onChange={event=>setAggregateUtme(event.target.value)}/></label>
              <label className="fp-aggregate-field"><span>Post-UTME score <small>out of 50 · provisional scale</small></span><input type="number" inputMode="decimal" min="0" max="50" placeholder="e.g. 35" value={aggregatePostUtme} onChange={event=>setAggregatePostUtme(event.target.value)}/></label>
              <label className="fp-aggregate-field"><span>O'Level points <small>out of 10 · enter only if already calculated</small></span><input type="number" inputMode="decimal" min="0" max="10" placeholder="e.g. 8" value={aggregateOlevel} onChange={event=>setAggregateOlevel(event.target.value)}/></label>
            </div>
            <div className="fp-aggregate-result"><small>{complete?"PROVISIONAL OAU AGGREGATE":"PROVISIONAL SCORE SO FAR"}</small><strong>{(total).toFixed(2)} / 110</strong><p>{complete?"This is an indicative estimate only. Confirm the formula and O'Level points with OAU before relying on it.":"Fill all three fields to complete this indicative estimate."}</p></div>
            <div className="fp-aggregate-breakdown"><span>UTME contribution <b>{validJamb?(jamb!/8).toFixed(2)+" / 50":"—"}</b></span><span>Post-UTME contribution <b>{validPost?post!.toFixed(2)+" / 50":"—"}</b></span><span>O'Level points <b>{validOlevel?olevel!.toFixed(2)+" / 10":"—"}</b></span></div>
          </>;
        })()}
      </div> : (() => {
        const school = aggregateSchools.find(item => item.id === aggregateSchoolId)!;
        const utme = aggregateUtme.trim() === "" ? null : Number(aggregateUtme);
        const post = aggregatePostUtme.trim() === "" ? null : Number(aggregatePostUtme);
        const olevel = aggregateOlevel.trim() === "" ? null : Number(aggregateOlevel);
        const validUtme = utme !== null && Number.isFinite(utme) && utme >= 0 && utme <= 400;
        const validPost = post !== null && Number.isFinite(post) && post >= 0 && post <= 100;
        const validOlevel = olevel !== null && Number.isFinite(olevel) && olevel >= 0 && olevel <= 100;
        const utmePart = validUtme ? utme! / 400 * school.weights.utme : null;
        const postPart = validPost ? post! / 100 * school.weights.postUtme : null;
        const olevelPart = validOlevel ? olevel! / 100 * school.weights.olevel : null;
        const knownParts = (utmePart ?? 0) + (postPart ?? 0) + (olevelPart ?? 0);
        const ready = validUtme && validPost;
        const complete = ready && validOlevel;
        return <><div className="fp-aggregate-weight-row"><span>UTME <b>{school.weights.utme}%</b></span><span>Post-UTME <b>{school.weights.postUtme}%</b></span><span>O'Level <b>{school.weights.olevel}%</b></span></div>
          <div className="fp-aggregate-input-grid">
            <label className="fp-aggregate-field"><span>UTME / JAMB score <small>out of 400</small></span><input type="number" inputMode="numeric" min="0" max="400" placeholder="e.g. 265" value={aggregateUtme} onChange={event => setAggregateUtme(event.target.value)}/></label>
            <label className="fp-aggregate-field"><span>Post-UTME score <small>out of 100</small></span><input type="number" inputMode="decimal" min="0" max="100" placeholder="e.g. 68" value={aggregatePostUtme} onChange={event => setAggregatePostUtme(event.target.value)}/></label>
            <label className="fp-aggregate-field"><span>O'Level score <small>percentage, if officially provided</small></span><input type="number" inputMode="decimal" min="0" max="100" placeholder="Optional · 0–100" value={aggregateOlevel} onChange={event => setAggregateOlevel(event.target.value)}/></label>
          </div>
          <div className="fp-aggregate-result"><small>{complete ? "CALCULATED AGGREGATE ESTIMATE" : ready ? "CONFIRMED COMPONENTS ONLY" : "YOUR RESULT"}</small><strong>{complete ? knownParts.toFixed(2)+" / 100" : ready ? knownParts.toFixed(2)+" / "+(school.weights.utme+school.weights.postUtme)+" confirmed points" : "Enter your scores"}</strong><p>{complete ? "Calculated using the published component weights shown above." : ready ? "The O'Level component is not included yet. Add an official O'Level percentage to calculate the full estimate." : "Enter your UTME and Post-UTME scores to calculate the confirmed part."}</p></div>
          <div className="fp-aggregate-breakdown"><span>UTME contribution <b>{utmePart === null ? "—" : utmePart.toFixed(2)}</b></span><span>Post-UTME contribution <b>{postPart === null ? "—" : postPart.toFixed(2)}</b></span><span>O'Level contribution <b>{olevelPart === null ? "Not entered" : olevelPart.toFixed(2)}</b></span></div>
          <div className="fp-aggregate-source"><Info size={17}/><div><p>{school.note}</p><a href={school.sourceUrl} target="_blank" rel="noreferrer">View institution's published notice ↗</a></div></div>
        </>;
      })()}
      <div className="fp-aggregate-disclaimer">This is an estimate for guidance, not an admission decision or departmental cut-off. Always follow the institution's current admission portal and official screening result.</div>
    </div>}
    {section === "simulation" && <div className="fp-university-simulation">
      <div><small>UNIVERSITY LIFE PRACTICE</small><h2>What would you do?</h2><p>Choose the most responsible response in each situation. This is practice, not a graded examination.</p></div>
      {simulations.map((item, index) => <article key={item.id}><span>SCENARIO {index + 1}</span><h3>{item.title}</h3><p>{item.prompt}</p><div>{item.options.map((option, i) => <label key={option} className={answers[item.id] === i ? "selected" : ""}><input type="radio" name={item.id} checked={answers[item.id] === i} onChange={() => { setAnswers(old => ({ ...old, [item.id]: i })); setShowResults(false); }}/>{option}</label>)}</div>{showResults && <p className="fp-university-explanation"><b>{answers[item.id] === item.answer ? "Good choice." : "Suggested response:"}</b> {item.explanation}</p>}</article>)}
      <button className="fp-university-complete" disabled={Object.keys(answers).length !== simulations.length} onClick={() => setShowResults(true)}>Check my responses</button>
      {showResults && <div className="fp-university-result"><b>{simulationScore} of {simulations.length} good decisions</b><span>Use the explanations to think about how you would approach similar situations.</span></div>}
    </div>}
  </section>;
}
