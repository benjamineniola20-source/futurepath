import { useEffect, useState } from "react";
import { CheckCircle2, Clock3, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { supabase } from "./lib/supabase";

type Application = { user_id: string; display_name: string; phone: string; teaching_area: string; qualification: string; expertise: string[]; bio: string; application_status: string; created_at: string };
export default function TeacherApprovals() {
  const [items,setItems]=useState<Application[]>([]);
  const [loading,setLoading]=useState(true);
  const [busyId,setBusyId]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  async function load(){
    if(!supabase)return;
    setLoading(true);setError("");
    const {data,error}=await supabase.from("teacher_profiles").select("user_id,display_name,phone,teaching_area,qualification,expertise,bio,application_status,created_at").order("created_at",{ascending:false});
    if(error)setError(error.message);else setItems((data||[]) as Application[]);
    setLoading(false);
  }
  useEffect(()=>{void load()},[]);
  async function review(item:Application,status:"approved"|"rejected"){
    if(!supabase)return;
    setBusyId(item.user_id);setError("");setNotice("");
    const {data}=await supabase.auth.getUser();
    const {error}=await supabase.from("teacher_profiles").update({application_status:status,reviewed_by:data.user?.id||null,reviewed_at:new Date().toISOString()}).eq("user_id",item.user_id);
    if(error)setError(error.message);else{setNotice(item.display_name+" was "+status+".");await load();}
    setBusyId("");
  }
  return <section className="teacher-approval-panel">
    <div className="teacher-approval-heading"><div><small>ACCOUNT MANAGEMENT</small><h2>Teacher applications</h2><p>Review applications before granting access to the teacher workspace.</p></div><button onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
    {error&&<p className="teacher-approval-error">{error}</p>}{notice&&<p className="teacher-approval-notice">{notice}</p>}
    {loading?<p className="teacher-approval-empty">Loading applications…</p>:items.length?items.map(item=><article className="teacher-application-row" key={item.user_id}>
      <div className="teacher-application-main"><div className="teacher-application-avatar"><ShieldCheck size={18}/></div><div><b>{item.display_name||"Teacher applicant"}</b><small>{item.teaching_area} · {item.qualification}</small><small>{item.phone||"No phone provided"} · Applied {new Date(item.created_at).toLocaleDateString()}</small>{item.expertise?.length>0&&<small>Expertise: {item.expertise.join(", ")}</small>}{item.bio&&<p>{item.bio}</p>}</div></div>
      <div className="teacher-application-actions"><span className={"teacher-application-status "+item.application_status}>{item.application_status==="pending"?<Clock3 size={12}/>:item.application_status==="approved"?<CheckCircle2 size={12}/>:<XCircle size={12}/>} {item.application_status}</span>{item.application_status==="pending"&&<><button disabled={busyId===item.user_id} onClick={()=>void review(item,"approved")}>Approve</button><button className="reject" disabled={busyId===item.user_id} onClick={()=>void review(item,"rejected")}>Reject</button></>}</div>
    </article>):<p className="teacher-approval-empty">No teacher applications have been submitted yet.</p>}
  </section>;
}
