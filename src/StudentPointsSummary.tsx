import { useCallback, useEffect, useState } from "react";
import { Activity, BookOpen, RefreshCw, Sparkles, Trophy, Users } from "lucide-react";
import { supabase } from "./lib/supabase";

type PointsActivity = {
  category: "academic" | "general" | "competition";
  points: number;
  activity_type: string;
  description: string;
  created_at: string;
};
type PointsSummary = {
  academic_points: number;
  general_points: number;
  competition_points: number;
  weekly_competition_points: number;
  weekly_challenge_title?: string | null;
  weekly_challenge_ends_at?: string | null;
  lifetime_points: number;
  activity: PointsActivity[];
};

const emptySummary: PointsSummary = {
  academic_points: 0,
  general_points: 0,
  competition_points: 0,
  weekly_competition_points: 0,
  weekly_challenge_title: null,
  weekly_challenge_ends_at: null,
  lifetime_points: 0,
  activity: []
};

export default function StudentPointsSummary({ userId }: { userId: string }) {
  const [summary, setSummary] = useState<PointsSummary>(emptySummary);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!supabase || !userId) {
      setSummary(emptySummary);
      setBusy(false);
      return;
    }
    setBusy(true);
    setError("");
    const { data, error: requestError } = await supabase.rpc("get_student_points_summary");
    if (requestError) {
      setError(requestError.message);
    } else if (data) {
      setSummary({
        academic_points: Number(data.academic_points || 0),
        general_points: Number(data.general_points || 0),
        competition_points: Number(data.competition_points || 0),
        weekly_competition_points: Number(data.weekly_competition_points || 0),
        weekly_challenge_title: data.weekly_challenge_title || null,
        weekly_challenge_ends_at: data.weekly_challenge_ends_at || null,
        lifetime_points: Number(data.lifetime_points || 0),
        activity: Array.isArray(data.activity) ? data.activity : []
      });
    }
    setBusy(false);
  }, [userId]);

  useEffect(() => { void load(); }, [load]);

  return (
    <section className="fp-points-summary" aria-label="Your ScholarStep points">
      <div className="fp-points-summary-head">
        <div>
          <small>YOUR SCHOLARSTEP REWARDS</small>
          <h2><Sparkles size={19} /> Points overview</h2>
          <p>Points recognise your learning and participation. Competition points remain separate from your everyday progress.</p>
        </div>
        <button type="button" className="fp-secondary" onClick={() => void load()} disabled={busy} aria-label="Refresh points">
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      <div className="fp-points-total">
        <span>Lifetime points</span>
        <strong>{summary.lifetime_points.toLocaleString()}</strong>
        <small>Academic + General + Competition</small>
      </div>

      <div className="fp-points-balance-grid">
        <article>
          <span className="fp-points-icon academic"><BookOpen size={18} /></span>
          <small>Academic points</small>
          <strong>{summary.academic_points.toLocaleString()}</strong>
          <p>CBT practice and completed course lessons</p>
        </article>
        <article>
          <span className="fp-points-icon general"><Users size={18} /></span>
          <small>General points</small>
          <strong>{summary.general_points.toLocaleString()}</strong>
          <p>Following teachers, course enrolment and reviews</p>
        </article>
        <article>
          <span className="fp-points-icon competition"><Trophy size={18} /></span>
          <small>Competition points</small>
          <strong>{summary.competition_points.toLocaleString()}</strong>
          <p>Weekly Challenges and Grand Finals</p>
          <em>{summary.weekly_challenge_title ? `${summary.weekly_competition_points.toLocaleString()} points · ${summary.weekly_challenge_title}` : "No Weekly Challenge has started yet"}</em>
        </article>
      </div>

      <div className="fp-points-rules">
        <Activity size={16} />
        <p>Academic points are capped at 50 per day and general points at 20 per day. Each eligible activity can earn points only once. Classroom assessments do not add competition points.</p>
      </div>

      <div className="fp-points-history">
        <div className="fp-points-history-heading">
          <div><h3>Recent points activity</h3><p>See what earned your points.</p></div>
        </div>
        {busy ? <p className="fp-empty">Loading your points…</p> :
          error ? <p className="fp-alert error">{error}</p> :
          summary.activity.length ? summary.activity.map((item, index) => (
            <article key={item.activity_type + item.created_at + index}>
              <span className={"fp-points-history-icon " + item.category}>
                {item.category === "academic" ? <BookOpen size={16} /> : item.category === "general" ? <Users size={16} /> : <Trophy size={16} />}
              </span>
              <div><b>{item.description}</b><small>{new Date(item.created_at).toLocaleString()}</small></div>
              <strong>+{Number(item.points).toLocaleString()}</strong>
            </article>
          )) : <p className="fp-empty">Your points activity will appear here as you complete eligible learning and participation activities.</p>
        }
      </div>
    </section>
  );
}
