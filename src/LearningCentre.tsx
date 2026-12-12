import { FormEvent, useCallback, useEffect, useState } from "react";
import { BookOpen, CheckCircle2, Clock3, FileText, GraduationCap, Plus, RefreshCw, ShieldCheck, Users, Video } from "lucide-react";
import { supabase } from "./lib/supabase";

type Course = {
  id: string; teacher_id: string; title: string; slug: string; short_description: string;
  description: string; category: string; level: string; status: "draft" | "published" | "archived";
  price_ngn: number; estimated_minutes: number; created_at: string;
};
type Lesson = {
  id: string; course_id: string; title: string; summary: string; content: string;
  video_url: string | null; attachment_path: string | null; sort_order: number; status: "draft" | "published";
  estimated_minutes: number;
};

type Assignment = { id:string; course_id:string; title:string; instructions:string; due_at:string|null; points:number; status:"draft"|"published"|"closed"; created_at:string };
type Submission = { id:string; assignment_id:string; student_id:string; response:string; submitted_at:string; score:number|null; feedback:string|null; graded_at:string|null };
type LessonProgress = { lesson_id:string; completed_at:string|null; last_position_seconds:number };
\ntype TeacherProfile = {
  user_id: string; display_name: string; bio: string; expertise: string[];
  application_status: "pending" | "approved" | "rejected" | "suspended";
};
type Props = { profile: { full_name: string; role: string } | null; isOnline: boolean };

export default function LearningCentre({ profile, isOnline }: Props) {
  const [userId, setUserId] = useState("");
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrolledIds, setEnrolledIds] = useState<string[]>([]);
  const [teacher, setTeacher] = useState<TeacherProfile | null>(null);
  const [pendingTeachers, setPendingTeachers] = useState<TeacherProfile[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [activeLesson, setActiveLesson] = useState<Lesson | null>(null);
  const [tab, setTab] = useState<"explore" | "my-learning" | "teach" | "review">("explore");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [application, setApplication] = useState({ display_name: profile?.full_name || "", bio: "", expertise: "" });
  const [courseForm, setCourseForm] = useState({ title: "", short_description: "", description: "", category: "UTME preparation", level: "All levels" });
  const [lessonForm, setLessonForm] = useState({ title: "", summary: "", content: "", video_url: "", estimated_minutes: "10" });
  const [lessonFile, setLessonFile] = useState<File | null>(null);\n  const [assignments, setAssignments] = useState<Assignment[]>([]);\n  const [submissions, setSubmissions] = useState<Submission[]>([]);\n  const [assignmentForm, setAssignmentForm] = useState({ title: "", instructions: "", due_at: "", points: "100" });\n  const [submissionDrafts, setSubmissionDrafts] = useState<Record<string,string>>({});\n  const [gradeDrafts, setGradeDrafts] = useState<Record<string,{score:string;feedback:string}>>({});
  const [lessonProgress, setLessonProgress] = useState<LessonProgress[]>([]);

  const load = useCallback(async () => {
    if (!supabase) return;
    setError("");
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) { setError("Sign in to use the learning centre."); return; }
    const id = authData.user.id;
    setUserId(id);
    const [courseResult, enrolResult, teacherResult] = await Promise.all([
      supabase.from("courses").select("*").order("created_at", { ascending: false }),
      supabase.from("course_enrollments").select("course_id").eq("student_id", id),
      supabase.from("teacher_profiles").select("*").eq("user_id", id).maybeSingle()
    ]);
    if (courseResult.error) setError(courseResult.error.message);
    else setCourses((courseResult.data || []) as Course[]);
    if (!enrolResult.error) setEnrolledIds((enrolResult.data || []).map((row: any) => row.course_id));
    if (!teacherResult.error && teacherResult.data) setTeacher(teacherResult.data as TeacherProfile);
    if (profile?.role === "admin") {
      const { data, error: reviewError } = await supabase.from("teacher_profiles").select("*").eq("application_status", "pending").order("created_at", { ascending: true });
      if (!reviewError) setPendingTeachers((data || []) as TeacherProfile[]);
    }
  }, [profile?.role]);

  useEffect(() => { void load(); }, [load]);

  async function openCourse(course: Course) {
    setSelectedCourse(course);
    setActiveLesson(null);
    if (!supabase) return;
    const [lessonResult, assignmentResult, progressResult] = await Promise.all([
      supabase.from("course_lessons").select("*").eq("course_id", course.id).order("sort_order"),
      supabase.from("course_assignments").select("*").eq("course_id", course.id).order("created_at", { ascending: false }),
      supabase.from("lesson_progress").select("lesson_id,completed_at,last_position_seconds").eq("student_id", userId)
    ]);
    if (lessonResult.error) setError(lessonResult.error.message);
    else setLessons((lessonResult.data || []) as Lesson[]);
    if (progressResult.error) setError(progressResult.error.message);
    else setLessonProgress((progressResult.data || []) as LessonProgress[]);
    if (assignmentResult.error) setError(assignmentResult.error.message);
    else {
      const items = (assignmentResult.data || []) as Assignment[];
      setAssignments(items);
      if (items.length) {
        const { data: submitted, error: submissionError } = await supabase.from("assignment_submissions").select("*").in("assignment_id", items.map(item => item.id));
        if (submissionError) setError(submissionError.message);
        else {
          const rows = (submitted || []) as Submission[];
          setSubmissions(rows);
          setSubmissionDrafts(Object.fromEntries(rows.filter(row => row.student_id === userId).map(row => [row.assignment_id,row.response])));
          setGradeDrafts(Object.fromEntries(rows.map(row => [row.id,{score:row.score == null ? "" : String(row.score),feedback:row.feedback || ""}])));
        }
      } else { setSubmissions([]); }
    }
  }

  async function enrol(course: Course) {
    if (!supabase || !userId || !isOnline) return;
    setBusy(true); setError(""); setNotice("");
    const { error: enrolError } = await supabase.from("course_enrollments").insert({ course_id: course.id, student_id: userId });
    if (enrolError && enrolError.code !== "23505") setError(enrolError.message);
    else { setEnrolledIds(old => old.includes(course.id) ? old : [...old, course.id]); setNotice("You are enrolled. Your course is now in My Learning."); }
    setBusy(false);
  }

  async function applyToTeach(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !isOnline) return;
    setBusy(true); setError(""); setNotice("");
    const { error: applyError } = await supabase.from("teacher_profiles").insert({
      user_id: userId, display_name: application.display_name.trim(),
      bio: application.bio.trim(),
      expertise: application.expertise.split(",").map(value => value.trim()).filter(Boolean),
      application_status: "pending"
    });
    if (applyError) setError(applyError.code === "23505" ? "A teacher application already exists for this account." : applyError.message);
    else { setTeacher({ user_id: userId, display_name: application.display_name, bio: application.bio, expertise: application.expertise.split(",").map(v => v.trim()).filter(Boolean), application_status: "pending" }); setNotice("Your teacher application has been submitted for admin review."); }
    setBusy(false);
  }

  async function createCourse(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !teacher || teacher.application_status !== "approved") return;
    setBusy(true); setError(""); setNotice("");
    const slug = courseForm.title.toLowerCase().trim().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const { error: createError } = await supabase.from("courses").insert({
      teacher_id: userId, title: courseForm.title.trim(), slug,
      short_description: courseForm.short_description.trim(), description: courseForm.description.trim(),
      category: courseForm.category, level: courseForm.level, status: "draft", price_ngn: 0
    });
    if (createError) setError(createError.message);
    else { setCourseForm({ title: "", short_description: "", description: "", category: "UTME preparation", level: "All levels" }); setNotice("Course saved as a draft. Add lessons, then publish it when ready."); await load(); }
    setBusy(false);
  }

  async function addLesson(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !selectedCourse || selectedCourse.teacher_id !== userId) return;
    const allowedTypes = ["application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
    if (lessonFile && (!allowedTypes.includes(lessonFile.type) || lessonFile.size > 20 * 1024 * 1024)) {
      setError("Choose a PDF, image, text file or DOCX file under 20 MB.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    const { data: createdLesson, error: addError } = await supabase.from("course_lessons").insert({
      course_id: selectedCourse.id, title: lessonForm.title.trim(), summary: lessonForm.summary.trim(),
      content: lessonForm.content.trim(), video_url: lessonForm.video_url.trim() || null,
      estimated_minutes: Math.max(0, Number(lessonForm.estimated_minutes) || 0),
      sort_order: lessons.length, status: "draft"
    }).select("id").single();
    if (addError || !createdLesson) {
      setError(addError?.message || "The lesson could not be created.");
      setBusy(false);
      return;
    }
    if (lessonFile) {
      const safeName = lessonFile.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-100);
      const path = `courses/${selectedCourse.id}/${createdLesson.id}/${Date.now()}-${safeName}`;
      const { error: uploadError } = await supabase.storage.from("scholarstep-course-files").upload(path, lessonFile, { contentType: lessonFile.type, upsert: false });
      if (uploadError) {
        setError("Lesson was created, but the attachment upload failed: " + uploadError.message);
        setBusy(false);
        await openCourse(selectedCourse);
        return;
      }
      const { error: attachError } = await supabase.from("course_lessons").update({ attachment_path: path }).eq("id", createdLesson.id);
      if (attachError) {
        await supabase.storage.from("scholarstep-course-files").remove([path]);
        setError("The file uploaded but could not be linked to the lesson: " + attachError.message);
        setBusy(false);
        await openCourse(selectedCourse);
        return;
      }
    }
    setLessonForm({ title: "", summary: "", content: "", video_url: "", estimated_minutes: "10" });
    setLessonFile(null);
    setNotice(lessonFile ? "Lesson and attachment saved as a draft." : "Lesson saved as a draft.");
    await openCourse(selectedCourse);
    setBusy(false);
  }

  async function openAttachment(lesson: Lesson) {
    if (!supabase || !lesson.attachment_path) return;
    setError("");
    const { data, error: fileError } = await supabase.storage.from("scholarstep-course-files").createSignedUrl(lesson.attachment_path, 300);
    if (fileError || !data?.signedUrl) {
      setError(fileError?.message || "This attachment is not available to your account.");
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }


  async function createAssignment(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !selectedCourse || selectedCourse.teacher_id !== userId || !isOnline) return;
    setBusy(true); setError(""); setNotice("");
    const { error: createError } = await supabase.from("course_assignments").insert({
      course_id: selectedCourse.id, title: assignmentForm.title.trim(),
      instructions: assignmentForm.instructions.trim(),
      due_at: assignmentForm.due_at ? new Date(assignmentForm.due_at).toISOString() : null,
      points: Math.max(1, Math.min(1000, Number(assignmentForm.points) || 100)),
      status: "published"
    });
    if (createError) setError(createError.message);
    else {
      setAssignmentForm({ title: "", instructions: "", due_at: "", points: "100" });
      setNotice("Assignment published for enrolled students.");
      await openCourse(selectedCourse);
    }
    setBusy(false);
  }

  async function submitAssignment(assignment: Assignment) {
    if (!supabase || !userId || !isOnline) return;
    const response = (submissionDrafts[assignment.id] || "").trim();
    if (!response) { setError("Write your assignment response before submitting."); return; }
    setBusy(true); setError(""); setNotice("");
    const existing = submissions.find(row => row.assignment_id === assignment.id && row.student_id === userId);
    const result = existing
      ? await supabase.from("assignment_submissions").update({ response, submitted_at: new Date().toISOString() }).eq("id", existing.id)
      : await supabase.from("assignment_submissions").insert({ assignment_id: assignment.id, student_id: userId, response });
    if (result.error) setError(result.error.message);
    else { setNotice("Your assignment has been submitted."); await openCourse(selectedCourse!); }
    setBusy(false);
  }

  async function gradeSubmission(submission: Submission, assignment: Assignment) {
    if (!supabase || !isOnline) return;
    const draft = gradeDrafts[submission.id] || { score: "", feedback: "" };
    const score = Number(draft.score);
    if (!Number.isFinite(score) || score < 0 || score > assignment.points) {
      setError(`Enter a score from 0 to ${assignment.points}.`);
      return;
    }
    setBusy(true); setError(""); setNotice("");
    const { error: gradeError } = await supabase.from("assignment_submissions").update({
      score, feedback: draft.feedback.trim(), graded_at: new Date().toISOString(), graded_by: userId
    }).eq("id", submission.id);
    if (gradeError) setError(gradeError.message);
    else { setNotice("Submission graded."); await openCourse(selectedCourse!); }
    setBusy(false);
  }

  async function markLessonComplete(lesson:Lesson) {
    if (!supabase || !isOnline || !enrolledIds.includes(lesson.course_id)) return;
    setBusy(true); setError(""); setNotice("");
    const {error:progressError}=await supabase.from("lesson_progress").upsert({
      lesson_id:lesson.id,student_id:userId,completed_at:new Date().toISOString(),updated_at:new Date().toISOString()
    },{onConflict:"lesson_id,student_id"});
    if(progressError) setError(progressError.message);
    else {
      setLessonProgress(old=>[...old.filter(item=>item.lesson_id!==lesson.id),{lesson_id:lesson.id,completed_at:new Date().toISOString(),last_position_seconds:0}]);
      setNotice("Lesson marked as completed.");
    }
    setBusy(false);
  }

  async function publishCourse(course: Course) {
    if (!supabase) return;
    setBusy(true); setError(""); setNotice("");
    const { error: publishError } = await supabase.from("courses").update({ status: "published" }).eq("id", course.id);
    if (publishError) setError(publishError.message);
    else { setNotice("Course published and available in the course catalogue."); await load(); }
    setBusy(false);
  }

  async function reviewTeacher(user_id: string, status: "approved" | "rejected") {
    if (!supabase || profile?.role !== "admin") return;
    setBusy(true); setError(""); setNotice("");
    const { error: reviewError } = await supabase.from("teacher_profiles").update({ application_status: status, reviewed_by: userId, reviewed_at: new Date().toISOString() }).eq("user_id", user_id);
    if (reviewError) setError(reviewError.message);
    else { setNotice(status === "approved" ? "Teacher approved." : "Application declined."); await load(); }
    setBusy(false);
  }

  const visibleCourses = courses.filter(course => course.status === "published" || course.teacher_id === userId || profile?.role === "admin");
  const ownCourses = courses.filter(course => course.teacher_id === userId);
  const myCourses = visibleCourses.filter(course => enrolledIds.includes(course.id));

  return <section className="sc-learning">
    <div className="sc-hero">
      <div><span className="sc-eyebrow">LEARN SOMETHING NEW</span><h1>Learning Centre</h1><p>Explore lessons, learn from teachers and build your knowledge beyond practice exams.</p></div>
      <div className="sc-hero-icon"><GraduationCap size={34}/></div>
    </div>
    <div className="sc-tabs">
      <button className={tab === "explore" ? "active" : ""} onClick={() => setTab("explore")}><BookOpen size={16}/> Explore courses</button>
      <button className={tab === "my-learning" ? "active" : ""} onClick={() => setTab("my-learning")}><CheckCircle2 size={16}/> My learning</button>
      <button className={tab === "teach" ? "active" : ""} onClick={() => setTab("teach")}><GraduationCap size={16}/> Teach on ScholarStep</button>
      {profile?.role === "admin" && <button className={tab === "review" ? "active" : ""} onClick={() => setTab("review")}><ShieldCheck size={16}/> Teacher approvals ({pendingTeachers.length})</button>}
    </div>
    {!isOnline && <div className="sc-info">You are offline. Your existing CBT content remains available, but course enrolment and teacher actions need an internet connection.</div>}
    {error && <div className="sc-error">{error}</div>}
    {notice && <div className="sc-notice">{notice}</div>}

    {selectedCourse ? <div className="sc-course-detail">
      <button className="sc-back" onClick={() => { setSelectedCourse(null); setActiveLesson(null); }}>← Back to courses</button>
      <div className="sc-course-heading"><span>{selectedCourse.category}</span><h2>{selectedCourse.title}</h2><p>{selectedCourse.description || selectedCourse.short_description}</p><small>{selectedCourse.level} · {selectedCourse.estimated_minutes || "Flexible"} minutes</small></div>
      {selectedCourse.teacher_id !== userId && !enrolledIds.includes(selectedCourse.id) && <button className="sc-primary" disabled={busy || !isOnline || selectedCourse.price_ngn > 0} onClick={() => void enrol(selectedCourse)}>{selectedCourse.price_ngn > 0 ? "Paid enrolment not yet enabled" : "Enrol in this free course"}</button>}
      {selectedCourse.teacher_id === userId && <form className="sc-form" onSubmit={addLesson}><h3>Add a lesson</h3><label>Lesson title<input required value={lessonForm.title} onChange={e => setLessonForm(v => ({...v,title:e.target.value}))}/></label><label>Short summary<input value={lessonForm.summary} onChange={e => setLessonForm(v => ({...v,summary:e.target.value}))}/></label><label>Teaching content<textarea required rows={5} value={lessonForm.content} onChange={e => setLessonForm(v => ({...v,content:e.target.value}))} placeholder="Write the lesson or teaching notes here."/></label><label>Video lesson URL (optional)<input type="url" value={lessonForm.video_url} onChange={e => setLessonForm(v => ({...v,video_url:e.target.value}))} placeholder="https://..."/></label><label>Attach a learning file (optional)<input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.docx" onChange={e => setLessonFile(e.target.files?.[0] || null)}/><small>PDF, images, TXT or DOCX · maximum 20 MB{lessonFile ? " · Selected: " + lessonFile.name : ""}</small></label><label>Estimated minutes<input type="number" min="0" value={lessonForm.estimated_minutes} onChange={e => setLessonForm(v => ({...v,estimated_minutes:e.target.value}))}/></label><button className="sc-primary" disabled={busy}>Save lesson draft</button></form>}
      {selectedCourse.teacher_id !== userId && enrolledIds.includes(selectedCourse.id) && <div className="sc-progress-card">
        <div><b>Your course progress</b><span>{lessons.length ? Math.round((lessons.filter(item=>lessonProgress.some(p=>p.lesson_id===item.id && p.completed_at)).length/lessons.length)*100) : 0}% complete</span></div>
        <div className="sc-progress-track"><span style={{width:(lessons.length ? (lessons.filter(item=>lessonProgress.some(p=>p.lesson_id===item.id && p.completed_at)).length/lessons.length)*100 : 0)+"%"}}/></div>
      </div>}
      <div className="sc-lesson-list"><h3>Course lessons</h3>{lessons.length === 0 ? <p>No lessons have been added yet.</p> : lessons.map((lesson, index) => <button key={lesson.id} className="sc-lesson-row" onClick={() => setActiveLesson(lesson)}><span className="sc-lesson-number">{index + 1}</span><span><b>{lesson.title}</b><small>{lesson.summary || "Open lesson"} · {lesson.estimated_minutes} min</small></span>{lesson.attachment_path ? <FileText size={17}/> : lesson.video_url ? <Video size={17}/> : <BookOpen size={17}/>}</button>)}</div>
      {activeLesson && <article className="sc-lesson-content"><h3>{activeLesson.title}</h3>{activeLesson.video_url && <p><a href={activeLesson.video_url} target="_blank" rel="noreferrer">Open video lesson ↗</a></p>}{activeLesson.attachment_path && <p><button className="sc-file-open" onClick={() => void openAttachment(activeLesson)}><FileText size={16}/> Open lesson attachment</button></p>}<div>{activeLesson.content}</div>{enrolledIds.includes(selectedCourse.id) && <button className="sc-primary sc-complete-lesson" disabled={busy || !isOnline || !!lessonProgress.find(p=>p.lesson_id===activeLesson.id && p.completed_at)} onClick={()=>void markLessonComplete(activeLesson)}>{lessonProgress.find(p=>p.lesson_id===activeLesson.id && p.completed_at) ? "Lesson completed ✓" : "Mark lesson as complete"}</button>}</article>\n
      <section className="sc-assignment-area">
        <div className="sc-section-heading"><div><h3>Assignments</h3><p>Course tasks, student submissions and teacher feedback.</p></div></div>
        {selectedCourse.teacher_id === userId && <form className="sc-form" onSubmit={createAssignment}>
          <h3><Plus size={18}/> Create an assignment</h3>
          <label>Assignment title<input required value={assignmentForm.title} onChange={e => setAssignmentForm(v => ({...v,title:e.target.value}))}/></label>
          <label>Instructions<textarea required rows={4} value={assignmentForm.instructions} onChange={e => setAssignmentForm(v => ({...v,instructions:e.target.value}))} placeholder="Explain what students should do."/></label>
          <div className="sc-form-row">
            <label>Due date (optional)<input type="datetime-local" value={assignmentForm.due_at} onChange={e => setAssignmentForm(v => ({...v,due_at:e.target.value}))}/></label>
            <label>Total marks<input type="number" min="1" max="1000" value={assignmentForm.points} onChange={e => setAssignmentForm(v => ({...v,points:e.target.value}))}/></label>
          </div>
          <button className="sc-primary" disabled={busy || !isOnline}>Publish assignment</button>
        </form>}
        {assignments.filter(item => item.status === "published" || selectedCourse.teacher_id === userId).length === 0
          ? <div className="sc-empty"><h3>No assignments yet</h3><p>Course assignments will appear here when the teacher publishes them.</p></div>
          : assignments.filter(item => item.status === "published" || selectedCourse.teacher_id === userId).map(item => {
            const mine = submissions.find(row => row.assignment_id === item.id && row.student_id === userId);
            const itemSubmissions = submissions.filter(row => row.assignment_id === item.id);
            return <article className="sc-assignment-card" key={item.id}>
              <div className="sc-section-heading"><div><h4>{item.title}</h4><p>{item.points} marks{item.due_at ? " · Due " + new Date(item.due_at).toLocaleString() : ""}</p></div><span>{item.status}</span></div>
              <p className="sc-assignment-instructions">{item.instructions}</p>
              {selectedCourse.teacher_id !== userId && <div className="sc-form">
                <label>Your response<textarea rows={5} value={submissionDrafts[item.id] ?? mine?.response ?? ""} disabled={!!mine?.graded_at} onChange={e => setSubmissionDrafts(v => ({...v,[item.id]:e.target.value}))} placeholder="Write your answer here."/></label>
                {mine?.graded_at ? <div className="sc-notice">Graded: {mine.score}/{item.points}. {mine.feedback || "No written feedback."}</div> : <button className="sc-primary" disabled={busy || !isOnline} onClick={() => void submitAssignment(item)}>{mine ? "Update submission" : "Submit assignment"}</button>}
              </div>}
              {selectedCourse.teacher_id === userId && <div className="sc-submissions">
                <h4>Student submissions ({itemSubmissions.length})</h4>
                {itemSubmissions.length === 0 ? <p>No students have submitted yet.</p> : itemSubmissions.map(row => <div className="sc-submission-card" key={row.id}>
                  <p>{row.response}</p><small>Submitted {new Date(row.submitted_at).toLocaleString()}</small>
                  <div className="sc-form-row">
                    <label>Score (out of {item.points})<input type="number" min="0" max={item.points} value={gradeDrafts[row.id]?.score ?? (row.score == null ? "" : String(row.score))} disabled={!!row.graded_at} onChange={e => setGradeDrafts(v => ({...v,[row.id]:{score:e.target.value,feedback:v[row.id]?.feedback ?? row.feedback ?? ""}}))}/></label>
                    <label>Feedback<textarea rows={2} value={gradeDrafts[row.id]?.feedback ?? row.feedback ?? ""} disabled={!!row.graded_at} onChange={e => setGradeDrafts(v => ({...v,[row.id]:{score:v[row.id]?.score ?? (row.score == null ? "" : String(row.score)),feedback:e.target.value}}))}/></label>
                  </div>
                  {!row.graded_at && <button className="sc-primary" disabled={busy || !isOnline} onClick={() => void gradeSubmission(row,item)}>Save grade</button>}
                  {row.graded_at && <small>Graded: {row.score}/{item.points}</small>}
                </div>)}
              </div>}
            </article>;
          })}
      </section>
}
    </div> : <>
      {tab === "explore" && <div className="sc-course-grid">{visibleCourses.filter(course => course.status === "published").map(course => <article className="sc-course-card" key={course.id}><div className="sc-course-art"><BookOpen size={28}/><span>{course.category}</span></div><div className="sc-course-body"><small>{course.level}</small><h3>{course.title}</h3><p>{course.short_description}</p><div className="sc-course-meta"><span><Clock3 size={14}/>{course.estimated_minutes || "Self-paced"} min</span><span>{course.price_ngn === 0 ? "Free" : "₦" + course.price_ngn.toLocaleString()}</span></div><button onClick={() => void openCourse(course)}>View course</button></div></article>)}{visibleCourses.filter(course => course.status === "published").length === 0 && <div className="sc-empty"><BookOpen size={30}/><h3>Courses are coming</h3><p>Approved teachers will publish lessons here. Check back as the learning library grows.</p></div>}</div>}
      {tab === "my-learning" && <div className="sc-course-grid">{myCourses.map(course => <article className="sc-course-card" key={course.id}><div className="sc-course-art"><CheckCircle2 size={28}/><span>Enrolled</span></div><div className="sc-course-body"><small>{course.category}</small><h3>{course.title}</h3><p>{course.short_description}</p><button onClick={() => void openCourse(course)}>Continue learning</button></div></article>)}{myCourses.length === 0 && <div className="sc-empty"><BookOpen size={30}/><h3>Your learning space is ready</h3><p>Enrol in a course from Explore courses and it will appear here.</p></div>}</div>}
      {tab === "teach" && <div className="sc-teacher-area">
        {!teacher && <form className="sc-form" onSubmit={applyToTeach}><h2>Become a teacher</h2><p>Submit your details. An administrator will review your application before you can publish courses.</p><label>Display name<input required value={application.display_name} onChange={e => setApplication(v => ({...v,display_name:e.target.value}))}/></label><label>Short teaching biography<textarea rows={4} value={application.bio} onChange={e => setApplication(v => ({...v,bio:e.target.value}))}/></label><label>Subjects or areas you teach<input value={application.expertise} onChange={e => setApplication(v => ({...v,expertise:e.target.value}))} placeholder="Biology, Chemistry, Mathematics"/></label><button className="sc-primary" disabled={busy || !isOnline}>Submit teacher application</button></form>}
        {teacher && teacher.application_status !== "approved" && <div className="sc-status-card"><ShieldCheck size={28}/><h2>Teacher application: {teacher.application_status}</h2><p>{teacher.application_status === "pending" ? "Your application is waiting for administrator review. You will be able to create courses once approved." : "Your application is not currently approved. Contact the platform administrator for more information."}</p></div>}
        {teacher?.application_status === "approved" && <div className="sc-teacher-workspace"><div className="sc-section-heading"><div><h2>Teacher workspace</h2><p>Create courses and add your own teaching materials.</p></div><span><CheckCircle2 size={16}/> Approved teacher</span></div><form className="sc-form" onSubmit={createCourse}><h3><Plus size={18}/> Create a course</h3><label>Course title<input required value={courseForm.title} onChange={e => setCourseForm(v => ({...v,title:e.target.value}))}/></label><label>Short description<input required value={courseForm.short_description} onChange={e => setCourseForm(v => ({...v,short_description:e.target.value}))}/></label><label>Full course description<textarea rows={4} value={courseForm.description} onChange={e => setCourseForm(v => ({...v,description:e.target.value}))}/></label><div className="sc-form-row"><label>Category<input value={courseForm.category} onChange={e => setCourseForm(v => ({...v,category:e.target.value}))}/></label><label>Level<select value={courseForm.level} onChange={e => setCourseForm(v => ({...v,level:e.target.value}))}><option>All levels</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label></div><button className="sc-primary" disabled={busy || !isOnline}>Save course draft</button></form><h3>Your courses</h3><div className="sc-own-courses">{ownCourses.map(course => <div key={course.id} className="sc-own-course"><div><b>{course.title}</b><small>{course.status} · {course.category}</small></div><button onClick={() => void openCourse(course)}>Manage lessons</button>{course.status === "draft" && <button disabled={busy || !isOnline} onClick={() => void publishCourse(course)}>Publish</button>}</div>)}{ownCourses.length === 0 && <p>You have not created a course yet.</p>}</div></div>}
      </div>}
      {tab === "review" && profile?.role === "admin" && <div className="sc-review-list"><h2>Teacher applications</h2>{pendingTeachers.map(item => <article className="sc-review-card" key={item.user_id}><div><h3>{item.display_name}</h3><p>{item.bio || "No biography supplied."}</p><small>{item.expertise.join(" · ")}</small></div><div className="sc-review-actions"><button disabled={busy || !isOnline} onClick={() => void reviewTeacher(item.user_id,"approved")}>Approve</button><button disabled={busy || !isOnline} onClick={() => void reviewTeacher(item.user_id,"rejected")}>Decline</button></div></article>)}{pendingTeachers.length === 0 && <div className="sc-empty"><Users size={28}/><p>No pending teacher applications.</p></div>}</div>}
    </>}
    <div className="sc-refresh"><button onClick={() => void load()}><RefreshCw size={15}/> Refresh learning centre</button></div>
  </section>;
}
