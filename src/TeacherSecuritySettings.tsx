import { useEffect, useState } from "react";
import { ShieldCheck, Smartphone, LockKeyhole } from "lucide-react";
import { supabase } from "./lib/supabase";

export default function TeacherSecuritySettings() {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [factorId, setFactorId] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!supabase) { setLoading(false); return; }
      const { data, error: listError } = await supabase.auth.mfa.listFactors();
      if (!active) return;
      if (listError) setError(listError.message);
      else {
        const verified = data.totp.find(item => item.status === "verified");
        setEnabled(Boolean(verified));
      }
      setLoading(false);
    })();
    return () => { active = false; };
  }, []);

  async function beginSetup() {
    if (!supabase) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "ScholarStep Teacher Authenticator"
      });
      if (enrollError) throw enrollError;
      setFactorId(data.id);
      setQrCode(data.totp.qr_code);
      setSecret(data.totp.secret);
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: data.id });
      if (challengeError) throw challengeError;
      setChallengeId(challenge.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start authenticator setup.");
    } finally { setBusy(false); }
  }

  async function confirmSetup() {
    if (!supabase || !factorId || !challengeId || code.trim().length !== 6) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { error: verifyError } = await supabase.auth.mfa.verify({
        factorId, challengeId, code: code.trim()
      });
      if (verifyError) throw verifyError;
      setEnabled(true); setQrCode(""); setSecret(""); setCode("");
      setNotice("Two-step verification is now enabled for this teacher account.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "That verification code could not be confirmed.");
    } finally { setBusy(false); }
  }

  return <section className="teacher-security-panel" aria-labelledby="teacher-security-title">
    <div className="teacher-security-heading">
      <span className="teacher-security-icon"><ShieldCheck size={19}/></span>
      <div><h2 id="teacher-security-title">Account security</h2><p>Optional extra protection. This is not an email code and is not required to use your teacher account.</p></div>
      <span className={enabled ? "teacher-security-status is-on" : "teacher-security-status"}>{loading ? "Checking…" : enabled ? "Protected" : "Not enabled"}</span>
    </div>
    {enabled ? <p className="teacher-security-success"><ShieldCheck size={16}/> Two-step verification is active. Future sign-ins require your authenticator code.</p> :
      !factorId ? <div className="teacher-security-actions"><p>Use an authenticator app to add a second sign-in check. The app generates the code; ScholarStep does not email it to you. You can skip this and use your account normally.</p><button type="button" onClick={()=>void beginSetup()} disabled={busy||loading}><LockKeyhole size={15}/>{busy?"Preparing…":"Set up two-step verification"}</button></div> :
      <div className="teacher-security-setup">
        <p>Scan this QR code with your authenticator app, then enter its six-digit code.</p>
        {qrCode && <img className="teacher-security-qr" src={qrCode} alt="Authenticator setup QR code"/>}
        <details><summary>Can't scan the QR code?</summary><code>{secret}</code></details>
        <label>Six-digit code<input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))} placeholder="000000" maxLength={6}/></label>
        <div className="teacher-security-buttons"><button type="button" onClick={()=>void confirmSetup()} disabled={busy||code.length!==6}>{busy?"Verifying…":"Verify and enable"}</button><button type="button" className="teacher-security-cancel" disabled={busy} onClick={async()=>{if(!supabase||!factorId)return;setBusy(true);setError("");const {error:e}=await supabase.auth.mfa.unenroll({factorId});if(e)setError(e.message);else{setFactorId("");setChallengeId("");setQrCode("");setSecret("");setCode("");setNotice("Setup cancelled. You can enable this later from Profile.");}setBusy(false);}}>Cancel setup</button></div>
      </div>}
    {error && <p className="teacher-security-error" role="alert">{error}</p>}
    {notice && <p className="teacher-security-success" role="status">{notice}</p>}
  </section>;
}
