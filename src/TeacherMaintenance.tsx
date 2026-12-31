import { FormEvent, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
type Settings={monthly_fee_ngn:number;grace_period_days:number;enabled:boolean};
type Payment={id:string;teacher_id:string;amount_ngn:number;sender_name:string;transaction_reference:string;status:string;created_at:string};
type Subscription={teacher_id:string;status:string;current_period_start:string|null;current_period_end:string|null;grace_period_end:string|null};
type Teacher={user_id:string;display_name:string};
type StorageUsage={teacher_id:string;teacher_name:string;file_count:number;storage_bytes:number};
export default function TeacherMaintenance({admin=false}:{admin?:boolean}){
 const [settings,setSettings]=useState<Settings>({monthly_fee_ngn:0,grace_period_days:7,enabled:false});
 const [bank,setBank]=useState({bank_name:"",account_name:"",account_number:""});
 const [payments,setPayments]=useState<Payment[]>([]),[subscriptions,setSubscriptions]=useState<Subscription[]>([]),[teachers,setTeachers]=useState<Teacher[]>([]),[storageUsage,setStorageUsage]=useState<StorageUsage[]>([]);
 const [names,setNames]=useState<Record<string,string>>({}),[reviewNotes,setReviewNotes]=useState<Record<string,string>>({}),[sender,setSender]=useState(""),[reference,setReference]=useState("");
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState(""),[userId,setUserId]=useState("");
 async function load(){
  if(!supabase)return;setError("");const user=(await supabase.auth.getUser()).data.user;if(!user)return;setUserId(user.id);
  const [s,b,p,subs,teacherRows,usageRows]=await Promise.all([
   supabase.from("teacher_maintenance_settings").select("monthly_fee_ngn,grace_period_days,enabled").eq("id",1).maybeSingle(),
   supabase.from("platform_payment_settings").select("bank_name,account_name,account_number").eq("id",1).maybeSingle(),
   admin?supabase.from("teacher_maintenance_payments").select("*").order("created_at",{ascending:false}).limit(200):supabase.from("teacher_maintenance_payments").select("*").eq("teacher_id",user.id).order("created_at",{ascending:false}).limit(30),
   admin?supabase.from("teacher_maintenance_subscriptions").select("teacher_id,status,current_period_start,current_period_end,grace_period_end").order("updated_at",{ascending:false}).limit(300):supabase.from("teacher_maintenance_subscriptions").select("teacher_id,status,current_period_end,grace_period_end").eq("teacher_id",user.id).maybeSingle(),
   admin?supabase.from("teacher_profiles").select("user_id,display_name").eq("application_status","approved").order("display_name"):Promise.resolve({data:[],error:null}),\n   admin?supabase.rpc("admin_teacher_storage_usage"):Promise.resolve({data:[],error:null})
  ]);
  const failure=s.error||b.error||p.error||subs.error||teacherRows.error||usageRows.error;if(failure){setError(failure.message);return;}
  if(s.data)setSettings({monthly_fee_ngn:Number(s.data.monthly_fee_ngn||0),grace_period_days:Number(s.data.grace_period_days??7),enabled:!!s.data.enabled});
  if(b.data)setBank({bank_name:b.data.bank_name||"",account_name:b.data.account_name||"",account_number:b.data.account_number||""});
  setPayments((p.data||[]) as Payment[]);setStorageUsage((usageRows.data||[]) as StorageUsage[]);const rows=(admin?(subs.data||[]):subs.data?[subs.data]:[]) as Subscription[];setSubscriptions(rows);
  if(admin){const approved=(teacherRows.data||[]) as Teacher[];setTeachers(approved);const ids=[...new Set([...approved.map(x=>x.user_id),...(p.data||[]).map((x:any)=>x.teacher_id),...rows.map(x=>x.teacher_id)])];if(ids.length){const {data}=await supabase.from("profiles").select("id,full_name").in("id",ids);const map:Record<string,string>={};(data||[]).forEach((x:any)=>map[x.id]=x.full_name||"Teacher");approved.forEach(x=>{if(!map[x.user_id])map[x.user_id]=x.display_name||"Teacher"});setNames(map);}}
 }
 useEffect(()=>{void load();},[admin]);
 async function saveSettings(event:FormEvent){event.preventDefault();if(!supabase)return;setBusy(true);setMessage("");setError("");const {error:saveError}=await supabase.from("teacher_maintenance_settings").upsert({id:1,...settings,updated_by:userId,updated_at:new Date().toISOString()});if(saveError)setError(saveError.message);else setMessage("Monthly maintenance settings saved.");setBusy(false);await load();}
 async function submitPayment(event:FormEvent){event.preventDefault();if(!supabase)return;setBusy(true);setMessage("");setError("");const {error:submitError}=await supabase.from("teacher_maintenance_payments").insert({teacher_id:userId,amount_ngn:settings.monthly_fee_ngn,sender_name:sender.trim(),transaction_reference:reference.trim()});if(submitError)setError(submitError.message);else{setMessage("Payment submitted for admin verification. Access renews only after confirmation.");setSender("");setReference("");}setBusy(false);await load();}
 async function review(payment:Payment,status:"approved"|"rejected"){
  if(!supabase)return;
  setBusy(true);setMessage("");setError("");
  const {error:reviewError}=await supabase.rpc("review_teacher_maintenance_payment",{
   p_payment_id:payment.id,p_decision:status,p_admin_note:reviewNotes[payment.id]||""
  });
  if(reviewError)setError(reviewError.message);
  else setMessage(status==="approved"?"Payment approved and one month added to the teacher's subscription.":"Payment rejected. The teacher may submit a corrected payment.");
  setBusy(false);await load();
 }
 const own=payments.filter(p=>p.teacher_id===userId),subscription=subscriptions.find(s=>s.teacher_id===userId),due=subscription?.current_period_end?new Date(subscription.current_period_end):null,pending=own.some(p=>p.status==="pending");
 if(!supabase)return <section className="tm-panel">Maintenance service is unavailable.</section>;
 return <section className="tm-panel"><div className="tm-heading"><div><small>TEACHER ACCOUNT</small><h2>{admin?"Teacher maintenance":"Monthly maintenance"}</h2><p>{admin?"Configure the monthly fee and verify teacher renewals.":"Manage your monthly account maintenance and renewal."}</p></div></div>
 {error&&<p className="tm-error" role="alert">{error}</p>}{message&&<p className="tm-message" role="status">{message}</p>}
 {admin?<><form className="tm-settings" onSubmit={saveSettings}><label>Monthly fee (₦)<input type="number" min="0" step="50" required value={settings.monthly_fee_ngn} onChange={e=>setSettings(v=>({...v,monthly_fee_ngn:Number(e.target.value)}))}/></label><label>Grace period (days)<input type="number" min="0" max="31" value={settings.grace_period_days} onChange={e=>setSettings(v=>({...v,grace_period_days:Number(e.target.value)}))}/></label><label className="tm-toggle"><input type="checkbox" checked={settings.enabled} onChange={e=>setSettings(v=>({...v,enabled:e.target.checked}))}/> Enable monthly maintenance requests</label><button disabled={busy}>Save settings</button></form>
 <div className="tm-bank-summary"><b>Payment destination</b><span>{bank.bank_name||"Bank not configured"} · {bank.account_name||"Account name not configured"} · {bank.account_number||"Account number not configured"}</span><small>Update these details in the existing Payments & access settings.</small></div><h3>Payment submissions</h3>
 {payments.length?payments.map(p=><article className="tm-payment" key={p.id}><div><b>{names[p.teacher_id]||"Teacher"}</b><small>₦{Number(p.amount_ngn).toLocaleString("en-NG")} · {p.sender_name}</small><small>Reference: {p.transaction_reference}</small><small>{new Date(p.created_at).toLocaleString()} · {p.status}</small>{p.status==="pending"&&<label className="tm-review-note">Admin note (optional)<input maxLength={1000} value={reviewNotes[p.id]||""} onChange={e=>setReviewNotes(v=>({...v,[p.id]:e.target.value}))}/></label>}</div>{p.status==="pending"&&<div><button disabled={busy} onClick={()=>void review(p,"approved")}>Approve</button><button className="tm-reject" disabled={busy} onClick={()=>void review(p,"rejected")}>Reject</button></div>}</article>):<p className="tm-muted">No maintenance payments have been submitted.</p>}
 <h3>Approved teacher accounts</h3>{teachers.length?teachers.map(t=>{const sub=subscriptions.find(x=>x.teacher_id===t.user_id);return <div className="tm-sub-row" key={t.user_id}><b>{names[t.user_id]||t.display_name||"Teacher"}</b><span>{sub?.status||"not_started"}</span><small>{sub?.current_period_end?"Period ends "+new Date(sub.current_period_end).toLocaleDateString():"No paid period yet"}</small></div>}):<p className="tm-muted">No approved teacher accounts yet.</p>}<h3>Teacher storage usage</h3><p className="tm-muted">Monitoring only. Existing uploads are not removed or restricted by this report.</p>{storageUsage.length?storageUsage.map(u=><div className="tm-sub-row" key={u.teacher_id}><b>{u.teacher_name}</b><span>{(Number(u.storage_bytes)/1048576).toFixed(1)} MB</span><small>{Number(u.file_count)} stored files</small></div>):<p className="tm-muted">No teacher storage usage recorded yet.</p>}</>:<>
 <div className="tm-status-card"><span>Subscription status</span><b>{!settings.enabled?"Not yet enabled":subscription?.status==="active"&&due&&due.getTime()<Date.now()?"Renewal overdue":subscription?.status||"Not started"}</b><span>{due?"Current period ends "+due.toLocaleDateString():"No renewal date recorded yet"}</span><strong>{settings.monthly_fee_ngn>0?"₦"+settings.monthly_fee_ngn.toLocaleString("en-NG")+" / month":"Monthly fee not configured yet"}</strong></div>
 {!settings.enabled?<p className="tm-muted">Monthly maintenance has not been activated by the administrator.</p>:settings.monthly_fee_ngn<=0?<p className="tm-muted">The administrator is still setting up the monthly fee. No payment is due yet.</p>:<div className="tm-bank-summary"><b>Transfer to</b><span>{bank.bank_name||"Bank details pending"}</span><span>{bank.account_name}</span><strong>{bank.account_number}</strong></div>}
 {settings.enabled&&settings.monthly_fee_ngn>0&&<form className="tm-payment-form" onSubmit={submitPayment}><h3>Submit a payment</h3><label>Account name used for transfer<input required maxLength={120} value={sender} onChange={e=>setSender(e.target.value)}/></label><label>Transaction reference<input required maxLength={120} value={reference} onChange={e=>setReference(e.target.value)}/></label><button disabled={busy||pending||!bank.bank_name||!bank.account_number||!bank.account_name}>{pending?"Payment awaiting review":busy?"Submitting…":"I have made the transfer"}</button><small>Submitting a reference does not verify payment. Admin confirmation is required.</small></form>}
 <h3>Payment history</h3>{own.length?own.map(p=><div className="tm-sub-row" key={p.id}><b>₦{Number(p.amount_ngn).toLocaleString("en-NG")}</b><span>{p.status}</span><small>{new Date(p.created_at).toLocaleDateString()} · {p.transaction_reference}</small></div>):<p className="tm-muted">No payment submissions yet.</p>}</>}
 </section>;
}
