import { useEffect, useState } from "react";
import { Trophy, RefreshCw, Medal } from "lucide-react";
import { supabase } from "./lib/supabase";

type LeaderboardRow = {
  rank: number;
  student_name: string;
  points: number;
  weekly_points: number;
  weekly_challenges_completed: number;
  grand_finals_completed: number;
};

export default function ChallengeLeaderboards() {
  const [scope, setScope] = useState<"weekly" | "overall">("overall");
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  async function load(nextScope = scope) {
    if (!supabase) return;
    setBusy(true);
    setError("");
    const { data, error: requestError } = await supabase.rpc(
      "get_scholarstep_points_leaderboard",
      { p_scope: nextScope }
    );
    if (requestError) {
      setError(requestError.message);
      setRows([]);
    } else {
      setRows((data || []) as LeaderboardRow[]);
    }
    setBusy(false);
  }

  useEffect(() => { void load(scope); }, [scope]);

  return (
    <section className="fp-admin-panel fp-points-leaderboard">
      <div className="fp-admin-panel-head">
        <div>
          <small>STUDENT ACHIEVEMENTS</small>
          <h2><Trophy size={20} /> Points leaderboard</h2>
          <p>Only Weekly Challenges and Grand Final examinations earn these points. Teacher-created classroom assessments do not count.</p>
        </div>
        <button className="fp-secondary" type="button" onClick={() => void load()} disabled={busy} aria-label="Refresh leaderboard">
          <RefreshCw size={16} /> Refresh
        </button>
      </div>
      <div className="fp-university-tabs" role="tablist" aria-label="Leaderboard period">
        <button type="button" role="tab" aria-selected={scope === "weekly"} className={scope === "weekly" ? "active" : ""} onClick={() => setScope("weekly")}>This week</button>
        <button type="button" role="tab" aria-selected={scope === "overall"} className={scope === "overall" ? "active" : ""} onClick={() => setScope("overall")}>Overall</button>
      </div>
      {scope === "overall" && <p className="fp-muted">Overall points accumulate across completed weekly challenges and Grand Finals. They never reset when a new week begins.</p>}
      {scope === "weekly" && <p className="fp-muted">Weekly points cover challenges submitted during the current Monday–Sunday week. The overall total is kept separately.</p>}
      {busy ? <p className="fp-empty">Loading leaderboard…</p> : error ? <p className="fp-alert error">{error}</p> : !rows.length ? <p className="fp-empty">No points have been earned in this period yet.</p> : (
        <div className="fp-points-table-wrap">
          <table className="fp-points-table">
            <thead><tr><th>Rank</th><th>Student</th><th>{scope === "weekly" ? "Weekly points" : "Total points"}</th>{scope === "overall" && <th>This week</th>}</tr></thead>
            <tbody>{rows.slice(0, 20).map((row) => (
              <tr key={row.rank}>
                <td><span className={row.rank <= 3 ? "fp-rank-medal" : ""}>{row.rank <= 3 ? <Medal size={16} /> : "#" + row.rank}</span></td>
                <td><strong>{row.student_name}</strong>{scope === "overall" && <small className="fp-points-subline">{row.weekly_challenges_completed} weekly challenges · {row.grand_finals_completed} Grand Finals</small>}</td>
                <td><strong>{Number(row.points).toLocaleString()}</strong></td>
                {scope === "overall" && <td>{Number(row.weekly_points).toLocaleString()}</td>}
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
