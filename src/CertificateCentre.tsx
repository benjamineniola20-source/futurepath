import { useEffect, useState } from "react";
import { Award, Download, ShieldCheck } from "lucide-react";
import { supabase } from "./lib/supabase";

type Certificate = {
 id:string; certificate_number:string; verification_code:string; issued_at:string;
 revoked_at?:string|null; revocation_reason?:string|null;
 certificate_type:"grand_mock"|"weekly_challenge"; student_name:string; scholarstep_id:string;
 challenge_title:string; score_percent:number; correct_answers:number; total_questions:number;
};
type Props={userId:string;studentName?:string;studentId?:string;isAdmin?:boolean};

export default function CertificateCentre({userId,studentName,studentId,isAdmin=false}:Props){
 const [certificates,setCertificates]=useState<Certificate[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [printing,setPrinting]=useState<Certificate|null>(null);

 useEffect(()=>{
  let active=true;
  if(!supabase||!userId){setLoading(false);return}
  const query=isAdmin
   ?supabase.from("student_certificates").select("id,certificate_number,verification_code,issued_at,certificate_type,student_name,scholarstep_id,challenge_title,score_percent,correct_answers,total_questions,revoked_at,revocation_reason")
   :supabase.from("student_certificates").select("id,certificate_number,verification_code,issued_at,certificate_type,student_name,scholarstep_id,challenge_title,score_percent,correct_answers,total_questions,revoked_at,revocation_reason").eq("user_id",userId);
  query.order("issued_at",{ascending:false}).then(({data,error:e})=>{
   if(!active)return;
   if(e)setError(e.message);else setCertificates((data||[]) as Certificate[]);
   setLoading(false);
  });
  return()=>{active=false};
 },[userId,isAdmin]);

 async function revoke(c:Certificate){
  if(!supabase||!isAdmin||c.revoked_at)return;
  if(!window.confirm("Revoke certificate "+c.certificate_number+"? Public verification will mark it invalid."))return;
  const reason=window.prompt("Reason for revocation (optional):")||"";
  const {error:e}=await supabase.rpc("admin_revoke_student_certificate",{p_certificate_id:c.id,p_reason:reason});
  if(e)setError(e.message);
  else setCertificates(rows=>rows.map(row=>row.id===c.id?{...row,revoked_at:new Date().toISOString(),revocation_reason:reason}:row));
 }

 useEffect(()=>{
  if(!printing)return;
  const timer=window.setTimeout(()=>window.print(),250);
  const done=()=>setPrinting(null);
  window.addEventListener("afterprint",done);
  return()=>{window.clearTimeout(timer);window.removeEventListener("afterprint",done)};
 },[printing]);

 return <section className="sc-certificate-centre">
  <div className="sc-certificate-heading"><div><small>{isAdmin?"ADMINISTRATION":"YOUR ACHIEVEMENTS"}</small><h2>{isAdmin?"Issued certificates":"My certificates"}</h2><p>{isAdmin?"Review certificate records and revoke invalid awards. Revoked certificates fail public verification.":"Certificates are issued automatically when you complete an eligible official challenge and meet its score requirement."}</p></div><Award size={25}/></div>
  {error&&<p className="sc-certificate-error">{error}</p>}
  {loading?<p>Loading certificates…</p>:certificates.length?certificates.map(c=><article className="sc-certificate-row" key={c.id}>
   <div className="sc-certificate-icon"><Award size={22}/></div>
   <div className="sc-certificate-info"><b>{c.challenge_title}</b><small>{c.student_name} · {c.scholarstep_id}</small><small>{c.certificate_type==="grand_mock"?"Grand Mock Examination":"Weekly Challenge Recognition"} · {new Date(c.issued_at).toLocaleDateString()}</small>{c.revoked_at&&<small className="sc-certificate-error">REVOKED · {new Date(c.revoked_at).toLocaleDateString()} {c.revocation_reason||""}</small>}<small>{Number(c.score_percent).toFixed(1)}% · {c.correct_answers}/{c.total_questions} correct · {c.certificate_number}</small></div>
   <div className="sc-certificate-actions">{!isAdmin&&<button className="fp-primary" disabled={!!c.revoked_at} onClick={()=>setPrinting(c)}><Download size={15}/> Print / Save PDF</button>}{isAdmin&&!c.revoked_at&&<button className="fp-secondary" onClick={()=>void revoke(c)}>Revoke</button>}</div>
  </article>):<div className="sc-certificate-empty"><ShieldCheck size={25}/><b>{isAdmin?"No certificates have been issued yet":"No certificates yet"}</b><p>{isAdmin?"Eligible challenge certificates will appear here for review.":"When you complete a Grand Mock that offers a certificate and meet the required score, it will appear here. Ordinary practice tests do not automatically earn certificates."}</p></div>}
  {printing&&<div className="sc-certificate-print-stage"><div className="sc-certificate-paper">
   <div className="sc-certificate-frame"><div className="sc-certificate-brand">SCHOLARSTEP <span>LEARN · GROW · PROGRESS</span></div><div className="sc-certificate-kicker">CERTIFICATE OF ACHIEVEMENT</div><h1>{printing.certificate_type==="grand_mock"?"Grand Mock Examination":"Weekly Challenge Recognition"}</h1><p className="sc-certificate-present">This certificate is proudly presented to</p><h2>{printing.student_name||studentName||"ScholarStep Student"}</h2><p className="sc-certificate-body">ScholarStep ID: <b>{printing.scholarstep_id||studentId||"—"}</b></p><p className="sc-certificate-body">For successfully completing <b>{printing.challenge_title}</b> with a score of <b>{Number(printing.score_percent).toFixed(1)}%</b> ({printing.correct_answers} out of {printing.total_questions} correct answers).</p><div className="sc-certificate-bottom"><div><b>{new Date(printing.issued_at).toLocaleDateString(undefined,{day:"numeric",month:"long",year:"numeric"})}</b><small>DATE ISSUED</small></div><div><b>{printing.certificate_number}</b><small>CERTIFICATE NUMBER</small></div></div><div className="sc-certificate-seal">SS</div><p className="sc-certificate-foot">Issued by ScholarStep · This recognises performance in a ScholarStep assessment and is not an official school or university qualification.</p><p className="sc-certificate-verify-link">Verify authenticity: {window.location.origin}/verify-certificate?code={printing.verification_code}</p></div></div></div>}
 </section>;
}
