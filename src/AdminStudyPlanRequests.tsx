import { FormEvent, useEffect, useState } from "react";
import { CheckCircle2, ClipboardList, RefreshCw } from "lucide-react";
import { supabase } from "./lib/supabase";

type Request = {
  id: string; student_id: string; student_name: string; subjects: string[];
  exam_date: string | null; study_days: string[]; minutes_per_day: number;
  goal: string; difficulty: string; status: "pending" | "in_progress" | "completed" | "declined";
  admin_response: string | null; created_at: string;
};

export default function AdminStudyPlanRequests() {
  const [items, setItems] = useState<Request[]>([]);
  const [responses, setResponses] = useState<Record<string,string>>({});
  const [statuses, setStatuses] = useState<Record<string,Request["status"]>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    if (!supabase) { setError("Database connection is unavailable."); return; }
    setBusy(true); setError("");
    const { data, error: loadError } = await supabase.from("study_plan_requests")
      .select("*").order("created_at", { ascending: false }).limit(200);
    if (loadError) setError("Could not load study-plan requests. Check the migration and admin permissions.");
    else {
      const rows = (data || []) as Request[];
      setItems(rows);
      setResponses(Object.fromEntries(rows.map(x => [x.id, x.admin_response || ""])));
      setStatuses(Object.fromEntries(rows.map(x => [x.id, x.status])));
    }
    setBusy(false);
  }

  useEffect(() => { void load(); }, []);

  async function save(e: FormEvent, item: Request) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true); setError(""); setNotice("");
    const { error: saveError } = await supabase.from("study_plan_requests").update({
      status: statuses[item.id] || item.status,
      admin_response: (responses[item.id] || "").trim(),
      updated_at: new Date().toISOString()
    }).eq("id", item.id);
    if (saveError) setError("Could not save this response. Check the database migration and admin permissions.");
    else { setNotice("Response saved for " + (item.student_name || "student") + "."); await load(); }
    setBusy(false);
  }

  return <article className="fp-admin-panel">
    <div className="fp-admin-panel-head"><div><h2>Study-plan requests</h2><p>Review students' needs and send a practical study-plan response.</p></div><button type="button" className="fp-secondary" onClick={() => void load()} disabled={busy}><RefreshCw size={15}/> Refresh</button></div>
    {notice && <div className="fp-alert success"><CheckCircle2 size={16}/> {notice}</div>}
    {error && <div className="fp-alert error">{error}</div>}
    {items.map(item => <form className="fp-support-ticket fp-admin-form" key={item.id} onSubmit={e => void save(e,item)}>
      <div className="fp-admin-panel-head"><div><b>{item.student_name || "Student"}</b><small>{new Date(item.created_at).toLocaleString()}</small></div><span className="fp-status-pill">{item.status.replace("_"," ")}</span></div>
      <p><b>Subjects:</b> {item.subjects.join(" · ") || "Not specified"}</p>
      <p><b>Goal:</b> {item.goal}</p>
      <p><b>Difficulty:</b> {item.difficulty}</p>
      <p><b>Availability:</b> {item.study_days.join(", ")} · {item.minutes_per_day} minutes/day {item.exam_date ? "· Exam: "+item.exam_date : ""}</p>
      <label>Request status<select value={statuses[item.id] || item.status} onChange={e => setStatuses(v => ({...v,[item.id]:e.target.value as Request["status"]}))}><option value="pending">Pending</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="declined">Declined</option></select></label>
      <label>Response / prepared study plan<textarea rows={5} value={responses[item.id] ?? ""} onChange={e => setResponses(v => ({...v,[item.id]:e.target.value}))} placeholder="Write the student's suggested weekly plan, topics to prioritise and next steps."/></label>
      <button className="fp-primary" disabled={busy}>Save response</button>
    </form>)}
    {!items.length && !busy && <p className="fp-empty"><ClipboardList size={18}/> No study-plan requests yet.</p>}
  </article>;
}
