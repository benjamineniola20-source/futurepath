import { useEffect, useState } from "react";
import { Download, Wifi, WifiOff, CheckCircle2, Trash2 } from "lucide-react";
import { downloadOfflineQuestionPack, getOfflineSnapshot, removeOfflineQuestionPack, type OfflineDownloadedPack, type OfflineQuestion, type OfflineSubject } from "./lib/offline";

type Props = {
  subjects: OfflineSubject[];
  questions: OfflineQuestion[];
  isOnline: boolean;
  onDownloaded: () => Promise<void>;
};

export default function OfflinePackManager({ subjects, questions, isOnline, onDownloaded }: Props) {
  const [subjectId, setSubjectId] = useState(subjects[0]?.id || "");
  const [examType, setExamType] = useState<"UTME" | "POST_UTME" | "PRACTICE">("UTME");
  const [year, setYear] = useState("all");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [savedPacks, setSavedPacks] = useState<OfflineDownloadedPack[]>([]);
  const [removingKey, setRemovingKey] = useState("");
  async function refreshSavedPacks() { const snapshot = await getOfflineSnapshot(); setSavedPacks(snapshot.downloadedPacks || []); }
  useEffect(() => { void refreshSavedPacks().catch(() => setSavedPacks([])); }, []);
  const localCount = questions.filter(q => q.subject_id === subjectId && q.exam_type === examType &&
    (examType !== "UTME" || year === "all" || String(q.exam_year || "") === year)).length;

  async function download() {
    if (!subjectId || !isOnline || busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const added = await downloadOfflineQuestionPack(subjectId, examType, examType === "UTME" && year !== "all" ? Number(year) : null);
      await onDownloaded();
      await refreshSavedPacks();
      setMessage(added ? added + " questions added to this device. They will be available offline." : "No matching published questions were found for that selection.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not download this question pack.");
    } finally {
      setBusy(false);
    }
  }

  async function removePack(pack: OfflineDownloadedPack) {
    if (removingKey) return;
    setRemovingKey(pack.key); setError(""); setMessage("");
    try {
      const removed = await removeOfflineQuestionPack(pack.key);
      await onDownloaded();
      await refreshSavedPacks();
      setMessage(removed + " downloaded questions removed from this device. Bundled questions and questions used by another saved pack were kept.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove this question pack.");
    } finally { setRemovingKey(""); }
  }

  return <section className="fp-offline-pack">
    <div className="fp-offline-pack-head">
      <div><small>OFFLINE QUESTION PACKS</small><h2>Download questions to your device</h2><p>Choose a subject and examination type. Routine app refreshes will not use your data to download the full question bank again.</p></div>
      {isOnline ? <Wifi size={22}/> : <WifiOff size={22}/>}
    </div>
    <div className="fp-offline-pack-controls">
      <label>Subject<select value={subjectId} onChange={e=>setSubjectId(e.target.value)}><option value="">Choose subject</option>{subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>Question type<select value={examType} onChange={e=>setExamType(e.target.value as typeof examType)}><option value="UTME">UTME</option><option value="POST_UTME">Post-UTME</option><option value="PRACTICE">ScholarStep practice</option></select></label>
      {examType === "UTME" && <label>Year<select value={year} onChange={e=>setYear(e.target.value)}><option value="all">All available years</option>{Array.from({length: new Date().getFullYear() + 1 - 2000 + 1},(_,i)=>String(new Date().getFullYear() + 1 - i)).map(y=><option key={y} value={y}>{y}</option>)}</select></label>}
    </div>
    <div className="fp-offline-pack-footer"><span><b>{localCount}</b> matching questions already saved on this device</span><button className="fp-primary" type="button" disabled={!isOnline || !subjectId || busy} onClick={download}><Download size={16}/>{busy ? "Downloading…" : "Download question pack"}</button></div>
    {savedPacks.length > 0 && <div className="fp-offline-saved-packs"><h3>Downloaded packs</h3>{savedPacks.map(pack => <div className="fp-offline-saved-pack" key={pack.key}><span><b>{subjects.find(subject => subject.id === pack.subject_id)?.name || "Subject"}</b><small>{pack.exam_type.replace("_","-")}{pack.exam_year ? " · " + pack.exam_year : " · All available years"} · {pack.question_ids.length} questions</small></span><button type="button" className="fp-secondary" disabled={!!removingKey} onClick={() => removePack(pack)}><Trash2 size={14}/>{removingKey === pack.key ? "Removing…" : "Remove"}</button></div>)}</div>}
    {!isOnline && <p className="fp-offline-pack-hint">Connect to the internet to download a new pack. Previously saved questions remain available offline.</p>}
    {message && <p className="fp-offline-pack-success"><CheckCircle2 size={16}/>{message}</p>}
    {error && <p className="fp-offline-pack-error">{error}</p>}
  </section>;
}
