import { useEffect, useState } from "react";
import { Bell, Copy, Megaphone, Users, X, Star, BookOpen, ThumbsUp, MessageCircle, ExternalLink } from "lucide-react";
import { supabase } from "./lib/supabase";

type Teacher = { user_id:string; teacher_id:string; display_name:string; teaching_area:string; expertise:string[]; bio:string; qualification?:string; qualification_institution?:string; teaching_experience?:string; flyer_path?:string; avatar_path?:string; avatar_url?:string; whatsapp_number?:string; telegram_url?:string; facebook_url?:string; public_contact_enabled?:boolean };
type TeacherCourse={id:string;title:string;short_description:string;category:string;status:string;created_at:string;thumbnail_path?:string|null};
type TeacherReview={id:string;rating:number;review:string;created_at:string;course_id:string};
type Follow = { teacher_id:string };
type Announcement = { id:string; teacher_id:string; title:string; message:string; category:string; live_url?:string|null; created_at:string; expires_at:string };
type Props = { userId:string; role:string; announcementsOnly?:boolean };

function getAnnouncementEmbed(raw:string):string|null{
 try{const url=new URL(raw);if(url.protocol!=="https:"&&url.protocol!=="http:")return null;const host=url.hostname.toLowerCase().replace(/^www\./,"");if(host==="youtu.be"){const id=url.pathname.split("/").filter(Boolean)[0];return id?"https://www.youtube-nocookie.com/embed/"+id:null;}if(["youtube.com","m.youtube.com"].includes(host)){const id=url.searchParams.get("v")||url.pathname.match(/\/(?:embed|shorts|live)\/([^/?]+)/)?.[1];return id?"https://www.youtube-nocookie.com/embed/"+id:null;}if(host==="vimeo.com"||host==="player.vimeo.com"){const id=url.pathname.split("/").filter(Boolean).pop();return id&&/^\d+$/.test(id)?"https://player.vimeo.com/video/"+id:null;}if(host==="dai.ly"){const id=url.pathname.split("/").filter(Boolean)[0];return id?"https://www.dailymotion.com/embed/video/"+id:null;}if(host.endsWith("dailymotion.com")){const id=url.pathname.match(/\/video\/([^_/?]+)/)?.[1];return id?"https://www.dailymotion.com/embed/video/"+id:null;}return url.toString();}catch{return null;}
}

export default function TeacherCommunity({userId,role,announcementsOnly=false}:Props) {
 const [teachers,setTeachers]=useState<Teacher[]>([]);
 const [followed,setFollowed]=useState<string[]>([]);
 const [announcements,setAnnouncements]=useState<Announcement[]>([]);
 const [title,setTitle]=useState("");
 const [message,setMessage]=useState("");
 const [liveUrl,setLiveUrl]=useState("");
 const [expiryChoice,setExpiryChoice]=useState("30");
 const [customExpiryDate,setCustomExpiryDate]=useState("");
 const [editingExpiryId,setEditingExpiryId]=useState("");
 const [editingExpiryDate,setEditingExpiryDate]=useState("");
 const [category,setCategory]=useState("Class update");
 const [area,setArea]=useState("All areas");
 const [search,setSearch]=useState("");
 const [showFollowing,setShowFollowing]=useState(false);
 const [followingSearch,setFollowingSearch]=useState("");
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");
 const [selectedTeacher,setSelectedTeacher]=useState<Teacher|null>(null);
 const [profileCourses,setProfileCourses]=useState<TeacherCourse[]>([]);
 const [profileReviews,setProfileReviews]=useState<TeacherReview[]>([]);
 const [profileReviewCount,setProfileReviewCount]=useState(0);
 const [profileFollowerCount,setProfileFollowerCount]=useState(0);
 const [profileAnnouncements,setProfileAnnouncements]=useState<Announcement[]>([]);
 const [profileAvatar,setProfileAvatar]=useState("");
 const [profileLoading,setProfileLoading]=useState(false);
 const isTeacher=role==="teacher";

 async function load(){
  if(!supabase||!userId)return;
  const client=supabase;
  const [t,f,a,enrolments]=await Promise.all([
   supabase.from("teacher_profiles").select("user_id,teacher_id,display_name,teaching_area,expertise,bio,qualification,qualification_institution,teaching_experience,flyer_path,whatsapp_number,telegram_url,facebook_url,public_contact_enabled").eq("application_status","approved").order("display_name"),
   supabase.from("teacher_follows").select("teacher_id").eq("student_id",userId),
   supabase.from("teacher_announcements").select("id,teacher_id,title,message,category,live_url,created_at,expires_at").gt("expires_at",new Date().toISOString()).order("created_at",{ascending:false}).limit(100),
   isTeacher?Promise.resolve({data:[],error:null}):supabase.from("course_enrollments").select("course_id").eq("student_id",userId)
  ]);
  const followIds=!f.error?((f.data||[]) as Follow[]).map(x=>x.teacher_id):[];
  if(!t.error){
   const rows=(t.data||[]) as Teacher[];
   const ids=rows.map(row=>row.user_id);
   const avatarById:Record<string,string>={};
   if(ids.length){
    const {data:profiles}=await supabase.rpc("get_approved_teacher_avatar_paths",{p_teacher_ids:ids});
    await Promise.all((profiles||[]).map(async(p:any)=>{
     const path=String(p.avatar_path||"");
     if(!path)return;
     const {data:signed}=await client.storage.from("profile-avatars").createSignedUrl(path,3600);
     if(signed?.signedUrl)avatarById[p.user_id]=signed.signedUrl;
    }));
   }
   setTeachers(rows.map(row=>({...row,avatar_url:avatarById[row.user_id]||""})));
  }
  if(!f.error)setFollowed(followIds);
  if(!a.error){
   if(isTeacher)setAnnouncements(((a.data||[]) as Announcement[]).filter(x=>x.teacher_id===userId));
   else {
    const courseIds=(enrolments.data||[]).map((x:any)=>x.course_id);
    let enrolledTeacherIds:string[]=[];
    if(courseIds.length){
     const {data:courseRows}=await supabase.from("courses").select("teacher_id").in("id",courseIds);
     enrolledTeacherIds=(courseRows||[]).map((x:any)=>x.teacher_id);
    }
    const allowed=new Set([...followIds,...enrolledTeacherIds]);
    setAnnouncements(((a.data||[]) as Announcement[]).filter(x=>allowed.has(x.teacher_id)));
   }
  }
  if(a.error)setError(a.error.message);
 }
 useEffect(()=>{void load()},[userId]);
 useEffect(()=>{
  if(!supabase||!userId||isTeacher)return;
  const target=new URLSearchParams(window.location.search).get("followTeacher");
  if(!target)return;
  (async()=>{
   let teacherUserId="";
   const {data:byPublicId,error:lookupError}=await supabase.from("teacher_profiles").select("user_id").eq("teacher_id",target).eq("application_status","approved").maybeSingle();
   if(lookupError){setError(lookupError.message);return;}
   teacherUserId=String(byPublicId?.user_id||"");
   // Keep older shared links working while all new links use the public teacher ID.
   if(!teacherUserId&&/^[0-9a-f-]{36}$/i.test(target)){
    const {data:legacy}=await supabase.from("teacher_profiles").select("user_id").eq("user_id",target).eq("application_status","approved").maybeSingle();
    teacherUserId=String(legacy?.user_id||"");
   }
   if(!teacherUserId){setError("That teacher link is no longer available. Ask the teacher for their latest ScholarStep ID link.");return;}
   if(teacherUserId===userId){const u=new URL(window.location.href);u.searchParams.delete("followTeacher");window.history.replaceState({}, "",u.toString());return;}
   const {error:e}=await supabase.from("teacher_follows").upsert({student_id:userId,teacher_id:teacherUserId},{onConflict:"student_id,teacher_id",ignoreDuplicates:true});
   if(!e){setNotice("You are now following this teacher.");const u=new URL(window.location.href);u.searchParams.delete("followTeacher");window.history.replaceState({}, "",u.toString());await load();}
   else setError(e.message);
  })();
 },[userId,isTeacher]);
 async function toggleFollow(teacherId:string){
  if(!supabase||busy)return;setBusy(true);setError("");setNotice("");
  const result=followed.includes(teacherId)
   ?await supabase.from("teacher_follows").delete().eq("student_id",userId).eq("teacher_id",teacherId)
   :await supabase.from("teacher_follows").insert({student_id:userId,teacher_id:teacherId});
  if(result.error)setError(result.error.message);else{setFollowed(v=>v.includes(teacherId)?v.filter(x=>x!==teacherId):[...v,teacherId]);setNotice(followed.includes(teacherId)?"Teacher unfollowed.":"You are now following this teacher.");}
  setBusy(false);
 }
 async function shareFollowLink(publicTeacherId:string){
  const url=new URL(window.location.href);url.searchParams.set("followTeacher",publicTeacherId);
  try{await navigator.clipboard.writeText(url.toString());setNotice("Teacher follow link copied.");}catch{setNotice(url.toString());}
 }
 async function publish(e:React.FormEvent){
  e.preventDefault();if(!supabase||title.trim().length<3||message.trim().length<3)return;
  setBusy(true);setError("");setNotice("");
  let safeLiveUrl:string|null=null;if(liveUrl.trim()){try{const parsed=new URL(liveUrl.trim());if(parsed.protocol!=="https:"&&parsed.protocol!=="http:")throw new Error("invalid");safeLiveUrl=parsed.toString();}catch{setError("Enter a valid live-class URL beginning with https://.");setBusy(false);return;}}
  const now=Date.now();const expiry=expiryChoice==="custom"?new Date(customExpiryDate+"T23:59:59").getTime():now+Number(expiryChoice)*86400000;
  if(!Number.isFinite(expiry)||expiry<=now||expiry>now+91*86400000){setError("Choose an expiry within the next 90 days.");setBusy(false);return;}
  const {error:e2}=await supabase.from("teacher_announcements").insert({teacher_id:userId,title:title.trim(),message:message.trim(),category,live_url:safeLiveUrl,expires_at:new Date(expiry).toISOString()});
  if(e2)setError(e2.message);else{setTitle("");setMessage("");setLiveUrl("");setExpiryChoice("30");setCustomExpiryDate("");setNotice("Announcement sent with its selected expiry date.");await load();}
  setBusy(false);
 }
 const teacherName=(id:string)=>teachers.find(t=>t.user_id===id)?.display_name||"Teacher";
 async function updateAnnouncementExpiry(id:string){
  if(!supabase||!editingExpiryDate)return;const expiry=new Date(editingExpiryDate+"T23:59:59");
  if(Number.isNaN(expiry.getTime())||expiry.getTime()<=Date.now()||expiry.getTime()>Date.now()+91*86400000){setError("Choose an expiry date within the next 90 days.");return;}
  setBusy(true);setError("");const {error:e}=await supabase.from("teacher_announcements").update({expires_at:expiry.toISOString()}).eq("id",id).eq("teacher_id",userId);
  if(e)setError(e.message);else{setNotice("Announcement expiry updated.");setEditingExpiryId("");setEditingExpiryDate("");await load();}setBusy(false);
 }
 async function deleteAnnouncement(id:string){
  if(!supabase||busy)return;setBusy(true);setError("");const {error:e}=await supabase.from("teacher_announcements").delete().eq("id",id).eq("teacher_id",userId);
  if(e)setError(e.message);else{setNotice("Announcement deleted.");await load();}setBusy(false);
 }
 async function openTeacherProfile(t:Teacher){
  setSelectedTeacher(t);setProfileLoading(true);setProfileCourses([]);setProfileReviews([]);setProfileReviewCount(0);setProfileFollowerCount(0);setProfileAnnouncements([]);setProfileAvatar("");
  if(!supabase){setProfileLoading(false);return;}
  const [courses,reviews,profile,updates,followers]=await Promise.all([
   supabase.from("courses").select("id,title,short_description,category,status,created_at,thumbnail_path").eq("teacher_id",t.user_id).eq("status","published").order("created_at",{ascending:false}),
   supabase.from("course_tutor_reviews").select("id,rating,review,created_at,course_id",{count:"exact"}).eq("teacher_id",t.user_id).order("created_at",{ascending:false}).limit(30),
   supabase.from("profiles").select("avatar_path").eq("id",t.user_id).maybeSingle(),
   supabase.from("teacher_announcements").select("id,teacher_id,title,message,category,live_url,created_at,expires_at").eq("teacher_id",t.user_id).gt("expires_at",new Date().toISOString()).order("created_at",{ascending:false}).limit(10),
   supabase.rpc("get_teacher_follower_count",{p_teacher_id:t.user_id})
  ]);
  if(!courses.error)setProfileCourses((courses.data||[]) as TeacherCourse[]);
  if(!reviews.error){setProfileReviews((reviews.data||[]) as TeacherReview[]);setProfileReviewCount(reviews.count||0);}
  if(!followers.error)setProfileFollowerCount(Number(followers.data||0));
  if(!updates.error)setProfileAnnouncements((updates.data||[]) as Announcement[]);
  const path=String(profile.data?.avatar_path||"");
  if(path){const {data}=await supabase.storage.from("profile-avatars").createSignedUrl(path,3600);setProfileAvatar(data?.signedUrl||"");}
  setProfileLoading(false);
 }
 useEffect(()=>{if(!teachers.length)return;const params=new URLSearchParams(window.location.search);const target=params.get("viewTeacher");if(!target)return;const match=teachers.find(t=>t.user_id===target||t.teacher_id===target);if(match){void openTeacherProfile(match);params.delete("viewTeacher");const url=new URL(window.location.href);url.search=params.toString();window.history.replaceState({}, "",url.toString());}},[teachers]);
 const profileAverage=profileReviews.length?profileReviews.reduce((sum,r)=>sum+r.rating,0)/profileReviews.length:0;
 const visibleAnnouncements=isTeacher?announcements.filter(a=>a.teacher_id===userId):announcements;
 const visibleTeachers=teachers.filter(t=>(area==="All areas"||t.teaching_area===area)&&(!search.trim()||[t.display_name,t.teacher_id,t.teaching_area,...(t.expertise||[]),t.bio||""].some(v=>(v||"").toLowerCase().includes(search.toLowerCase()))));
 const teacherAreas=Array.from(new Set(teachers.map(t=>t.teaching_area).filter(Boolean)));
 return <section className="sc-community-panel">
  <div className="sc-community-heading"><div><small>{isTeacher?"TEACHER UPDATES":announcementsOnly?"CLASS & COURSE UPDATES":"TEACHER COMMUNITY"}</small><h2>{isTeacher||announcementsOnly?"Announcements":"Find and follow teachers"}</h2><p>{isTeacher?"Keep students informed about classes, schedule changes and important updates.":announcementsOnly?"Updates from teachers whose courses you are enrolled in, plus teachers you follow.":"Follow teachers to receive updates, and enrolled-course announcements appear here even if you do not follow the teacher."}</p></div>{!isTeacher&&!announcementsOnly&&<button type="button" className="sc-following-open" onClick={()=>{setFollowingSearch("");setShowFollowing(true);}}><Users size={17}/><span>Following</span><b>{followed.length}</b></button>}</div>
  {notice&&<p className="sc-community-notice">{notice}</p>}{error&&<p className="sc-community-error">{error}</p>}
  {isTeacher?<form className="sc-community-form" onSubmit={publish}>
   <label>Announcement type<select value={category} onChange={e=>setCategory(e.target.value)}><option>Class update</option><option>Schedule change</option><option>Class cancelled</option><option>Apology / explanation</option><option>New lesson</option><option>Live class / livestream</option><option>General</option></select></label>
   <label>Title<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={120} required placeholder="e.g. Today's class rescheduled"/></label>
   <label>Message<textarea value={message} onChange={e=>setMessage(e.target.value)} maxLength={3000} rows={3} required placeholder="Explain what students need to know…"/></label>
   <label>Live class or video link (optional)<input type="url" value={liveUrl} onChange={e=>setLiveUrl(e.target.value)} placeholder="Paste YouTube, Telegram, Zoom, Meet or another HTTPS link"/><small>Students will see the link in this announcement. Supported video players can open inside ScholarStep; services that block embedding will offer a link to join/watch.</small></label>
   <label>Announcement expiry<select value={expiryChoice} onChange={e=>setExpiryChoice(e.target.value)}><option value="1">1 day</option><option value="3">3 days</option><option value="7">7 days</option><option value="14">14 days</option><option value="30">30 days (recommended)</option><option value="60">60 days</option><option value="90">90 days</option><option value="custom">Choose a date</option></select><small>Announcements expire automatically. You can choose a custom date up to 90 days ahead. There is no permanent/no-expiry option.</small></label>
   {expiryChoice==="custom"&&<label>Expiry date<input type="date" value={customExpiryDate} min={new Date().toLocaleDateString("en-CA")} max={new Date(Date.now()+90*86400000).toLocaleDateString("en-CA")} onChange={e=>setCustomExpiryDate(e.target.value)} required/><small>The announcement remains visible through the selected date.</small></label>}
   <button className="sc-primary" disabled={busy||title.trim().length<3||message.trim().length<3||(expiryChoice==="custom"&&!customExpiryDate)}><Megaphone size={16}/>{busy?"Sending…":"Send announcement"}</button>
   <small>Sent to students following you and students enrolled in your courses. It automatically expires on the date you selected.</small>
  </form>:announcementsOnly?null:<div className="sc-teacher-directory">
   <label className="sc-teacher-search">Search teachers<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Teacher name, ID or subject…"/></label>
   <label className="sc-teacher-area-filter">Teaching area<select value={area} onChange={e=>setArea(e.target.value)}><option>All areas</option>{teacherAreas.map(v=><option key={v}>{v}</option>)}</select></label>
   {visibleTeachers.map(t=><article key={t.user_id} className="sc-teacher-result"><button type="button" className="sc-teacher-result-main" onClick={()=>void openTeacherProfile(t)}>{t.avatar_url?<img className="sc-teacher-avatar sc-teacher-avatar-image" src={t.avatar_url} alt={t.display_name+" profile"} loading="lazy"/>:<span className="sc-teacher-avatar">{t.display_name.slice(0,1).toUpperCase()}</span>}<span className="sc-teacher-result-copy"><b>{t.display_name}</b><small>Teacher ID: {t.teacher_id}</small><small>{t.teaching_area} · {(t.expertise||[]).slice(0,3).join(", ")}</small>{t.bio&&<p>{t.bio}</p>}<em>View full profile <ExternalLink size={12}/></em></span></button><div className="sc-community-actions"><button className="sc-secondary sc-icon-action" aria-label="Copy teacher follow link" onClick={()=>void shareFollowLink(t.teacher_id)}><Copy size={15}/></button></div></article>)}
   {!visibleTeachers.length&&<p className="sc-community-empty">{teachers.length?"No teachers match that search. Try another name or subject.":"Approved teacher profiles will appear here."}</p>}
  </div>}
  <div className="sc-community-announcements"><h3><Bell size={16}/> {isTeacher?"Your recent announcements":"Latest announcements from your teachers"}</h3>
   {visibleAnnouncements.map(a=><article key={a.id}><div><b>{a.title}</b><small>{isTeacher?"You":teacherName(a.teacher_id)} · {a.category} · {new Date(a.created_at).toLocaleDateString()}</small></div><p>{a.message}</p>{a.live_url&&<div className="sc-announcement-live"><div className="sc-announcement-live-label"><Megaphone size={15}/> {a.category==="Live class / livestream"?"Live class link":"Video / class link"}</div>{getAnnouncementEmbed(a.live_url)&&<iframe src={getAnnouncementEmbed(a.live_url)!} title={a.title+" live class"} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation allow-forms"/>}<a href={a.live_url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15}/> Open live class / video</a></div>}<small>Expires {new Date(a.expires_at).toLocaleDateString()}</small>{isTeacher&&<div className="sc-announcement-manage"><button type="button" className="sc-secondary" onClick={()=>{setEditingExpiryId(a.id);setEditingExpiryDate(new Date(a.expires_at).toLocaleDateString("en-CA"));}}>Change expiry</button><button type="button" className="sc-secondary" disabled={busy} onClick={()=>void deleteAnnouncement(a.id)}>Delete announcement</button>{editingExpiryId===a.id&&<div><input type="date" value={editingExpiryDate} min={new Date().toLocaleDateString("en-CA")} max={new Date(Date.now()+90*86400000).toLocaleDateString("en-CA")} onChange={e=>setEditingExpiryDate(e.target.value)}/><button type="button" className="sc-primary" disabled={busy||!editingExpiryDate} onClick={()=>void updateAnnouncementExpiry(a.id)}>Save expiry</button><button type="button" className="sc-secondary" onClick={()=>setEditingExpiryId("")}>Cancel</button></div>}</div>}</article>)}
   {!visibleAnnouncements.length&&<p className="sc-community-empty">{isTeacher?"You have not sent any announcements yet.":"Follow a teacher or enrol in their course to receive updates here."}</p>}
  </div>
  {showFollowing&&!isTeacher&&!announcementsOnly&&<div className="sc-following-backdrop" role="presentation" onClick={e=>{if(e.target===e.currentTarget)setShowFollowing(false);}}><aside className="sc-following-drawer" role="dialog" aria-modal="true" aria-label="Teachers you follow"><header><div><small>YOUR TEACHER NETWORK</small><h3>Following</h3><p>{followed.length} teacher{followed.length===1?"":"s"} followed</p></div><button type="button" aria-label="Close following" onClick={()=>setShowFollowing(false)}><X size={19}/></button></header><label className="sc-following-search">Search followed teachers<input type="search" value={followingSearch} onChange={e=>setFollowingSearch(e.target.value)} placeholder="Search name, ID or subject…"/></label><div className="sc-following-list">{teachers.filter(teacher=>followed.includes(teacher.user_id)&&(!followingSearch.trim()||[teacher.display_name,teacher.teacher_id,teacher.teaching_area,...(teacher.expertise||[])].some(value=>(value||"").toLowerCase().includes(followingSearch.toLowerCase())))).map(teacher=><article key={teacher.user_id}><button type="button" className="sc-following-person" onClick={()=>{setShowFollowing(false);void openTeacherProfile(teacher);}}>{teacher.avatar_url?<img src={teacher.avatar_url} alt=""/>:<span>{teacher.display_name.slice(0,1).toUpperCase()}</span>}<div><b>{teacher.display_name}</b><small>{teacher.teaching_area} · {teacher.teacher_id}</small></div></button><button type="button" className="sc-following-unfollow" disabled={busy} onClick={()=>void toggleFollow(teacher.user_id)}>Unfollow</button></article>)}{!teachers.some(teacher=>followed.includes(teacher.user_id)&&(!followingSearch.trim()||[teacher.display_name,teacher.teacher_id,teacher.teaching_area,...(teacher.expertise||[])].some(value=>(value||"").toLowerCase().includes(followingSearch.toLowerCase()))))&&<p className="sc-community-empty">{followed.length?"No followed teachers match that search.":"You haven't followed any teachers yet."}</p>}</div></aside></div>}
  {selectedTeacher&&<div className="sc-teacher-profile-backdrop" role="presentation" onClick={e=>{if(e.target===e.currentTarget)setSelectedTeacher(null);}}>
   <section className="sc-teacher-profile-modal sc-teacher-portfolio-modal" role="dialog" aria-modal="true" aria-label={selectedTeacher.display_name+" teacher profile"}>
    <button type="button" className="sc-teacher-profile-close" aria-label="Close teacher profile" onClick={()=>setSelectedTeacher(null)}><X size={19}/></button>
    <div className="sc-teacher-profile-hero">
     <div className="sc-teacher-profile-identity">
      {(profileAvatar||selectedTeacher.avatar_url)?<img src={profileAvatar||selectedTeacher.avatar_url} alt={selectedTeacher.display_name+" profile"}/>:<span>{selectedTeacher.display_name.slice(0,1).toUpperCase()}</span>}
      <div><span className="sc-teacher-profile-kicker">SCHOLARSTEP TEACHER PORTFOLIO</span><h2>{selectedTeacher.display_name}</h2><small>Teacher ID: {selectedTeacher.teacher_id}</small><small>{selectedTeacher.teaching_area}</small><small>{profileFollowerCount.toLocaleString()} followers · {profileCourses.length} published courses</small></div>
     </div>
    </div>
    <div className="sc-teacher-profile-body sc-teacher-portfolio-body">
     <div className="sc-teacher-profile-stats"><span><b>{profileFollowerCount.toLocaleString()}</b><small>Followers</small></span><span><b>{profileCourses.length}</b><small>Published courses</small></span><span><b>{profileReviews.length?profileAverage.toFixed(1):"—"}</b><small>{profileReviewCount?profileReviewCount+" student reviews":"No reviews yet"}</small></span></div>
     {selectedTeacher.expertise?.length>0&&<><h3>Subjects and expertise</h3><div className="sc-teacher-tags">{selectedTeacher.expertise.map(item=><span key={item}>{item}</span>)}</div></>}
     {selectedTeacher.qualification&&<><h3>Qualification</h3><p>{selectedTeacher.qualification}{selectedTeacher.qualification_institution?" · "+selectedTeacher.qualification_institution:""}</p></>}
     {selectedTeacher.teaching_experience&&<><h3>Teaching experience</h3><p>{selectedTeacher.teaching_experience}</p></>}
     {selectedTeacher.bio&&<><h3>About the teacher</h3><p>{selectedTeacher.bio}</p></>}
     {profileAnnouncements.length>0&&<><h3><Bell size={16}/> Live classes &amp; updates</h3>{profileAnnouncements.map(update=><article className="sc-teacher-profile-course sc-teacher-profile-update" key={update.id}><div><b>{update.title}</b><small>{update.category} · {new Date(update.created_at).toLocaleDateString()}</small><p>{update.message}</p>{update.live_url&&<a href={update.live_url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/> Join / open class link</a>}</div></article>)}</>}
     <h3><BookOpen size={16}/> Published courses</h3>
     {profileLoading?<p>Loading teacher profile…</p>:profileCourses.length?profileCourses.map(course=><article className="sc-teacher-profile-course" key={course.id}>{course.thumbnail_path&&<img src={course.thumbnail_path} alt={course.title+" cover"} loading="lazy"/>}<div><b>{course.title}</b><small>{course.category} · {course.short_description}</small><button type="button" className="sc-secondary" onClick={()=>{const url=new URL(window.location.href);url.searchParams.set("courseId",course.id);window.location.assign(url.toString());}}>View course</button></div></article>):<p>No published courses yet.</p>}
     {profileReviewCount>0&&<><h3><Star size={16}/> Student feedback <small>({profileReviewCount})</small></h3>{profileReviews.map(review=><article className="sc-teacher-profile-review" key={review.id}><span>{Array.from({length:5},(_,i)=><Star key={i} size={13} fill={i<review.rating?"currentColor":"none"}/>)}</span><p>{review.review||"Rating submitted."}</p><small>{new Date(review.created_at).toLocaleDateString()}</small></article>)}</>}
     {selectedTeacher.public_contact_enabled&&<><h3><MessageCircle size={16}/> Contact teacher</h3><div className="sc-teacher-profile-contacts">
      {selectedTeacher.whatsapp_number&&<a href={"https://wa.me/"+selectedTeacher.whatsapp_number.replace(/[^0-9]/g,"")} target="_blank" rel="noreferrer">WhatsApp</a>}
      {selectedTeacher.telegram_url&&<a href={selectedTeacher.telegram_url} target="_blank" rel="noreferrer">Telegram</a>}
      {selectedTeacher.facebook_url&&<a href={selectedTeacher.facebook_url} target="_blank" rel="noreferrer">Facebook</a>}
     </div></>}
     <button type="button" className="sc-primary" disabled={busy} onClick={()=>void toggleFollow(selectedTeacher.user_id)}>{followed.includes(selectedTeacher.user_id)?"Following":"Follow teacher"}</button>
    </div>
   </section>
  </div>}
 </section>;
}
