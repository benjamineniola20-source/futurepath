import { FormEvent, useEffect, useState } from "react";
import { BookOpen, Users, ClipboardList, Video, Plus, LogOut, GraduationCap, RefreshCw } from "lucide-react";
import { supabase } from "./lib/supabase";

type Course = { id: string; title: string; short_description: string; category: string; status: string; created_at: string; price_ngn: number };
type Props = { onSignOut: () => void };

export default function TeacherDashboard({ onSignOut }: Props) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [studentCount, setStudentCount] = useState(0);
  const [lessonCount, setLessonCount] = useState(0);
  const [teacherName, setTeacherName] = useState("Teacher");
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("UTME");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadDashboard() {
    if (!supabase) return;
    setLoading(true); setError("");
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;
    if (!user) { setError("Your session has expired. Please sign in again."); setLoading(false); return; }
    const [profileResult, courseResult] = await Promise.all([
      supabase.from("teacher_profiles").select("display_name,application_status").eq("user_id", user.id).maybeSingle(),
      supabase.from("courses").select("id,title,short_description,category,status,created_at,price_ngn").eq("teacher_id", user.id).order("created_at", { ascending: false })
    ]);
    if (profileResult.error) setError(profileResult.error.message);
    else if (profileResult.data?.application_status !== "approved") setError("Teacher approval could not be confirmed. Please sign out and contact the administrator.");
    else setTeacherName(profileResult.data.display_name || user.user_metadata?.full_name || "Teacher");
    if (courseResult.error) setError(courseResult.error.message);
    const items = (courseResult.data || []) as Course[];
    setCourses(items);
    if (items.length) {
      const ids = items.map(item => item.id);
      const [enrolments, lessons] = await Promise.all([
        supabase.from("course_enrollments").select("id", { count: "exact", head: true }).in("course_id", ids),
        supabase.from("course_lessons").select("id", { count: "exact", head: true }).in("course_id", ids)
      ]);
      setStudentCount(enrolments.count || 0); setLessonCount(lessons.count || 0);
    } else { setStudentCount(0); setLessonCount(0); }
    setLoading(false);
  }

  useEffect(() => { void loadDashboard(); }, []);

  async function createCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true); setError(""); setNotice("");
    const { data } = await supabase.auth.getUser();
    if (!data.user) { setError("Please sign in again."); setBusy(false); return; }
    const slug = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + Math.random().toString(36).slice(2, 7);
    const { error: insertError } = await supabase.from("courses").insert({
      teacher_id: data.user.id, title: title.trim(), slug, short_description: description.trim(),
      description: description.trim(), category, level: "All levels", education_level: "UTME Preparation", class_level: "", curriculum: "UTME", subject_name: category, estimated_minutes: 0, price_ngn: 0, status: "draft"
    });
    if (insertError) setError(insertError.message);
    else { setTitle(""); setDescription(""); setShowForm(false); setNotice("Your course draft has been created."); await loadDashboard(); }
    setBusy(false);
  }

  return <div className="teacher-shell">
    <header className="teacher-topbar"><div className="teacher-brand"><span><GraduationCap size={23}/></span><b>ScholarStep <small>TEACHER</small></b></div><button onClick={onSignOut}><LogOut size={16}/> Sign out</button></header>
    <main className="teacher-content">
      <div className="teacher-heading"><div><small>YOUR TEACHING SPACE</small><h1>Welcome, {teacherName}</h1><p>Manage your courses and support your students from one place.</p></div><button className="teacher-refresh" onClick={()=>void loadDashboard()}><RefreshCw size={15}/> Refresh</button></div>
      {error && <div className="teacher-alert error">{error}</div>}{notice && <div className="teacher-alert success">{notice}</div>}
      <section className="teacher-stats">
        <article><BookOpen/><span>My courses</span><b>{courses.length}</b></article>
        <article><Users/><span>Enrolments</span><b>{studentCount}</b></article>
        <article><ClipboardList/><span>Lessons</span><b>{lessonCount}</b></article>
      </section>
      <section className="teacher-actions">
        <button onClick={()=>setShowForm(v=>!v)}><Plus size={18}/><span><b>Create a course</b><small>Start a new course draft</small></span></button>
        <article><Video size={18}/><span><b>Live classes</b><small>Schedule sessions from a course</small></span></article>
      </section>
      {showForm && <form className="teacher-course-form" onSubmit={createCourse}><h2>New course</h2><label>Course title<input required maxLength={150} value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. UTME Mathematics Masterclass"/></label><label>Short description<textarea rows={3} maxLength={500} value={description} onChange={e=>setDescription(e.target.value)} placeholder="What will students learn?"/></label><label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option>UTME</option><option>Post-UTME</option><option>WAEC</option><option>NECO</option><option>General</option></select></label><div className="teacher-form-actions"><button type="button" onClick={()=>setShowForm(false)}>Cancel</button><button disabled={busy}>{busy?"Saving…":"Save course draft"}</button></div></form>}
      <section className="teacher-courses"><div className="teacher-section-title"><div><h2>My courses</h2><p>Your courses and their publication status.</p></div></div>
        {loading ? <p className="teacher-empty">Loading your teaching workspace…</p> : courses.length ? courses.map(course=><article className="teacher-course-row" key={course.id}><div className="teacher-course-icon"><BookOpen size={19}/></div><div className="teacher-course-info"><b>{course.title}</b><small>{course.category} · Created {new Date(course.created_at).toLocaleDateString()}</small><p>{course.short_description || "No course description yet."}</p></div><span className={"teacher-status "+course.status}>{course.status}</span></article>) : <div className="teacher-empty"><BookOpen size={28}/><b>No courses yet</b><p>Create your first course draft. You can add lessons, materials and quizzes as the teacher workspace expands.</p></div>}
      </section>
      <p className="teacher-footnote">Course publishing and student access remain controlled by platform approval and database permissions.</p>
    </main>
  </div>;
}
