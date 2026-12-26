import { FormEvent, ReactNode, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { GraduationCap, LogIn, UserPlus, BookOpen, Presentation, ShieldCheck } from "lucide-react";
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
  const [accountView, setAccountView] = useState<"loading"|"student"|"admin"|"teacher-application"|"teacher-pending"|"teacher-rejected"|"teacher-suspended"|"teacher-dashboard"|"mfa-challenge"|"portal-mismatch"|"verification-error"|"student-profile-setup">("loading");
  const [teacherArea, setTeacherArea] = useState("");
  const [teacherQualification, setTeacherQualification] = useState("");
  const [teacherExpertise, setTeacherExpertise] = useState("");
  const [teacherBio, setTeacherBio] = useState("");
  const [qualificationInstitution,setQualificationInstitution]=useState("");
  const [teachingExperience,setTeachingExperience]=useState("");
  const [sampleLessonUrl,setSampleLessonUrl]=useState("");
  const [verificationFile,setVerificationFile]=useState<File|null>(null);
  const [mode, setMode] = useState<"login" | "signup" | "forgot" | "reset">("signup");
  const [newPassword, setNewPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [educationLevel, setEducationLevel] = useState("Senior Secondary");
  const [studentStream,setStudentStream]=useState("Science");
  const [classLevel, setClassLevel] = useState("SS1");
  const [learningGoals, setLearningGoals] = useState<string[]>(["School subjects"]);
  const [subjectsOfInterest, setSubjectsOfInterest] = useState("");
  const [email, setEmail] = useState("");
  const [loginMethod, setLoginMethod] = useState<"email"|"phone">("email");
  const [phoneOtp, setPhoneOtp] = useState("");
  const [phoneOtpPending, setPhoneOtpPending] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [signupStep, setSignupStep] = useState(0);
  const [teacherApplicationStep, setTeacherApplicationStep] = useState(0);
  const [studentSetupStep, setStudentSetupStep] = useState(0);
  const [mfaFactorId, setMfaFactorId] = useState("");
  const [mfaChallengeId, setMfaChallengeId] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaBusy, setMfaBusy] = useState(false);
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
    if (!session || !supabase) return;
    let timeout: number | undefined;
    const idleLimit = 45 * 60 * 1000;
    const expireSession = async () => {
      await supabase?.auth.signOut();
      await clearOfflineAccount();
      setSession(null); setOfflineAccount(null); setPortal(null); setAccountView("loading");
      setMessage("You were signed out after a period of inactivity. Please sign in again.");
    };
    const refreshIdleTimer = () => {
      if (timeout !== undefined) window.clearTimeout(timeout);
      timeout = window.setTimeout(() => { void expireSession(); }, idleLimit);
    };
    const activityEvents = ["pointerdown", "keydown", "touchstart", "scroll"];
    activityEvents.forEach(eventName => window.addEventListener(eventName, refreshIdleTimer, { passive: true }));
    refreshIdleTimer();
    return () => {
      if (timeout !== undefined) window.clearTimeout(timeout);
      activityEvents.forEach(eventName => window.removeEventListener(eventName, refreshIdleTimer));
    };
  }, [session?.user.id]);

  useEffect(() => {
    if (!session || !supabase) { if (!checkingSession) setAccountView("student"); return; }
    let active = true;
    setAccountView("loading");
    (async () => {
      const client = supabase;
      const [{ data: profile, error: profileError }, { data: teacher, error: teacherError }] = await Promise.all([
        client.from("profiles").select("role,education_level,class_level,student_stream").eq("id", session.user.id).maybeSingle(),
        client.from("teacher_profiles").select("application_status").eq("user_id", session.user.id).maybeSingle()
      ]);
      if (profileError) throw profileError;
      if (teacherError) throw teacherError;
      async function requireSecondFactor() {
        const { data: assurance, error: assuranceError } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
        if (assuranceError) throw assuranceError;
        if (assurance.currentLevel !== "aal2" && assurance.nextLevel === "aal2") {
          const { data: factors, error: factorsError } = await client.auth.mfa.listFactors();
          if (factorsError) throw factorsError;
          const factor = factors.totp.find(item => item.status === "verified") || factors.phone.find(item => item.status === "verified");
          if (factor) {
            const { data: challenge, error: challengeError } = await client.auth.mfa.challenge({ factorId: factor.id });
            if (challengeError) throw challengeError;
            if (active) {
              setMfaFactorId(factor.id);
              setMfaChallengeId(challenge.id);
              setMfaCode("");
              setAccountView("mfa-challenge");
            }
            return true;
          }
        }
        return false;
      }
      if (profile?.role === "admin") { if (await requireSecondFactor()) return; if (active) setAccountView("admin"); return; }
      if (portal === "student" && !String(profile?.education_level||"").trim()) { setFullName(String(session.user.user_metadata?.full_name||"")); if(active)setAccountView("student-profile-setup"); return; }
      let status = teacher?.application_status as string | undefined;
      const meta = session.user.user_metadata || {};
      if (!status && meta.account_type === "teacher") {
        const details = meta.teacher_application || {};
        setFullName(String(details.display_name || meta.full_name || ""));
        setPhone(String(details.phone || meta.phone || ""));
        setTeacherArea(String(details.teaching_area || ""));
        setTeacherQualification(String(details.qualification || ""));
        setTeacherExpertise(Array.isArray(details.expertise) ? details.expertise.join(", ") : "");
        setTeacherBio(String(details.bio || ""));
        if (active) setAccountView("teacher-application");
        return;
      }
      if (status) {
        if (portal === "student") { if (active) setAccountView("portal-mismatch"); return; }
        if (status === "approved" && await requireSecondFactor()) return;
        if (active) setAccountView(status === "approved" ? "teacher-dashboard" : status === "rejected" ? "teacher-rejected" : status === "suspended" ? "teacher-suspended" : "teacher-pending");
        return;
      }
      if (portal === "teacher") { if (active) setAccountView("teacher-application"); return; }
      if (active) setAccountView("student");
    })().catch(err => { if (active) { setError(err instanceof Error ? err.message : "Could not verify account access."); setAccountView("verification-error"); }});
    return () => { active = false; };
  }, [session, portal, checkingSession]);

  async function verifyLoginMfa() {
    if (!supabase || !mfaFactorId || !mfaChallengeId || mfaCode.trim().length !== 6) return;
    setMfaBusy(true); setError("");
    try {
      const { error: verifyError } = await supabase.auth.mfa.verify({ factorId: mfaFactorId, challengeId: mfaChallengeId, code: mfaCode.trim() });
      if (verifyError) throw verifyError;
      const { data } = await supabase.auth.getSession();
      if (data.session) { setSession({ ...data.session }); setAccountView("loading"); setMfaChallengeId(""); setMfaCode(""); }
    } catch (err) {
      setError(err instanceof Error ? err.message : "The verification code could not be confirmed.");
    } finally { setMfaBusy(false); }
  }

  async function saveGoogleStudentProfile(event:FormEvent<HTMLFormElement>){event.preventDefault();if(!supabase||!session)return;setBusy(true);setError("");try{const {error:saveError}=await supabase.from("profiles").update({full_name:fullName.trim(),phone:phone.trim(),education_level:educationLevel,class_level:educationLevel==="Junior Secondary"||educationLevel==="Senior Secondary"?classLevel:"",student_stream:educationLevel==="Junior Secondary"||educationLevel==="Senior Secondary"?studentStream:"",learning_goals:learningGoals,subjects_of_interest:subjectsOfInterest.split(",").map(v=>v.trim()).filter(Boolean)}).eq("id",session.user.id);if(saveError)throw saveError;setAccountView("student");setMessage("Your student profile is ready. Welcome to ScholarStep!");}catch(err){setError(err instanceof Error?err.message:"Could not save your student profile.");}finally{setBusy(false)}}

  async function submitTeacherApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !session) return;
    setBusy(true); setError("");
    try {
      normalizedPhone(phone);
      if(!verificationFile&&!sampleLessonUrl.trim())throw new Error("Please provide a sample lesson link or upload qualification evidence.");
      let documentPath:string|null=null;
      if(verificationFile){
        if(!["application/pdf","image/jpeg","image/png"].includes(verificationFile.type))throw new Error("Upload a PDF, JPG or PNG qualification document.");
        if(verificationFile.size>10*1024*1024)throw new Error("The verification document must be 10 MB or smaller.");
        const safe=verificationFile.name.replace(/[^a-zA-Z0-9._-]/g,"_");
        documentPath=session.user.id+"/"+Date.now()+"-"+safe;
        const {error:uploadError}=await supabase.storage.from("teacher-verification-documents").upload(documentPath,verificationFile,{contentType:verificationFile.type,upsert:false});
        if(uploadError)throw uploadError;
      }
      const { error: insertError } = await supabase.from("teacher_profiles").insert({
        user_id: session.user.id, display_name: fullName.trim(), phone: phone.trim(),
        teaching_area: teacherArea.trim(), qualification: teacherQualification.trim(),
        qualification_institution:qualificationInstitution.trim(),teaching_experience:teachingExperience.trim(),sample_lesson_url:sampleLessonUrl.trim(),verification_document_path:documentPath,
        expertise: teacherExpertise.split(",").map(v => v.trim()).filter(Boolean), bio: teacherBio.trim(), application_status: "pending"
      });
      if(insertError){if(documentPath)await supabase.storage.from("teacher-verification-documents").remove([documentPath]);throw insertError;}
      setAccountView("teacher-pending");
    } catch(err){setError(err instanceof Error?err.message:"Could not submit your teacher application.");}
    setBusy(false);
  }

  function normalizedPhone(value:string){ const digits=value.replace(/[^0-9+]/g,""); if(digits.startsWith("+")){if(!/^\+[1-9]\d{9,14}$/.test(digits))throw new Error("Enter a valid phone number with its country code.");return digits;} if(/^234\d{10}$/.test(digits))return "+"+digits; const local=digits.replace(/^0/,""); const result="+234"+local;if(!/^\+[1-9]\d{9,14}$/.test(result))throw new Error("Enter a valid phone number, such as 08012345678.");return result; }

  async function verifyPhoneOtp(){
    if(!supabase)return; setBusy(true);setError("");
    try{const target=normalizedPhone(phone);const {data,error:verifyError}=await supabase.auth.verifyOtp({phone:target,token:phoneOtp.trim(),type:"sms"});if(verifyError)throw verifyError;if(data.session){const account={id:data.session.user.id,email:data.session.user.email||"",full_name:String(data.session.user.user_metadata?.full_name||fullName)};setOfflineAccount(account);await saveOfflineAccount(account);setSession(data.session);setPhoneOtpPending(false);setMessage("Phone number verified. Your account is ready.");}}
    catch(err){setError(err instanceof Error?err.message:"Could not verify that code. Check it and try again.");}finally{setBusy(false)}
  }

  async function signInWithGoogle(){if(!supabase)return;setBusy(true);setError("");setMessage("");try{const {error:oauthError}=await supabase.auth.signInWithOAuth({provider:"google",options:{redirectTo:`${window.location.origin}/`,queryParams:{prompt:"select_account"}}});if(oauthError)throw oauthError;}catch(err){setError(err instanceof Error?err.message:"Google sign-in could not start.");setBusy(false);}}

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
        if (password.length < 10 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) throw new Error("Use at least 10 characters with uppercase, lowercase and a number.");
        if (password !== confirmPassword) throw new Error("Your passwords do not match.");
        const metadata = portal === "teacher" ? { account_type: "teacher", full_name: fullName.trim(), phone: phone.trim(), teacher_application: { display_name: fullName.trim(), phone: phone.trim(), teaching_area: teacherArea.trim(), qualification: teacherQualification.trim(), expertise: teacherExpertise.split(",").map(v => v.trim()).filter(Boolean), bio: teacherBio.trim() } } : { account_type: "student", full_name: fullName.trim(), phone: phone.trim(), education_level: educationLevel, class_level: educationLevel === "Senior Secondary" || educationLevel === "Junior Secondary" ? classLevel : "", student_stream: (educationLevel === "Senior Secondary" || educationLevel === "Junior Secondary") ? studentStream : "", learning_goals: learningGoals, subjects_of_interest: subjectsOfInterest.split(",").map(v => v.trim()).filter(Boolean) };
        const { data, error: authError } = await supabase.auth.signUp({
          ...(loginMethod === "phone" ? { phone: normalizedPhone(phone) } : { email: email.trim() }),
          password,
          options: { data: metadata },
        });
        if (authError) throw authError;
        if (!data.session) {
          if(loginMethod === "phone"){setPhoneOtpPending(true);setMessage("We sent a verification code by SMS. Enter it below to verify your phone number.");}
          else {setMode("login"); setMessage("Your account has been created. Check your email for the confirmation link, then sign in through the " + (portal === "teacher" ? "Teacher" : "Student") + " Portal.");}
        } else {
          const account = { id: data.session.user.id, email: data.session.user.email || "", full_name: fullName.trim() };
          setOfflineAccount(account); await saveOfflineAccount(account);
          setSession(data.session); setMessage(portal === "teacher" ? "Your teacher application is being prepared for review." : "Your student account is ready. Welcome to ScholarStep!");
        }
      } else {
        const { data, error: authError } = await supabase.auth.signInWithPassword({
          ...(loginMethod === "phone" ? { phone: normalizedPhone(phone) } : { email: email.trim() }),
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

  async function signOut() {
    await clearOfflineAccount(); setOfflineAccount(null); setSession(null); setPortal(null); setAccountView("loading"); setMode("login");
    await supabase?.auth.signOut();
  }

  if (session && mode !== "reset") {
    if (accountView === "loading") return <main className="fp-splash"><div className="fp-splash-mark"><GraduationCap size={38}/></div><div className="fp-splash-name">Scholar<span>Step</span></div><p>Opening your dashboard…</p><div className="fp-splash-track"><span/></div></main>;
    if (accountView === "student" || accountView === "admin") return <div className="authenticated-app">{children}</div>;
    if (accountView === "teacher-dashboard") return <TeacherDashboard onSignOut={signOut} displayName={String(session.user.user_metadata?.full_name || "Teacher")}/>;
    if (accountView === "teacher-pending" || accountView === "teacher-rejected" || accountView === "teacher-suspended") return <main className="auth-screen"><section className="auth-card"><div className="auth-brand"><div className="auth-brand-mark"><Presentation size={25}/></div><span>Scholar<span>Step</span></span></div><div className="auth-eyebrow">TEACHER PORTAL</div><h1>{accountView === "teacher-pending" ? "Application under review" : accountView === "teacher-rejected" ? "Application not approved" : "Teacher access paused"}</h1><p className="auth-intro">{accountView === "teacher-pending" ? "Your teacher application has been received. The admin team will review it. Your teacher dashboard will open after approval." : accountView === "teacher-rejected" ? "Your application was not approved. Please contact the platform administrator for clarification." : "Teacher access is currently suspended. Please contact the platform administrator."}</p><button className="auth-submit" onClick={signOut}>Sign out</button></section></main>;
    if (accountView === "mfa-challenge") return <main className="auth-screen"><section className="auth-card"><div className="auth-brand"><div className="auth-brand-mark"><ShieldCheck size={25}/></div><span>Scholar<span>Step</span></span></div><div className="auth-eyebrow">ADDITIONAL ACCOUNT CHECK</div><h1>Verify your sign-in</h1><p className="auth-intro">Enter the six-digit code from your authenticator app or verified phone to continue to your protected portal.</p><form className="auth-form" onSubmit={event=>{event.preventDefault();void verifyLoginMfa();}}><label>Six-digit verification code<input inputMode="numeric" autoComplete="one-time-code" value={mfaCode} onChange={e=>setMfaCode(e.target.value.replace(/\D/g,"").slice(0,6))} placeholder="000000" maxLength={6} required/></label>{error&&<p className="auth-error" role="alert">{error}</p>}<button className="auth-submit" disabled={mfaBusy||mfaCode.length!==6}>{mfaBusy?"Verifying…":"Verify and continue"}</button></form><button type="button" className="text-button" onClick={signOut}>Sign out</button></section></main>;
    if (accountView === "verification-error") return <main className="auth-screen"><section className="auth-card"><h1>We could not verify this account</h1><p className="auth-intro">{error || "Please try again while connected to the internet."}</p><button className="auth-submit" onClick={signOut}>Sign out</button></section></main>;
    if (accountView === "portal-mismatch") return <main className="auth-screen"><section className="auth-card"><h1>This account belongs to the Teacher Portal</h1><p className="auth-intro">Please sign out and choose Teacher Portal to continue.</p><button className="auth-submit" onClick={signOut}>Change portal</button></section></main>;
    if (accountView === "student-profile-setup") return (
      <main className="auth-screen">
        <section className="auth-card">
          <div className="auth-brand">
            <div className="auth-brand-mark"><GraduationCap size={25}/></div>
            <span>Scholar<span>Step</span></span>
          </div>
          <h1>Complete your student profile</h1>
          <p className="auth-intro">Your Google account is connected. Add a few learning details in two short steps.</p>
          <div className="auth-stepper">
            <div className="auth-stepper-heading">
              <b>Profile · Step {studentSetupStep + 1} of 2</b>
              <span>{studentSetupStep === 0 ? "Personal details" : "Learning preferences"}</span>
            </div>
            <div className="auth-stepper-track">
              {[0, 1].map(step => <span key={step} className={step <= studentSetupStep ? "active" : ""}/>)}
            </div>
          </div>
          <form className="auth-form" onSubmit={saveGoogleStudentProfile}>
            {studentSetupStep === 0 ? (
              <>
                <label>Full name<input required value={fullName} onChange={e => setFullName(e.target.value)}/></label>
                <label>Phone number (optional)<input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="08012345678"/></label>
                <label>Education level
                  <select value={educationLevel} onChange={e => { setEducationLevel(e.target.value); setClassLevel(e.target.value === "Junior Secondary" ? "JSS1" : "SS1"); }}>
                    <option>UTME Candidate</option><option>Junior Secondary</option><option>Senior Secondary</option><option>Undergraduate</option><option>Other</option>
                  </select>
                </label>
              </>
            ) : (
              <>
                {(educationLevel === "Junior Secondary" || educationLevel === "Senior Secondary") && (
                  <>
                    <label>Current class
                      <select value={classLevel} onChange={e => setClassLevel(e.target.value)}>
                        {(educationLevel === "Junior Secondary" ? ["JSS1", "JSS2", "JSS3"] : ["SS1", "SS2", "SS3"]).map(value => <option key={value}>{value}</option>)}
                      </select>
                    </label>
                    <label>Student category
                      <select value={studentStream} onChange={e => setStudentStream(e.target.value)}>
                        <option>Science</option><option>Social Science</option><option>Commercial</option>
                      </select>
                    </label>
                  </>
                )}
                <label>Learning goal
                  <select value={learningGoals[0] || "UTME preparation"} onChange={e => setLearningGoals([e.target.value])}>
                    <option>UTME preparation</option><option>WAEC preparation</option><option>NECO preparation</option><option>School subjects</option><option>University learning</option>
                  </select>
                </label>
                <label>Subjects of interest (optional)
                  <input value={subjectsOfInterest} onChange={e => setSubjectsOfInterest(e.target.value)} placeholder="Mathematics, Physics, Biology"/>
                </label>
              </>
            )}
            {error && <p className="auth-error">{error}</p>}
            {studentSetupStep === 0 ? (
              <button type="button" className="auth-submit" onClick={() => {
                if (!fullName.trim()) { setError("Please enter your full name."); return; }
                setError("");
                setStudentSetupStep(1);
              }}>Continue →</button>
            ) : (
              <div className="auth-step-actions">
                <button type="button" className="text-button" onClick={() => setStudentSetupStep(0)}>← Back</button>
                <button className="auth-submit" disabled={busy}>{busy ? "Saving…" : "Save and continue"}</button>
              </div>
            )}
          </form>
        </section>
      </main>
    );
    if (accountView === "teacher-application") return <main className="auth-screen"><section className="auth-card"><div className="auth-brand"><div className="auth-brand-mark"><Presentation size={25}/></div><span>Scholar<span>Step</span></span></div><h1>Complete your teacher application</h1><p className="auth-intro">Your teaching profile is collected in three short steps. Your dashboard opens after admin approval.</p><div className="auth-stepper"><div className="auth-stepper-heading"><b>Teacher application · Step {teacherApplicationStep+1} of 3</b><span>{["Professional details","Qualifications","Verification"][teacherApplicationStep]}</span></div><div className="auth-stepper-track">{[0,1,2].map(s=><span key={s} className={s<=teacherApplicationStep?"active":""}/>)}</div></div><form className="auth-form" onSubmit={submitTeacherApplication}>{teacherApplicationStep===0?<><label>Full name<input required value={fullName} onChange={e=>setFullName(e.target.value)}/></label><label>Phone number<input type="tel" required value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+2348012345678"/></label><label>Teaching area<input required value={teacherArea} onChange={e=>setTeacherArea(e.target.value)}/></label></>:teacherApplicationStep===1?<><label>Qualification<input required value={teacherQualification} onChange={e=>setTeacherQualification(e.target.value)}/></label><label>School / institution<input value={qualificationInstitution} onChange={e=>setQualificationInstitution(e.target.value)} placeholder="Where did you study?"/></label><label>Teaching experience<input required value={teachingExperience} onChange={e=>setTeachingExperience(e.target.value)} placeholder="e.g. 2 years, private tutoring"/></label><label>Subjects / expertise<input required value={teacherExpertise} onChange={e=>setTeacherExpertise(e.target.value)} placeholder="Separate with commas"/></label></>:<><label>Sample lesson link<input type="url" value={sampleLessonUrl} onChange={e=>setSampleLessonUrl(e.target.value)} placeholder="YouTube or Google Drive link"/></label><label>Qualification evidence (PDF, JPG or PNG)<input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={e=>setVerificationFile(e.target.files?.[0]||null)}/></label>{verificationFile&&<small>{verificationFile.name} · {(verificationFile.size/1024/1024).toFixed(2)} MB</small>}<label>Short teaching biography<textarea rows={3} value={teacherBio} onChange={e=>setTeacherBio(e.target.value)}/></label><small>Provide either a sample lesson link or qualification evidence.</small></>}{error&&<p className="auth-error">{error}</p>}{teacherApplicationStep<2?<button type="button" className="auth-submit" onClick={()=>{if(teacherApplicationStep===0&&(!fullName.trim()||!phone.trim()||!teacherArea.trim())){setError("Complete your name, phone number and teaching area.");return;}if(teacherApplicationStep===1&&(!teacherQualification.trim()||!teachingExperience.trim()||!teacherExpertise.trim())){setError("Complete your qualification, experience and subjects.");return;}setError("");setTeacherApplicationStep(s=>s+1);}}>Continue →</button>:<div className="auth-step-actions"><button type="button" className="text-button" onClick={()=>setTeacherApplicationStep(1)}>← Back</button><button className="auth-submit" disabled={busy}>{busy?"Submitting…":"Submit teacher application"}</button></div>}</form><button className="text-button" onClick={signOut}>Sign out</button></section></main>;
  }
  if (!navigator.onLine && offlineAccount) return <div className="authenticated-app"><div className="account-strip">Offline access is active on this device.</div>{children}</div>;

  if (!navigator.onLine && !offlineAccount) {
    return <main className="auth-screen">
      <section className="auth-card">
        <div className="auth-brand"><div className="auth-brand-mark"><GraduationCap size={25}/></div><span>Scholar<span>Step</span></span></div>
        <h1>Connect before offline study</h1>
        <p className="auth-intro">You need to sign in while connected to the internet and download your learning materials first. Then you can return to ScholarStep offline on this device.</p>
      </section>
    </main>;
  }

  if (!portal) return <main className="auth-screen"><section className="auth-card"><div className="auth-brand"><div className="auth-brand-mark"><GraduationCap size={25}/></div><span>Scholar<span>Step</span></span></div><div className="auth-eyebrow">YOUR LEARNING JOURNEY STARTS HERE</div><h1>Welcome to ScholarStep</h1><p className="auth-intro">Choose the portal that matches your account.</p><div className="portal-choice-grid"><button type="button" onClick={()=>{setPortal("student");setMode("login");setSignupStep(0);setError("");setMessage("");}}><BookOpen size={26}/><b>Student portal</b><small>Practise CBT, learn and track your progress.</small><span>Student login <LogIn size={14}/></span></button><button type="button" onClick={()=>{setPortal("teacher");setMode("login");setSignupStep(0);setError("");setMessage("");}}><Presentation size={26}/><b>Teacher portal</b><small>Manage courses, lessons and student learning.</small><span>Teacher login <LogIn size={14}/></span></button></div><p className="auth-footnote">Administrators use their authorised account through the secure sign-in process.</p></section></main>;

  return <main className="auth-screen">
    <section className="auth-card">
      <div className="auth-brand"><div className="auth-brand-mark"><GraduationCap size={25}/></div><span>Scholar<span>Step</span></span></div>
      <div className="auth-eyebrow">{portal === "teacher" ? "TEACHER PORTAL" : "STUDENT PORTAL"}</div>
      <h1>{phoneOtpPending ? "Verify your phone number" : mode === "signup" ? (portal === "teacher" ? "Create your teacher account" : "Create your student account") : mode === "forgot" ? "Reset your password" : mode === "reset" ? "Choose a new password" : "Welcome back"}</h1>
      <p className="auth-intro">{phoneOtpPending ? "Enter the 6-digit code sent to your phone. You will stay on this page." : mode === "signup" ? (portal === "teacher" ? "Apply to teach on ScholarStep. Your dashboard opens after approval." : "Join ScholarStep and prepare for your next big step.") : mode === "forgot" ? "Enter the email address linked to your account." : mode === "reset" ? "Create a new password for your account." : "Sign in to your " + portal + " workspace."}</p>
      {!phoneOtpPending && <div className="auth-tabs">
        <button type="button" className={mode === "signup" ? "selected" : ""} onClick={() => { setMode("signup"); setSignupStep(0); setPhoneOtpPending(false); setError(""); setMessage(""); }}><UserPlus size={16}/> Create account</button>
        <button type="button" className={mode === "login" ? "selected" : ""} onClick={() => { setMode("login"); setPhoneOtpPending(false); setError(""); setMessage(""); }}><LogIn size={16}/> Sign in</button>
      </div>}
      {mode === "signup" && !phoneOtpPending && <div className="auth-stepper" aria-label="Registration progress">
        <div className="auth-stepper-heading"><b>Registration · Step {signupStep+1} of 3</b><span>{["Personal details","Learning / teaching","Secure login"][signupStep]}</span></div>
        <div className="auth-stepper-track">{[0,1,2].map(step=><span key={step} className={step<=signupStep?"active":""}/>)}</div>
      </div>}
      <form onSubmit={handleSubmit} className="auth-form">
        {mode === "signup" && !phoneOtpPending && signupStep === 0 && <>
          <label>Full name<input autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Enter your full name" required /></label>
          <label>{portal === "teacher" ? "Phone number" : "Phone number (optional)"}<input type="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+2348012345678" required={portal==="teacher"}/></label>
          <p className="auth-footnote">Account recovery will use your verified email, not guessable personal questions.</p>
        </>}
        {mode === "signup" && !phoneOtpPending && signupStep === 1 && (portal === "student" ? <>
          <label>Education level<select value={educationLevel} onChange={e => { setEducationLevel(e.target.value); setClassLevel(e.target.value === "Junior Secondary" ? "JSS1" : "SS1"); }}><option>UTME Candidate</option><option>Junior Secondary</option><option>Senior Secondary</option><option>Undergraduate</option><option>Other</option></select></label>
          {(educationLevel === "Junior Secondary" || educationLevel === "Senior Secondary") && <label>Current class<select value={classLevel} onChange={e => setClassLevel(e.target.value)}>{(educationLevel === "Junior Secondary" ? ["JSS1","JSS2","JSS3"] : ["SS1","SS2","SS3"]).map(item => <option key={item}>{item}</option>)}</select></label>}
          {(educationLevel === "Senior Secondary" || educationLevel === "Junior Secondary") && <label>Student category<select value={studentStream} onChange={e=>setStudentStream(e.target.value)}><option>Science</option><option>Social Science</option><option>Commercial</option></select><small>This helps ScholarStep recommend relevant WAEC and NECO subjects and courses.</small></label>}
          <label>Learning goal<select value={learningGoals[0] || "UTME preparation"} onChange={e => setLearningGoals([e.target.value])}><option>UTME preparation</option><option>WAEC preparation</option><option>NECO preparation</option><option>School subjects</option><option>University learning</option></select></label>
          <label>Subjects you are interested in (optional)<input value={subjectsOfInterest} onChange={e => setSubjectsOfInterest(e.target.value)} placeholder="e.g. Mathematics, Biology, English"/></label>
        </> : <>
          <label>Teaching area<input required value={teacherArea} onChange={e=>setTeacherArea(e.target.value)} placeholder="e.g. Mathematics"/></label>
          <label>Qualification<input required value={teacherQualification} onChange={e=>setTeacherQualification(e.target.value)} placeholder="Your relevant qualification"/></label>
          <label>Subjects / expertise<input required value={teacherExpertise} onChange={e=>setTeacherExpertise(e.target.value)} placeholder="Separate with commas"/></label>
          <label>Short teaching biography<textarea rows={3} value={teacherBio} onChange={e=>setTeacherBio(e.target.value)} placeholder="Briefly describe your teaching experience"/></label>
          <p className="auth-footnote">Teacher accounts remain restricted until an administrator approves the application.</p>
        </>)}
        {mode === "signup" && !phoneOtpPending && signupStep === 2 && <>
          <div className="auth-tabs"><button type="button" className={loginMethod==="email"?"selected":""} onClick={()=>{setLoginMethod("email");setError("");}}>Email</button><button type="button" className={loginMethod==="phone"?"selected":""} onClick={()=>{setLoginMethod("phone");setError("");}}>Phone number</button></div>
          {loginMethod==="email" ? <label>Email address<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required /></label> : <label>Phone number<input type="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+2348012345678" required /></label>}
          <label>Create password<input type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 10 characters" minLength={10} required /></label>
          <label>Confirm password<input type="password" autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Enter the same password" minLength={10} required /></label>
          <small>Use at least 10 characters, including uppercase, lowercase and a number.</small>
        </>}
        {mode !== "signup" && mode !== "reset" && mode !== "forgot" && <>
          <div className="auth-tabs"><button type="button" className={loginMethod==="email"?"selected":""} onClick={()=>{setLoginMethod("email");setError("");}}>Email</button><button type="button" className={loginMethod==="phone"?"selected":""} onClick={()=>{setLoginMethod("phone");setError("");}}>Phone number</button></div>
          {loginMethod==="email" ? <label>Email address<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required /></label> : <label>Phone number<input type="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+2348012345678" required /></label>}
          <label>Password<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Your password" required /></label>
        </>}
        {mode === "forgot" && <label>Email address<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" required /></label>}
        {mode === "reset" && <label>New password<input type="password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="At least 8 characters" minLength={8} required /></label>}
        {mode === "login" && loginMethod==="email" && <button type="button" className="text-button" onClick={() => { setMode("forgot"); setLoginMethod("email"); setError(""); setMessage(""); }}>Forgot password?</button>}
        {mode === "forgot" && <button type="button" className="text-button" onClick={() => { setMode("login"); setError(""); setMessage(""); }}>Back to sign in</button>}
        {mode === "reset" && <button type="button" className="text-button" onClick={() => { setMode("login"); setError(""); setMessage(""); }}>Back to sign in</button>}
        {phoneOtpPending && <section className="auth-otp-step"><h2>Verify your phone number</h2><p>Enter the 6-digit code sent by SMS to <b>{phone}</b>. You will stay on this page. After verification, your account will open automatically.</p><label>6-digit verification code<input inputMode="numeric" autoComplete="one-time-code" value={phoneOtp} onChange={e=>setPhoneOtp(e.target.value.replace(/\D/g,"").slice(0,6))} placeholder="000000" maxLength={6} required /></label><button type="button" className="auth-submit" disabled={busy||phoneOtp.length!==6} onClick={verifyPhoneOtp}>{busy?"Verifying…":"Verify and continue"}</button><button type="button" className="text-button" onClick={()=>{setPhoneOtpPending(false);setPhoneOtp("");setMessage("You can check the phone number and try registration again.");}}>Change phone number</button></section>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        {message && <p className="auth-message" role="status">{message}</p>}
        {mode === "signup" && !phoneOtpPending && <div className="auth-step-actions">
          {signupStep>0 && <button type="button" className="text-button" onClick={()=>{setSignupStep(s=>s-1);setError("");}}>← Back</button>}
          {signupStep<2 ? <button type="button" className="auth-submit" onClick={()=>{setError("");if(signupStep===0&&(!fullName.trim()||(portal==="teacher"&&!phone.trim()))){setError("Please complete the required personal details.");return;}if(signupStep===1&&portal==="teacher"&&(!teacherArea.trim()||!teacherQualification.trim()||!teacherExpertise.trim())){setError("Please complete your teaching area, qualification and subjects.");return;}setSignupStep(s=>s+1);}}>Continue →</button> : <button className="auth-submit" type="submit" disabled={busy}>{busy?"Please wait...":"Create my account"}</button>}
        </div>}
        {mode !== "signup" && !phoneOtpPending && <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Please wait..." : mode === "forgot" ? "Send reset link" : mode === "reset" ? "Save new password" : "Sign in to ScholarStep"}</button>}
      </form>
      <button type="button" className="text-button" onClick={()=>{setPortal(null);setMode("login");setError("");setMessage("");}}>← Change portal</button>
      {portal === "student" && mode !== "forgot" && mode !== "reset" && !phoneOtpPending && <div className="auth-google-wrap"><div className="auth-divider"><span>or continue with</span></div><button type="button" className="auth-google-button" onClick={()=>void signInWithGoogle()} disabled={busy}><span className="auth-google-mark">G</span>Continue with Google</button></div>}
      <p className="auth-footnote">Your account details are private. Never share your password. You can use any email address, not only Gmail. Phone registration requires an SMS provider to be configured; Nigeria (+234) is selected by default.</p>
    </section>
  </main>;
}
