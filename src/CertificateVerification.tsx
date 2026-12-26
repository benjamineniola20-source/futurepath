import { useEffect, useState } from "react";
import { ShieldCheck, XCircle, Search } from "lucide-react";
import { supabase } from "./lib/supabase";

type Verification = {
 is_valid:boolean; certificate_number:string; student_name:string; scholarstep_id:string;
 challenge_title:string; score_percent:number; issued_at:string; revoked_at:string|null; revocation_reason:string|null;
};

export default function CertificateVerification(){
 const [code,setCode]=useState(()=>new URLSearchParams(window.location.search).get("code")||"");
 const [result,setResult]=useState<Verification|null>(null);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState("");
 async function verify(value=code){
  const cleaned=value.trim();
  setError("");setResult(null);
  if(!cleaned){setError("Enter the certificate verification code.");return}
  if(!supabase){setError("Certificate verification is temporarily unavailable.");return}
  setLoading(true);
  const {data,error:e}=await supabase.rpc("verify_student_certificate",{p_verification_code:cleaned});
  if(e)setError("We could not verify this certificate. Check the code and try again.");
  else if(!data||!data.length)setError("No certificate matches this verification code.");
  else setResult(data[0] as Verification);
  setLoading(false);
 }
 useEffect(()=>{const initial=new URLSearchParams(window.location.search).get("code");if(initial)void verify(initial)},[]);
 return <main className="fp-shell fp-certificate-verification"><section className="fp-page"><div className="fp-certificate-verify-brand">SCHOLARSTEP</div><small>CERTIFICATE AUTHENTICITY CHECK</small><h1>Verify a certificate.</h1><p>Enter the verification code printed on a ScholarStep certificate.</p><form className="fp-admin-form" onSubmit={e=>{e.preventDefault();void verify()}}><label>Verification code<input value={code} onChange={e=>setCode(e.target.value)} placeholder="Paste certificate verification code" required/></label><button className="fp-primary" disabled={loading}><Search size={16}/>{loading?"Checking…":"Verify certificate"}</button></form>{error&&<article className="fp-admin-panel fp-certificate-invalid"><XCircle/><b>Verification not confirmed</b><p>{error}</p></article>}{result&&<article className={"fp-admin-panel "+(result.is_valid?"fp-certificate-valid":"fp-certificate-invalid")}><div className="fp-certificate-verify-status">{result.is_valid?<ShieldCheck/>:<XCircle/>}<b>{result.is_valid?"Valid ScholarStep certificate":"Certificate revoked"}</b></div><dl><dt>Certificate number</dt><dd>{result.certificate_number}</dd><dt>Student</dt><dd>{result.student_name}</dd><dt>ScholarStep ID</dt><dd>{result.scholarstep_id}</dd><dt>Achievement</dt><dd>{result.challenge_title}</dd><dt>Score</dt><dd>{Number(result.score_percent).toFixed(1)}%</dd><dt>Date issued</dt><dd>{new Date(result.issued_at).toLocaleDateString()}</dd>{result.revoked_at&&<><dt>Revoked on</dt><dd>{new Date(result.revoked_at).toLocaleDateString()}</dd>{result.revocation_reason&&<><dt>Reason</dt><dd>{result.revocation_reason}</dd></>}</>}</dl><p>This check confirms the certificate record held by ScholarStep. It does not represent an external academic qualification.</p></article>}</section></main>;
}
