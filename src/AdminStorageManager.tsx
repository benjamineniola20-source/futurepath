import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

type StorageEntry = { name:string; id:string|null; metadata?:Record<string,unknown>|null; created_at?:string; updated_at?:string };
type Bucket = { id:string; label:string; privacy:"Private"|"Public"; purpose:string };
const BUCKETS:Bucket[] = [
 {id:"learning-artifacts",label:"Learning artifacts",privacy:"Private",purpose:"Teacher-published documents and resources"},
 {id:"profile-avatars",label:"Profile avatars",privacy:"Private",purpose:"Student and teacher profile images"},
 {id:"scholarstep-course-files",label:"Course files",privacy:"Private",purpose:"Lesson materials, assignments and student submissions"},
 {id:"study-resources",label:"Study resources",privacy:"Private",purpose:"Admin-published study resources and announcement images"},
 {id:"teacher-flyers",label:"Teacher flyers",privacy:"Public",purpose:"Teacher promotional images"},
 {id:"teacher-verification-documents",label:"Teacher verification documents",privacy:"Private",purpose:"Confidential teacher application evidence"}
];
export default function AdminStorageManager({client}:{client:SupabaseClient}){
 const [bucket,setBucket]=useState(BUCKETS[0].id);
 const [folder,setFolder]=useState("");
 const [entries,setEntries]=useState<StorageEntry[]>([]);
 const [search,setSearch]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [upload,setUpload]=useState<File|null>(null);
 const [refreshKey,setRefreshKey]=useState(0);
 const current=BUCKETS.find(b=>b.id===bucket)||BUCKETS[0];
 const load=useCallback(async()=>{
   setBusy(true);setError("");
   const {data,error:e}=await client.storage.from(bucket).list(folder,{limit:100,offset:0,sortBy:{column:"name",order:"asc"}});
   if(e){setError(e.message);setEntries([])}else setEntries((data||[]) as StorageEntry[]);
   setBusy(false);
 },[client,bucket,folder,refreshKey]);
 useEffect(()=>{void load()},[load]);
 function openFolder(name:string){setFolder(v=>v? v+"/"+name:name);setSearch("");}
 async function uploadFile(event:FormEvent){
   event.preventDefault();
   if(!upload){setError("Choose a file before uploading.");return;}
   const form=event.currentTarget as HTMLFormElement;
   const limits:Record<string,number>={"learning-artifacts":25,"profile-avatars":5,"scholarstep-course-files":20,"study-resources":50,"teacher-flyers":5,"teacher-verification-documents":10};
   const maxMb=limits[bucket]||20;
   if(upload.size===0||upload.size>maxMb*1024*1024){setError("Choose a non-empty file no larger than "+maxMb+" MB for this storage bucket.");return;}
   const extension=upload.name.toLowerCase().split(".").pop()||"";
   const mimeByExtension:Record<string,string>={pdf:"application/pdf",doc:"application/msword",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",txt:"text/plain",png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",webp:"image/webp",mp4:"video/mp4",webm:"video/webm",ppt:"application/vnd.ms-powerpoint",pptx:"application/vnd.openxmlformats-officedocument.presentationml.presentation",mp3:"audio/mpeg",m4a:"audio/mp4",wav:"audio/wav",ogg:"audio/ogg",epub:"application/epub+zip"};
   const contentType=mimeByExtension[extension]||upload.type||"application/octet-stream";
   const safeName=upload.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]/g,"_").replace(/^\.+/,"");
   const uniqueName=Date.now()+"-"+Math.random().toString(36).slice(2,8)+"-"+safeName;
   const path=folder?folder+"/"+uniqueName:uniqueName;
   setBusy(true);setError("");setNotice("");
   try{
    const {data:sessionData,error:sessionError}=await client.auth.getSession();
    if(sessionError)throw sessionError;
    if(!sessionData.session?.user)throw new Error("Your admin session has expired. Sign in again and retry.");
    const {error:e}=await client.storage.from(bucket).upload(path,upload,{upsert:false,contentType,cacheControl:"3600"});
    if(e){
     const detail=e.message.toLowerCase();
     if(detail.includes("row-level security")||detail.includes("permission"))throw new Error("Supabase denied this upload for the current account. Check that you are signed in with the administrator account and that this bucket allows admin uploads.");
     if(detail.includes("mime")||detail.includes("content type"))throw new Error("This bucket does not allow "+contentType+". Choose a supported file type.");
     if(detail.includes("size")||detail.includes("payload"))throw new Error("The file exceeds this bucket's upload size limit.");
     throw new Error("Supabase upload failed: "+e.message);
    }
    setNotice("File uploaded successfully.");setUpload(null);setRefreshKey(v=>v+1);form.reset();
   }catch(e){setError(e instanceof Error?e.message:"Could not upload this file.")}
   finally{setBusy(false)}
 }
 async function removeFile(item:StorageEntry){
   if(item.id===null)return;
   const path=folder?folder+"/"+item.name:item.name;
   if(!window.confirm("Permanently delete this file from "+current.label+"? This cannot be undone."))return;
   setBusy(true);setError("");setNotice("");
   const {error:e}=await client.storage.from(bucket).remove([path]);
   if(e)setError(e.message);else{setNotice("File deleted.");setRefreshKey(v=>v+1)}
   setBusy(false);
 }
 async function renameFile(item:StorageEntry){
   if(item.id===null)return;
   const next=window.prompt("Enter the new file name",item.name);
   if(next===null||!next.trim()||next.trim()===item.name)return;
   if(next.includes("/")||next.includes("\\")||next.trim()==="."||next.trim()===".."){setError("Enter a file name only, without folder separators.");return}
   const oldPath=folder?folder+"/"+item.name:item.name;
   const newPath=folder?folder+"/"+next.trim():next.trim();
   setBusy(true);setError("");setNotice("");
   const {error:e}=await client.storage.from(bucket).move(oldPath,newPath);
   if(e)setError(e.message);else{setNotice("File renamed.");setRefreshKey(v=>v+1)}
   setBusy(false);
 }
 async function downloadFile(item:StorageEntry){
   if(item.id===null)return;
   const path=folder?folder+"/"+item.name:item.name;
   const {data,error:e}=await client.storage.from(bucket).createSignedUrl(path,120);
   if(e||!data?.signedUrl){setError(e?.message||"Could not create a temporary file link.");return}
   window.open(data.signedUrl,"_blank","noopener,noreferrer");
 }
 const visible=entries.filter(item=>item.name.toLowerCase().includes(search.toLowerCase()));
 const parent=folder.includes("/")?folder.slice(0,folder.lastIndexOf("/")): "";
 return <div className="fp-admin-storage">
  <article className="fp-admin-panel">
   <div className="fp-admin-panel-head"><div><h2>Supabase Storage manager</h2><p>Browse, upload, inspect, rename, download and remove stored files across ScholarStep's existing storage buckets.</p></div><button className="fp-secondary" disabled={busy} onClick={()=>setRefreshKey(v=>v+1)}>Refresh</button></div>
   <div className="fp-admin-storage-buckets">{BUCKETS.map(item=><button type="button" key={item.id} className={bucket===item.id?"selected":""} onClick={()=>{setBucket(item.id);setFolder("");setSearch("");setNotice("");setError("")}}><b>{item.label}</b><small>{item.privacy} · {item.purpose}</small></button>)}</div>
   <div className="fp-admin-storage-toolbar"><div><b>{current.label}</b><small>{current.privacy} bucket · {folder?"/"+folder:"Root"}</small></div><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search current folder…"/></div>
   {folder&&<button type="button" className="fp-secondary" onClick={()=>setFolder(parent)}>← {parent?"Parent folder":"Bucket root"}</button>}
   {error&&<p className="fp-alert error">{error}</p>}{notice&&<p className="fp-alert success">{notice}</p>}
   <form className="fp-admin-storage-upload" onSubmit={uploadFile}><label>Upload a file into {folder||"bucket root"}<input type="file" required onChange={e=>setUpload(e.target.files?.[0]||null)}/></label><button className="fp-primary" disabled={busy||!upload}>{busy?"Working…":"Upload file"}</button></form>
   <div className="fp-admin-storage-list"><div className="fp-admin-storage-row header"><b>Name</b><b>Type / size</b><b>Actions</b></div>
    {busy&&!entries.length&&<p className="fp-empty">Loading storage files…</p>}
    {visible.map(item=>{const isFolder=item.id===null;const size=Number(item.metadata?.size||0);return <div className="fp-admin-storage-row" key={item.name}><div><b>{isFolder?"📁 ":"📄 "}{item.name}</b><small>{item.updated_at?new Date(item.updated_at).toLocaleString():""}</small></div><span>{isFolder?"Folder":item.metadata?.mimetype?String(item.metadata.mimetype):"File"}{!isFolder&&size?" · "+(size/1024/1024).toFixed(2)+" MB":""}</span><div className="fp-admin-storage-actions">{isFolder?<button type="button" onClick={()=>openFolder(item.name)}>Open</button>:<><button type="button" disabled={busy} onClick={()=>void downloadFile(item)}>Open / download</button><button type="button" disabled={busy} onClick={()=>void renameFile(item)}>Rename</button><button type="button" className="danger" disabled={busy} onClick={()=>void removeFile(item)}>Delete</button></>}</div></div>})}
    {!busy&&!visible.length&&<p className="fp-empty">This folder is empty or no files match your search.</p>}
   </div>
   <p className="fp-admin-storage-note">Safety: deleting a file is permanent and may break a linked course, profile, resource or verification record. Remove or update the related ScholarStep record as well. File listing is limited to 100 entries per folder view; use folders and search to locate files.</p>
  </article>
 </div>;
}
