import { FormEvent, ReactNode, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { GraduationCap, LogIn, UserPlus, BookOpen, Presentation } from "lucide-react";
import TeacherDashboard from "./TeacherDashboard";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import { clearOfflineAccount, getOfflineAccount, saveOfflineAccount, type OfflineAccount } from "./lib/offline";

type Props = { children: ReactNode };
type Portal = "student" | "teacher";

export default function AuthGate({ children }: Props) {
  const [session, setSession] = useState<Session | null>(null);
  const [offlineAccount, setOfflineAccount] = useState<OfflineAccount | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [portal, setPortal] = useState<Portal | null>(null);
  const [accountView, setAccountView] = useState<"loading"|"student"|"admin"|"teacher-application"|"teacher-pending"|"teacher-rejected"|"teacher-suspended"|"teacher-dashboard"|"portal-mismatch">("loading");
  const [teacherArea, setTeacherArea] = useState("");
  const [teacherQualification, setTeacherQualification] = useState("");
  const [teacherExpertise, setTeacherExpertise] = useState("");
  const [teacherBio, setTeacherBio] = useState("");
  const [mode, setMode] = useState<"login" | "signup" | "forgot" | "reset">("signup");
  const [newPassword, setNewPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [educationLevel, setEducationLevel] = useState("Senior Secondary");
  const [classLevel, setClassLevel] = useState("SS1");
  const [learningGoals, setLearningGoals] = useState<string[]>(["School subjects"]);
  const [subjectsOfInterest, setSubjectsOfInterest] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let active = true;
    const loadSession = async () => {
      try {
        const { data } = await client.auth.getSession();
        if (!active) return;
        if (data.session) {
          setSession(data.session);
          const account = { id: data.session.user.id, email: data.session.user.email || "", full_name: String(data.session.user.user_metadata?.full_name || "") };
          setOfflineAccount(account); await saveOfflineAccount(account);
        } else if (!navigator.onLine) {
          setOfflineAccount((await getOfflineAccount()) || { id: "offline-guest", email: "Offline guest", full_name: "Guest learner" });
        }
      } catch {
        if (active) setOfflineAccount((await getOfflineAccount()) || { id: "offline-guest", email: "Offline guest", full_name: "Guest learner" });
      } finally {
        if (active) setCheckingSession(false);
      }
    };
    loadSession();
    const { data } = client.auth.onAuthStateChange((event, nextSession) => {
      if (event === "PASSWORD_RECOVERY") setMode("reset");
      setSession(nextSession);
      if (nextSession) {
        const account = { id: nextSession.user.id, email: nextSession.user.email || "", full_name: String(nextSession.user.user_metadata?.full_name || "") };
        setOfflineAccount(account);
        saveOfflineAccount(account).catch(() => {});
      } else if (navigator.onLine) {
        setOfflineAccount(null);
      }
      setCheckingSession(false);
    });
    const offline = () => {
      if (!session) getOfflineAccount().then(account => setOfflineAccount(account || { id: "offline-guest", email: "Offline guest", full_name: "Guest learner" })).catch(() => setOfflineAccount({ id: "offline-guest", email: "Offline guest", full_name: "Guest learner" }));
    };
    window.addEventListener("offline", offline);
    return () => { active = false; window.removeEventListener("offline", offline); data.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!session || !supabase) { if (!checkingSession) setAccountView("student"); return; }
    let active = true;
    setAccountView("loading");
    (async () => {
      const client = supabase;
      const [{ data: profile, error: profileError }, { data: teacher, error: teacherError }] = await Promise.all([
        client.from("profiles").select("role").eq("id", session.user.id).maybeSingle(),
        client.from("teacher_profiles").select("application_status").eq("user_id", session.user.id).maybeSingle()
      ]);
      if (profileError) throw profileError;
      if (teacherError) throw teacherError;
      if (profile?.role === "admin") { if (active) setAccountView("admin"); return; }
      let status = teacher?.application_status as string | undefined;
      const meta = session.user.user_metadata || {};
      if (!status && meta.account_type === "teacher") {
        const details = meta.teacher_application || {};
        const { error: insertError } = await client.from("teacher_profiles").insert({
          user_id: session.user.id, display_name: String(details.display_name || meta.full_name || ""),
          phone: String(details.phone || meta.phone || ""), teaching_area: String(details.teaching_area || ""),
          qualification: String(details.qualification || ""), expertise: Array.isArray(details.expertise) ? details.expertise : [],
          bio: String(details.bio || ""), application_status: "pending"
        });
        if (insertError && insertError.code !== "23505") throw insertError;
        const { data: fresh, error: freshError } = await client.from("teacher_profiles").select("application_status").eq("user_id", session.user.id).maybeSingle();
        if (freshError) throw freshError;
        status = fresh?.application_status;
      }
      if (status) {
        if (portal === "student") { if (active) setAccountView("portal-mismatch"); return; }
        if (active) setAccountView(status === "approved" ? "teacher-dashboard" : status === "rejected" ? "teacher-rejected" : status === "suspended" ? "teacher-suspended" : "teacher-pending");
        return;
      }
      if (portal === "teacher") { if (active) setAccountView("teacher-application"); return; }
      if (active) setAccountView("student");
    })().catch(err => { if (active) { setError(err instanceof Error ? err.message : "Could not verify account access."); setAccountView("student"); }});
    return () => { active = false; };
  }, [session, portal, checkingSession]);

  async function submitTeacherApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !session) return;
    setBusy(true); setError("");
    const { error: insertError } = await supabase.from("teacher_profiles").insert({
      user_id: session.user.id, display_name: fullName.trim(), phone: phone.trim(),
      teaching_area: teacherArea.trim(), qualification: teacherQualification.trim(),
      expertise: teacherExpertise.split(",").map(v => v.trim()).filter(Boolean), bio: teacherBio.trim(),
      application_status: "pending"
    });
    if (insertError) setError(insertError.message); else setAccountView("teacher-pending");
    setBusy(false);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (mode === "forgot") {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin,
        });
        if (resetError) throw resetError;
        setMessage("If an account exists for this email, a password-reset link has been sent. Check your inbox and spam folder.");
      } else if (mode === "reset") {
        if (newPassword.length < 8) throw new Error("Your new password must contain at least 8 characters.");
        const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
        if (updateError) throw updateError;
        await supabase.auth.signOut();
        setPassword("");
        setNewPassword("");
        setMode("login");
        setMessage("Your password has been changed. Sign in with your new password.");
      } else if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: fullName.trim(), phone: phone.trim(), education_level: educationLevel, class_level: educationLevel === "Senior Secondary" || educationLevel === "Junior Secondary" ? classLevel : "", learning_goals: learningGoals, subjects_of_interest: subjectsOfInterest.split(",").map(v => v.trim()).filter(Boolean) } },
        });
        if (authError) throw authError;
        if (!data.session) {
          setMessage("Your account has been created. Check your email for the confirmation link, then sign in.");
        } else {
          const account = { id: data.session.user.id, email: data.session.user.email || "", full_name: fullName.trim() };
          setOfflineAccount(account); await saveOfflineAccount(account);
          setMessage("Your account is ready. Welcome to ScholarStep!");
        }
      } else {
        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
        if (data.session) {
          const account = { id: data.session.user.id, email: data.session.user.email || "", full_name: String(data.session.user.user_metadata?.full_name || "") };
          setOfflineAccount(account); await saveOfflineAccount(account);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't complete that request. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!isSupabaseConfigured) {
    return <>{children}</>;
  }

  if (checkingSession && isSupabaseConfigured) {
    return <main className="fp-splash"><div className="fp-splash-mark"><GraduationCap size={38}/></div><div className="fp-splash-name">Scholar<span>Step</span></div><p>Prepare with confidence</p><div className="fp-splash-track"><span/></div></main>;
  }

  if ((session && mode !== "reset") || (!navigator.onLine && offlineAccount)) {
    return <div className="authenticated-app">
      <div className="account-strip">
        <span>{session ? "Signed in as" : "Offline access for"} <strong>{session?.user.email || offlineAccount?.email}</strong></span>
        {offlineAccount?.id !== "offline-guest" && <button onClick={async () => { await clearOfflineAccount(); setOfflineAccount(null); await supabase?.auth.signOut(); }}>Sign out</button>}
      </div>
      {children}
    </div>;
  }

  if (!navigator.onLine && !offlineAccount) {
    return <main className="auth-screen">
      <section className="auth-card">
        <div className="auth-brand"><div className="auth-brand-mark"><GraduationCap size={25}/></div><span>Scholar<span>Step</span></span></div>
        <h1>Connect before offline study</h1>
        <p className="auth-intro">You need to sign in while connected to the internet and download your learning materials first. Then you can return to ScholarStep offline on this device.</p>
      </section>
    </main>;
  }

  return <main className="auth-screen">
    <section className="auth-card">
      <div className="auth-brand"><div className="auth-brand-mark"><GraduationCap size={25}/></div><span>Scholar<span>Step</span></span></div>
      <div className="auth-eyebrow">YOUR LEARNING JOURNEY STARTS HERE</div>
      <h1>{mode === "signup" ? "Create your student account" : mode === "forgot" ? "Reset your password" : mode === "reset" ? "Choose a new password" : "Welcome back"}</h1>
      <p className="auth-intro">{mode === "signup" ? "Join ScholarStep and prepare for your next big step." : mode === "forgot" ? "Enter the email address linked to your ScholarStep account." : mode === "reset" ? "Create a new password for your account." : "Sign in to continue your preparation."}</p>
      <div className="auth-tabs">
        <button className={mode === "signup" ? "selected" : ""} onClick={() => { setMode("signup"); setError(""); setMessage(""); }}><UserPlus size={16}/> Create account</button>
        <button className={mode === "login" ? "selected" : ""} onClick={() => { setMode("login"); setError(""); setMessage(""); }}><LogIn size={16}/> Sign in</button>
      </div>
      <form onSubmit={handleSubmit} className="auth-form">
        {mode === "signup" && <>
          <label>Full name<input autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Enter your full name" required /></label>
          <label>Phone number (optional)<input type="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="e.g. 08012345678" /></label>
          <label>Education level<select value={educationLevel} onChange={e => { setEducationLevel(e.target.value); setClassLevel(e.target.value === "Junior Secondary" ? "JSS1" : "SS1"); }}>
            <option>Junior Secondary</option><option>Senior Secondary</option><option>UTME Candidate</option><option>Undergraduate</option><option>Professional / Skills</option><option>Other</option>
          </select></label>
          {(educationLevel === "Junior Secondary" || educationLevel === "Senior Secondary") && <label>Current class<select value={classLevel} onChange={e => setClassLevel(e.target.value)}>
            {(educationLevel === "Junior Secondary" ? ["JSS1","JSS2","JSS3"] : ["SS1","SS2","SS3"]).map(item => <option key={item}>{item}</option>)}
          </select></label>}
          <label>Learning goals<select value={learningGoals[0] || "School subjects"} onChange={e => setLearningGoals([e.target.value])}>
            <option>School subjects</option><option>WAEC preparation</option><option>NECO preparation</option><option>UTME preparation</option><option>University learning</option><option>Professional skills</option>
          </select></label>
          <label>Subjects you are interested in (optional)<input value={subjectsOfInterest} onChange={e => setSubjectsOfInterest(e.target.value)} placeholder="e.g. Mathematics, Biology, English" /></label>
        </>}
        {mode !== "reset" && <label>Email address<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required /></label>}
        {mode === "reset" ? <label>New password<input type="password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="At least 8 characters" minLength={8} required /></label> : mode !== "forgot" && <label>Password<input type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" minLength={8} required /></label>}
        {mode === "login" && <button type="button" className="text-button" onClick={() => { setMode("forgot"); setError(""); setMessage(""); }}>Forgot password?</button>}
        {mode === "forgot" && <button type="button" className="text-button" onClick={() => { setMode("login"); setError(""); setMessage(""); }}>Back to sign in</button>}
        {mode === "reset" && <button type="button" className="text-button" onClick={() => { setMode("login"); setError(""); setMessage(""); }}>Back to sign in</button>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        {message && <p className="auth-message" role="status">{message}</p>}
        <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Please wait..." : mode === "signup" ? "Create my account" : mode === "forgot" ? "Send reset link" : mode === "reset" ? "Save new password" : "Sign in to ScholarStep"}</button>
      </form>
      <p className="auth-footnote">Your account is for your own learning progress. Keep your password private.</p>
    </section>
  </main>;
}
