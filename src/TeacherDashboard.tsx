import { useEffect, useState } from "react";
import { GraduationCap, LogOut } from "lucide-react";
import LearningCentre from "./LearningCentre";
import "./learning-centre.css";

type Props = { onSignOut: () => void; displayName?: string };

export default function TeacherDashboard({ onSignOut, displayName = "Teacher" }: Props) {
  const [isOnline, setIsOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  useEffect(() => {
    const online = () => setIsOnline(true);
    const offline = () => setIsOnline(false);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => { window.removeEventListener("online", online); window.removeEventListener("offline", offline); };
  }, []);
  return <div className="teacher-portal-shell">
    <header className="teacher-portal-bar">
      <div className="teacher-portal-brand"><span><GraduationCap size={22}/></span><b>ScholarStep <small>TEACHER PORTAL</small></b></div>
      <div className="teacher-portal-user"><span>{displayName}</span><button onClick={onSignOut}><LogOut size={15}/> Sign out</button></div>
    </header>
    <main className="teacher-portal-content">
      <div className="teacher-portal-welcome"><small>YOUR TEACHING SPACE</small><h1>Welcome, {displayName.split(" ")[0]}.</h1><p>Manage courses, lessons, learning materials, assignments, quizzes and live classes from one workspace.</p><span className={isOnline ? "teacher-portal-online" : "teacher-portal-offline"}>{isOnline ? "Connected" : "Offline · teaching changes need internet"}</span></div>
      <LearningCentre profile={{ full_name: displayName, role: "teacher" }} isOnline={isOnline} initialTab="teach"/>
    </main>
  </div>;
}
