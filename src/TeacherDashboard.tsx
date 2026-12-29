import { ChangeEvent, useEffect, useState } from "react";
import { GraduationCap, LogOut, Camera, ShieldCheck } from "lucide-react";
import { supabase } from "./lib/supabase";
import LearningCentre from "./LearningCentre";
import "./learning-centre.css";

type Props = { onSignOut: () => void; displayName?: string };

export default function TeacherDashboard({ onSignOut, displayName = "Teacher" }: Props) {
  const [isOnline,setIsOnline]=useState(typeof navigator==="undefined"?true:navigator.onLine);
  const [avatarUrl,setAvatarUrl]=useState("");
  const [avatarBusy,setAvatarBusy]=useState(false);
  const [photoMessage,setPhotoMessage]=useState("");\n  const [flyerBusy,setFlyerBusy]=useState(false);\n  const [flyerMessage,setFlyerMessage]=useState("");
  const [teacherId,setTeacherId]=useState("");
  const [teacherDisplayName,setTeacherDisplayName]=useState(displayName);

  useEffect(()=>{
    let active=true;
    (async()=>{
      if(!supabase)return;
      const user=(await supabase.auth.getUser()).data.user;
      if(!user)return;
      const [{data},teacherResult]=await Promise.all([supabase.from("profiles").select("avatar_path").eq("id",user.id).maybeSingle(),supabase.from("teacher_profiles").select("teacher_id,display_name").eq("user_id",user.id).maybeSingle()]);
      if(active){setTeacherId(String(teacherResult.data?.teacher_id||""));if(teacherResult.data?.display_name)setTeacherDisplayName(String(teacherResult.data.display_name));}
      if(data?.avatar_path){
        const {data:signed}=await supabase.storage.from("profile-avatars").createSignedUrl(data.avatar_path,3600);
        if(active)setAvatarUrl(signed?.signedUrl||"");
      }else{
        const photo=String(user.user_metadata?.avatar_url||user.user_metadata?.picture||"");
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

  async function uploadTeacherFlyer(event:ChangeEvent<HTMLInputElement>){\n    const input=event.currentTarget,file=input.files?.[0];if(!file||!supabase)return;\n    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){setFlyerMessage("Choose a JPG, PNG or WebP flyer under 5 MB.");input.value="";return;}\n    setFlyerBusy(true);setFlyerMessage("");\n    try{const user=(await supabase.auth.getUser()).data.user;if(!user)throw new Error("Please sign in again.");const path=user.id+"/teacher-flyer-"+Date.now()+"."+({ "image/jpeg":"jpg","image/png":"png","image/webp":"webp"} as Record<string,string>)[file.type];const {error}=await supabase.storage.from("teacher-flyers").upload(path,file,{upsert:true,contentType:file.type,cacheControl:"3600"});if(error)throw error;const {error:updateError}=await supabase.from("teacher_profiles").update({flyer_path:path}).eq("user_id",user.id);if(updateError)throw updateError;setFlyerMessage("Your public teacher flyer has been updated.");}catch(error){setFlyerMessage(error instanceof Error?error.message:"Could not upload flyer.");}finally{setFlyerBusy(false);input.value="";}\n  }\n\n  async function uploadTeacherPhoto(event:ChangeEvent<HTMLInputElement>){
    const input=event.currentTarget,file=input.files?.[0];
    if(!file||!supabase)return;
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>3*1024*1024){
      setPhotoMessage("Choose a JPG, PNG or WebP image under 3 MB.");input.value="";return;
    }
    setAvatarBusy(true);setPhotoMessage("");
    try{
      const user=(await supabase.auth.getUser()).data.user;
      if(!user)throw new Error("Please sign in again.");
      const bitmap=await createImageBitmap(file);
      const scale=Math.min(1,512/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const context=canvas.getContext("2d");if(!context)throw new Error("This browser cannot process the image.");
      context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
      const compressed=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Could not compress this image.")),"image/webp",0.78));
      if(compressed.size>350*1024)throw new Error("This picture is still too large after compression. Choose a simpler image.");
      const path=user.id+"/avatar.webp";
      const {error:uploadError}=await supabase.storage.from("profile-avatars").upload(path,compressed,{upsert:true,contentType:"image/webp",cacheControl:"3600"});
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
          <span>{avatarUrl?<img src={avatarUrl} alt="Teacher profile"/>:teacherDisplayName.slice(0,1).toUpperCase()}</span>
          <Camera size={13}/><input type="file" accept="image/jpeg,image/png,image/webp" disabled={avatarBusy} onChange={uploadTeacherPhoto}/>
        </label>
        <span>{teacherDisplayName}{photoMessage&&<small className="teacher-photo-message">{photoMessage}</small>}</span>\n        <label className="teacher-flyer-upload"><Camera size={14}/> {flyerBusy?"Uploading flyer":"Add / replace flyer"}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={flyerBusy} onChange={uploadTeacherFlyer}/></label>{flyerMessage&&<small className="teacher-photo-message">{flyerMessage}</small> }
        <button onClick={onSignOut}><LogOut size={15}/> Sign out</button>
      </div>
    </header>
    <main className="teacher-portal-content">
      <div className="teacher-portal-welcome teacher-portal-welcome-compact teacher-portal-premium-welcome">
        <div><small>TEACHER WORKSPACE</small><h1>Welcome, {teacherDisplayName.split(" ")[0]}.</h1><p>Manage your courses, lessons, files, live-class links and question submissions here.</p></div>
        <div className="teacher-portal-welcome-actions"><span className={isOnline?"teacher-portal-online":"teacher-portal-offline"}>{isOnline?"Connected":"Offline · changes need internet"}</span><span className="teacher-portal-trust"><ShieldCheck size={14}/> Verified teacher workspace</span></div>
      </div>
      <LearningCentre profile={{full_name:teacherDisplayName,role:"teacher"}} isOnline={isOnline} initialTab="teach"/>
    </main>
  </div>;
}
