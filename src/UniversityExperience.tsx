import { useEffect, useMemo, useState } from "react";
import { BookOpen, Building2, CalendarDays, CheckCircle2, ChevronRight, ClipboardList, GraduationCap, Laptop, Lightbulb, Map, Presentation, ShieldCheck, Sparkles, Users } from "lucide-react";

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
const storageKey = "scholarstep-university-experience-v1";

export default function UniversityExperience({ profile }: Props) {
  const [completed, setCompleted] = useState<string[]>([]);
  const [activeModule, setActiveModule] = useState<ModuleId | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [showResults, setShowResults] = useState(false);
  const [section, setSection] = useState<"overview" | "learning" | "simulation">("overview");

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

    {section === "simulation" && <div className="fp-university-simulation">
      <div><small>UNIVERSITY LIFE PRACTICE</small><h2>What would you do?</h2><p>Choose the most responsible response in each situation. This is practice, not a graded examination.</p></div>
      {simulations.map((item, index) => <article key={item.id}><span>SCENARIO {index + 1}</span><h3>{item.title}</h3><p>{item.prompt}</p><div>{item.options.map((option, i) => <label key={option} className={answers[item.id] === i ? "selected" : ""}><input type="radio" name={item.id} checked={answers[item.id] === i} onChange={() => { setAnswers(old => ({ ...old, [item.id]: i })); setShowResults(false); }}/>{option}</label>)}</div>{showResults && <p className="fp-university-explanation"><b>{answers[item.id] === item.answer ? "Good choice." : "Suggested response:"}</b> {item.explanation}</p>}</article>)}
      <button className="fp-university-complete" disabled={Object.keys(answers).length !== simulations.length} onClick={() => setShowResults(true)}>Check my responses</button>
      {showResults && <div className="fp-university-result"><b>{simulationScore} of {simulations.length} good decisions</b><span>Use the explanations to think about how you would approach similar situations.</span></div>}
    </div>}
  </section>;
}
