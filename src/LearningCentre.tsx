import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Bell, BookOpen, CheckCircle2, Clock3, FileText, GraduationCap, Plus, RefreshCw, ShieldCheck, Users, Video, UserRound, ArrowUpRight, TrendingUp, ClipboardList } from "lucide-react";
import { supabase } from "./lib/supabase";
import CourseExtras from "./CourseExtras";
import CourseFeedback from "./CourseFeedback";
import TeacherCommunity from "./TeacherCommunity";
import TeacherContactCard from "./TeacherContactCard";
import ClassroomAssessments from "./ClassroomAssessments";

type Course = {
  id: string; teacher_id: string; title: string; slug: string; short_description: string;
  description: string; category: string; level: string; education_level: string; class_level: string; curriculum: string; subject_name: string; status: "draft" | "published" | "archived"; expires_at?: string | null;
  price_ngn: number; student_stream?:string; estimated_minutes: number; created_at: string;
};
type Artifact = { id:string; creator_id:string; title:string; description:string; category:string; file_path:string; file_name:string; mime_type:string; file_size:number; status:"published"|"archived"; created_at:string };
type Lesson = {
  id: string; course_id: string; title: string; module_title: string; summary: string; content: string;
  video_url: string | null; attachment_path: string | null; attachment_url?: string | null; sort_order: number; status: "draft" | "published";
  estimated_minutes: number;
};

type Assignment = { module_title?:string; topic?: string; share_token?:string|null; share_expires_at?:string|null; id:string; course_id:string; title:string; instructions:string; due_at:string|null; points:number; status:"draft"|"published"|"closed"; created_at:string; attachment_path?:string|null; attachment_url?:string|null; attachment_name?:string|null };
type Submission = { id:string; assignment_id:string; student_id:string; response:string; submitted_at:string; score:number|null; feedback:string|null; graded_at:string|null; attachment_path?:string|null; attachment_name?:string|null; attachment_mime_type?:string|null; attachment_size?:number|null };
type LessonProgress = { lesson_id:string; completed_at:string|null; last_position_seconds:number };
type CourseQuiz = { topic?: string; share_token?:string|null; share_expires_at?:string|null; id:string; course_id:string; lesson_id:string|null; title:string; instructions:string; time_limit_minutes:number; attempts_allowed:number; status:"draft"|"published"|"closed"; created_at:string };
type BankQuestion = { id:string; question_text:string; options:string[]; correct_option:number; explanation:string; subject_id:string };
type SafeQuizQuestion = { question_id:string; prompt:string; options:string[]; sort_order:number; points:number };
type QuizAttempt = { id:string; quiz_id:string; student_id:string; score:number; max_score:number; submitted_at:string; status?:string };

type TeacherProfile = {
  user_id: string; teacher_id?: string; display_name: string; phone: string; teaching_area: string;
  qualification: string; bio: string; expertise: string[];
  application_status: "pending" | "approved" | "rejected" | "suspended";
  whatsapp_number?:string; telegram_url?:string; facebook_url?:string; public_contact_enabled?:boolean;
};
type TutorRatingRow = { teacher_id:string; rating:number };

type Props = { profile: { full_name: string; role: string } | null; isOnline: boolean; initialTab?: "explore" | "artifacts" | "announcements" | "my-learning" | "teachers" | "teach" | "review" | "assessments" };

function getScholarStepEmbed(raw:string):string|null{
  try{
    const url=new URL(raw.trim());if(url.protocol!=="https:"&&url.protocol!=="http:")return null;
    const host=url.hostname.toLowerCase().replace(/^www\./,"");
    if(host==="youtu.be"){const id=url.pathname.split("/").filter(Boolean)[0];return id?"https://www.youtube-nocookie.com/embed/"+id:null;}
    if(["youtube.com","m.youtube.com","music.youtube.com"].includes(host)){const id=url.searchParams.get("v")||url.pathname.match(/\/(?:embed|shorts|live)\/([^/?]+)/)?.[1];return id?"https://www.youtube-nocookie.com/embed/"+id:null;}
    if(host==="vimeo.com"||host==="player.vimeo.com"){const id=url.pathname.split("/").filter(Boolean).pop();return id&&/^\d+$/.test(id)?"https://player.vimeo.com/video/"+id:null;}
    if(host==="dai.ly"){const id=url.pathname.split("/").filter(Boolean)[0];return id?"https://www.dailymotion.com/embed/video/"+id:null;}
    if(host.endsWith("dailymotion.com")){const id=url.pathname.match(/\/video\/([^_/?]+)/)?.[1];return id?"https://www.dailymotion.com/embed/video/"+id:null;}
    if(host==="twitch.tv"||host==="www.twitch.tv"){const channel=url.pathname.split("/").filter(Boolean)[0];return channel?"https://player.twitch.tv/?channel="+encodeURIComponent(channel)+"&parent="+encodeURIComponent(window.location.hostname):null;}
    return url.toString();
  }catch{return null;}
}
function isDirectVideoUrl(raw:string):boolean{return /\.(mp4|webm|ogv)(?:$|[?#])/i.test(raw);}

function uploadMimeType(file:File):string{
  const extension=file.name.toLowerCase().split(".").pop()||"";
  const types:Record<string,string>={pdf:"application/pdf",png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",webp:"image/webp",txt:"text/plain",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",ppt:"application/vnd.ms-powerpoint",pptx:"application/vnd.openxmlformats-officedocument.presentationml.presentation",mp3:"audio/mpeg",m4a:"audio/mp4",wav:"audio/wav",ogg:"audio/ogg",webm:"audio/webm",epub:"application/epub+zip",doc:"application/msword",mp4:"video/mp4"};
  return types[extension]||file.type||"application/octet-stream";
}

export default function LearningCentre({ profile, isOnline, initialTab = "explore" }: Props) {
  const [userId, setUserId] = useState("");
  const [courses, setCourses] = useState<Course[]>([]);
  const [artifacts,setArtifacts] = useState<Artifact[]>([]);
  const [artifactTitle,setArtifactTitle] = useState("");
  const [artifactDescription,setArtifactDescription] = useState("");
  const [artifactCategory,setArtifactCategory] = useState("Study material");
  const [artifactFile,setArtifactFile] = useState<File|null>(null);
  const [tutorRatings, setTutorRatings] = useState<Record<string,{average:number;count:number}>>({});
  const [enrolledIds, setEnrolledIds] = useState<string[]>([]);
  const [courseRequests,setCourseRequests] = useState<Array<{id:string;course_id:string;student_id:string;status:string;created_at:string}>>([]);
  const [enrollmentCounts, setEnrollmentCounts] = useState<Record<string, number>>({});
  const [teacher, setTeacher] = useState<TeacherProfile | null>(null);
  const [teacherFollowCount, setTeacherFollowCount] = useState(0);
  const [teacherWeeklyFollows, setTeacherWeeklyFollows] = useState<number[]>(Array(8).fill(0));
  const [teacherWeeklyEnrolments, setTeacherWeeklyEnrolments] = useState<number[]>(Array(8).fill(0));
  const [pendingTeachers, setPendingTeachers] = useState<TeacherProfile[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [activeLesson, setActiveLesson] = useState<Lesson | null>(null);
  const [tab, setTab] = useState<"explore" | "artifacts" | "announcements" | "my-learning" | "teachers" | "teach" | "review" | "assessments">(initialTab);
  const [teacherNav, setTeacherNav] = useState("home");
  const [teacherProfileSection,setTeacherProfileSection]=useState<"overview"|"professional"|"sharing">("overview");
  const [googleAvatar,setGoogleAvatar]=useState("");
  useEffect(()=>{let active=true;async function loadTeacherAvatar(){if(!supabase)return;const {data}=await supabase.auth.getUser();const user=data.user;if(!user)return;const [{data:profileData},{data:identityData}]=await Promise.all([supabase.from("profiles").select("avatar_path").eq("id",user.id).maybeSingle(),Promise.resolve({data:user})]);if(profileData?.avatar_path){const {data:signed}=await supabase.storage.from("profile-avatars").createSignedUrl(profileData.avatar_path,3600);if(active&&signed?.signedUrl){setGoogleAvatar(signed.signedUrl);return;}}const meta=identityData?.user_metadata||{};const identity=identityData?.identities?.find((item:any)=>item.provider==="google")?.identity_data||{};if(active)setGoogleAvatar(String(meta.picture||meta.avatar_url||identity.picture||identity.avatar_url||""));}void loadTeacherAvatar();return()=>{active=false}},[]);
  const [courseManagementSearch, setCourseManagementSearch] = useState("");
  const [courseStatusFilter, setCourseStatusFilter] = useState("all");
  const [courseManagementPage, setCourseManagementPage] = useState(1);
  const coursesPerPage = 8;
  const [accessStudentId, setAccessStudentId] = useState("");
  const navigateTeacher = (section: string, targetId: string) => {
    setTeacherNav(section);
    if (section === "tools" || section === "courses") {
      const target = document.getElementById(targetId);
      if (target instanceof HTMLDetailsElement) target.open = true;
    }
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [application, setApplication] = useState({ display_name: profile?.full_name || "", phone: "", teaching_area: "Secondary School", qualification: "", bio: "", expertise: "" });
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseForm, setCourseForm] = useState({ title: "", short_description: "", description: "", category: "School subjects", level: "All levels", education_level: "Senior Secondary", class_level: "SS1", curriculum: "Nigerian curriculum", subject_name: "", student_stream: "All streams", price_ngn: "0", expiry_mode: "none", expires_on: "", thumbnail_url: "" });
  const [audienceFilter, setAudienceFilter] = useState({ education_level: "All", class_level: "All", subject_name: "", search: "", student_stream: "All" });
  const [studentStream,setStudentStream]=useState("");
  const [lessonForm, setLessonForm] = useState({ title: "", module_title: "Unit 1", summary: "", content: "", video_url: "", attachment_url: "", estimated_minutes: "10" });
  const [lessonFile, setLessonFile] = useState<File | null>(null);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [documentViewer, setDocumentViewer] = useState<{url:string;name:string;type:string}|null>(null);

  useEffect(() => {
    return () => {
      if (documentViewer?.url) URL.revokeObjectURL(documentViewer.url);
    };
  }, [documentViewer]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [assignmentForm, setAssignmentForm] = useState({ title: "", module_title: "Unit 1", topic: "", instructions: "", attachment_url: "", due_at: "", points: "100" });
  const [assignmentFile, setAssignmentFile] = useState<File | null>(null);
  const [submissionDrafts, setSubmissionDrafts] = useState<Record<string,string>>({});
  const [submissionFiles, setSubmissionFiles] = useState<Record<string,File|null>>({});
  const [gradeDrafts, setGradeDrafts] = useState<Record<string,{score:string;feedback:string}>>({});
  const [lessonProgress, setLessonProgress] = useState<LessonProgress[]>([]);
  const [courseQuizzes, setCourseQuizzes] = useState<CourseQuiz[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttempt[]>([]);
  const [bankQuestions, setBankQuestions] = useState<BankQuestion[]>([]);
  const [bankSearch, setBankSearch] = useState("");
  const [selectedBankQuestionIds, setSelectedBankQuestionIds] = useState<string[]>([]);
  const [quizQuestionLimit, setQuizQuestionLimit] = useState("10");
  const [existingQuizQuestionCount, setExistingQuizQuestionCount] = useState(0);
  const [manualQuestion, setManualQuestion] = useState({prompt:"",options:"",correct_option:"0",points:"1",explanation:""});
  const [quizForm, setQuizForm] = useState({ title:"", topic:"", instructions:"", lesson_id:"", time_limit_minutes:"15", attempts_allowed:"1" });
  const [activeCourseQuiz, setActiveCourseQuiz] = useState<CourseQuiz | null>(null);
  const [activeQuizAttemptId, setActiveQuizAttemptId] = useState<string | null>(null);
  const [activeQuizQuestions, setActiveQuizQuestions] = useState<SafeQuizQuestion[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<string,number>>({});
  const [quizResult, setQuizResult] = useState<{score:number;max_score:number;percentage:number}|null>(null);
  const [quizDeadline,setQuizDeadline]=useState(0);
  const [quizSecondsLeft,setQuizSecondsLeft]=useState(0);
  const quizAutoSubmitRef = useRef(false);

  const load = useCallback(async () => {
    if (!supabase) return;
    setError("");
    const { data: authData, error: authError } = await supabase.auth.getSession();
    const currentUser = authData.session?.user;
    if (authError || !currentUser) { setError("Sign in to use the learning centre."); return; }
    const id = currentUser.id;
    setUserId(id);
    const [courseResult, enrolResult, teacherResult, studentProfileResult, tutorReviewResult, rosterResult, artifactResult, followResult] = await Promise.all([
      supabase.from("courses").select("*").order("created_at", { ascending: false }),
      supabase.from("course_enrollments").select("course_id").eq("student_id", id),
      supabase.from("teacher_profiles").select("*").eq("user_id", id).maybeSingle(),
      supabase.from("profiles").select("student_stream,education_level,class_level").eq("id",id).maybeSingle(),
      supabase.from("course_tutor_reviews").select("teacher_id,rating").limit(2000),
      supabase.from("course_enrollments").select("course_id,enrolled_at").limit(5000),
      supabase.from("learning_artifacts").select("*").order("created_at",{ascending:false}),
      profile?.role === "teacher" ? supabase.from("teacher_follows").select("created_at").eq("teacher_id",id) : Promise.resolve({data:[],error:null})
    ]);
    if (!tutorReviewResult.error) {
      const grouped:Record<string,{total:number;count:number}> = {};
      ((tutorReviewResult.data||[]) as TutorRatingRow[]).forEach(row => {
        const item=grouped[row.teacher_id] || {total:0,count:0};
        item.total += Number(row.rating)||0; item.count += 1; grouped[row.teacher_id]=item;
      });
      setTutorRatings(Object.fromEntries(Object.entries(grouped).map(([teacherId,item])=>[teacherId,{average:item.total/item.count,count:item.count}])));
    }
    if (studentProfileResult.error) setError(studentProfileResult.error.message);
    else { const stream=String(studentProfileResult.data?.student_stream||""); const education=String(studentProfileResult.data?.education_level||""); const schoolClass=String(studentProfileResult.data?.class_level||""); setStudentStream(stream); setAudienceFilter(v=>({...v,student_stream:"All",education_level:"All",class_level:"All"})); }
    if (courseResult.error) setError(courseResult.error.message);
    else setCourses((courseResult.data || []) as Course[]);
    if(artifactResult.error) setError(artifactResult.error.message); else setArtifacts((artifactResult.data||[]) as Artifact[]);
    if (!enrolResult.error) setEnrolledIds((enrolResult.data || []).map((row: any) => row.course_id));
    if (!rosterResult.error) {
      const counts: Record<string, number> = {};
      (rosterResult.data || []).forEach((row: any) => { counts[row.course_id] = (counts[row.course_id] || 0) + 1; });
      setEnrollmentCounts(counts);
      if (profile?.role === "teacher") {
        const owned = new Set((courseResult.data || []).filter((course:any)=>course.teacher_id===id).map((course:any)=>course.id));
        const weekly = Array(8).fill(0);
        const now = new Date();
        (rosterResult.data || []).forEach((row:any) => {
          if (!owned.has(row.course_id) || !row.enrolled_at) return;
          const age = Math.floor((now.getTime()-new Date(row.enrolled_at).getTime())/(7*86400000));
          if (age>=0 && age<8) weekly[7-age] += 1;
        });
        setTeacherWeeklyEnrolments(weekly);
      }
    }
    if (profile?.role === "teacher") {
      const follows = followResult.data||[];
      setTeacherFollowCount(follows.length);
      const weekly = Array(8).fill(0);
      const now = new Date();
      (follows||[]).forEach((row:any)=>{
        const age=Math.floor((now.getTime()-new Date(row.created_at).getTime())/(7*86400000));
        if(age>=0&&age<8)weekly[7-age]+=1;
      });
      setTeacherWeeklyFollows(weekly);
    }
    if (!teacherResult.error && teacherResult.data) setTeacher(teacherResult.data as TeacherProfile);
    if (profile?.role === "admin") {
      const { data, error: reviewError } = await supabase.from("teacher_profiles").select("*").eq("application_status", "pending").order("created_at", { ascending: true });
      if (!reviewError) setPendingTeachers((data || []) as TeacherProfile[]);
    }
  }, [profile?.role]);

  useEffect(() => { void load(); }, [load]);

  async function openCourse(course: Course, targetLessonId?: string) {
    if (course.expires_at && new Date(course.expires_at).getTime() <= Date.now() && course.teacher_id !== userId && profile?.role !== "admin") { setError("This course has expired and is no longer available."); return; }
    setSelectedCourse(course);
    setActiveLesson(null);
    if (!supabase) return;
    if (course.teacher_id === userId || profile?.role === "admin") {
      const {data:requestRows,error:requestError}=await supabase.from("course_enrolment_requests").select("id,course_id,student_id,status,created_at").eq("course_id",course.id).order("created_at",{ascending:false});
      if(requestError) setError(requestError.message); else setCourseRequests((requestRows||[]) as typeof courseRequests);
    } else setCourseRequests([]);
    const [lessonResult, assignmentResult, progressResult, quizResult] = await Promise.all([
      supabase.from("course_lessons").select("*").eq("course_id", course.id).order("sort_order"),
      supabase.from("course_assignments").select("*").eq("course_id", course.id).order("created_at", { ascending: false }),
      supabase.from("lesson_progress").select("lesson_id,completed_at,last_position_seconds").eq("student_id", userId),
      supabase.from("course_quizzes").select("*").eq("course_id", course.id).order("created_at", { ascending: false })
    ]);
    if (lessonResult.error) setError(lessonResult.error.message);
    else {
      const lessonRows = (lessonResult.data || []) as Lesson[];
      setLessons(lessonRows);
      if (targetLessonId) {
        const target = lessonRows.find(lesson => lesson.id === targetLessonId);
        if (target) setActiveLesson(target);
        else setError("That lesson is not available to this account. Check that you are signed in and enrolled in the course, or that the lesson is marked as a preview.");
      }
    }
    if (progressResult.error) setError(progressResult.error.message);
    else setLessonProgress((progressResult.data || []) as LessonProgress[]);
    if (quizResult.error) setError(quizResult.error.message);
    else {
      const quizRows = (quizResult.data || []) as CourseQuiz[];
      setCourseQuizzes(quizRows);
      if (quizRows.length) {
        const { data: attemptRows, error: attemptError } = await supabase.from("course_quiz_attempts").select("id,quiz_id,student_id,score,max_score,submitted_at,status").in("quiz_id", quizRows.map(q => q.id));
        if (attemptError) setError(attemptError.message);
        else setQuizAttempts((attemptRows || []) as QuizAttempt[]);
      } else setQuizAttempts([]);
    }
    if (course.teacher_id === userId || profile?.role === "admin") {
      const { data: bankRows, error: bankError } = await supabase.from("questions").select("id,question_text,options,correct_option,explanation,subject_id").eq("published", true).order("created_at", { ascending: false }).limit(500);
      if (bankError) setError(bankError.message);
      else setBankQuestions((bankRows || []) as BankQuestion[]);
    }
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

  useEffect(() => {
    if (!userId || !courses.length || selectedCourse) return;
    const params = new URLSearchParams(window.location.search);
    const courseId = params.get("courseId");
    const lessonId = params.get("lessonId");
    const assignmentId = params.get("assignmentId");
    const quizId = params.get("quizId");
    const shareToken = params.get("shareToken");
    if (!courseId) return;
    const course = courses.find(item => item.id === courseId);
    if (!course) return;
    if (assignmentId || quizId) {
      const kind = assignmentId ? "assignment" : "quiz";
      const table = kind === "assignment" ? "course_assignments" : "course_quizzes";
      void (async()=>{
        if (!shareToken || !supabase) { setError("This activity link is incomplete."); return; }
        const {data,error:linkError}=await supabase.from(table).select("id,share_token,share_expires_at").eq("id",assignmentId||quizId).eq("course_id",courseId).maybeSingle();
        if (linkError || !data || data.share_token !== shareToken || !data.share_expires_at || new Date(data.share_expires_at).getTime() <= Date.now()) {
          setError("This activity link has expired, been revoked, or is not available to your account. Sign in with an enrolled student account.");
          return;
        }
        void openCourse(course, lessonId || undefined);
      })();
      return;
    }
    void openCourse(course, lessonId || undefined);
  }, [userId, courses, selectedCourse]);

  async function enrol(course: Course) {
    if (!supabase || !userId || !isOnline) return;
    setBusy(true); setError(""); setNotice("");
    const { data: existing, error: lookupError } = await supabase.from("course_enrolment_requests").select("id,status").eq("course_id",course.id).eq("student_id",userId).maybeSingle();
    if (lookupError) { setError(lookupError.message); setBusy(false); return; }
    if (existing?.status === "approved" || enrolledIds.includes(course.id)) {
      setNotice("You are already enrolled. Continue from My Learning.");
      setBusy(false); return;
    }
    const result = existing
      ? await supabase.from("course_enrolment_requests").update({status:"pending",reviewed_at:null}).eq("id",existing.id)
      : await supabase.from("course_enrolment_requests").insert({course_id:course.id,student_id:userId,status:"pending"});
    if (result.error) setError(result.error.message);
    else setNotice("Enrolment request sent to the teacher. They can approve access or contact you about any course fee. Your progress will be saved once access is approved.");
    setBusy(false);
  }

  async function reviewCourseEnrolment(requestId:string,studentId:string,approve:boolean) {
    if(!supabase||!selectedCourse||!isOnline||(selectedCourse.teacher_id!==userId&&profile?.role!=="admin")) return;
    setBusy(true);setError("");setNotice("");
    if(approve){
      const {data:student,error:studentError}=await supabase.from("profiles").select("scholarstep_id").eq("id",studentId).maybeSingle();
      if(studentError||!student?.scholarstep_id){setError(studentError?.message||"The student's ScholarStep ID could not be found.");setBusy(false);return;}
      const {error:grantError}=await supabase.rpc("teacher_grant_course_access",{p_course_id:selectedCourse.id,p_student_scholarstep_id:student.scholarstep_id});
      if(grantError){setError(grantError.message);setBusy(false);return;}
    }
    const {error:updateError}=await supabase.from("course_enrolment_requests").update({status:approve?"approved":"declined",reviewed_at:new Date().toISOString()}).eq("id",requestId);
    if(updateError)setError(updateError.message);else{setNotice(approve?"Student enrolment approved.":"Enrolment request declined.");await load();await openCourse(selectedCourse);}
    setBusy(false);
  }

  async function grantStudentCourseAccess(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !selectedCourse || !isOnline || selectedCourse.teacher_id !== userId) return;
    const studentId = accessStudentId.trim();
    if (!studentId) return;
    setBusy(true); setError(""); setNotice("");
    const { data, error: grantError } = await supabase.rpc("teacher_grant_course_access", {
      p_course_id: selectedCourse.id,
      p_student_scholarstep_id: studentId
    });
    if (grantError) setError(grantError.message);
    else {
      setAccessStudentId("");
      setNotice(`Access granted to ${data || "the student"}. They can now open this course using their own ScholarStep account.`);
      await load();
    }
    setBusy(false);
  }

  async function saveTeacherContacts(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !teacher || teacher.application_status !== "approved" || !isOnline) return;
    setBusy(true); setError(""); setNotice("");
    const { data, error: saveError } = await supabase.rpc("teacher_update_public_contacts", {
      p_phone: teacher.phone || "",
      p_whatsapp_number: teacher.whatsapp_number || "",
      p_telegram_url: teacher.telegram_url || "",
      p_facebook_url: teacher.facebook_url || "",
      p_public_contact_enabled: !!teacher.public_contact_enabled
    });
    if (saveError) setError(saveError.message);
    else { setTeacher(data as TeacherProfile); setNotice("Your contact options have been saved."); }
    setBusy(false);
  }

  async function saveTeacherProfile(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !teacher || teacher.application_status !== "approved" || !isOnline) return;
    setBusy(true); setError(""); setNotice("");
    const { data, error: saveError } = await supabase.rpc("teacher_update_own_profile", {
      p_display_name: teacher.display_name.trim(),
      p_phone: teacher.phone.trim(),
      p_teaching_area: teacher.teaching_area.trim(),
      p_expertise: teacher.expertise,
      p_qualification: teacher.qualification.trim(),
      p_bio: teacher.bio.trim()
    });
    if (saveError) setError(saveError.message);
    else {
      setTeacher(data as TeacherProfile);
      setNotice("Your teacher profile has been updated.");
    }
    setBusy(false);
  }

  async function revokeStudentCourseAccess() {
    if (!supabase || !selectedCourse || !isOnline || (selectedCourse.teacher_id !== userId && profile?.role !== "admin")) return;
    const studentId = accessStudentId.trim();
    if (!studentId) return;
    setBusy(true); setError(""); setNotice("");
    const { data, error: revokeError } = await supabase.rpc("teacher_revoke_course_access", {
      p_course_id: selectedCourse.id,
      p_student_scholarstep_id: studentId
    });
    if (revokeError) setError(revokeError.message);
    else {
      setAccessStudentId("");
      setNotice(`Course access removed for ${data || "the student"}. Existing submissions and academic records are retained.`);
      await load();
    }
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
      phone: application.phone.trim(), teaching_area: application.teaching_area, qualification: application.qualification.trim(),
      application_status: "pending"
    });
    if (applyError) setError(applyError.code === "23505" ? "A teacher application already exists for this account." : applyError.message);
    else { setTeacher({ user_id: userId, display_name: application.display_name, phone: application.phone, teaching_area: application.teaching_area, qualification: application.qualification, bio: application.bio, expertise: application.expertise.split(",").map(v => v.trim()).filter(Boolean), application_status: "pending" }); setNotice("Your teacher application has been submitted for admin review."); }
    setBusy(false);
  }

  async function publishArtifact(event:FormEvent) {
    event.preventDefault();
    if(!supabase){setError("ScholarStep storage is not configured. Please contact the administrator.");return;}
    if(!isOnline){setError("You appear to be offline. Reconnect and try uploading again.");return;}
    if(!teacher){setError("Your teacher profile is still loading. Refresh the page and try again.");return;}
    if(teacher.application_status!=="approved"){setError("Only approved teacher accounts can publish learning materials.");return;}
    if(!artifactTitle.trim()){setError("Enter a title for this material before uploading.");return;}
    if(!artifactFile){setError("Choose a file before selecting Publish artifact.");return;}
    if(artifactFile.size===0||artifactFile.size>25*1024*1024){setError("Choose a non-empty file smaller than 25 MB.");return;}
    setBusy(true);setError("");setNotice("");
    const mimeType=uploadMimeType(artifactFile);
    const safeName=artifactFile.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g,"_");
    const path=`${userId}/${crypto.randomUUID()}-${safeName}`;
    try{
      const {error:uploadError}=await supabase.storage.from("learning-artifacts").upload(path,artifactFile,{contentType:mimeType,upsert:false,cacheControl:"3600"});
      if(uploadError){
        const detail=uploadError.message.toLowerCase();
        if(detail.includes("row-level security")||detail.includes("permission"))throw new Error("Supabase rejected this upload. Confirm that your teacher account is approved and that the file is within your storage allowance.");
        if(detail.includes("mime")||detail.includes("content type"))throw new Error("This file type is not allowed in ScholarStep storage. Try a PDF, Word document, image or supported audio file.");
        if(detail.includes("size")||detail.includes("payload"))throw new Error("This file is larger than the storage limit. Choose a smaller file (maximum 25 MB).");
        throw new Error("File upload failed: "+uploadError.message);
      }
      const {error:insertError}=await supabase.from("learning_artifacts").insert({creator_id:userId,title:artifactTitle.trim(),description:artifactDescription.trim(),category:artifactCategory,file_path:path,file_name:artifactFile.name,mime_type:mimeType,file_size:artifactFile.size,status:"published"});
      if(insertError){await supabase.storage.from("learning-artifacts").remove([path]);throw insertError;}
      setArtifactTitle("");setArtifactDescription("");setArtifactFile(null);setNotice("Artifact published and is now visible in the Learning Centre.");await load();
    }catch(error){setError(error instanceof Error?error.message:"Could not publish this file.");}
    finally{setBusy(false);}

  }

  async function openArtifact(item:Artifact){
    if(!supabase)return;
    const {data,error:linkError}=await supabase.storage.from("learning-artifacts").createSignedUrl(item.file_path,300);
    if(linkError||!data?.signedUrl){setError(linkError?.message||"This artifact is not available right now.");return;}
    setDocumentViewer({url:data.signedUrl,name:item.file_name,type:item.mime_type||"application/octet-stream"});
  }

  async function removeArtifact(item:Artifact){
    if(!supabase||item.creator_id!==userId||!isOnline)return;
    if(!window.confirm(`Remove “${item.title}” from ScholarStep?`))return;
    setBusy(true);setError("");setNotice("");
    const {error:deleteError}=await supabase.from("learning_artifacts").delete().eq("id",item.id).eq("creator_id",userId);
    if(deleteError)setError(deleteError.message);else{await supabase.storage.from("learning-artifacts").remove([item.file_path]);setNotice("Artifact removed.");await load();}
    setBusy(false);
  }

  async function createCourse(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !teacher || teacher.application_status !== "approved") return;
    setBusy(true); setError(""); setNotice("");
    const slug = courseForm.title.toLowerCase().trim().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const payload = {
      title: courseForm.title.trim(), slug,
      short_description: courseForm.short_description.trim(), description: courseForm.description.trim(),
      category: courseForm.category, level: courseForm.level, education_level: courseForm.education_level, class_level: courseForm.class_level, curriculum: courseForm.curriculum, subject_name: courseForm.subject_name.trim(), student_stream: courseForm.student_stream, price_ngn: 0, thumbnail_path: courseForm.thumbnail_url.trim() || null, expires_at: courseForm.expiry_mode === "date" && courseForm.expires_on ? new Date(courseForm.expires_on + "T23:59:59").toISOString() : null
    };
    const { error: createError } = editingCourseId
      ? await supabase.from("courses").update(payload).eq("id", editingCourseId).eq("teacher_id", userId)
      : await supabase.from("courses").insert({ ...payload, teacher_id: userId, status: "draft" });
    if (createError) setError(createError.message);
    else { setCourseForm({ title: "", short_description: "", description: "", category: "School subjects", level: "All levels", education_level: "Senior Secondary", class_level: "SS1", curriculum: "Nigerian curriculum", subject_name: "", student_stream: "All streams", price_ngn: "0", expiry_mode: "none", expires_on: "", thumbnail_url: "" }); setNotice(editingCourseId ? "Course details updated." : "Course saved as a draft. Add lessons, then publish it when ready."); setEditingCourseId(null); await load(); }
    setBusy(false);
  }

  function editCourse(course: Course) {
    setEditingCourseId(course.id);
    setCourseForm({ title: course.title, short_description: course.short_description, description: course.description, category: course.category, level: course.level, education_level: course.education_level, class_level: course.class_level || "", curriculum: course.curriculum || "", subject_name: course.subject_name || "", student_stream: course.student_stream || "All streams", price_ngn: String(course.price_ngn || 0), expiry_mode: course.expires_at ? "date" : "none", expires_on: course.expires_at ? new Date(course.expires_at).toISOString().slice(0,10) : "", thumbnail_url: (course as any).thumbnail_path || "" });
    setTab("teach");
    navigateTeacher("tools","teacher-create-course");
    setNotice("Editing " + course.title + ". Save your changes when finished.");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function startLessonEdit(lesson: Lesson) {
    setEditingLessonId(lesson.id);
    setLessonForm({title:lesson.title,module_title:lesson.module_title||"Unit 1",summary:lesson.summary||"",content:lesson.content||"",video_url:lesson.video_url||"",attachment_url:lesson.attachment_url||"",estimated_minutes:String(lesson.estimated_minutes||0)});
    setLessonFile(null);
    setNotice("Editing “"+lesson.title+"”. Save your changes below.");
    document.getElementById("teacher-lesson-editor")?.scrollIntoView({behavior:"smooth",block:"start"});
  }

  function cancelLessonEdit() {
    setEditingLessonId(null);
    setLessonFile(null);
    setLessonForm({title:"",module_title:"Unit 1",summary:"",content:"",video_url:"",attachment_url:"",estimated_minutes:"10"});
  }

  async function addLesson(event: FormEvent) {
    event.preventDefault();
    if (!supabase) { setError("ScholarStep storage is not configured. Please contact the administrator."); return; }
    if (!isOnline) { setError("You appear to be offline. Reconnect and try again."); return; }
    if (!selectedCourse || selectedCourse.teacher_id !== userId) { setError("Open one of your own courses before adding a lesson or attachment."); return; }
    const allowedTypes = ["application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "audio/mpeg", "audio/mp4", "audio/wav", "audio/ogg", "audio/webm"];
    const lessonMime=lessonFile?uploadMimeType(lessonFile):"";
    if (lessonFile && (!allowedTypes.includes(lessonMime) || lessonFile.size===0 || lessonFile.size > 20 * 1024 * 1024)) {
      setError("Choose a non-empty PDF, image, text, DOCX, PowerPoint or audio file under 20 MB.");
      return;
    }
    let videoUrl: string | null = null;
    if (lessonForm.attachment_url.trim()) { try { const u=new URL(lessonForm.attachment_url.trim()); if(!["https:","http:"].includes(u.protocol)) throw new Error(); } catch { setError("Enter a valid HTTPS document link (for example, a shared Google Drive link)."); return; } }
    if (lessonForm.video_url.trim()) {
      try {
        const parsed = new URL(lessonForm.video_url.trim());
        const host = parsed.hostname.toLowerCase().replace(/^www\./,"");
        if (!["http:","https:"].includes(parsed.protocol)) throw new Error("unsupported");
        videoUrl = parsed.toString();
      } catch {
        setError("Enter a valid video or streaming URL beginning with https:// (or leave it empty).");
        return;
      }
    }
    setBusy(true); setError(""); setNotice("");
    const payload = {
      title:lessonForm.title.trim(), module_title:lessonForm.module_title.trim()||"Unit 1", summary:lessonForm.summary.trim(), content:lessonForm.content.trim(),
      video_url:videoUrl, attachment_url:lessonForm.attachment_url.trim() ? new URL(lessonForm.attachment_url.trim()).toString() : null, estimated_minutes:Math.max(0,Number(lessonForm.estimated_minutes)||0)
    };
    if (editingLessonId) {
      const existingLesson = lessons.find(item=>item.id===editingLessonId);
      if (!existingLesson) { setError("The lesson could not be found. Refresh and try again."); setBusy(false); return; }
      let replacementPath: string | null = null;
      if (lessonFile) {
        const safeName=lessonFile.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g,"-").slice(-100);
        replacementPath=`courses/${selectedCourse.id}/${editingLessonId}/${Date.now()}-${safeName}`;
        const {error:uploadError}=await supabase.storage.from("scholarstep-course-files").upload(replacementPath,lessonFile,{contentType:uploadMimeType(lessonFile),upsert:false});
        if(uploadError){setError("Lesson text was not changed because the replacement file failed to upload: "+uploadError.message);setBusy(false);return;}
      }
      const updatePayload = replacementPath ? {...payload,attachment_path:replacementPath} : payload;
      const {error:updateError}=await supabase.from("course_lessons").update(updatePayload).eq("id",editingLessonId).eq("course_id",selectedCourse.id);
      if(updateError){
        if(replacementPath) await supabase.storage.from("scholarstep-course-files").remove([replacementPath]);
        setError("Lesson changes could not be saved: "+updateError.message);
        setBusy(false);return;
      }
      if(replacementPath && existingLesson.attachment_path) await supabase.storage.from("scholarstep-course-files").remove([existingLesson.attachment_path]);
      setNotice(replacementPath ? "Lesson updated and its attachment replaced." : "Lesson updated. Its existing attachment was preserved.");
    } else {
      const {data:createdLesson,error:addError}=await supabase.from("course_lessons").insert({
        course_id:selectedCourse.id,...payload,sort_order:lessons.length,status:"draft"
      }).select("id").single();
      if(addError||!createdLesson){setError(addError?.message||"The lesson could not be created.");setBusy(false);return;}
      if(lessonFile){
        const safeName=lessonFile.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g,"-").slice(-100);
        const path=`courses/${selectedCourse.id}/${createdLesson.id}/${Date.now()}-${safeName}`;
        const {error:uploadError}=await supabase.storage.from("scholarstep-course-files").upload(path,lessonFile,{contentType:uploadMimeType(lessonFile),upsert:false});
        if(uploadError){setError("Lesson was created, but its attachment failed to upload: "+uploadError.message);setBusy(false);await openCourse(selectedCourse);return;}
        const {error:attachError}=await supabase.from("course_lessons").update({attachment_path:path}).eq("id",createdLesson.id);
        if(attachError){await supabase.storage.from("scholarstep-course-files").remove([path]);setError("The file uploaded but could not be linked: "+attachError.message);setBusy(false);await openCourse(selectedCourse);return;}
      }
      setNotice(lessonFile ? "Lesson and attachment saved as a draft." : "Lesson saved as a draft.");
    }
    cancelLessonEdit();
    await openCourse(selectedCourse);
    setBusy(false);
  }

  async function copyLessonAttachment(lesson: Lesson) {
    if (!selectedCourse || (!lesson.attachment_path && !lesson.attachment_url)) return;
    if(lesson.attachment_url){try{await navigator.clipboard.writeText(lesson.attachment_url);setNotice("Document link copied.");}catch{setError("Could not copy the document link.");}return;}
    const shareUrl = new URL(window.location.href);
    shareUrl.search = "";
    shareUrl.searchParams.set("courseId", selectedCourse.id);
    shareUrl.searchParams.set("lessonId", lesson.id);
    try {
      await navigator.clipboard.writeText(shareUrl.toString());
      setNotice("Permanent ScholarStep lesson link copied. Students must sign in and have course access to view its attachment.");
    } catch { setError("Could not copy the link. Check clipboard permission."); }
  }

  async function shareCourseActivity(kind:"assignment"|"quiz", id:string) {
    if (!supabase || !selectedCourse || selectedCourse.teacher_id!==userId || !isOnline) return;
    const table=kind==="assignment"?"course_assignments":"course_quizzes";
    setBusy(true);setError("");setNotice("");
    try {
      const {data:current,error:readError}=await supabase.from(table).select("share_token,share_expires_at").eq("id",id).eq("course_id",selectedCourse.id).single();
      if(readError||!current) throw new Error(readError?.message||"Activity not found.");
      let token=current.share_token as string|null;
      let expiresAt=current.share_expires_at as string|null;
      if(!token||!expiresAt||new Date(expiresAt).getTime()<=Date.now()){
        token=crypto.randomUUID().replace(/-/g,"");
        expiresAt=new Date(Date.now()+30*24*60*60*1000).toISOString();
        const {error:updateError}=await supabase.from(table).update({share_token:token,share_expires_at:expiresAt}).eq("id",id).eq("course_id",selectedCourse.id);
        if(updateError) throw updateError;
      }
      const shareUrl=new URL(window.location.href);
      shareUrl.search="";
      shareUrl.searchParams.set("courseId",selectedCourse.id);
      shareUrl.searchParams.set(kind==="assignment"?"assignmentId":"quizId",id);
      shareUrl.searchParams.set("shareToken",token);
      await navigator.clipboard.writeText(shareUrl.toString());
      setNotice("30-day link copied. Students must sign in and already be enrolled in this course.");
      await openCourse(selectedCourse);
    } catch(err) {
      setError(err instanceof Error?err.message:"Could not create the activity link. Check clipboard permission.");
    } finally {setBusy(false);}
  }

  async function revokeCourseActivityLink(kind:"assignment"|"quiz", id:string) {
    if (!supabase || !selectedCourse || selectedCourse.teacher_id!==userId || !isOnline) return;
    setBusy(true);setError("");setNotice("");
    const table=kind==="assignment"?"course_assignments":"course_quizzes";
    const {error:revokeError}=await supabase.from(table).update({share_token:null,share_expires_at:null}).eq("id",id).eq("course_id",selectedCourse.id);
    if(revokeError)setError(revokeError.message);
    else {setNotice("The activity link has been revoked.");await openCourse(selectedCourse);}
    setBusy(false);
  }

  async function openAttachment(lesson: Lesson) {
    if(lesson.attachment_url){window.open(lesson.attachment_url,"_blank","noopener,noreferrer");return;}
    if (!supabase || !lesson.attachment_path) return;
    setError("");
    const { data, error: fileError } = await supabase.storage.from("scholarstep-course-files").download(lesson.attachment_path);
    if (fileError || !data) {
      setError(fileError?.message || "This attachment is not available to your account.");
      return;
    }
    const url = URL.createObjectURL(data);
    setDocumentViewer({url,name:lesson.title,type:data.type || "application/octet-stream"});
  }


  async function createCourseQuiz(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !selectedCourse || selectedCourse.teacher_id !== userId || !isOnline) return;
    setBusy(true); setError(""); setNotice("");
    const { data, error: createError } = await supabase.from("course_quizzes").insert({
      course_id:selectedCourse.id, lesson_id:quizForm.lesson_id || null, title:quizForm.title.trim(), topic:quizForm.topic.trim(), instructions:quizForm.instructions.trim(),
      time_limit_minutes:Math.max(1,Math.min(240,Number(quizForm.time_limit_minutes)||15)),
      attempts_allowed:Math.max(1,Math.min(10,Number(quizForm.attempts_allowed)||1)), status:"draft"
    }).select("*").single();
    if (createError) setError(createError.message);
    else {
      setQuizForm({ title:"", topic:"", instructions:"", lesson_id:"", time_limit_minutes:"15", attempts_allowed:"1" });
      setNotice("Quiz draft created. Select questions from the question bank below.");
      await openCourse(selectedCourse);
      setActiveCourseQuiz(data as CourseQuiz);
    }
    setBusy(false);
  }

  async function openQuizQuestionPicker(quiz:CourseQuiz) {
    if (!supabase) return;
    setActiveCourseQuiz(quiz); setActiveQuizQuestions([]); setSelectedBankQuestionIds([]); setExistingQuizQuestionCount(0);
    const { count, error: countError } = await supabase.from("course_quiz_questions").select("id",{count:"exact",head:true}).eq("quiz_id",quiz.id);
    if (countError) setError(countError.message); else setExistingQuizQuestionCount(count || 0);
  }

  async function addManualQuizQuestion(quiz:CourseQuiz) {
    if (!supabase || !isOnline || !selectedCourse || selectedCourse.teacher_id!==userId) return;
    const prompt=manualQuestion.prompt.trim();
    const options=manualQuestion.options.split("\n").map(v=>v.trim()).filter(Boolean);
    const correct=Number(manualQuestion.correct_option);
    const current=await supabase.from("course_quiz_questions").select("id",{count:"exact",head:true}).eq("quiz_id",quiz.id);
    if(current.error){setError(current.error.message);return;}
    if((current.count||0)>=100){setError("A quiz can contain up to 100 questions.");return;}
    if(!prompt || options.length<2 || options.length>6 || !Number.isInteger(correct) || correct<0 || correct>=options.length){
      setError("Enter a question, 2–6 answer options on separate lines, and choose the correct option.");return;
    }
    setBusy(true);setError("");setNotice("");
    const {error:insertError}=await supabase.from("course_quiz_questions").insert({
      quiz_id:quiz.id,prompt,options,correct_option:correct,
      explanation:manualQuestion.explanation.trim()||null,
      points:Math.max(1,Math.min(100,Number(manualQuestion.points)||1)),
      sort_order:current.count||0
    });
    if(insertError)setError(insertError.message);
    else{
      setManualQuestion({prompt:"",options:"",correct_option:"0",points:"1",explanation:""});
      setExistingQuizQuestionCount((current.count||0)+1);
      setNotice("Your question has been added to the quiz.");
    }
    setBusy(false);
  }

  async function addSelectedQuestions(quiz:CourseQuiz) {
    if (!supabase || !isOnline || !selectedBankQuestionIds.length) return;
    const picked = bankQuestions.filter(q=>selectedBankQuestionIds.includes(q.id));
    if (!picked.length) return;
    setBusy(true); setError(""); setNotice("");
    const { data: existing } = await supabase.from("course_quiz_questions").select("source_question_id").eq("quiz_id",quiz.id);
    const already = new Set((existing || []).map((row:any)=>row.source_question_id).filter(Boolean));
    const currentCount = (existing || []).length;
    const targetCount = Math.max(1, Math.min(100, Number(quizQuestionLimit) || 10));
    const remaining = Math.max(0, targetCount - currentCount);
    if (!remaining) { setError("This quiz has reached its selected question limit. Increase the limit to add more."); setBusy(false); return; }
    const fresh = picked.filter(q=>!already.has(q.id)).slice(0, remaining);
    if (!fresh.length) { setNotice("Those questions are already included in this quiz."); setBusy(false); return; }
    const rows = fresh.map((q,index)=>({quiz_id:quiz.id,source_question_id:q.id,prompt:q.question_text,options:q.options,correct_option:q.correct_option,explanation:q.explanation||"",points:1,sort_order:currentCount+index}));
    const { error: insertError } = await supabase.from("course_quiz_questions").insert(rows);
    if (insertError) setError(insertError.message);
    else { setSelectedBankQuestionIds([]); setExistingQuizQuestionCount(currentCount + fresh.length); setNotice(fresh.length+" question(s) added. "+(currentCount+fresh.length)+" of "+targetCount+" selected questions are now in this quiz."); await openCourse(selectedCourse!); }
    setBusy(false);
  }

  async function publishCourseQuiz(quiz:CourseQuiz) {
    if (!supabase || !isOnline || !selectedCourse || selectedCourse.teacher_id!==userId) return;
    const { count, error: countError } = await supabase.from("course_quiz_questions").select("id",{count:"exact",head:true}).eq("quiz_id",quiz.id);
    if (countError) { setError(countError.message); return; }
    if (!count) { setError("Add at least one question before publishing this quiz."); return; }
    setBusy(true); setError(""); setNotice("");
    const { error: publishError } = await supabase.from("course_quizzes").update({status:"published"}).eq("id",quiz.id);
    if (publishError) setError(publishError.message);
    else { setNotice("Quiz published for enrolled students."); setActiveCourseQuiz(null); await openCourse(selectedCourse); }
    setBusy(false);
  }

  async function startCourseQuiz(quiz:CourseQuiz) {
    if (!supabase || !isOnline) return;
    setBusy(true); setError(""); setNotice(""); setQuizResult(null);
    const { data: questionData, error: questionError } = await supabase.rpc("get_course_quiz_questions",{p_quiz_id:quiz.id});
    if (questionError) {
      setError(questionError.message);
      setBusy(false);
      return;
    }
    if (!questionData?.length) {
      setError("This quiz does not have any questions yet.");
      setBusy(false);
      return;
    }
    const { data: attemptData, error: startError } = await supabase.rpc("start_course_quiz",{p_quiz_id:quiz.id});
    if (startError) {
      setError(startError.message);
      setBusy(false);
      return;
    }
    const attempt = Array.isArray(attemptData) ? attemptData[0] : attemptData;
    if (!attempt?.attempt_id || !attempt?.expires_at) {
      setError("The quiz session could not be started. Please try again.");
      setBusy(false);
      return;
    }
    const restoredAnswers:Record<string,number> = {};
    Object.entries((attempt.saved_answers || {}) as Record<string,unknown>).forEach(([id,value]) => {
      const selected = Number(value);
      if (Number.isInteger(selected)) restoredAnswers[id] = selected;
    });
    const deadline = new Date(attempt.expires_at).getTime();
    quizAutoSubmitRef.current=false;
    setActiveCourseQuiz(quiz);
    setActiveQuizAttemptId(String(attempt.attempt_id));
    setActiveQuizQuestions(questionData as SafeQuizQuestion[]);
    setQuizAnswers(restoredAnswers);
    setQuizDeadline(deadline);
    setQuizSecondsLeft(Math.max(0,Math.ceil((deadline-Date.now())/1000)));
    setBusy(false);
  }

  async function saveCourseQuizAnswer(questionId:string, selectedOption:number) {
    if (!supabase || !activeQuizAttemptId || !isOnline || quizSecondsLeft<=0 || quizAutoSubmitRef.current) return;
    setBusy(true);
    const { error: saveError } = await supabase.rpc("save_course_quiz_answer",{
      p_attempt_id:activeQuizAttemptId,
      p_question_id:questionId,
      p_selected_option:selectedOption
    });
    if (saveError) setError(saveError.message);
    else setQuizAnswers(v=>({...v,[questionId]:selectedOption}));
    setBusy(false);
  }

  useEffect(()=>{if(!activeCourseQuiz||!quizDeadline||quizResult)return;const tick=()=>{const remaining=Math.max(0,Math.ceil((quizDeadline-Date.now())/1000));setQuizSecondsLeft(remaining);if(remaining===0&&!quizAutoSubmitRef.current){window.clearInterval(timer);void submitCourseQuiz()}};const timer=window.setInterval(tick,1000);tick();return()=>window.clearInterval(timer)},[activeCourseQuiz,quizDeadline,quizResult,isOnline]);

  async function submitCourseQuiz() {
    if (!supabase || !activeCourseQuiz || !activeQuizAttemptId || !isOnline || quizAutoSubmitRef.current) return;
    quizAutoSubmitRef.current = true;
    setBusy(true); setError(""); setNotice("");
    const { data, error: submitError } = await supabase.rpc("submit_course_quiz",{p_attempt_id:activeQuizAttemptId});
    if (submitError) {
      quizAutoSubmitRef.current=false;
      setError(submitError.message);
    } else {
      const result = Array.isArray(data) ? data[0] : data;
      setQuizResult({score:Number(result.score),max_score:Number(result.max_score),percentage:Number(result.percentage)});
      setNotice("Your quiz has been submitted and marked.");
      if (selectedCourse) await openCourse(selectedCourse);
    }
    setBusy(false);
  }

  async function createAssignment(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !selectedCourse || selectedCourse.teacher_id !== userId || !isOnline) return;
    let attachmentUrl:string|null=null;if(assignmentForm.attachment_url.trim()){try{const parsed=new URL(assignmentForm.attachment_url.trim());if(!["https:","http:"].includes(parsed.protocol))throw new Error();attachmentUrl=parsed.toString();}catch{setError("Enter a valid assignment document link beginning with https://.");return;}}
    setBusy(true); setError(""); setNotice("");
    const { data: created, error: createError } = await supabase.from("course_assignments").insert({
      course_id: selectedCourse.id, title: assignmentForm.title.trim(), module_title: assignmentForm.module_title.trim()||"Unit 1", topic: assignmentForm.topic.trim(),
      instructions: assignmentForm.instructions.trim(), attachment_url:attachmentUrl, attachment_name:attachmentUrl?"Open assignment resource":null,
      due_at: assignmentForm.due_at ? new Date(assignmentForm.due_at).toISOString() : null,
      points: Math.max(1, Math.min(1000, Number(assignmentForm.points) || 100)), status: "published"
    }).select("id").single();
    if (createError || !created) setError(createError?.message || "Could not create assignment.");
    else {
      const attachmentFailed = false;
      if (!attachmentFailed) setNotice("Assignment published for enrolled students.");
      setAssignmentForm({ title: "", module_title: "Unit 1", topic: "", instructions: "", attachment_url: "", due_at: "", points: "100" }); setAssignmentFile(null);
      await openCourse(selectedCourse);
    }
    setBusy(false);
  }

  async function openAssignmentAttachment(assignment: Assignment) {
    if(assignment.attachment_url){window.open(assignment.attachment_url,"_blank","noopener,noreferrer");return;}
    if (!supabase || !assignment.attachment_path) return;
    setError("");
    const { data, error: fileError } = await supabase.storage.from("scholarstep-course-files").download(assignment.attachment_path);
    if (fileError || !data) {
      setError(fileError?.message || "This assignment attachment is not available to your account.");
      return;
    }
    setDocumentViewer({
      url: URL.createObjectURL(data),
      name: assignment.attachment_name || assignment.title,
      type: data.type || "application/octet-stream"
    });
  }

  async function openSubmissionAttachment(submission: Submission) {
    if (!supabase || !submission.attachment_path) return;
    const { data, error: fileError } = await supabase.storage.from("scholarstep-course-files").download(submission.attachment_path);
    if (fileError || !data) { setError(fileError?.message || "This submission file is not available to your account."); return; }
    setDocumentViewer({url:URL.createObjectURL(data),name:submission.attachment_name || "Student submission",type:data.type || submission.attachment_mime_type || "application/octet-stream"});
  }

  async function submitAssignment(assignment: Assignment) {
    if (!supabase || !userId || !isOnline) return;
    if (assignment.due_at && new Date(assignment.due_at).getTime() < Date.now()) { setError("The submission deadline has passed."); return; }
    const response = (submissionDrafts[assignment.id] || "").trim();
    const file = submissionFiles[assignment.id] || null;
    const allowed = ["application/pdf","image/jpeg","image/png","image/webp","text/plain","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.openxmlformats-officedocument.presentationml.presentation","application/vnd.ms-powerpoint"];
    if (!response && !file) { setError("Write a response or attach your completed work before submitting."); return; }
    if (file && (!allowed.includes(file.type) || file.size > 20 * 1024 * 1024)) { setError("Submission file must be PDF, PowerPoint, DOCX, TXT or an image under 20 MB."); return; }
    setBusy(true); setError(""); setNotice("");
    const existing = submissions.find(row => row.assignment_id === assignment.id && row.student_id === userId);
    let uploadedPath = "";
    if (file) {
      const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g,"-").slice(-100);
      uploadedPath = "submissions/" + assignment.id + "/" + userId + "/" + Date.now() + "-" + safeName;
      const {error:uploadError}=await supabase.storage.from("scholarstep-course-files").upload(uploadedPath,file,{contentType:uploadMimeType(file),upsert:false});
      if (uploadError) { setError("Your response was not submitted because the file upload failed: " + uploadError.message); setBusy(false); return; }
    }
    const payload = {response,submitted_at:new Date().toISOString(),...(file?{attachment_path:uploadedPath,attachment_name:file.name,attachment_mime_type:uploadMimeType(file),attachment_size:file.size}:{})};
    const result = existing
      ? await supabase.from("assignment_submissions").update(payload).eq("id", existing.id)
      : await supabase.from("assignment_submissions").insert({assignment_id:assignment.id,student_id:userId,...payload});
    if (result.error) {
      if (uploadedPath) await supabase.storage.from("scholarstep-course-files").remove([uploadedPath]);
      setError(result.error.message);
    } else {
      if (uploadedPath && existing?.attachment_path) { await supabase.storage.from("scholarstep-course-files").remove([existing.attachment_path]); }
      setSubmissionFiles(old=>({...old,[assignment.id]:null}));
      setNotice("Your assignment has been submitted.");
      await openCourse(selectedCourse!);
    }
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

  async function publishLesson(lesson:Lesson) {
    if (!supabase || !isOnline || !selectedCourse || selectedCourse.teacher_id!==userId) return;
    setBusy(true); setError(""); setNotice("");
    const {error:publishError}=await supabase.from("course_lessons").update({status:"published"}).eq("id",lesson.id);
    if (publishError) setError(publishError.message);
    else { setNotice("Lesson published. Next, publish its course from My Courses so students can find it in Explore Courses."); await openCourse(selectedCourse); }
    setBusy(false);
  }

  async function publishCourse(course: Course) {
    if (!supabase || !isOnline) return;
    const {count, error:lessonCheckError}=await supabase.from("course_lessons").select("id",{count:"exact",head:true}).eq("course_id",course.id).eq("status","published");
    if (lessonCheckError) { setError(lessonCheckError.message); return; }
    if (!count) { setError("Publish at least one lesson before publishing this course."); return; }
    setBusy(true); setError(""); setNotice("");
    const { error: publishError } = await supabase.from("courses").update({ status: "published" }).eq("id", course.id);
    if (publishError) setError(publishError.message);
    else { setNotice("Course published and available in the course catalogue."); await load(); }
    setBusy(false);
  }

  async function archiveCourse(course: Course) {
    if (!supabase || !isOnline || course.teacher_id !== userId) return;
    const nextStatus = course.status === "archived" ? "draft" : "archived";
    const confirmed = window.confirm(nextStatus === "archived"
      ? `Archive “${course.title}”? It will leave the public catalogue, but its lessons and enrolment records will be preserved.`
      : `Restore “${course.title}” as a draft? You can review it before publishing again.`);
    if (!confirmed) return;
    setBusy(true); setError(""); setNotice("");
    const { error: archiveError } = await supabase.from("courses").update({ status: nextStatus }).eq("id", course.id).eq("teacher_id", userId);
    if (archiveError) setError(archiveError.message);
    else { setNotice(nextStatus === "archived" ? "Course archived. Existing records have been preserved." : "Course restored as a draft."); await load(); }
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

  const visibleCourses = courses.filter(course => (course.status === "published" && (!course.expires_at || new Date(course.expires_at).getTime() > Date.now())) || course.teacher_id === userId || profile?.role === "admin");
  const ownCourses = courses.filter(course => course.teacher_id === userId);
  const filteredOwnCourses = ownCourses.filter(course =>
    (courseStatusFilter === "all" || course.status === courseStatusFilter) &&
    (!courseManagementSearch.trim() || [course.title,course.short_description,course.subject_name,course.category].some(value => (value || "").toLowerCase().includes(courseManagementSearch.toLowerCase())))
  );
  const coursePageCount = Math.max(1, Math.ceil(filteredOwnCourses.length / coursesPerPage));
  const currentCoursePage = Math.min(courseManagementPage, coursePageCount);
  const paginatedOwnCourses = filteredOwnCourses.slice((currentCoursePage - 1) * coursesPerPage, currentCoursePage * coursesPerPage);
  const myCourses = visibleCourses.filter(course => enrolledIds.includes(course.id));
  const canManageSelectedCourse = !!selectedCourse && (selectedCourse.teacher_id === userId || profile?.role === "admin");
  const visibleLessons = canManageSelectedCourse ? lessons : lessons.filter(lesson => lesson.status === "published");
  const activeLessonIndex = activeLesson ? visibleLessons.findIndex(lesson => lesson.id === activeLesson.id) : -1;
  const previousLesson = activeLessonIndex > 0 ? visibleLessons[activeLessonIndex - 1] : null;
  const nextLesson = activeLessonIndex >= 0 && activeLessonIndex < visibleLessons.length - 1 ? visibleLessons[activeLessonIndex + 1] : null;
  const exploreCourses = visibleCourses.filter(course => course.status === "published"
    && (audienceFilter.education_level === "All" || course.education_level === audienceFilter.education_level)
    && (audienceFilter.class_level === "All" || !course.class_level || course.class_level === audienceFilter.class_level)
    && (audienceFilter.student_stream === "All" || !course.student_stream || course.student_stream === "All streams" || course.student_stream === audienceFilter.student_stream)
    && (!audienceFilter.subject_name.trim() || (course.subject_name||"").toLowerCase().includes(audienceFilter.subject_name.toLowerCase()))
    && (!audienceFilter.search.trim() || [course.title,course.short_description,course.description,course.subject_name,course.category].some(v=>(v||"").toLowerCase().includes(audienceFilter.search.toLowerCase()))));

  return <section className="sc-learning">
    {/* WhatsApp community link remains available elsewhere in the app. */}
    {/* Catalogue sections start immediately without a promotional banner. */}
    <div className="sc-tabs">
      {profile?.role === "teacher" ? <button className={tab === "teach" ? "active" : ""} onClick={() => setTab("teach")}><GraduationCap size={16}/> My teaching</button> : <><button className={tab === "explore" ? "active" : ""} onClick={() => setTab("explore")}><BookOpen size={16}/> Courses</button>
      <button className={tab === "artifacts" ? "active" : ""} onClick={() => setTab("artifacts")}><FileText size={16}/> Artifacts</button><button className={tab === "teachers" ? "active" : ""} onClick={() => setTab("teachers")}><Users size={16}/> Teachers</button><button className={tab === "announcements" ? "active" : ""} onClick={() => setTab("announcements")}><Bell size={16}/> Announcements</button><button className={tab === "my-learning" ? "active" : ""} onClick={() => setTab("my-learning")}><CheckCircle2 size={16}/> My learning</button><button className={tab === "assessments" ? "active" : ""} onClick={() => setTab("assessments")}><ClipboardList size={16}/> Class tests</button></> }
      {profile?.role === "admin" && <button className={tab === "review" ? "active" : ""} onClick={() => setTab("review")}><ShieldCheck size={16}/> Teacher approvals ({pendingTeachers.length})</button>}
    </div>
    {profile?.role === "teacher" ? null : tab === "teachers" ? <TeacherCommunity userId={userId} role={profile?.role||"student"}/> : tab === "announcements" ? <TeacherCommunity userId={userId} role={profile?.role||"student"} announcementsOnly/> : null}
    {!isOnline && <div className="sc-info">You are offline. Your existing CBT content remains available, but course enrolment and teacher actions need an internet connection.</div>}
    {error && <div className="sc-error">{error}</div>}
    {notice && <div className="sc-notice">{notice}</div>}

    {selectedCourse ? <div className="sc-course-detail" id="teacher-live-classes">
      <button className="sc-back" onClick={() => {
        setSelectedCourse(null);
        setActiveLesson(null);
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete("courseId");
        cleanUrl.searchParams.delete("lessonId");
        cleanUrl.searchParams.delete("materialId");
        window.history.replaceState({}, "", cleanUrl.toString());
      }}>← Back to courses</button>
      <div className="sc-course-heading"><span>{selectedCourse.category}</span><h2>{selectedCourse.title}</h2><p>{selectedCourse.description || selectedCourse.short_description}</p><small>{selectedCourse.education_level}{selectedCourse.class_level ? " · " + selectedCourse.class_level : ""}{selectedCourse.subject_name ? " · " + selectedCourse.subject_name : ""} · {selectedCourse.curriculum || "Flexible curriculum"} · {selectedCourse.estimated_minutes || "Flexible"} minutes</small></div>{selectedCourse.teacher_id!==userId&&<div className="sc-course-teacher-actions"><button type="button" className="sc-secondary" onClick={()=>{const url=new URL(window.location.href);url.searchParams.set("viewTeacher",selectedCourse.teacher_id);window.history.replaceState({}, "",url.toString());setTab("teachers");}}>View teacher profile</button></div>}{selectedCourse.teacher_id!==userId&&<TeacherContactCard teacherId={selectedCourse.teacher_id}/>}
      {(selectedCourse.teacher_id === userId || profile?.role === "admin") && courseRequests.some(request=>request.status==="pending") && <section className="sc-course-access-request"><b>Pending enrolment requests</b>{courseRequests.filter(request=>request.status==="pending").map(request=><div className="sc-enrolment-request" key={request.id}><span>Student request · {new Date(request.created_at).toLocaleDateString()}</span><div><button type="button" className="sc-primary" disabled={busy||!isOnline} onClick={()=>void reviewCourseEnrolment(request.id,request.student_id,true)}>Approve enrolment</button><button type="button" className="sc-secondary" disabled={busy||!isOnline} onClick={()=>void reviewCourseEnrolment(request.id,request.student_id,false)}>Decline</button></div></div>)}</section>}
      {selectedCourse.teacher_id === userId && <form className="sc-form" onSubmit={grantStudentCourseAccess}>
        <h3>Give a student access</h3>
        <p>Enter the student's permanent ScholarStep ID after confirming their arrangement with you. Access is tied to their account, not a shared PIN or forwarded link.</p>
        <label>Student ScholarStep ID<input required value={accessStudentId} onChange={e => setAccessStudentId(e.target.value.toUpperCase())} placeholder="SS-2026-XXXXXXXX"/></label>
        <button className="sc-primary" disabled={busy || !isOnline || !accessStudentId.trim()}>Approve student access</button><button type="button" className="sc-secondary" disabled={busy || !isOnline || !accessStudentId.trim()} onClick={() => void revokeStudentCourseAccess()}>Remove access</button>
      </form>}
      {selectedCourse.teacher_id !== userId && !enrolledIds.includes(selectedCourse.id) && <div className="sc-course-access-request"><b>Enrol in this course</b><p>Send an enrolment request to the teacher. They can approve access or contact you about any course fee before you begin. Your learning progress will be saved so you can continue later.</p><button type="button" className="sc-primary" disabled={busy || !isOnline} onClick={()=>void enrol(selectedCourse)}>Enrol in course</button></div>}
      {selectedCourse.teacher_id === userId && <form id="teacher-lesson-editor" className="sc-form" onSubmit={addLesson}><h3>{editingLessonId ? "Edit lesson" : "Add lesson to a unit"}</h3><p>Group lessons under a unit so students can follow the course in order.</p><label>Unit name<input required value={lessonForm.module_title} onChange={e=>setLessonForm(v=>({...v,module_title:e.target.value}))} placeholder="e.g. Unit 1 — Introduction"/></label><label>Lesson title<input required value={lessonForm.title} onChange={e => setLessonForm(v => ({...v,title:e.target.value}))}/></label><label>Short introduction (optional)<input value={lessonForm.summary} onChange={e => setLessonForm(v => ({...v,summary:e.target.value}))} placeholder="Explain what students should know before starting."/></label><label>Notes or teaching explanation (optional)<textarea rows={4} value={lessonForm.content} onChange={e => setLessonForm(v => ({...v,content:e.target.value}))} placeholder="Write the lesson or teaching notes here."/></label><label>Video link (optional)<input type="url" value={lessonForm.video_url} onChange={e => setLessonForm(v => ({...v,video_url:e.target.value}))} placeholder="https://www.youtube.com/watch?v=..."/><small>Paste a YouTube, Vimeo, Dailymotion, Twitch or another HTTPS video/stream link. The app will try to play supported links here; providers that block embedding will show an open-link option. Video files are not uploaded to ScholarStep.</small></label><label>Document or notes link (optional)<input type="url" value={lessonForm.attachment_url} onChange={e=>setLessonForm(v=>({...v,attachment_url:e.target.value}))} placeholder="Paste a Google Drive, OneDrive or document link"/><small>Set sharing access to anyone with the link who should view it. ScholarStep opens the original document securely in a new tab.</small></label><label>Estimated minutes<input type="number" min="0" value={lessonForm.estimated_minutes} onChange={e => setLessonForm(v => ({...v,estimated_minutes:e.target.value}))}/></label><div className="sc-form-row"><button className="sc-primary" disabled={busy || !isOnline}>{editingLessonId ? "Save lesson changes" : "Save course part"}</button>{editingLessonId && <button type="button" className="sc-secondary" disabled={busy} onClick={cancelLessonEdit}>Cancel editing</button>}</div></form>}
      {selectedCourse.teacher_id !== userId && enrolledIds.includes(selectedCourse.id) && <div className="sc-progress-card">
        <div><b>Your course progress</b><span>{visibleLessons.length ? Math.round((visibleLessons.filter(item=>lessonProgress.some(p=>p.lesson_id===item.id && p.completed_at)).length/visibleLessons.length)*100) : 0}% complete</span></div>
        <div className="sc-progress-track"><span style={{width:(visibleLessons.length ? (visibleLessons.filter(item=>lessonProgress.some(p=>p.lesson_id===item.id && p.completed_at)).length/visibleLessons.length)*100 : 0)+"%"}}/></div>
      </div>}
      <div className="sc-lesson-list"><h3>Course units</h3><p>Open a unit to see its lessons and learning materials.</p>{visibleLessons.length === 0 ? <p>No published lessons are available yet.</p> : [...new Set(visibleLessons.map(item=>item.module_title||"Unit 1"))].map((unit,unitIndex)=><section className="sc-course-unit" key={unit}><h4>Unit {unitIndex+1}: {unit.replace(/^Unit\s*\d+\s*[-—:]?\s*/i,"")}</h4>{visibleLessons.filter(item=>(item.module_title||"Unit 1")===unit).map((lesson,index)=><div className="sc-lesson-item" key={lesson.id}><button className="sc-lesson-row" onClick={()=>setActiveLesson(lesson)}><span className="sc-lesson-number">{index+1}</span><span><b>{lesson.title}</b><small>{lesson.summary||"Open lesson"} · {lesson.estimated_minutes} min · {lesson.status}</small></span>{(lesson.attachment_path||lesson.attachment_url)?<FileText size={17}/>:lesson.video_url?<Video size={17}/>:<BookOpen size={17}/>}</button>{selectedCourse.teacher_id===userId&&<div className="sc-lesson-teacher-actions"><button className="sc-secondary" disabled={busy||!isOnline} onClick={()=>startLessonEdit(lesson)}>Edit lesson</button>{lesson.status==="draft"&&<button className="sc-secondary sc-publish-lesson" disabled={busy||!isOnline} onClick={()=>void publishLesson(lesson)}>Publish lesson</button>}</div>}</div>)}<div className="sc-unit-assignments"><b>Assignments for this unit</b>{assignments.filter(a=>(a.module_title||"Unit 1")===unit&&(a.status==="published"||selectedCourse.teacher_id===userId)).map(a=><p key={a.id}>{a.title} · {a.points} marks</p>)}{!assignments.some(a=>(a.module_title||"Unit 1")===unit&&(a.status==="published"||selectedCourse.teacher_id===userId))&&<small>No assignments for this unit yet.</small>}</div></section>)}</div>
      {activeLesson && <article className="sc-lesson-content"><div className="sc-lesson-navigation"><div><small>PART {Math.max(1,activeLessonIndex+1)} OF {visibleLessons.length}</small><h3>{activeLesson.title}</h3></div><div><button type="button" className="sc-secondary" disabled={!previousLesson} onClick={()=>previousLesson&&setActiveLesson(previousLesson)}>Previous</button><button type="button" className="sc-primary" disabled={!nextLesson} onClick={()=>nextLesson&&setActiveLesson(nextLesson)}>Next lesson</button></div></div>{activeLesson.video_url && <div className="sc-lesson-embedded-video">{isDirectVideoUrl(activeLesson.video_url)?<video controls playsInline preload="metadata" src={activeLesson.video_url}>Your device does not support this video.</video>:getScholarStepEmbed(activeLesson.video_url)?<iframe src={getScholarStepEmbed(activeLesson.video_url)!} title={activeLesson.title+" video"} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation allow-forms"/>:null}<a className="sc-lesson-video-link" href={activeLesson.video_url} target="_blank" rel="noopener noreferrer"><Video size={17}/> If the player does not load, open the original video or live stream</a></div>}{(activeLesson.attachment_path||activeLesson.attachment_url) && <p><button className="sc-file-open" onClick={() => void openAttachment(activeLesson)}><FileText size={16}/> Open learning material</button>{selectedCourse.teacher_id===userId && <button className="sc-file-open" onClick={()=>void copyLessonAttachment(activeLesson)}>Copy document link</button>}</p>}<div>{activeLesson.content}</div>{courseQuizzes.filter(q=>q.lesson_id===activeLesson.id && q.status==="published").length>0 && <div className="sc-lesson-quick-tests"><h4>Quick test for this lesson</h4>{courseQuizzes.filter(q=>q.lesson_id===activeLesson.id && q.status==="published").map(q=>{const lessonDone=lessonProgress.some(p=>p.lesson_id===activeLesson.id && p.completed_at);const used=quizAttempts.filter(a=>a.quiz_id===q.id && a.student_id===userId).length;return <div key={q.id}><span>{q.title}</span>{!lessonDone&&<small>Mark this lesson complete to unlock its quick test.</small>}<button className="sc-primary" disabled={busy || !isOnline || !lessonDone || used>=q.attempts_allowed} onClick={()=>void startCourseQuiz(q)}>{used>=q.attempts_allowed?"No attempts remaining":"Take quick test"}</button></div>})}</div>}{enrolledIds.includes(selectedCourse.id) && <button className="sc-primary sc-complete-lesson" disabled={busy || !isOnline || !!lessonProgress.find(p=>p.lesson_id===activeLesson.id && p.completed_at)} onClick={()=>void markLessonComplete(activeLesson)}>{lessonProgress.find(p=>p.lesson_id===activeLesson.id && p.completed_at) ? "Lesson completed ✓" : "Mark lesson as complete"}</button>}</article>}

      <CourseExtras course={selectedCourse} userId={userId} isOnline={isOnline} enrolled={enrolledIds.includes(selectedCourse.id)} isTeacher={profile?.role === "teacher" && selectedCourse.teacher_id === userId} activeLesson={activeLesson} />
      <CourseFeedback courseId={selectedCourse.id} lessonId={activeLesson?.id} userId={userId} enrolled={enrolledIds.includes(selectedCourse.id)} isTeacher={selectedCourse.teacher_id === userId || profile?.role === "admin"} />

      {(selectedCourse.teacher_id===userId || assignments.some(item=>item.status==="published")) && <details className="sc-assignment-area">
        <summary>{selectedCourse.teacher_id===userId?"Manage course assignments":"Unit assignments"}</summary>
        {selectedCourse.teacher_id === userId && <form className="sc-form" onSubmit={createAssignment}>
          <h3><Plus size={18}/> Create an assignment</h3>
          <label>Unit<select value={assignmentForm.module_title} onChange={e=>setAssignmentForm(v=>({...v,module_title:e.target.value}))}>{[...new Set(lessons.map(l=>l.module_title||"Unit 1"))].map(unit=><option key={unit} value={unit}>{unit}</option>)}</select></label><label>Assignment title<input required value={assignmentForm.title} onChange={e => setAssignmentForm(v => ({...v,title:e.target.value}))}/></label>
          <label>Topic or chapter<input value={assignmentForm.topic} onChange={e => setAssignmentForm(v => ({...v,topic:e.target.value}))} placeholder="e.g. Algebra — Quadratic equations"/></label>
          <label>Instructions<textarea required rows={4} value={assignmentForm.instructions} onChange={e => setAssignmentForm(v => ({...v,instructions:e.target.value}))} placeholder="Explain what students should do."/></label>
          <label>Worksheet or resource link (optional)<input type="url" value={assignmentForm.attachment_url} onChange={e=>setAssignmentForm(v=>({...v,attachment_url:e.target.value}))} placeholder="Paste a shared document link"/><small>Use Google Drive, OneDrive or another HTTPS link with student access enabled.</small></label>
          <div className="sc-form-row">
            <label>Due date (optional)<input type="datetime-local" value={assignmentForm.due_at} onChange={e => setAssignmentForm(v => ({...v,due_at:e.target.value}))}/></label>
            <label>Total marks<input type="number" min="1" max="1000" value={assignmentForm.points} onChange={e => setAssignmentForm(v => ({...v,points:e.target.value}))}/></label>
          </div>
          <button className="sc-primary" disabled={busy || !isOnline}>Publish assignment</button>
        </form>}
        {assignments.filter(item => item.status === "published" || selectedCourse.teacher_id === userId).length === 0
          ? <div className="sc-empty"><h3>No assignments yet</h3><p>Course assignments will appear here when the teacher publishes them.</p></div>
          : [...new Set(assignments.filter(item => item.status === "published" || selectedCourse.teacher_id === userId).map(item=>item.module_title||"Unit 1"))].map(unit=><section className="sc-assignment-unit" key={unit}><h3>{unit} assignments</h3>{assignments.filter(item=>(item.module_title||"Unit 1")===unit&&(item.status==="published"||selectedCourse.teacher_id===userId)).map(item => {
            const mine = submissions.find(row => row.assignment_id === item.id && row.student_id === userId);
            const itemSubmissions = submissions.filter(row => row.assignment_id === item.id);
            return <article className="sc-assignment-card" key={item.id}>
              <div className="sc-section-heading"><div><h4>{item.title}</h4><p>{item.topic ? item.topic + " · " : ""}{item.points} marks{item.due_at ? " · Due " + new Date(item.due_at).toLocaleString() : ""}</p></div><span>{item.due_at && new Date(item.due_at).getTime() < Date.now() ? "Deadline passed" : item.status}</span></div>
              <p className="sc-assignment-instructions">{item.instructions}</p>
              {selectedCourse.teacher_id === userId && <div className="sc-activity-share"><button type="button" className="sc-secondary" disabled={busy||!isOnline} onClick={()=>void shareCourseActivity("assignment",item.id)}>Copy 30-day student link</button>{item.share_token && <button type="button" className="sc-file-open" disabled={busy||!isOnline} onClick={()=>void revokeCourseActivityLink("assignment",item.id)}>Revoke link</button>}</div>}
              {(item.attachment_path||item.attachment_url) && <p><button className="sc-file-open" onClick={()=>void openAssignmentAttachment(item)}><FileText size={16}/> Open assignment resource</button></p>}
              {selectedCourse.teacher_id !== userId && <div className="sc-form">
                <label>Your response<textarea rows={5} value={submissionDrafts[item.id] ?? mine?.response ?? ""} disabled={!!mine?.graded_at} onChange={e => setSubmissionDrafts(v => ({...v,[item.id]:e.target.value}))} placeholder="Write your answer here."/></label>
                {!mine?.graded_at && <label>Attach completed work (optional)<input type="file" accept=".pdf,.ppt,.pptx,.docx,.txt,.png,.jpg,.jpeg,.webp" disabled={busy} onChange={e=>setSubmissionFiles(v=>({...v,[item.id]:e.target.files?.[0]||null}))}/><small>{submissionFiles[item.id]?.name || (mine?.attachment_name ? "Current file: "+mine.attachment_name : "PDF, PowerPoint, DOCX, TXT or image · maximum 20 MB")}</small></label>}
                {mine?.attachment_path && <p><button type="button" className="sc-file-open" onClick={()=>void openSubmissionAttachment(mine)}><FileText size={16}/> Open your submitted file: {mine.attachment_name || "Attachment"}</button></p>}
                {mine?.graded_at ? <div className="sc-notice">Graded: {mine.score}/{item.points}. {mine.feedback || "No written feedback."}</div> : <><button className="sc-primary" disabled={busy || !isOnline || (!!item.due_at && new Date(item.due_at).getTime()<Date.now())} onClick={() => void submitAssignment(item)}>{item.due_at && new Date(item.due_at).getTime()<Date.now() ? "Submission closed" : mine ? "Update submission" : "Submit assignment"}</button>{item.due_at && new Date(item.due_at).getTime()<Date.now() && !mine && <small className="sc-assignment-closed-note">The deadline has passed. Contact your teacher if you need an extension.</small>}</>}
              </div>}
              {selectedCourse.teacher_id === userId && <div className="sc-submissions">
                <h4>Student submissions ({itemSubmissions.length})</h4>
                {itemSubmissions.length === 0 ? <p>No students have submitted yet.</p> : itemSubmissions.map(row => <div className="sc-submission-card" key={row.id}>
                  <p>{row.response || "File submission only."}</p><small>Submitted {new Date(row.submitted_at).toLocaleString()}</small>
                  {row.attachment_path && <p><button type="button" className="sc-file-open" onClick={()=>void openSubmissionAttachment(row)}><FileText size={16}/> Open student attachment: {row.attachment_name || "Submitted file"}</button></p>}
                  <div className="sc-form-row">
                    <label>Score (out of {item.points})<input type="number" min="0" max={item.points} value={gradeDrafts[row.id]?.score ?? (row.score == null ? "" : String(row.score))} disabled={!!row.graded_at} onChange={e => setGradeDrafts(v => ({...v,[row.id]:{score:e.target.value,feedback:v[row.id]?.feedback ?? row.feedback ?? ""}}))}/></label>
                    <label>Feedback<textarea rows={2} value={gradeDrafts[row.id]?.feedback ?? row.feedback ?? ""} disabled={!!row.graded_at} onChange={e => setGradeDrafts(v => ({...v,[row.id]:{score:v[row.id]?.score ?? (row.score == null ? "" : String(row.score)),feedback:e.target.value}}))}/></label>
                  </div>
                  {!row.graded_at && <button className="sc-primary" disabled={busy || !isOnline} onClick={() => void gradeSubmission(row,item)}>Save grade</button>}
                  {row.graded_at && <small>Graded: {row.score}/{item.points}</small>}
                </div>)}
              </div>}
            </article>;
          })}</section>)}
      </details>}

      <details className="sc-quiz-area">
        <summary>{selectedCourse.teacher_id===userId?"Manage course quizzes":"Course quizzes"}</summary>
        {selectedCourse.teacher_id === userId && <form className="sc-form" onSubmit={createCourseQuiz}>
          <h3><Plus size={18}/> Add questions after teaching</h3><p>Create a short test for the whole course or attach it to a specific part. You can choose existing questions or write your own.</p>
          <label>Quiz title<input required value={quizForm.title} onChange={e=>setQuizForm(v=>({...v,title:e.target.value}))} placeholder="e.g. Cell Biology – Lesson 2"/></label>
          <label>Topic or chapter<input value={quizForm.topic} onChange={e=>setQuizForm(v=>({...v,topic:e.target.value}))} placeholder="e.g. Cell structure"/></label>
          <label>Attach this quick test to a lesson (optional)<select value={quizForm.lesson_id} onChange={e=>setQuizForm(v=>({...v,lesson_id:e.target.value}))}><option value="">General course quiz</option>{lessons.map(lesson=><option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}</select></label>
           <label>Instructions<textarea rows={3} value={quizForm.instructions} onChange={e=>setQuizForm(v=>({...v,instructions:e.target.value}))} placeholder="Instructions for enrolled students."/></label>
          <div className="sc-form-row">
            <label>Time limit (minutes)<input type="number" min="1" max="240" value={quizForm.time_limit_minutes} onChange={e=>setQuizForm(v=>({...v,time_limit_minutes:e.target.value}))}/></label>
            <label>Allowed attempts<input type="number" min="1" max="10" value={quizForm.attempts_allowed} onChange={e=>setQuizForm(v=>({...v,attempts_allowed:e.target.value}))}/></label>
          </div>
          <button className="sc-primary" disabled={busy || !isOnline}>Create quiz draft</button>
        </form>}
        {selectedCourse.teacher_id === userId && courseQuizzes.filter(q=>q.status==="published").map(quiz=><article className="sc-quiz-card" key={quiz.id}>
          <div className="sc-section-heading"><div><h4>{quiz.title}</h4><p>{quiz.topic ? quiz.topic + " · " : ""}Published · {quiz.time_limit_minutes} minutes · {quiz.attempts_allowed} attempt(s)</p></div></div>
          <div className="sc-quiz-actions"><button type="button" className="sc-secondary" disabled={busy||!isOnline} onClick={()=>void shareCourseActivity("quiz",quiz.id)}>Copy 30-day student link</button>{quiz.share_token && <button type="button" className="sc-file-open" disabled={busy||!isOnline} onClick={()=>void revokeCourseActivityLink("quiz",quiz.id)}>Revoke link</button>}</div>
        </article>)}
        {selectedCourse.teacher_id === userId && courseQuizzes.filter(q=>q.status==="draft").map(quiz=><article className="sc-quiz-card" key={quiz.id}>
          <div className="sc-section-heading"><div><h4>{quiz.title}</h4><p>Draft · {quiz.lesson_id ? lessons.find(l=>l.id===quiz.lesson_id)?.title || "Lesson test" : "Whole course"} · {quiz.time_limit_minutes} minutes · {quiz.attempts_allowed} attempt(s)</p></div></div>
          <div className="sc-quiz-actions"><button className="sc-secondary" onClick={()=>void openQuizQuestionPicker(quiz)}>Choose questions</button><button className="sc-primary" disabled={busy || !isOnline} onClick={()=>void publishCourseQuiz(quiz)}>Publish quiz</button></div>
        </article>)}
        {selectedCourse.teacher_id === userId && activeCourseQuiz && activeQuizQuestions.length===0 && <article className="sc-quiz-builder">
          <div className="sc-section-heading"><div><h4>Question picker: {activeCourseQuiz.title}</h4><p>Select existing published questions from the ScholarStep question bank. Correct answers are copied securely for automatic marking.</p><label>Number of questions in this test<input type="number" min="1" max="100" value={quizQuestionLimit} onChange={e=>setQuizQuestionLimit(e.target.value)}/></label><small>{existingQuizQuestionCount} already added · {Math.max(0,Math.min(100,Number(quizQuestionLimit)||10)-existingQuizQuestionCount)} more can be added</small></div><button className="sc-secondary" onClick={()=>setActiveCourseQuiz(null)}>Close</button></div>
          <div className="sc-manual-question-form">
            <h4>Or write your own question</h4>
            <label>Question<textarea rows={3} value={manualQuestion.prompt} onChange={e=>setManualQuestion(v=>({...v,prompt:e.target.value}))} placeholder="Type the question here."/></label>
            <label>Answer options (one per line)<textarea rows={4} value={manualQuestion.options} onChange={e=>setManualQuestion(v=>({...v,options:e.target.value}))} placeholder={"Option A\nOption B\nOption C\nOption D"}/></label>
            <div className="sc-form-row">
              <label>Correct option<select value={manualQuestion.correct_option} onChange={e=>setManualQuestion(v=>({...v,correct_option:e.target.value}))}>{manualQuestion.options.split("\n").map((option,index)=>option.trim()?<option key={index} value={index}>{String.fromCharCode(65+index)} — {option.trim().slice(0,45)}</option>:null)}</select></label>
              <label>Marks<input type="number" min="1" max="100" value={manualQuestion.points} onChange={e=>setManualQuestion(v=>({...v,points:e.target.value}))}/></label>
            </div>
            <label>Explanation (optional)<textarea rows={2} value={manualQuestion.explanation} onChange={e=>setManualQuestion(v=>({...v,explanation:e.target.value}))} placeholder="Explain the correct answer."/></label>
            <button type="button" className="sc-secondary" disabled={busy||!isOnline||existingQuizQuestionCount>=100} onClick={()=>void addManualQuizQuestion(activeCourseQuiz)}>Add written question</button>
          </div>
          <input className="sc-quiz-search" value={bankSearch} onChange={e=>setBankSearch(e.target.value)} placeholder="Search question bank…"/>
          <div className="sc-bank-question-list">{bankQuestions.filter(q=>!bankSearch.trim()||q.question_text.toLowerCase().includes(bankSearch.toLowerCase())).slice(0,100).map(q=><label className="sc-bank-question" key={q.id}>
            <input type="checkbox" checked={selectedBankQuestionIds.includes(q.id)} disabled={!selectedBankQuestionIds.includes(q.id) && selectedBankQuestionIds.length>=Math.max(0,Math.min(100,Number(quizQuestionLimit)||10)-existingQuizQuestionCount)} onChange={e=>setSelectedBankQuestionIds(old=>e.target.checked && old.length<Math.max(0,Math.min(100,Number(quizQuestionLimit)||10)-existingQuizQuestionCount)?[...old,q.id]:old.filter(id=>id!==q.id))}/>
            <span><b>{q.question_text}</b><small>{q.options.length} options · {q.id.slice(0,8)}</small></span>
          </label>)}
          {bankQuestions.length===0&&<p>No published questions are available to select yet.</p>}
          </div>
          <button className="sc-primary" disabled={busy || !isOnline || !selectedBankQuestionIds.length} onClick={()=>void addSelectedQuestions(activeCourseQuiz)}>Add {selectedBankQuestionIds.length} of {Math.max(0,Math.min(100,Number(quizQuestionLimit)||10)-existingQuizQuestionCount)} remaining question(s)</button>
        </article>}
        {courseQuizzes.filter(q=>!q.lesson_id && (q.status==="published" || selectedCourse.teacher_id===userId)).map(quiz=>{
          const used=quizAttempts.filter(a=>a.quiz_id===quiz.id && a.student_id===userId).length;
          const mine=quizAttempts.filter(a=>a.quiz_id===quiz.id && a.student_id===userId && a.status==="submitted");
          return <article className="sc-quiz-card" key={quiz.id}>
            <div className="sc-section-heading"><div><h4>{quiz.title}</h4><p>{quiz.topic ? quiz.topic + " · " : ""}{quiz.lesson_id ? lessons.find(l=>l.id===quiz.lesson_id)?.title + " · " : "Whole course · "}{quiz.time_limit_minutes} minutes · {quiz.attempts_allowed} allowed attempt(s) · {used} used</p></div><span>{quiz.status}</span></div>
            {quiz.instructions&&<p>{quiz.instructions}</p>}
            {selectedCourse.teacher_id!==userId && <><button className="sc-primary" disabled={busy || !isOnline || used>=quiz.attempts_allowed} onClick={()=>void startCourseQuiz(quiz)}>{used>=quiz.attempts_allowed?"No attempts remaining":"Start quiz"}</button>{mine.map(a=><small key={a.id}>Previous result: {a.score}/{a.max_score} · {new Date(a.submitted_at).toLocaleString()}</small>)}</>}
            {selectedCourse.teacher_id===userId && quiz.status==="published"&&<small>{quizAttempts.filter(a=>a.quiz_id===quiz.id && a.status==="submitted").length} completed student attempt(s) recorded.</small>}
          </article>;
        })}
        {courseQuizzes.filter(q=>!q.lesson_id && (q.status==="published" || selectedCourse.teacher_id===userId)).length===0 && <div className="sc-empty"><h3>No quizzes yet</h3><p>The course teacher can create a quiz and select questions from the existing question bank.</p></div>}
        {activeCourseQuiz && selectedCourse.teacher_id!==userId && activeQuizQuestions.length>0 && <article className="sc-active-quiz">
          <div className="sc-section-heading"><div><h3>{activeCourseQuiz.title}</h3><p>{activeCourseQuiz.instructions || "Choose one answer for each question."}</p></div><strong className={quizSecondsLeft<=60?"sc-quiz-timer urgent":"sc-quiz-timer"}>{Math.floor(quizSecondsLeft/60).toString().padStart(2,"0")}:{(quizSecondsLeft%60).toString().padStart(2,"0")}</strong><button className="sc-secondary" onClick={()=>{setActiveCourseQuiz(null);setActiveQuizQuestions([]);setQuizDeadline(0)}}>Hide quiz</button></div><p className="sc-info">Your answers save as you choose. Hiding the quiz or losing connection does not pause the timer; reconnect and reopen it to resume before the deadline.</p>{quizSecondsLeft===0&&!quizResult&&<div className="sc-info">Time is up. Your saved answers are being submitted. Unanswered questions are marked incorrect.</div>}
          {quizResult && <div className="sc-quiz-result"><b>Result: {quizResult.score}/{quizResult.max_score}</b><strong>{quizResult.percentage.toFixed(1)}%</strong></div>}
          {activeQuizQuestions.map((q,index)=><div className="sc-quiz-question" key={q.question_id}><b>{index+1}. {q.prompt}</b>{q.options.map((option,i)=><label key={i}><input type="radio" name={"course-quiz-"+q.question_id} checked={quizAnswers[q.question_id]===i} disabled={!!quizResult||quizSecondsLeft===0||busy||!isOnline} onChange={()=>void saveCourseQuizAnswer(q.question_id,i)}/><span>{String.fromCharCode(65+i)}. {option}</span></label>)}</div>)}
          {!quizResult&&<button className="sc-primary" disabled={busy || !isOnline} onClick={()=>void submitCourseQuiz()}>{quizSecondsLeft===0?"Submit timed quiz":"Submit answers and see result"}</button>}
        </article>}
      </details>
    </div> : <>
      {tab === "assessments" && profile?.role === "student" && <ClassroomAssessments role="student" userId={userId} isOnline={isOnline}/>}
      {tab === "explore" && <><div className="sc-course-discovery"><label className="sc-course-search">Search available courses<input type="search" value={audienceFilter.search} onChange={e=>setAudienceFilter(v=>({...v,search:e.target.value}))} placeholder="Search by course, subject or keyword…"/></label>{audienceFilter.search.trim() && <button type="button" className="sc-secondary" onClick={()=>setAudienceFilter(v=>({...v,search:""}))}>Clear search</button>}<p className="sc-course-browse-hint">{audienceFilter.search.trim() ? `Showing courses matching “${audienceFilter.search.trim()}”.` : `${exploreCourses.length} available course${exploreCourses.length===1?"":"s"} to explore.`}</p></div><div className="sc-course-grid">{exploreCourses.map(course => <article className="sc-course-card" key={course.id}><div className="sc-course-art">{(course as any).thumbnail_path?<img src={(course as any).thumbnail_path} alt={course.title+" cover"} loading="lazy"/>:<BookOpen size={28}/>}<span>{course.category}</span></div><div className="sc-course-body"><small>{course.education_level}{course.class_level ? " · " + course.class_level : ""}{course.subject_name ? " · " + course.subject_name : ""}</small><h3>{course.title}</h3><p>{course.short_description}</p><div className="sc-course-meta"><span><Clock3 size={14}/>{course.estimated_minutes || "Self-paced"} min</span><span>Free during launch</span></div><div className="sc-course-tutor-rating">{tutorRatings[course.teacher_id] ? <><b>★ {tutorRatings[course.teacher_id].average.toFixed(1)}</b><span>{tutorRatings[course.teacher_id].count} verified review{tutorRatings[course.teacher_id].count===1?"":"s"}</span></> : <span>New tutor · no reviews yet</span>}</div><button onClick={() => void openCourse(course)}>View details</button>{!enrolledIds.includes(course.id)&&<button className="sc-primary" disabled={busy||!isOnline} onClick={()=>void enrol(course)}>Enrol</button>}</div></article>)}{exploreCourses.length === 0 && <div className="sc-empty"><BookOpen size={30}/><h3>{visibleCourses.some(course=>course.status==="published")?"No matching courses":"No courses published yet"}</h3><p>{visibleCourses.some(course=>course.status==="published")?"Try another course name, subject or keyword.":"Teachers' courses will appear here after they publish the course. Published lessons are then available to enrolled students."}</p></div>}</div></>}
      {tab === "artifacts" && <><div className="sc-course-discovery"><h2>Published artifacts</h2><p>Standalone documents and digital resources from approved ScholarStep creators.</p></div><div className="sc-course-grid">{artifacts.filter(item=>item.status==="published").map(item=><article className="sc-course-card" key={item.id}><div className="sc-course-art"><FileText size={28}/><span>{item.category}</span></div><div className="sc-course-body"><h3>{item.title}</h3><p>{item.description||"A learning resource published on ScholarStep."}</p><div className="sc-course-meta"><span>{(item.file_size/1024/1024).toFixed(1)} MB</span><span>{item.file_name.split(".").pop()?.toUpperCase()}</span></div><button type="button" onClick={()=>void openArtifact(item)}>Open artifact</button></div></article>)}{artifacts.filter(item=>item.status==="published").length===0&&<div className="sc-empty"><FileText size={30}/><h3>No artifacts published yet</h3><p>Standalone documents and resources will appear here when creators publish them.</p></div>}</div></>}
      {tab === "teachers" && <div className="sc-teacher-discovery-intro"><h2>Find your teachers</h2><p>Search approved teachers, follow the ones you want to learn from, and check their latest announcements.</p></div>}
      {tab === "my-learning" && <div className="sc-course-grid">{myCourses.map(course => <article className="sc-course-card" key={course.id}><div className="sc-course-art">{(course as any).thumbnail_path?<img src={(course as any).thumbnail_path} alt={course.title+" cover"} loading="lazy"/>:<CheckCircle2 size={28}/>}<span>Enrolled</span></div><div className="sc-course-body"><small>{course.category}</small><h3>{course.title}</h3><p>{course.short_description}</p><button onClick={() => void openCourse(course)}>Continue learning</button></div></article>)}{myCourses.length === 0 && <div className="sc-empty"><BookOpen size={30}/><h3>Your learning space is ready</h3><p>Enrol in a course from Explore courses and it will appear here.</p></div>}</div>}
      {tab === "teach" && <div className="sc-teacher-area">
        {!teacher && <form className="sc-form" onSubmit={applyToTeach}><h2>Become a creator or educator</h2><p>Teachers, authors, speakers and other learning-content creators can apply to publish courses or standalone artifacts. An administrator reviews each application.</p><label>Display name<input required value={application.display_name} onChange={e => setApplication(v => ({...v,display_name:e.target.value}))}/></label><label>Short teaching biography<textarea rows={4} value={application.bio} onChange={e => setApplication(v => ({...v,bio:e.target.value}))}/></label><label>Phone number<input required type="tel" value={application.phone} onChange={e=>setApplication(v=>({...v,phone:e.target.value}))} placeholder="Your contact number"/></label><label>Creator category<select value={application.teaching_area} onChange={e=>setApplication(v=>({...v,teaching_area:e.target.value}))}><option>Junior Secondary</option><option>Senior Secondary</option><option>UTME Preparation</option><option>University</option><option>Professional / Skills</option><option>Independent creator / Speaker</option><option>Author / Publisher</option><option>Other</option></select></label><label>Subjects or areas you teach<input required value={application.expertise} onChange={e => setApplication(v => ({...v,expertise:e.target.value}))} placeholder="Biology, Chemistry, Mathematics"/></label><label>Qualification or relevant experience (optional)<input value={application.qualification} onChange={e=>setApplication(v=>({...v,qualification:e.target.value}))} placeholder="Brief qualification / experience"/></label><button className="sc-primary" disabled={busy || !isOnline}>Submit teacher application</button></form>}
        {teacher && teacher.application_status !== "approved" && <div className="sc-status-card"><ShieldCheck size={28}/><h2>Teacher application: {teacher.application_status}</h2><p>{teacher.application_status === "pending" ? "Your application is waiting for administrator review. You will be able to create courses once approved." : "Your application is not currently approved. Contact the platform administrator for more information."}</p></div>}
        {teacher?.application_status === "approved" && <div className="sc-teacher-workspace" data-view={teacherNav}><div className="sc-section-heading"><div><h2>{teacherNav==="home"?"Your teaching overview":teacherNav==="courses"?"Your courses":teacherNav==="profile"?"Your teacher profile":teacherNav==="announcements"?"Teacher announcements":teacherNav==="assessments"?"Classroom assessments":"Teaching tools"}</h2><p>{teacherNav==="home"?"Your teaching activity and student announcements.":teacherNav==="courses"?"Manage and publish your courses and learning materials.":teacherNav==="profile"?"Manage the professional details students see when they discover your courses.":teacherNav==="announcements"?"Share class updates and review announcements in one dedicated place.":teacherNav==="assessments"?"Set independent tests for your physical classroom and review student results.":"Create courses and organise your teaching resources."}</p></div></div>{teacherNav==="home"&&<><div id="teacher-home" className="sc-teacher-overview-grid"><article><small>YOUR COURSES</small><strong>{ownCourses.length}</strong><span>Created by you</span></article><article><small>STUDENT ENROLMENTS</small><strong>{ownCourses.reduce((total, course) => total + (enrollmentCounts[course.id] || 0), 0)}</strong><span>Across your courses</span></article><article><small>FOLLOWERS</small><strong>{teacherFollowCount}</strong><span>Students following you</span></article></div><div className="sc-teacher-home-actions"><button type="button" onClick={()=>navigateTeacher("courses","teacher-your-courses")}><BookOpen size={17}/><span><b>Manage courses</b><small>Edit, publish or organise lessons</small></span><ArrowUpRight size={16}/></button><button type="button" onClick={()=>navigateTeacher("tools","teacher-create-course")}><Plus size={17}/><span><b>Create something</b><small>Start a course or add teaching content</small></span><ArrowUpRight size={16}/></button><button type="button" onClick={()=>navigateTeacher("announcements","teacher-announcements")}><Bell size={17}/><span><b>Reach your students</b><small>Post a class update or announcement</small></span><ArrowUpRight size={16}/></button></div></>}
<nav className="sc-teacher-bottom-nav" aria-label="Teacher dashboard navigation"><button className={teacherNav==="home"?"active":""} onClick={()=>navigateTeacher("home","teacher-home")}><GraduationCap size={18}/><span>Overview</span></button><button className={teacherNav==="courses"?"active":""} onClick={()=>navigateTeacher("courses","teacher-your-courses")}><BookOpen size={18}/><span>My Courses</span></button><button className={teacherNav==="tools"?"active":""} onClick={()=>navigateTeacher("tools","teacher-create-course")}><Plus size={19}/><span>Teaching Tools</span></button><button className={teacherNav==="assessments"?"active":""} onClick={()=>navigateTeacher("assessments","teacher-classroom-assessments")}><ClipboardList size={18}/><span>Class tests</span></button><button className={teacherNav==="profile"?"active":""} onClick={()=>navigateTeacher("profile","teacher-profile")}><UserRound size={18}/><span>Profile</span></button></nav>{teacherNav==="announcements"&&<div id="teacher-announcements"><TeacherCommunity userId={userId} role="teacher"/></div>}{teacherNav==="assessments"&&<div id="teacher-classroom-assessments"><ClassroomAssessments role="teacher" userId={userId} isOnline={isOnline}/></div>}{teacherNav==="tools"&&<><section id="teacher-artifacts" className="sc-teacher-section"><h3>Publish an artifact</h3><p>Share a standalone document, textbook resource, motivational material or other digital publication. It does not need to belong to a course.</p><form className="sc-form" onSubmit={publishArtifact}><label>Artifact title<input required maxLength={140} value={artifactTitle} onChange={e=>setArtifactTitle(e.target.value)} placeholder="e.g. Study guide: Hidden Facts"/></label><label>Description<textarea rows={3} maxLength={1200} value={artifactDescription} onChange={e=>setArtifactDescription(e.target.value)} placeholder="Briefly describe what readers will find."/></label><label>Category<select value={artifactCategory} onChange={e=>setArtifactCategory(e.target.value)}><option>Study material</option><option>Textbook / reference</option><option>Motivation</option><option>Professional development</option><option>Other resource</option></select></label><label>Choose file<input required type="file" accept=".pdf,.epub,.doc,.docx,.ppt,.pptx,.txt,.png,.jpg,.jpeg,.webp,.mp3,.m4a,.wav,.mp4,.webm" onChange={e=>setArtifactFile(e.target.files?.[0]||null)}/><small>Maximum 25 MB. Only publish material you own or are authorised to distribute.{artifactFile?` Selected: ${artifactFile.name}`:""}</small></label><button className="sc-primary" disabled={busy||!isOnline||!artifactFile}>{busy?"Publishing…":"Publish artifact"}</button></form><div className="sc-own-courses">{artifacts.filter(item=>item.creator_id===userId).map(item=><div className="sc-own-course" key={item.id}><div><b>{item.title}</b><small>{item.category} · {item.status} · {(item.file_size/1024/1024).toFixed(1)} MB</small></div><button type="button" disabled={busy||!isOnline} onClick={()=>void removeArtifact(item)}>Remove</button></div>)}</div></section><section id="teacher-tools-intro" className="sc-teacher-tools-intro"><h3>Teaching tools</h3><p>Choose a course to add lessons, upload documents, create assignments and quizzes, or manage live-class links. These tools stay organised inside each course.</p><button type="button" className="sc-primary" onClick={()=>setTeacherNav("courses")}>Open My Courses</button></section><details id="teacher-create-course" className="sc-teacher-section"><summary><span><b>Create a course</b><small>Set up a course, subject, audience and description.</small></span><span>Open</span></summary><form className="sc-form sc-simple-course-form" onSubmit={createCourse}><h3><Plus size={18}/> {editingCourseId ? "Edit course" : "1. Name your course"}</h3><p>Start with just the course name. You can add parts, videos, materials and questions next.</p><label>Course title<input required value={courseForm.title} onChange={e => setCourseForm(v => ({...v,title:e.target.value}))} placeholder="e.g. Complete Mathematics for SS2"/></label><label>What is this course about? (optional)<input value={courseForm.short_description} onChange={e => setCourseForm(v => ({...v,short_description:e.target.value}))} placeholder="A short sentence for students"/></label><label>Subject (optional)<input value={courseForm.subject_name} onChange={e=>setCourseForm(v=>({...v,subject_name:e.target.value}))} placeholder="e.g. Mathematics"/></label><label>Course cover image link (optional)<input type="url" value={courseForm.thumbnail_url} onChange={e=>setCourseForm(v=>({...v,thumbnail_url:e.target.value}))} placeholder="Paste an HTTPS image link"/><small>Use a shareable image URL. A square image works best on the student course card.</small></label><details className="sc-course-advanced"><summary>More settings (optional)</summary><div className="sc-course-advanced-fields"><label>Full course description<textarea rows={3} value={courseForm.description} onChange={e => setCourseForm(v => ({...v,description:e.target.value}))}/></label><div className="sc-form-row"><label>Course category<select value={courseForm.category} onChange={e=>setCourseForm(v=>({...v,category:e.target.value}))}><option>School subjects</option><option>WAEC / NECO</option><option>UTME preparation</option><option>University courses</option><option>Professional skills</option></select></label><label>Education level<select value={courseForm.education_level} onChange={e=>setCourseForm(v=>({...v,education_level:e.target.value,class_level:e.target.value==="Junior Secondary"?"JSS1":e.target.value==="Senior Secondary"?"SS1":e.target.value==="UTME Preparation"?"UTME":""}))}><option>Junior Secondary</option><option>Senior Secondary</option><option>UTME Preparation</option><option>Undergraduate</option><option>Professional / Skills</option><option>Other</option></select></label></div><label>Target student category<select value={courseForm.student_stream} onChange={e=>setCourseForm(v=>({...v,student_stream:e.target.value}))}><option>All streams</option><option>Science</option><option>Social Science</option><option>Commercial</option></select></label><label>Class / stage<select value={courseForm.class_level} onChange={e=>setCourseForm(v=>({...v,class_level:e.target.value}))}><option value="">Not class-specific</option>{["JSS1","JSS2","JSS3","SS1","SS2","SS3","UTME","100 Level","200 Level","300 Level","400 Level"].map(v=><option key={v}>{v}</option>)}</select></label><label>Curriculum / examination board<input value={courseForm.curriculum} onChange={e=>setCourseForm(v=>({...v,curriculum:e.target.value}))} placeholder="e.g. Nigerian curriculum, WAEC, NECO"/></label><div className="sc-free-launch-note"><b>Free during early access</b><small>All ScholarStep courses are available to students at no charge during the initial launch.</small></div><label>Difficulty level<select value={courseForm.level} onChange={e => setCourseForm(v => ({...v,level:e.target.value}))}><option>All levels</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label><label>Course availability<select value={courseForm.expiry_mode} onChange={e=>setCourseForm(v=>({...v,expiry_mode:e.target.value,expires_on:e.target.value==="none"?"":v.expires_on}))}><option value="none">No expiry</option><option value="date">Set an expiry date</option></select></label>{courseForm.expiry_mode==="date"&&<label>Course expiry date<input required type="date" min={new Date().toISOString().slice(0,10)} value={courseForm.expires_on} onChange={e=>setCourseForm(v=>({...v,expires_on:e.target.value}))}/><small>Students will no longer be able to open this course after the selected date. You can edit the date later.</small></label>}</div></details><div className="sc-form-row"><button className="sc-primary" disabled={busy || !isOnline}>{editingCourseId ? "Save course changes" : "Save course draft"}</button>{editingCourseId && <button type="button" className="sc-secondary" onClick={()=>{setEditingCourseId(null);setCourseForm({title:"",short_description:"",description:"",category:"School subjects",level:"All levels",education_level:"Senior Secondary",class_level:"SS1",curriculum:"Nigerian curriculum",subject_name:"",student_stream:"All streams",price_ngn:"0",expiry_mode:"none",expires_on:"",thumbnail_url:""});}}>Cancel editing</button>}</div></form></details></>}{teacherNav==="courses"&&<details id="teacher-your-courses" className="sc-teacher-section"><summary><span><b>Your courses</b><small>Publish a course to make it appear in student Explore. Publish its lessons separately.</small></span><span>{ownCourses.length} course(s)</span></summary><h3>Your courses</h3><div className="sc-course-management-tools"><input aria-label="Search your courses" value={courseManagementSearch} onChange={event => {setCourseManagementSearch(event.target.value);setCourseManagementPage(1);}} placeholder="Search your courses…"/><select aria-label="Filter courses by status" value={courseStatusFilter} onChange={event => {setCourseStatusFilter(event.target.value);setCourseManagementPage(1);}}><option value="all">All courses</option><option value="draft">Drafts</option><option value="published">Published</option><option value="archived">Archived</option></select></div><div className="sc-own-courses">{paginatedOwnCourses.map(course => <div key={course.id} className="sc-own-course"><div><b>{course.title}</b><small>{course.status} · {course.category}{course.subject_name ? " · " + course.subject_name : ""} · {enrollmentCounts[course.id] || 0} registered</small></div><button disabled={busy || !isOnline} onClick={() => editCourse(course)}>Edit course</button><button disabled={busy} onClick={() => void openCourse(course)}>Manage lessons</button>{course.status === "draft" && <button disabled={busy || !isOnline} onClick={() => void publishCourse(course)}>Publish</button>}<button className="sc-secondary" disabled={busy || !isOnline} onClick={() => void archiveCourse(course)}>{course.status === "archived" ? "Restore draft" : "Archive"}</button></div>)}{ownCourses.length === 0 && <p>You have not created a course yet.</p>}{ownCourses.length > 0 && filteredOwnCourses.length === 0 && <p>No courses match this search or status filter.</p>}{filteredOwnCourses.length > coursesPerPage && <nav className="sc-pagination" aria-label="Course list pages"><span>Showing {(currentCoursePage-1)*coursesPerPage+1}–{Math.min(currentCoursePage*coursesPerPage,filteredOwnCourses.length)} of {filteredOwnCourses.length} courses</span><div><button type="button" className="sc-secondary" disabled={currentCoursePage===1} onClick={()=>setCourseManagementPage(p=>Math.max(1,p-1))}>Previous</button>{Array.from({length:coursePageCount},(_,i)=>i+1).map(page=><button type="button" key={page} className={page===currentCoursePage?"active":""} aria-current={page===currentCoursePage?"page":undefined} onClick={()=>setCourseManagementPage(page)}>{page}</button>)}<button type="button" className="sc-secondary" disabled={currentCoursePage===coursePageCount} onClick={()=>setCourseManagementPage(p=>Math.min(coursePageCount,p+1))}>Next</button></div></nav>}</div><p className="sc-course-archive-note">Archiving removes a course from the public catalogue without deleting its lessons, student enrolments or historical records. Restored courses return as drafts.</p></details>}{teacherNav==="profile"&&<section id="teacher-profile" className="sc-teacher-section sc-teacher-profile sc-teacher-profile-redesign">
  <div className="sc-teacher-profile-identity">
    <div className="sc-teacher-profile-large-avatar">{googleAvatar?<img src={googleAvatar} alt="Teacher profile"/>:<span>{(teacher.display_name||"T").trim().slice(0,1).toUpperCase()}</span>}</div>
    <div className="sc-teacher-profile-identity-copy"><small>YOUR SCHOLARSTEP PROFILE</small><h3>{teacher.display_name||"Teacher profile"}</h3><p>{teacher.teaching_area||"Teaching profile"} · {(teacher.expertise||[]).slice(0,3).join(", ")||"Add your subjects"}</p><span className="sc-profile-approved">{teacher.application_status}</span></div>
  </div>
  <nav className="sc-teacher-profile-tabs" aria-label="Teacher profile sections">
    <button type="button" className={teacherProfileSection==="overview"?"active":""} onClick={()=>setTeacherProfileSection("overview")}>Overview</button>
    <button type="button" className={teacherProfileSection==="professional"?"active":""} onClick={()=>setTeacherProfileSection("professional")}>Professional details</button>
    <button type="button" className={teacherProfileSection==="sharing"?"active":""} onClick={()=>setTeacherProfileSection("sharing")}>Teacher ID & sharing</button>
  </nav>
  {teacherProfileSection==="overview"&&<div className="sc-teacher-profile-panel">
    <div className="sc-teacher-profile-stats"><article><b>{ownCourses.length}</b><small>Courses</small></article><article><b>{ownCourses.reduce((total,course)=>total+(enrollmentCounts[course.id]||0),0)}</b><small>Student enrolments</small></article><article><b>{teacherFollowCount}</b><small>Followers</small></article></div>
    <div className="sc-teacher-profile-section-title"><div><small>PROFILE SUMMARY</small><h4>Your professional information</h4></div><button type="button" className="sc-secondary" onClick={()=>setTeacherProfileSection("professional")}>Edit details</button></div>
    <div className="sc-teacher-profile-grid">
      <article><small>Display name</small><b>{teacher.display_name||"Not added"}</b></article>
      <article><small>Phone number</small><b>{teacher.phone||"Not added"}</b></article>
      <article><small>Teaching area</small><b>{teacher.teaching_area||"Not added"}</b></article>
      <article><small>Subjects / expertise</small><b>{(teacher.expertise||[]).join(", ")||"Not added"}</b></article>
      <article><small>Qualification</small><b>{teacher.qualification||"Not added"}</b></article>
      <article><small>Biography</small><b>{teacher.bio||"Not added"}</b></article>
    </div>
  </div>}
  {teacherProfileSection==="professional"&&<div className="sc-teacher-profile-panel">
    <div className="sc-teacher-profile-section-title"><div><small>PROFESSIONAL DETAILS</small><h4>Keep your teaching profile current</h4><p>These details help students understand what you teach and your experience.</p></div></div>
    <form className="sc-form" onSubmit={saveTeacherProfile}>
      <label>Display name<input required maxLength={100} value={teacher.display_name||""} onChange={e=>setTeacher(v=>v?({...v,display_name:e.target.value}):v)}/></label>
      <label>Phone number<input type="tel" maxLength={40} value={teacher.phone||""} onChange={e=>setTeacher(v=>v?({...v,phone:e.target.value}):v)}/></label>
      <label>Teaching area<input required maxLength={100} value={teacher.teaching_area||""} onChange={e=>setTeacher(v=>v?({...v,teaching_area:e.target.value}):v)}/></label>
      <label>Subjects / expertise<input required maxLength={500} value={(teacher.expertise||[]).join(", ")} onChange={e=>setTeacher(v=>v?({...v,expertise:e.target.value.split(",").map(x=>x.trim()).filter(Boolean)}):v)} placeholder="Biology, Chemistry, Mathematics"/></label>
      <label>Qualification<input maxLength={200} value={teacher.qualification||""} onChange={e=>setTeacher(v=>v?({...v,qualification:e.target.value}):v)}/></label>
      <label>Biography<textarea rows={4} maxLength={1200} value={teacher.bio||""} onChange={e=>setTeacher(v=>v?({...v,bio:e.target.value}):v)}/></label>
      <div className="sc-teacher-profile-form-actions"><button className="sc-primary" disabled={busy||!isOnline}>{busy?"Saving…":"Save teacher profile"}</button><button type="button" className="sc-secondary" onClick={()=>{void load();setTeacherProfileSection("overview")}}>Cancel</button></div>
    </form>
  </div>}
  {teacherProfileSection==="sharing"&&<div className="sc-teacher-profile-panel">
    <div className="sc-teacher-id-card"><div><small>YOUR PERMANENT TEACHER ID</small><strong>{teacher.teacher_id||"Being assigned"}</strong><span>Students can search this ID to find your verified teacher profile. It stays the same if you change your display name.</span></div><button type="button" className="sc-secondary" disabled={!teacher.teacher_id} onClick={()=>{if(teacher.teacher_id)void navigator.clipboard.writeText(teacher.teacher_id).then(()=>setNotice("Teacher ID copied."));}}>Copy ID</button></div>
    <div className="sc-teacher-profile-share-card"><div><small>SHARE YOUR TEACHER PROFILE</small><b>Help students find and follow you</b><p>Copy your personal ScholarStep link and share it with your students.</p></div><button type="button" className="sc-secondary" disabled={!teacher.teacher_id} onClick={()=>{if(!teacher.teacher_id)return;const url=new URL(window.location.href);url.searchParams.set("followTeacher",teacher.teacher_id);void navigator.clipboard.writeText(url.toString()).then(()=>setNotice("Teacher follow link copied. Share it with students.")).catch(()=>setNotice(url.toString()));}}><ArrowUpRight size={15}/> Copy profile link</button></div>
    <form className="sc-form sc-teacher-contact-settings" onSubmit={saveTeacherContacts}>
      <div className="sc-teacher-profile-section-title"><div><small>STUDENT CONTACT OPTIONS</small><h4>Choose how students can reach you</h4><p>These details are hidden until you turn on public contact sharing. Only provide channels you are comfortable sharing.</p></div></div>
      <label>Phone number<input type="tel" maxLength={40} value={teacher.phone||""} onChange={e=>setTeacher(v=>v?({...v,phone:e.target.value}):v)} placeholder="+234…"/></label>
      <label>WhatsApp number<input type="tel" maxLength={40} value={teacher.whatsapp_number||""} onChange={e=>setTeacher(v=>v?({...v,whatsapp_number:e.target.value}):v)} placeholder="Include country code, e.g. 234…"/></label>
      <label>Telegram profile or channel link<input type="url" maxLength={300} value={teacher.telegram_url||""} onChange={e=>setTeacher(v=>v?({...v,telegram_url:e.target.value}):v)} placeholder="https://t.me/yourusername"/></label>
      <label>Facebook profile or page link<input type="url" maxLength={300} value={teacher.facebook_url||""} onChange={e=>setTeacher(v=>v?({...v,facebook_url:e.target.value}):v)} placeholder="https://facebook.com/…"/></label>
      <label className="sc-contact-consent"><input type="checkbox" checked={!!teacher.public_contact_enabled} onChange={e=>setTeacher(v=>v?({...v,public_contact_enabled:e.target.checked}):v)}/> I agree to display the contact details above to students viewing my published courses.</label>
      <div className="sc-teacher-profile-form-actions"><button className="sc-primary" disabled={busy||!isOnline}>{busy?"Saving…":"Save contact settings"}</button></div>
    </form><div className="sc-teacher-profile-status"><ShieldCheck size={18}/><span><b>Account status: {teacher.application_status}</b><small>Your approval status is managed by ScholarStep administrators.</small></span></div>
  </div>}
</section>}</div>}
      </div>}
      {tab === "review" && profile?.role === "admin" && <div className="sc-review-list"><h2>Teacher applications</h2>{pendingTeachers.map(item => <article className="sc-review-card" key={item.user_id}><div><h3>{item.display_name}</h3><p>{item.bio || "No biography supplied."}</p><small>{item.phone ? item.phone + " · " : ""}{item.teaching_area || "Teaching"} · {item.expertise.join(" · ")}{item.qualification ? " · " + item.qualification : ""}</small></div><div className="sc-review-actions"><button disabled={busy || !isOnline} onClick={() => void reviewTeacher(item.user_id,"approved")}>Approve</button><button disabled={busy || !isOnline} onClick={() => void reviewTeacher(item.user_id,"rejected")}>Decline</button></div></article>)}{pendingTeachers.length === 0 && <div className="sc-empty"><Users size={28}/><p>No pending teacher applications.</p></div>}</div>}
    </>}
    {documentViewer && <div className="sc-document-overlay" role="dialog" aria-modal="true" aria-label={documentViewer.name} onClick={event => {
      if (event.target === event.currentTarget) setDocumentViewer(null);
    }}>
      <div className="sc-document-reader">
        <div className="sc-document-toolbar"><strong>{documentViewer.name}</strong><button type="button" onClick={() => setDocumentViewer(null)}>Close</button></div>
        {documentViewer.type === "application/pdf" || documentViewer.type.startsWith("text/")
          ? <iframe title={documentViewer.name} src={documentViewer.url}/>
          : documentViewer.type.startsWith("image/")
            ? <img src={documentViewer.url} alt={documentViewer.name}/>
            : documentViewer.type.startsWith("audio/")
              ? <audio controls src={documentViewer.url}/>
              : <p>This file type cannot be previewed inside ScholarStep yet. <a href={documentViewer.url} download={documentViewer.name}>Download the file</a>.</p>}
      </div>
    </div>}
    <div className="sc-refresh"><button onClick={() => void load()}><RefreshCw size={15}/> Refresh learning centre</button></div>
  </section>;
}
