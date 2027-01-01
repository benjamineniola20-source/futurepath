import { FormEvent, useEffect, useState } from "react";
import { Bookmark, CheckCircle2, Clock3, Download, ShieldCheck } from "lucide-react";
import { supabase } from "./lib/supabase";

export type PaidResource = {
  id: string;
  title: string;
  description: string;
  category: string;
  subject_id: string | null;
  storage_path: string;
  source_url?: string | null;
  file_name: string;
  mime_type: string;
  file_size: number;
  published: boolean;
  price_ngn?: number;
};

type PaymentSettings = {
  bank_name: string;
  account_name: string;
  account_number: string;
  payment_mode: "bank_transfer" | "merchant";
  merchant_provider: string;
  merchant_public_key: string;
  merchant_enabled: boolean;
};

const emptySettings: PaymentSettings = {
  bank_name: "", account_name: "", account_number: "",
  payment_mode: "bank_transfer", merchant_provider: "", merchant_public_key: "", merchant_enabled: false
};

const money = (amount: number) => "₦" + Number(amount || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 });

export function ResourceAccessCard({ resource, userId, subjectLabel, isSaved, onSave }: {
  resource: PaidResource; userId: string; subjectLabel: string; isSaved?: boolean; onSave?: () => void;
}) {
  const [request, setRequest] = useState<any>(null);
  const [settings, setSettings] = useState<PaymentSettings>(emptySettings);
  const [modal, setModal] = useState(false);
  const [senderName, setSenderName] = useState("");
  const [reference, setReference] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const paid = Number(resource.price_ngn || 0) > 0;

  useEffect(() => {
    let active = true;
    async function load() {
      if (!supabase || !userId) return;
      const payment = await supabase.from("resource_payment_requests").select("id,status,sender_name,transaction_reference,created_at").eq("resource_id", resource.id).eq("student_id", userId).maybeSingle();
      if (!active) return;
      if (payment.data) setRequest(payment.data);
    }
    void load();
    return () => { active = false; };
  }, [resource.id, userId]);

  async function openFile() {
    if (!supabase || (paid && request?.status !== "approved")) return;
    setBusy(true); setMessage("");
    if(resource.source_url){setBusy(false);window.open(resource.source_url,"_blank","noopener,noreferrer");return;}
    const { data, error } = await supabase.storage.from("study-resources").createSignedUrl(resource.storage_path, 180);
    setBusy(false);
    if (error || !data?.signedUrl) { setMessage(error?.message || "This material is not available right now."); return; }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  async function applyForAccess() {
    if (!supabase) return;
    setBusy(true); setMessage("");
    const { data, error } = await supabase.from("platform_payment_settings").select("bank_name,account_name,account_number,payment_mode,merchant_provider,merchant_public_key,merchant_enabled").eq("id", 1).maybeSingle();
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    if (!data?.bank_name || !data?.account_name || !data?.account_number || data.payment_mode !== "bank_transfer") {
      setMessage("Payment instructions have not been configured yet. Please check back later.");
      return;
    }
    setSettings({ ...emptySettings, ...data });
    setSenderName(request?.sender_name || "");
    setReference(request?.transaction_reference || "");
    setAcknowledged(false);
    setModal(true);
  }

  async function submitRequest(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !userId || !acknowledged) return;
    setBusy(true); setMessage("");
    const payload = {
      resource_id: resource.id,
      student_id: userId,
      sender_name: senderName.trim(),
      transaction_reference: reference.trim(),
      status: "pending",
      admin_note: "",
      reviewed_by: null,
      reviewed_at: null
    };
    const result = await supabase.from("resource_payment_requests").upsert(payload, { onConflict: "resource_id,student_id" });
    setBusy(false);
    if (result.error) { setMessage(result.error.message); return; }
    setRequest({ status: "pending", sender_name: senderName.trim(), transaction_reference: reference.trim() });
    setModal(false);
    setMessage("Your request has been sent. Access will be enabled after the admin verifies the transfer.");
  }

  return <article className="fp-resource-access-card">
    <div className="fp-resource-access-main">
      <small className="fp-news-category">{resource.category} · {subjectLabel}</small>
      <h3>{resource.title}</h3>
      <p>{resource.description || resource.file_name}</p>
      <small>{(resource.file_size / 1024 / 1024).toFixed(1)} MB</small>
    </div>
    <div className="fp-resource-access-action">
      {onSave && <button className="fp-secondary" onClick={onSave}><Bookmark size={15}/>{isSaved ? "Saved" : "Save"}</button>}
      {paid && <strong className="fp-resource-price">{money(Number(resource.price_ngn))}</strong>}
      {!paid || request?.status === "approved" ? (
        <button className="fp-primary" disabled={busy} onClick={() => void openFile()}><Download size={15}/>{busy ? "Preparing…" : "Open material"}</button>
      ) : request?.status === "pending" ? (
        <span className="fp-payment-status pending"><Clock3 size={15}/> Awaiting verification</span>
      ) : (
        <button className="fp-primary" disabled={busy} onClick={() => void applyForAccess()}>{busy ? "Loading…" : request?.status === "rejected" ? "Resubmit payment" : "Apply for access"}</button>
      )}
    </div>
    {message && <p className="fp-payment-inline-message">{message}</p>}
    {modal && <div className="fp-payment-modal-backdrop" role="presentation" onClick={() => setModal(false)}>
      <section className="fp-payment-modal" role="dialog" aria-modal="true" aria-labelledby={"pay-title-" + resource.id} onClick={e => e.stopPropagation()}>
        <button type="button" className="fp-payment-modal-close" onClick={() => setModal(false)} aria-label="Close">×</button>
        <small>PAID MATERIAL ACCESS</small>
        <h2 id={"pay-title-" + resource.id}>Apply for {resource.title}</h2>
        <p>Amount to pay: <strong>{money(Number(resource.price_ngn))}</strong></p>
        {settings.payment_mode === "bank_transfer" && settings.bank_name && settings.account_name && settings.account_number ? (
          <div className="fp-payment-bank-details">
            <b>Transfer to the ScholarStep account</b>
            <span>{settings.bank_name}</span><strong>{settings.account_name}</strong><strong className="fp-payment-account-number">{settings.account_number}</strong>
          </div>
        ) : <div className="fp-payment-bank-details"><b>Payment instructions are not available yet.</b><span>Please check back later.</span></div>}
        <form className="fp-admin-form" onSubmit={submitRequest}>
          <label>Name shown on the bank transfer<input required minLength={2} maxLength={120} value={senderName} onChange={e => setSenderName(e.target.value)} placeholder="Enter the transfer sender's name"/></label>
          <label>Transfer reference / narration<input required minLength={2} maxLength={160} value={reference} onChange={e => setReference(e.target.value)} placeholder="Enter the transaction reference"/></label>
          <label className="fp-payment-ack"><input type="checkbox" checked={acknowledged} onChange={e => setAcknowledged(e.target.checked)}/> I have made the transfer and the details above are correct.</label>
          <p className="fp-payment-disclaimer">Submitting this form does not unlock the material. The admin will verify the payment before approving access.</p>
          <button className="fp-primary" disabled={busy || !acknowledged || !settings.bank_name || !settings.account_number}>{busy ? "Submitting…" : "I've made the transfer"}</button>
        </form>
      </section>
    </div>}
  </article>;
}

export function AdminPaymentManager() {
  const [settings, setSettings] = useState<PaymentSettings>(emptySettings);
  const [requests, setRequests] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  async function load() {
    if (!supabase) return;
    const [s, r] = await Promise.all([
      supabase.from("platform_payment_settings").select("*").eq("id", 1).maybeSingle(),
      supabase.from("resource_payment_requests").select("id,resource_id,student_id,amount_ngn,sender_name,transaction_reference,status,admin_note,created_at,study_resources(title)").order("created_at", { ascending: false }).limit(200)
    ]);
    if (s.error) setError(s.error.message);
    else setSettings({ ...emptySettings, ...(s.data || {}) });
    if (r.error) setError(r.error.message);
    else {
      const rows = r.data || [];
      const ids = [...new Set(rows.map((x: any) => x.student_id))];
      const profiles = ids.length ? await supabase.from("profiles").select("id,full_name,scholarstep_id").in("id", ids) : { data: [], error: null };
      const byId = new Map<string, any>((profiles.data || []).map((p: any) => [p.id, p] as [string, any]));
      setRequests(rows.map((x: any) => ({ ...x, student: byId.get(x.student_id) || null })));
    }
  }

  useEffect(() => { void load(); }, []);

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true); setError(""); setNote("");
    const { error: saveError } = await supabase.from("platform_payment_settings").upsert({
      id: 1, bank_name: settings.bank_name.trim(), account_name: settings.account_name.trim(),
      account_number: settings.account_number.trim(), payment_mode: "bank_transfer",
      merchant_enabled: false
    });
    setBusy(false);
    if (saveError) setError(saveError.message);
    else setNote("Bank transfer details saved. Students will see the updated details on paid materials.");
  }

  async function review(item: any, status: "approved" | "rejected") {
    if (!supabase) return;
    const adminNote = status === "rejected" ? (window.prompt("Reason for rejecting this request (optional):", item.admin_note || "") ?? null) : "";
    if (adminNote === null) return;
    setBusy(true); setError(""); setNote("");
    const reviewer = (await supabase.auth.getUser()).data.user?.id;
    const { error: reviewError } = await supabase.from("resource_payment_requests").update({
      status, admin_note: adminNote, reviewed_by: reviewer || null, reviewed_at: new Date().toISOString()
    }).eq("id", item.id);
    setBusy(false);
    if (reviewError) setError(reviewError.message);
    else { setNote(status === "approved" ? "Payment approved. Material access is now enabled." : "Payment request rejected."); await load(); }
  }

  return <div className="fp-admin-payment-manager">
    <article className="fp-admin-panel">
      <div className="fp-admin-panel-head"><div><h2>Payment account settings</h2><p>These are the central ScholarStep payment details displayed to students requesting paid materials.</p></div><ShieldCheck size={22}/></div>
      <form className="fp-admin-form" onSubmit={saveSettings}>
        <label>Bank name<input required value={settings.bank_name} onChange={e => setSettings(v => ({ ...v, bank_name: e.target.value }))} placeholder="Enter bank name"/></label>
        <label>Account name<input required value={settings.account_name} onChange={e => setSettings(v => ({ ...v, account_name: e.target.value }))} placeholder="Enter account holder name"/></label>
        <label>Account number<input required inputMode="numeric" maxLength={20} value={settings.account_number} onChange={e => setSettings(v => ({ ...v, account_number: e.target.value.replace(/[^0-9]/g, "") }))} placeholder="Enter account number"/></label>
        <button className="fp-primary" disabled={busy}>{busy ? "Saving…" : "Save payment details"}</button>
      </form>
      <div className="fp-payment-future-note"><b>Merchant payment integration</b><p>The settings are kept separate from the manual bank-transfer workflow. When a merchant account is ready, a secure provider connection can be added here. Provider secret keys will be stored on the server, never in the website or APK.</p><span>Current method: Manual bank transfer</span></div>
    </article>
    <article className="fp-admin-panel">
      <div className="fp-admin-panel-head"><div><h2>Payment access requests</h2><p>Verify each transfer in the authorised bank account before approving access.</p></div><div><strong>{requests.filter(r => r.status === "pending").length} pending</strong><button className="fp-secondary" type="button" onClick={() => void load()}>Refresh requests</button></div></div>
      {requests.map(item => <div className="fp-payment-request-row" key={item.id}>
        <div><b>{item.study_resources?.title || "Paid material"}</b><small>{item.student?.full_name || "Student"} {item.student?.scholarstep_id ? "· " + item.student.scholarstep_id : ""}</small><small>Amount: {money(Number(item.amount_ngn))}</small><small>Transfer name: {item.sender_name}</small><small>Reference: {item.transaction_reference}</small><small>Submitted: {new Date(item.created_at).toLocaleString()}</small><span className={"fp-payment-status " + item.status}>{item.status}</span>{item.admin_note && <small>Admin note: {item.admin_note}</small>}</div>
        {item.status === "pending" && <div className="fp-payment-review-actions"><button className="fp-primary" disabled={busy} onClick={() => void review(item, "approved")}><CheckCircle2 size={15}/> Approve</button><button className="fp-secondary" disabled={busy} onClick={() => void review(item, "rejected")}>Reject</button></div>}
      </div>)}
      {!requests.length && <p className="fp-empty">No payment requests have been submitted yet.</p>}
    </article>
    {note && <p className="fp-alert success">{note}</p>}
    {error && <p className="fp-alert error">{error}</p>}
  </div>;
}
