import { ChangeEvent, useEffect, useState } from "react";
import { GraduationCap, LogOut, Camera, BookOpen, FilePlus2, ClipboardList, Video, Wallet, ChevronRight } from "lucide-react";
import { supabase } from "./lib/supabase";
import LearningCentre from "./LearningCentre";
import "./learning-centre.css";

type Props = { onSignOut: () => void; displayName?: string };

export default function TeacherDashboard({ onSignOut, displayName = "Teacher" }: Props) {
  const [isOnline, setIsOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [avatarUrl, setAvatarUrl] = useState("");
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [photoMessage, setPhotoMessage] = useState("");
  useEffect(() => { let active = true; (async () => { if (!supabase) return; const user = (await supabase.auth.getUser()).data.user; if (!user) return; const { data } = await supabase.from("profiles").select("avatar_path").eq("id", user.id).maybeSingle(); if (data?.avatar_path) { const { data: signed } = await supabase.storage.from("profile-avatars").createSignedUrl(data.avatar_path, 3600); if (active) setAvatarUrl(signed?.signedUrl || ""); } })(); return () => { active = false; }; }, []);
  function openTeacherSection(id: string) { const target = document.getElementById(id); if (target instanceof HTMLDetailsElement) target.open = true; target?.scrollIntoView({ behavior: "smooth", block: "start" }); }
  async function uploadTeacherPhoto(event: ChangeEvent<HTMLInputElement>) { const input = event.currentTarget; const file = input.files?.[0]; if (!file || !supabase) return; if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 3 * 1024 * 1024) { setPhotoMessage("Choose JPG, PNG or WebP up to 3 MB."); input.value = ""; return; } setAvatarBusy(true); setPhotoMessage(""); try { const user = (await supabase.auth.getUser()).data.user; if (!user) throw new Error("Please sign in again."); const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg"; const path = user.id + "/avatar." + ext; const { error: uploadError } = await supabase.storage.from("profile-avatars").upload(path, file, { upsert: true, contentType: file.type, cacheControl: "3600" }); if (uploadError) throw uploadError; const { error: updateError } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", user.id); if (updateError) throw updateError; const { data: signed } = await supabase.storage.from("profile-avatars").createSignedUrl(path, 3600); setAvatarUrl(signed?.signedUrl || ""); setPhotoMessage("Profile photo updated."); } catch (error) { setPhotoMessage(error instanceof Error ? error.message : "Could not upload photo."); } finally { setAvatarBusy(false); input.value = ""; } }
  useEffect(() => {
    const online = () => setIsOnline(true);
    const offline = () => setIsOnline(false);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => { window.removeEventListener("online", online); window.removeEventListener("offline", offline); };
  }, []);
  return <div className="teacher-portal-shell">
    <header className="teacher-portal-bar">
      <div className="teacher-portal-brand"><span><GraduationCap size={22}/></span><b>ScholarStep <small>TEACHER PORTAL</small></b></div>
      <div className="teacher-portal-user"><label className="teacher-avatar-upload" title="Change profile photo"><span>{avatarUrl ? <img src={avatarUrl} alt="Teacher profile"/> : displayName.slice(0,1).toUpperCase()}</span><Camera size={13}/><input type="file" accept="image/jpeg,image/png,image/webp" disabled={avatarBusy} onChange={uploadTeacherPhoto}/></label><span>{displayName}{photoMessage && <small className="teacher-photo-message">{photoMessage}</small>}</span><button onClick={onSignOut}><LogOut size={15}/> Sign out</button></div>
    </header>
    <main className="teacher-portal-content">
      <div className="teacher-portal-welcome"><small>YOUR TEACHING SPACE</small><h1>Welcome, {displayName.split(" ")[0]}.</h1><p>Manage courses, lessons, learning materials, assignments, quizzes and live classes from one workspace.</p><span className={isOnline ? "teacher-portal-online" : "teacher-portal-offline"}>{isOnline ? "Connected" : "Offline · teaching changes need internet"}</span></div>
      <div className="teacher-quick-access" aria-label="Teaching workspace shortcuts"><div className="teacher-quick-heading"><div><small>QUICK ACCESS</small><h2>Teaching tools</h2><p>Go straight to the area you need.</p></div></div><div className="teacher-quick-grid"><button onClick={()=>openTeacherSection("teacher-create-course")}><FilePlus2/><span><b>Create course</b><small>Set up a new class</small></span><ChevronRight/></button><button onClick={()=>openTeacherSection("teacher-your-courses")}><BookOpen/><span><b>Manage courses</b><small>Edit courses and open lesson tools</small></span><ChevronRight/></button><button onClick={()=>openTeacherSection("teacher-your-courses")}><FilePlus2/><span><b>Upload notes & files</b><small>Open a course → Manage lessons → attach materials</small></span><ChevronRight/></button><button onClick={()=>openTeacherSection("teacher-your-courses")}><Video/><span><b>Schedule a live class</b><small>Open a course → Live classroom → add link</small></span><ChevronRight/></button><button onClick={()=>openTeacherSection("teacher-question-contributions")}><ClipboardList/><span><b>Question bank</b><small>Submit questions for review</small></span><ChevronRight/></button><button onClick={()=>openTeacherSection("teacher-wallet")}><Wallet/><span><b>Wallet & earnings</b><small>Payment setup pending</small></span><ChevronRight/></button></div></div><LearningCentre profile={{ full_name: displayName, role: "teacher" }} isOnline={isOnline} initialTab="teach"/>
    </main>
  </div>;
}
