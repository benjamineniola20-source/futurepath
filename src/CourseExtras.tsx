import { FormEvent, useEffect, useState } from "react";
import { CalendarDays, Download, ExternalLink, FileText, PlayCircle, Plus, Video } from "lucide-react";
import { supabase } from "./lib/supabase";
import "./course-extras.css";

type Course = { id: string; teacher_id: string; title: string };
type Lesson = { id: string; title: string; video_url: string | null } | null;
type Material = { id: string; course_id: string; title: string; description: string; material_type: string; storage_path: string; file_name: string; mime_type: string; file_size: number; allow_offline: boolean; status: string };
type LiveSession = { id: string; title: string; description: string; provider: string; meeting_url: string; starts_at: string; ends_at: string | null; recording_url: string | null; status: string };

const DB_NAME = "scholarstep-offline-materials";
const STORE = "files";
const metadataKey = (courseId: string) => `scholarstep-offline-materials:${courseId}`;
function readCachedMaterials(courseId: string): Material[] {
  try {
    const value = localStorage.getItem(metadataKey(courseId));
    return value ? (JSON.parse(value) as Material[]).filter(item => item.status === "published") : [];
  } catch { return []; }
}
function writeCachedMaterials(courseId: string, materials: Material[]) {
  try {
    // Cache only published metadata; draft materials must never appear in a student's offline list.
    localStorage.setItem(metadataKey(courseId), JSON.stringify(materials.filter(item => item.status === "published")));
  } catch { /* storage may be full or disabled */ }
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function cacheOffline(id: string, blob: Blob, name: string, mime: string) {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put({ id, blob, name, mime, savedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
async function getOffline(id: string): Promise<{ blob: Blob; name: string } | null> {
  const db = await openOfflineDb();
  const result = await new Promise<any>((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).get(id);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return result ? { blob: result.blob, name: result.name } : null;
}
async function deleteOffline(id: string): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
function videoEmbed(url: string) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\\./, "");
    let videoId = "";
    if (host === "youtu.be") videoId = parsed.pathname.split("/").filter(Boolean)[0] || "";
    if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
      videoId = parsed.searchParams.get("v") || "";
      if (!videoId) {
        const parts = parsed.pathname.split("/").filter(Boolean);
        if (["embed", "live", "shorts", "v"].includes(parts[0] || "")) videoId = parts[1] || "";
      }
    }
    if (/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return "https://www.youtube-nocookie.com/embed/" + videoId;
    if (host === "vimeo.com" || host === "player.vimeo.com") {
      const id = parsed.pathname.split("/").filter(Boolean).pop() || "";
      if (/^\\d+$/.test(id)) return "https://player.vimeo.com/video/" + id;
    }
  } catch { /* handled as external link */ }
  return null;
}
function formatDate(value: string) {
  return new Date(value).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

export default function CourseExtras({ course, userId, isOnline, enrolled, isTeacher, activeLesson }: {
  course: Course; userId: string; isOnline: boolean; enrolled: boolean; isTeacher: boolean; activeLesson: Lesson;
}) {
  const [materials, setMaterials] = useState<Material[]>([]);
  const [sessions, setSessions] = useState<LiveSession[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [offlineIds, setOfflineIds] = useState<string[]>([]);
  const [openedDeepLinkId, setOpenedDeepLinkId] = useState("");
  const [preview, setPreview] = useState<{url:string;title:string;mime:string}|null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [materialForm, setMaterialForm] = useState({ title: "", description: "", type: "pdf", allow_offline: true });
  const [sessionForm, setSessionForm] = useState({ title: "", description: "", provider: "zoom", meeting_url: "", starts_at: "", ends_at: "" });

  async function load() {
    const cachedMaterials = readCachedMaterials(course.id);
    if (!supabase || !isOnline) {
      setMaterials(cachedMaterials);
      setSessions([]);
      const saved: string[] = [];
      for (const item of cachedMaterials) {
        try { if (await getOffline(item.id)) saved.push(item.id); } catch { /* offline cache unavailable */ }
      }
      setOfflineIds(saved);
      if (!cachedMaterials.length) setNotice("No course materials have been saved for offline study on this device yet.");
      return;
    }
    const [m, s] = await Promise.all([
      supabase.from("course_materials").select("*").eq("course_id", course.id).order("created_at", { ascending: false }),
      supabase.from("course_live_sessions").select("*").eq("course_id", course.id).order("starts_at", { ascending: true })
    ]);
    const materialRows = (m.data || []) as Material[];
    if (m.error) {
      setMaterials(cachedMaterials);
      if (!cachedMaterials.length) setError(m.error.message);
    } else {
      setMaterials(materialRows);
      writeCachedMaterials(course.id, materialRows);
    }
    if (s.error) setSessions([]); else setSessions((s.data || []) as LiveSession[]);
    const saved: string[] = [];
    for (const item of (m.error ? cachedMaterials : materialRows)) {
      try { if (await getOffline(item.id)) saved.push(item.id); } catch { /* offline cache unavailable */ }
    }
    setOfflineIds(saved);
  }
  useEffect(() => { void load(); }, [course.id, isOnline]);

  useEffect(() => {
    if (!materials.length) return;
    const materialId = new URLSearchParams(window.location.search).get("materialId");
    if (!materialId || materialId === openedDeepLinkId) return;
    const item = materials.find(material => material.id === materialId);
    setOpenedDeepLinkId(materialId);
    if (!item || (item.status !== "published" && !isTeacher)) {
      setError("This material is not available to this account. Sign in and check your course access.");
      return;
    }
    void openMaterial(item);
  }, [materials, openedDeepLinkId, isTeacher, isOnline]);

  async function addMaterial(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !file || !isTeacher || !isOnline) return;
    const allowed = ["application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "application/vnd.ms-powerpoint", "audio/mpeg", "audio/mp4", "audio/wav", "audio/ogg", "audio/webm", "video/mp4", "video/webm", "video/ogg"];
    if (!allowed.includes(file.type) || file.size > 20 * 1024 * 1024) {
      setError("Choose a PDF, PowerPoint, DOCX, TXT, image, audio or MP4/WebM/OGG video under 20 MB.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    const { data: row, error: rowError } = await supabase.from("course_materials").insert({
      course_id: course.id, title: materialForm.title.trim() || file.name, description: materialForm.description.trim(),
      material_type: materialForm.type, storage_path: "pending", file_name: file.name, mime_type: file.type,
      file_size: file.size, allow_offline: materialForm.allow_offline, status: "draft"
    }).select("id").single();
    if (rowError || !row) { setError(rowError?.message || "Could not create the material."); setBusy(false); return; }
    const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-100);
    const path = `materials/${course.id}/${row.id}/${Date.now()}-${safeName}`;
    const { error: uploadError } = await supabase.storage.from("scholarstep-course-files").upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) {
      await supabase.from("course_materials").delete().eq("id", row.id);
      setError("Upload failed: " + uploadError.message); setBusy(false); return;
    }
    const { error: updateError } = await supabase.from("course_materials").update({ storage_path: path }).eq("id", row.id);
    if (updateError) { setError(updateError.message); setBusy(false); return; }
    setMaterialForm({ title: "", description: "", type: "pdf", allow_offline: true }); setFile(null);
    setNotice("Material uploaded as a draft. Publish it when it is ready for enrolled students.");
    await load(); setBusy(false);
  }

  async function publishMaterial(item: Material) {
    if (!supabase || !isTeacher || !isOnline) return;
    setBusy(true);
    const { error: e } = await supabase.from("course_materials").update({ status: "published" }).eq("id", item.id);
    if (e) setError(e.message); else { setNotice("Material published for enrolled students."); await load(); }
    setBusy(false);
  }

  async function openMaterial(item: Material) {
    setError("");
    try {
      const cached = await getOffline(item.id);
      if (!isOnline && cached) {
        const url = URL.createObjectURL(cached.blob);
        if (item.mime_type === "application/pdf" || item.mime_type.startsWith("image/") || item.mime_type.startsWith("audio/") || item.mime_type.startsWith("video/") || item.mime_type.startsWith("text/")) setPreview({url,title:item.title,mime:item.mime_type});
        else window.open(url, "_blank", "noopener,noreferrer");
        return;
      }
      if (!isOnline) { setError("This file has not been saved for offline study on this device."); return; }
      if (!supabase) { setError("Connect to the internet to retrieve this material."); return; }
      const { data, error: e } = await supabase.storage.from("scholarstep-course-files").createSignedUrl(item.storage_path, 300);
      if (e || !data?.signedUrl) { setError(e?.message || "File access is unavailable."); return; }
      if (item.mime_type === "application/pdf" || item.mime_type.startsWith("image/") || item.mime_type.startsWith("audio/") || item.mime_type.startsWith("video/") || item.mime_type.startsWith("text/")) setPreview({url:data.signedUrl,title:item.title,mime:item.mime_type});
      else window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } catch { setError("Could not open this material."); }
  }

  async function shareMaterial(item: Material) {
    if (!isTeacher || item.status !== "published") return;
    setBusy(true); setError(""); setNotice("");
    const shareUrl = new URL(window.location.href);
    shareUrl.search = "";
    shareUrl.searchParams.set("courseId", course.id);
    shareUrl.searchParams.set("materialId", item.id);
    try {
      await navigator.clipboard.writeText(shareUrl.toString());
      setNotice("Permanent ScholarStep material link copied. Students must sign in and have course access to open the file.");
    } catch { setError("Could not copy the link. Check clipboard permission."); }
    setBusy(false);
  }

  async function shareLiveSession(item: LiveSession) {
    const invite = [item.title, formatDate(item.starts_at), item.description, item.meeting_url].filter(Boolean).join("\n");
    try { await navigator.clipboard.writeText(invite); setNotice("Live-class invitation copied. You can share it with students."); }
    catch { setError("Could not copy the invitation. Check clipboard permission."); }
  }
  async function saveOffline(item: Material) {
    if (!supabase || !isOnline || !item.allow_offline) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data, error: signedError } = await supabase.storage.from("scholarstep-course-files").createSignedUrl(item.storage_path, 300);
      if (signedError || !data?.signedUrl) throw new Error(signedError?.message || "Could not access the file.");
      const response = await fetch(data.signedUrl);
      if (!response.ok) throw new Error("Download could not be completed.");
      await cacheOffline(item.id, await response.blob(), item.file_name, item.mime_type);
      setOfflineIds(old => old.includes(item.id) ? old : [...old, item.id]);
      setNotice("Saved on this device for offline study.");
    } catch (e) { setError(e instanceof Error ? e.message : "Offline save failed."); }
    setBusy(false);
  }

  async function removeOfflineCopy(item: Material) {
    setBusy(true); setError(""); setNotice("");
    try {
      await deleteOffline(item.id);
      setOfflineIds(old => old.filter(id => id !== item.id));
      setNotice("Offline copy removed from this device. The original course material is unchanged.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not remove the offline copy."); }
    setBusy(false);
  }

  async function addLiveSession(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !isTeacher || !isOnline) return;
    let url: URL;
    try { url = new URL(sessionForm.meeting_url); } catch { setError("Enter a valid meeting or live-stream link."); return; }
    if (!["https:", "http:"].includes(url.protocol)) { setError("Use a valid web meeting link."); return; }
    const starts = new Date(sessionForm.starts_at);
    const ends = sessionForm.ends_at ? new Date(sessionForm.ends_at) : null;
    if (!Number.isFinite(starts.getTime()) || (ends && ends <= starts)) { setError("Check the class start and end times."); return; }
    setBusy(true); setError(""); setNotice("");
    const { error: e } = await supabase.from("course_live_sessions").insert({
      course_id: course.id, title: sessionForm.title.trim(), description: sessionForm.description.trim(),
      provider: sessionForm.provider, meeting_url: url.toString(), starts_at: starts.toISOString(),
      ends_at: ends?.toISOString() || null, status: "scheduled"
    });
    if (e) setError(e.message); else { setSessionForm({ title: "", description: "", provider: "zoom", meeting_url: "", starts_at: "", ends_at: "" }); setNotice("Live class scheduled. Enrolled students can now see the class link."); await load(); }
    setBusy(false);
  }

  async function updateSession(item: LiveSession, status: string) {
    if (!supabase || !isTeacher || !isOnline) return;
    setBusy(true);
    const { error: e } = await supabase.from("course_live_sessions").update({ status }).eq("id", item.id);
    if (e) setError(e.message); else await load();
    setBusy(false);
  }

  const videoUrl = activeLesson?.video_url || "";
  const embed = videoUrl ? videoEmbed(videoUrl) : null;
  const directVideo = /\.(mp4|webm|ogg)(\?.*)?$/i.test(videoUrl);
  return <div className="sc-extras">
    {isTeacher && <nav className="sc-course-content-shortcuts" aria-label="Course content tools"><b>Course content tools</b><button type="button" onClick={()=>document.getElementById("sc-course-materials")?.scrollIntoView({behavior:"smooth",block:"start"})}>Upload notes & files</button><button type="button" onClick={()=>document.getElementById("sc-course-live")?.scrollIntoView({behavior:"smooth",block:"start"})}>Add live-class link</button></nav>}
    {preview && <div className="sc-material-preview" role="dialog" aria-modal="true" aria-label={preview.title}>
      <div className="sc-material-preview-head"><b>{preview.title}</b><button onClick={()=>{URL.revokeObjectURL(preview.url);setPreview(null)}}>Close</button></div>
      {preview.mime.startsWith("image/") ? <img src={preview.url} alt={preview.title}/> : preview.mime.startsWith("audio/") ? <audio controls autoPlay src={preview.url}>Audio playback is not supported by this browser.</audio> : preview.mime.startsWith("video/") ? <video controls playsInline autoPlay className="sc-material-video" src={preview.url}>Video playback is not supported by this browser.</video> : <iframe src={preview.url} title={preview.title}/>}
    </div>}
    {activeLesson && videoUrl && <section className="sc-extra-panel">
      <h3><PlayCircle size={19}/> Video lesson: {activeLesson.title}</h3>
      {embed ? <div className="sc-video-frame"><iframe src={embed} title={activeLesson.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/></div>
        : directVideo ? <video className="sc-video-player" controls playsInline preload="metadata" src={videoUrl}>Your browser does not support video playback.</video>
        : <a className="sc-extra-link" href={videoUrl} target="_blank" rel="noreferrer"><ExternalLink size={16}/> Open video with its provider</a>}
      <p className="sc-extra-muted">Video hosting and playback depend on the provider's link and sharing settings.</p>
    </section>}

    <section id="sc-course-materials" className="sc-extra-panel">
      <div className="sc-extra-heading"><div><h3><FileText size={19}/> Notes &amp; slides</h3><p>PDFs, slides, documents, images and short audio explanations.</p></div></div>
      {isTeacher && <form className="sc-extra-form" onSubmit={addMaterial}>
        <h4><Plus size={17}/> Add course material</h4>
        <label>Material title<input required value={materialForm.title} onChange={e=>setMaterialForm(v=>({...v,title:e.target.value}))} placeholder="e.g. Week 1 Biology slides"/></label>
        <label>Description<textarea rows={2} value={materialForm.description} onChange={e=>setMaterialForm(v=>({...v,description:e.target.value}))}/></label>
        <div className="sc-extra-grid">
          <label>Type<select value={materialForm.type} onChange={e=>setMaterialForm(v=>({...v,type:e.target.value}))}><option value="pdf">PDF notes</option><option value="slides">PowerPoint slides</option><option value="document">Document</option><option value="image">Image</option><option value="audio">Audio explanation</option><option value="video">Short video</option><option value="other">Other</option></select></label>
          <label>Choose file<input type="file" accept=".pdf,.ppt,.pptx,.docx,.txt,.png,.jpg,.jpeg,.webp,.mp3,.m4a,.wav,.ogg,.mp4,.webm,.ogv" onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
        </div>
        <label className="sc-extra-check"><input type="checkbox" checked={materialForm.allow_offline} onChange={e=>setMaterialForm(v=>({...v,allow_offline:e.target.checked}))}/> Allow students to save this file for offline study</label>
        <small>{file ? file.name + " · " + (file.size/1024/1024).toFixed(1) + " MB" : "Maximum file size: 20 MB. Short MP4, WebM or OGG videos are supported; use a hosted video link for longer lessons."}</small>
        <button className="sc-primary" disabled={busy || !isOnline || !file}>Upload material as draft</button>
      </form>}
      <div className="sc-material-list">
        {materials.filter(m=>m.status==="published" || isTeacher).map(item=><article className="sc-material-row" key={item.id}>
          <div className="sc-material-icon"><FileText size={19}/></div><div className="sc-material-info"><b>{item.title}</b><small>{item.file_name} · {(item.file_size/1024/1024).toFixed(1)} MB · {item.status}</small>{item.description&&<p>{item.description}</p>}</div>
          <div className="sc-material-actions"><button onClick={()=>void openMaterial(item)} disabled={busy || (!isOnline && !offlineIds.includes(item.id))}>Open</button>{item.allow_offline&&<button onClick={()=>void (offlineIds.includes(item.id)?removeOfflineCopy(item):saveOffline(item))} disabled={busy || (!isOnline && !offlineIds.includes(item.id))}>{offlineIds.includes(item.id)?"Remove offline copy":"Save offline"} {offlineIds.includes(item.id)?<FileText size={14}/>:<Download size={14}/>}</button>}{isTeacher&&item.status==="draft"&&<button onClick={()=>void publishMaterial(item)} disabled={busy || !isOnline}>Publish</button>}{isTeacher&&item.status==="published"&&<button onClick={()=>void shareMaterial(item)} disabled={busy || !isOnline}>Copy share link</button>}</div>
        </article>)}
        {materials.filter(m=>m.status==="published" || isTeacher).length===0&&<p className="sc-extra-muted">No notes or slides have been added to this course yet.</p>}
      </div>
      {!isOnline&&<p className="sc-extra-muted">Offline mode: only materials previously saved on this device can be opened.</p>}
    </section>

    <section id="sc-course-live" className="sc-extra-panel">
      <div className="sc-extra-heading"><div><h3><Video size={19}/> Live classroom</h3><p>Scheduled Zoom, Google Meet, YouTube Live or Facebook Live sessions.</p></div></div>
      {isTeacher&&<form className="sc-extra-form" onSubmit={addLiveSession}>
        <h4><CalendarDays size={17}/> Schedule a live class</h4>
        <label>Class topic<input required value={sessionForm.title} onChange={e=>setSessionForm(v=>({...v,title:e.target.value}))} placeholder="e.g. Introduction to Organic Chemistry"/></label>
        <label>Details<textarea rows={2} value={sessionForm.description} onChange={e=>setSessionForm(v=>({...v,description:e.target.value}))} placeholder="What students should prepare."/></label>
        <div className="sc-extra-grid"><label>Platform<select value={sessionForm.provider} onChange={e=>setSessionForm(v=>({...v,provider:e.target.value}))}><option value="zoom">Zoom</option><option value="google_meet">Google Meet</option><option value="youtube_live">YouTube Live</option><option value="facebook_live">Facebook Live</option><option value="other">Other</option></select></label><label>Meeting / stream link<input type="url" required value={sessionForm.meeting_url} onChange={e=>setSessionForm(v=>({...v,meeting_url:e.target.value}))} placeholder="https://..."/></label></div>
        <div className="sc-extra-grid"><label>Start date &amp; time<input type="datetime-local" required value={sessionForm.starts_at} onChange={e=>setSessionForm(v=>({...v,starts_at:e.target.value}))}/></label><label>End date &amp; time (optional)<input type="datetime-local" value={sessionForm.ends_at} onChange={e=>setSessionForm(v=>({...v,ends_at:e.target.value}))}/></label></div>
        <button className="sc-primary" disabled={busy || !isOnline}>Schedule live class</button>
      </form>}
      <div className="sc-live-list">
        {sessions.filter(s=>isTeacher || enrolled).map(item=><article className="sc-live-row" key={item.id}>
          <div className="sc-live-icon"><Video size={19}/></div><div className="sc-live-info"><b>{item.title}</b><small>{item.provider.replace("_"," ")} · {formatDate(item.starts_at)} · {item.status}</small>{item.description&&<p>{item.description}</p>}</div>
          <div className="sc-material-actions">{item.status!=="cancelled"&&item.status!=="completed"&&<a href={item.meeting_url} target="_blank" rel="noreferrer">Join class <ExternalLink size={14}/></a>}{item.recording_url&&<a href={item.recording_url} target="_blank" rel="noreferrer">Recording</a>}{isTeacher&&item.status==="scheduled"&&<button onClick={()=>void shareLiveSession(item)}>Copy invite</button>}{isTeacher&&item.status==="scheduled"&&<button onClick={()=>void updateSession(item,"live")} disabled={busy}>Mark live</button>}{isTeacher&&item.status==="live"&&<button onClick={()=>void updateSession(item,"completed")} disabled={busy}>Finish class</button>}{isTeacher&&item.status!=="cancelled"&&item.status!=="completed"&&<button onClick={()=>void updateSession(item,"cancelled")} disabled={busy}>Cancel</button>}</div>
        </article>)}
        {sessions.filter(s=>isTeacher || enrolled).length===0&&<p className="sc-extra-muted">No live classes have been scheduled for this course.</p>}
      </div>
    </section>
    {(error||notice)&&<div className={error?"sc-error":"sc-notice"}>{error||notice}</div>}
  </div>;
}
