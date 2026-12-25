import { ChangeEvent, useEffect, useState } from "react";
import { GraduationCap, LogOut, Camera, ShieldCheck, BookOpen, ArrowUpRight } from "lucide-react";
import { supabase } from "./lib/supabase";
import LearningCentre from "./LearningCentre";
import TeacherSecuritySettings from "./TeacherSecuritySettings";
import "./learning-centre.css";

type Props = { onSignOut: () => void; displayName?: string };

export default function TeacherDashboard({ onSignOut, displayName = "Teacher" }: Props) {
  const [isOnline,setIsOnline]=useState(typeof navigator==="undefined"?true:navigator.onLine);
  const [avatarUrl,setAvatarUrl]=useState("");
  const [avatarBusy,setAvatarBusy]=useState(false);
  const [photoMessage,setPhotoMessage]=useState("");

  useEffect(()=>{
    let active=true;
    (async()=>{
      if(!supabase)return;
      const user=(await supabase.auth.getUser()).data.user;
      if(!user)return;
      const {data}=await supabase.from("profiles").select("avatar_path").eq("id",user.id).maybeSingle();
      if(data?.avatar_path){
        const {data:signed}=await supabase.storage.from("profile-avatars").createSignedUrl(data.avatar_path,3600);
        if(active)setAvatarUrl(signed?.signedUrl||"");
      }
    })();
    return()=>{active=false};
  },[]);

  useEffect(()=>{
    const online=()=>setIsOnline(true),offline=()=>setIsOnline(false);
    window.addEventListener("online",online);window.addEventListener("offline",offline);
    return()=>{window.removeEventListener("online",online);window.removeEventListener("offline",offline)};
  },[]);

  async function uploadTeacherPhoto(event:ChangeEvent<HTMLInputElement>){
    const input=event.currentTarget,file=input.files?.[0];
    if(!file||!supabase)return;
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>3*1024*1024){
      setPhotoMessage("Choose JPG, PNG or WebP up to 3 MB.");input.value="";return;
    }
    setAvatarBusy(true);setPhotoMessage("");
    try{
      const user=(await supabase.auth.getUser()).data.user;
      if(!user)throw new Error("Please sign in again.");
      const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
      const path=user.id+"/avatar."+ext;
      const {error:uploadError}=await supabase.storage.from("profile-avatars").upload(path,file,{upsert:true,contentType:file.type,cacheControl:"3600"});
      if(uploadError)throw uploadError;
      const {error:updateError}=await supabase.from("profiles").update({avatar_path:path}).eq("id",user.id);
      if(updateError)throw updateError;
      const {data:signed}=await supabase.storage.from("profile-avatars").createSignedUrl(path,3600);
      setAvatarUrl(signed?.signedUrl||"");setPhotoMessage("Profile photo updated.");
    }catch(error){setPhotoMessage(error instanceof Error?error.message:"Could not upload photo.");}
    finally{setAvatarBusy(false);input.value="";}
  }

  return <div className="teacher-portal-shell">
    <header className="teacher-portal-bar">
      <div className="teacher-portal-brand"><span><GraduationCap size={22}/></span><b>ScholarStep <small>TEACHER PORTAL</small></b></div>
      <div className="teacher-portal-user">
        <label className="teacher-avatar-upload" title="Change profile photo">
          <span>{avatarUrl?<img src={avatarUrl} alt="Teacher profile"/>:displayName.slice(0,1).toUpperCase()}</span>
          <Camera size={13}/><input type="file" accept="image/jpeg,image/png,image/webp" disabled={avatarBusy} onChange={uploadTeacherPhoto}/>
        </label>
        <span>{displayName}{photoMessage&&<small className="teacher-photo-message">{photoMessage}</small>}</span>
        <button onClick={onSignOut}><LogOut size={15}/> Sign out</button>
      </div>
    </header>
    <main className="teacher-portal-content">
      <div className="teacher-portal-welcome teacher-portal-welcome-compact teacher-portal-premium-welcome">
        <div><small>TEACHER WORKSPACE</small><h1>Welcome, {displayName.split(" ")[0]}.</h1><p>Manage your courses, lessons, files, live-class links and question submissions here.</p></div>
        <div className="teacher-portal-welcome-actions"><span className={isOnline?"teacher-portal-online":"teacher-portal-offline"}>{isOnline?"Connected":"Offline · changes need internet"}</span><span className="teacher-portal-trust"><ShieldCheck size={14}/> Verified teacher workspace</span></div>
      </div>
      <TeacherSecuritySettings/><div className="teacher-portal-identity-card"><div className="teacher-portal-identity-mark">{avatarUrl?<img src={avatarUrl} alt=""/>:displayName.slice(0,1).toUpperCase()}</div><div className="teacher-portal-identity-copy"><small>YOUR PROFESSIONAL SPACE</small><strong>{displayName}</strong><span>Teacher account · ScholarStep</span></div><div className="teacher-portal-identity-note"><BookOpen size={16}/> Courses, teaching tools and profile in one place</div></div><LearningCentre profile={{full_name:displayName,role:"teacher"}} isOnline={isOnline} initialTab="teach"/>
    </main>
  </div>;
}
