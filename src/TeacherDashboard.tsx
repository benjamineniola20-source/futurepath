import { ChangeEvent, useEffect, useState } from "react";
import { GraduationCap, LogOut, Camera } from "lucide-react";
import { supabase } from "./lib/supabase";
import LearningCentre from "./LearningCentre";
import TeacherMaintenance from "./TeacherMaintenance";
import "./teacher-maintenance.css";
import "./learning-centre.css";

type Props = { onSignOut: () => void; displayName?: string };

export default function TeacherDashboard({ onSignOut, displayName = "Teacher" }: Props) {
  const [isOnline,setIsOnline]=useState(typeof navigator==="undefined"?true:navigator.onLine);
  const [avatarUrl,setAvatarUrl]=useState("");
  const [avatarBusy,setAvatarBusy]=useState(false);
  const [photoMessage,setPhotoMessage]=useState("");
  const [teacherId,setTeacherId]=useState("");
  const [teacherDisplayName,setTeacherDisplayName]=useState(displayName);
  const [showMaintenance,setShowMaintenance]=useState(false);

  useEffect(()=>{
    let active=true;
    (async()=>{
      if(!supabase)return;
      const user=(await supabase.auth.getSession()).data.session?.user;
      if(!user)return;
      const [{data},teacherResult]=await Promise.all([supabase.from("profiles").select("avatar_path").eq("id",user.id).maybeSingle(),supabase.from("teacher_profiles").select("teacher_id,display_name").eq("user_id",user.id).maybeSingle()]);
      if(active){setTeacherId(String(teacherResult.data?.teacher_id||""));if(teacherResult.data?.display_name)setTeacherDisplayName(String(teacherResult.data.display_name));}
      if(data?.avatar_path){
        const {data:signed}=await supabase.storage.from("profile-avatars").createSignedUrl(data.avatar_path,3600);
        if(active)setAvatarUrl(signed?.signedUrl||"");
      }else{
        const googleIdentity=user.identities?.find(identity=>identity.provider==="google")?.identity_data||{};
        const photo=String(user.user_metadata?.avatar_url||user.user_metadata?.picture||googleIdentity.picture||googleIdentity.avatar_url||"");
        if(active)setAvatarUrl(photo);
      }
    })();
    return()=>{active=false};
  },[]);

  useEffect(()=>{
    const online=()=>setIsOnline(true),offline=()=>setIsOnline(false);
    window.addEventListener("online",online);window.addEventListener("offline",offline);
    return()=>{window.removeEventListener("online",online);window.removeEventListener("offline",offline)};
  },[]);

  async function copyTeacherProfileLink(){
    if(!teacherId)return;
    const url=new URL(window.location.href);
    url.searchParams.set("followTeacher",teacherId);
    try{await navigator.clipboard.writeText(url.toString());setPhotoMessage("Teacher follow link copied. Share it with students.");}
    catch{setPhotoMessage(url.toString());}
  }

  async function uploadTeacherPhoto(event:ChangeEvent<HTMLInputElement>){
    const input=event.currentTarget,file=input.files?.[0];
    if(!file||!supabase)return;
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){
      setPhotoMessage("Choose a JPG, PNG or WebP image under 5 MB.");input.value="";return;
    }
    setAvatarBusy(true);setPhotoMessage("");
    try{
      const user=(await supabase.auth.getUser()).data.user;
      if(!user)throw new Error("Please sign in again.");
          const bitmap=await createImageBitmap(file);
      let compressed:Blob|null=null;
      try{
        let maxDimension=512;
        for(let resize=0;resize<5&&!compressed;resize++){
          const scale=Math.min(1,maxDimension/Math.max(bitmap.width,bitmap.height));
          const canvas=document.createElement("canvas");
          canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
          const context=canvas.getContext("2d");if(!context)throw new Error("This browser cannot process the image.");
          context.drawImage(bitmap,0,0,canvas.width,canvas.height);
          for(const quality of [0.82,0.72,0.62,0.52,0.42]){
            const candidate=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Could not compress this image.")),"image/webp",quality));
            if(candidate.size<=200*1024){compressed=candidate;break;}
          }
          maxDimension=Math.round(maxDimension*0.8);
        }
      }finally{bitmap.close();}
      if(!compressed)throw new Error("This picture could not be compressed below 200 KB. Please choose another image.");
      const path=user.id+"/avatar.webp";
      const {error:uploadError}=await supabase.storage.from("profile-avatars").upload(path,compressed,{upsert:true,contentType:"image/webp",cacheControl:"3600"});
      if(uploadError)throw uploadError;
      const {error:updateError}=await supabase.from("profiles").update({avatar_path:path}).eq("id",user.id);
      if(updateError)throw updateError;
      const {data:signed}=await supabase.storage.from("profile-avatars").createSignedUrl(path,3600);
      setAvatarUrl(signed?.signedUrl||"");setPhotoMessage("Profile photo updated (compressed to 200 KB or less).");
    }catch(error){setPhotoMessage(error instanceof Error?error.message:"Could not upload photo.");}
    finally{setAvatarBusy(false);input.value="";}
  }

  return <div className="teacher-portal-shell">
    <header className="teacher-portal-bar">
      <div className="teacher-portal-brand"><span><GraduationCap size={22}/></span><b>ScholarStep <small>TEACHER PORTAL</small></b></div>
      <div className="teacher-portal-user">
        <label className="teacher-avatar-upload" title="Change profile photo">
          <span>{avatarUrl?<img src={avatarUrl} alt="Teacher profile"/>:teacherDisplayName.slice(0,1).toUpperCase()}</span>
          <Camera size={13}/><input type="file" accept="image/jpeg,image/png,image/webp" disabled={avatarBusy} onChange={uploadTeacherPhoto}/>
        </label>
        <span>{teacherDisplayName}<small className="teacher-public-id">ScholarStep Teacher ID: <b>{teacherId||"Preparing ID…"}</b>{teacherId&&<button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(teacherId);setPhotoMessage("Teacher ID copied.");}catch{setPhotoMessage("Select and copy your Teacher ID.");}}}>Copy ID</button>}</small>{photoMessage&&<small className="teacher-photo-message">{photoMessage}</small>}</span>
        
        <button onClick={onSignOut}><LogOut size={15}/> Sign out</button>
      </div>
    </header>
    <main className="teacher-portal-content">
      <div className="teacher-maintenance-toggle">
        <button type="button" aria-expanded={showMaintenance} onClick={()=>setShowMaintenance(value=>!value)}>{showMaintenance?"Hide monthly maintenance":"Monthly maintenance & storage"}</button>
      </div>
      {showMaintenance&&<TeacherMaintenance/>}
      <LearningCentre profile={{full_name:teacherDisplayName,role:"teacher"}} isOnline={isOnline} initialTab="teach"/>
    </main>
  </div>;
}
