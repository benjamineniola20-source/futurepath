import { ChangeEvent, useMemo, useState } from "react";
import { FileUp, ShieldCheck, AlertTriangle, CheckCircle2 } from "lucide-react";
import { supabase } from "./lib/supabase";

type Subject = { id: string; name: string };
type Topic = { id: string; subject_id: string; title: string };
type Prepared = {
  subject_id: string; topic_id: string | null; question_text: string;
  options: [string,string,string,string]; correct_option: number; explanation: string;
  exam_type: "UTME" | "POST_UTME" | "PRACTICE"; exam_year: number | null; institution_name: string | null;
  source_label: string; published: false;
};
type Issue = { row: number; message: string };
type Coverage = { subject_id:string; name:string; utme:number; postUtme:number; practice:number };
type Props = { subjects: Subject[]; topics: Topic[]; existingQuestionTexts: string[]; questionCoverage:Coverage[]; onImported: () => Promise<void> };

const clean = (value: unknown) => String(value ?? "").trim();
const normalise = (value: string) => value.toLocaleLowerCase().replace(/\s+/g," ").replace(/[^\p{L}\p{N} ]/gu,"");

function parseCsv(source: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let field = ""; let quoted = false;
  for (let i=0;i<source.length;i++) {
    const ch=source[i];
    if (quoted) {
      if (ch === '"' && source[i+1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted=false;
      else field += ch;
    } else if (ch === '"' && field.length===0) quoted=true;
    else if (ch === ",") { row.push(field); field=""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[i+1] === "\n") i++;
      row.push(field); if(row.some(x=>x.trim())) rows.push(row); row=[]; field="";
    } else field += ch;
  }
  if(quoted) throw new Error("CSV has an unclosed quotation mark.");
  row.push(field); if(row.some(x=>x.trim())) rows.push(row);
  return rows;
}

function toRecords(source: string, format: "csv"|"json"): Record<string,unknown>[] {
  if(format==="json") {
    const value: unknown=JSON.parse(source);
    if(!Array.isArray(value)) throw new Error("JSON must contain an array of question objects.");
    return value.filter(x=>x && typeof x==="object" && !Array.isArray(x)) as Record<string,unknown>[];
  }
  const matrix=parseCsv(source);
  if(matrix.length<2) throw new Error("CSV needs a header row and at least one question.");
  const headers=matrix[0].map((x,i)=>clean(x).replace(i===0?/^\uFEFF/:"","").toLowerCase());
  if(new Set(headers).size!==headers.length) throw new Error("CSV contains duplicate column names.");
  return matrix.slice(1).map(cells=>Object.fromEntries(headers.map((h,i)=>[h,cells[i]??""])));
}

export default function AdminQuestionImport({subjects,topics,existingQuestionTexts,questionCoverage,onImported}:Props) {
  const [fileName,setFileName]=useState("");
  const [rows,setRows]=useState<Prepared[]>([]);
  const [issues,setIssues]=useState<Issue[]>([]);
  const [duplicates,setDuplicates]=useState<number[]>([]);
  const [selected,setSelected]=useState<number[]>([]);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [format,setFormat]=useState<"csv"|"json">("csv");

  const existing=useMemo(()=>new Set(existingQuestionTexts.map(normalise).filter(Boolean)),[existingQuestionTexts]);

  async function readFile(event:ChangeEvent<HTMLInputElement>) {
    const file=event.target.files?.[0]; if(!file) return;
    setRows([]);setIssues([]);setDuplicates([]);setSelected([]);setMessage("");setError("");setFileName("");
    const lowerName=file.name.toLowerCase();
    if(!lowerName.endsWith(".csv")&&!lowerName.endsWith(".json")){
      setError("This question importer accepts structured CSV or JSON files only. PDF and Word documents need a dedicated document parser; send a sample document so its layout can be supported safely.");
      event.target.value="";return;
    }
    if(file.size===0||file.size>10*1024*1024){
      setError("Choose a non-empty CSV or JSON file smaller than 10 MB.");event.target.value="";return;
    }
    setFileName(file.name);
    const nextFormat=file.name.toLowerCase().endsWith(".json")?"json":"csv";setFormat(nextFormat);
    try {
      const records=toRecords(await file.text(),nextFormat);
      const prepared:Prepared[]=[];const nextIssues:Issue[]=[];const nextDuplicates:number[]=[];
      const seen=new Set(existing);
      records.forEach((record,index)=>{
        const row=index+2;const issue=(message:string)=>nextIssues.push({row,message});
        const subjectValue=clean(record.subject_id||record.subject);
        const subject=subjects.find(s=>s.id===subjectValue||s.name.toLowerCase()===subjectValue.toLowerCase());
        const topicValue=clean(record.topic_id||record.topic);
        const topic=topicValue?topics.find(t=>t.id===topicValue||(t.subject_id===subject?.id&&t.title.toLowerCase()===topicValue.toLowerCase())):undefined;
        const question_text=clean(record.question_text);
        const rawOptions=Array.isArray(record.options)?record.options.map(clean):["a","b","c","d"].map(k=>clean(record["option_"+k]));
        const answer=clean(record.correct_option).toUpperCase();
        const correct_option=["A","B","C","D"].includes(answer)?answer.charCodeAt(0)-65:Number(answer);
        const examRaw=clean(record.exam_type||"UTME").toUpperCase();
        const exam_type=examRaw as Prepared["exam_type"];
        const yearRaw=clean(record.exam_year);const exam_year=yearRaw?Number(yearRaw):null;
        const source_label=clean(record.source_label);const institution_name=clean(record.institution_name||record.university)||null;
        if(!subject)issue("Subject is missing or does not match a subject in ScholarStep.");
        if(topicValue&&!topic)issue("Topic does not match a topic under the selected subject.");
        if(!question_text)issue("Question text is required.");
        if(rawOptions.length!==4||rawOptions.some(x=>!x))issue("Exactly four non-empty options A–D are required.");
        if(!Number.isInteger(correct_option)||correct_option<0||correct_option>3)issue("Correct answer must be A, B, C, D or 0–3.");
        if(!["UTME","POST_UTME","PRACTICE"].includes(exam_type))issue("Exam type must be UTME, POST_UTME or PRACTICE.");
        if(exam_year!==null&&(!Number.isInteger(exam_year)||exam_year<1980||exam_year>new Date().getFullYear()))issue("Exam year is invalid.");
        if(exam_type==="POST_UTME"&&!institution_name)issue("Post-UTME questions must name the university they belong to.");
        if(!source_label)issue("Source label is required. Use original practice or a properly licensed source.");
        const key=normalise(question_text);
        if(key&&seen.has(key))nextDuplicates.push(row);
        if(key)seen.add(key);
        const valid=!!subject&&(!topicValue||!!topic)&&!!question_text&&rawOptions.length===4&&rawOptions.every(Boolean)&&Number.isInteger(correct_option)&&correct_option>=0&&correct_option<=3&&["UTME","POST_UTME","PRACTICE"].includes(exam_type)&&(exam_year===null||(Number.isInteger(exam_year)&&exam_year>=1980&&exam_year<=new Date().getFullYear()))&&(exam_type!=="POST_UTME"||!!institution_name)&&!!source_label&&!nextDuplicates.includes(row);
        if(valid)prepared.push({subject_id:subject!.id,topic_id:topic?.id||null,question_text,options:rawOptions as Prepared["options"],correct_option,explanation:clean(record.explanation),exam_type,exam_year,institution_name,source_label,published:false});
      });
      setRows(prepared);setIssues(nextIssues);setDuplicates(nextDuplicates);setSelected(prepared.map((_,i)=>i));
      if(!records.length) setError("No question records were found in this file.");
    } catch(e) {setError(e instanceof Error?e.message:"Could not read this file.");}
    event.target.value="";
  }

  async function importDrafts() {
    if(!supabase||!selected.length||busy)return;
    setBusy(true);setError("");setMessage("");
    try {
      const user=(await supabase.auth.getUser()).data.user;
      if(!user)throw new Error("Your admin session has expired. Sign in again.");
      const chosen=selected.map(i=>rows[i]).filter(Boolean);
      for(let i=0;i<chosen.length;i+=50) {
        const payload=chosen.slice(i,i+50).map(q=>({...q,created_by:user.id}));
        const {error:insertError}=await supabase.from("questions").insert(payload);
        if(insertError)throw insertError;
      }
      setMessage(chosen.length+" question(s) imported as unpublished drafts. Review them in the question library before publishing.");
      setRows([]);setSelected([]);setIssues([]);setDuplicates([]);setFileName("");
      await onImported();
    } catch(e) {setError(e instanceof Error?e.message:"Import failed. No success was reported.");}
    finally {setBusy(false);}
  }

  return <section className="fp-admin-panel fp-question-import">
    <div className="fp-admin-panel-head"><div><h2>Import question bank</h2><p>Upload a structured CSV or JSON file, check the preview, then save selected valid rows as unpublished drafts. PDF and Word question documents are not yet supported by this importer.</p></div><FileUp size={23}/></div>
    <div className="fp-import-coverage">
      <div><b>Published question coverage</b><small>Live counts from the question library. Imported questions remain drafts until reviewed and published.</small></div>
      <div className="fp-import-coverage-totals"><span>UTME <b>{questionCoverage.reduce((n,s)=>n+s.utme,0)}</b></span><span>Post-UTME <b>{questionCoverage.reduce((n,s)=>n+s.postUtme,0)}</b></span><span>Practice <b>{questionCoverage.reduce((n,s)=>n+s.practice,0)}</b></span></div>
      {questionCoverage.every(s=>s.utme===0)&&<p className="fp-import-coverage-alert"><AlertTriangle size={15}/> No published UTME questions are currently in the database. Upload reviewed, properly licensed UTME questions and publish them from the Question Library. Until then, UTME tests depend on the configured online question provider.</p>}
      {questionCoverage.filter(s=>s.utme===0).length>0&&<details><summary>{questionCoverage.filter(s=>s.utme===0).length} subjects have no published UTME questions</summary><ul>{questionCoverage.filter(s=>s.utme===0).map(s=><li key={s.subject_id}>{s.name}</li>)}</ul></details>}
    </div>
    <div className="fp-import-guidance"><b>Supported columns</b><p><code>subject</code> or <code>subject_id</code>, optional <code>topic</code> or <code>topic_id</code>, <code>question_text</code>, <code>option_a</code>–<code>option_d</code>, <code>correct_option</code>, <code>explanation</code>, <code>exam_type</code>, <code>exam_year</code>, <code>source_label</code>.</p><small>Subject and topic may use their exact names or database IDs. Questions must be original or properly licensed.</small></div>
    <label className="fp-import-file">Choose CSV or JSON file (max 10 MB)<input type="file" accept=".csv,.json,text/csv,application/json" onChange={readFile}/></label>
    {fileName&&<p className="fp-import-file-name">Selected: {fileName} · {format.toUpperCase()}</p>}
    {(rows.length>0||issues.length>0||duplicates.length>0)&&<div className="fp-import-summary"><span><b>{rows.length}</b> valid rows</span><span><b>{issues.length}</b> validation issues</span><span><b>{duplicates.length}</b> duplicate rows</span></div>}
    {issues.length>0&&<div className="fp-import-issues"><b><AlertTriangle size={15}/> Rows needing correction</b>{issues.slice(0,30).map((item,i)=><p key={i}>Row {item.row}: {item.message}</p>)}{issues.length>30&&<small>And {issues.length-30} more issues.</small>}</div>}
    {duplicates.length>0&&<div className="fp-import-issues"><b>Duplicate questions skipped</b><p>Rows: {duplicates.join(", ")}</p></div>}
    {rows.length>0&&<><div className="fp-import-review-head"><b><ShieldCheck size={16}/> Review before importing</b><button type="button" onClick={()=>setSelected(selected.length===rows.length?[]:rows.map((_,i)=>i))}>{selected.length===rows.length?"Clear selection":"Select all valid"}</button></div><div className="fp-import-preview">{rows.slice(0,40).map((item,i)=><label key={i}><input type="checkbox" checked={selected.includes(i)} onChange={e=>setSelected(old=>e.target.checked?[...old,i]:old.filter(x=>x!==i))}/><span><b>{item.question_text}</b><small>{subjects.find(s=>s.id===item.subject_id)?.name} · {item.exam_type}{item.exam_year?" · "+item.exam_year:""} · Answer {String.fromCharCode(65+item.correct_option)}</small></span></label>)}</div>{rows.length>40&&<small>Previewing the first 40 valid rows; all {rows.length} valid rows can be selected for import.</small>}<button className="fp-primary" disabled={busy||!selected.length} onClick={()=>void importDrafts()}>{busy?"Importing…":"Import "+selected.length+" selected as drafts"}</button></>}
    {message&&<div className="fp-import-success"><CheckCircle2 size={16}/>{message}</div>}
    {error&&<div className="fp-alert error">{error}</div>}
  </section>;
}
