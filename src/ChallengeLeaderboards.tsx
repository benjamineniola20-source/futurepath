import { useCallback, useEffect, useMemo, useState } from "react";
import { Trophy, RefreshCw, Medal, History, CalendarClock } from "lucide-react";
import { supabase } from "./lib/supabase";

type Challenge = { id:string; title:string; description:string; starts_at:string; ends_at:string; challenge_type:"weekly"|"grand_mock" };
type LeaderboardRow = { rank:number; student_name:string; points_earned:number; score_percent:number; duration_seconds:number };
type ChallengeBoard = { challenge:Challenge; rows:LeaderboardRow[] };

function challengeStatus(challenge:Challenge,now:number){const start=new Date(challenge.starts_at).getTime(),end=new Date(challenge.ends_at).getTime();return now<start?"upcoming":now<end?"active":"completed";}
function dateRange(challenge:Challenge){return new Date(challenge.starts_at).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"})+" – "+new Date(challenge.ends_at).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"});}

export default function ChallengeLeaderboards(){
 const [scope,setScope]=useState<"weekly"|"overall">("weekly");
 const [overallRows,setOverallRows]=useState<any[]>([]);
 const [currentBoard,setCurrentBoard]=useState<ChallengeBoard|null>(null);
 const [archive,setArchive]=useState<ChallengeBoard[]>([]);
 const [busy,setBusy]=useState(true),[error,setError]=useState("");
 const [lastUpdated,setLastUpdated]=useState<Date|null>(null);

 const load=useCallback(async()=>{
  if(!supabase)return;setBusy(true);setError("");
  try{
   const {data:challengeData,error:challengeError}=await supabase.from("special_challenges").select("id,title,description,starts_at,ends_at,challenge_type").or("published.eq.true,ends_at.lte."+new Date().toISOString()).eq("challenge_type","weekly").order("starts_at",{ascending:false}).limit(40);
   if(challengeError)throw challengeError;
   const challenges=(challengeData||[]) as Challenge[],now=Date.now();
   const active=challenges.find(c=>challengeStatus(c,now)==="active");
   const upcoming=[...challenges].filter(c=>challengeStatus(c,now)==="upcoming").sort((a,b)=>new Date(a.starts_at).getTime()-new Date(b.starts_at).getTime())[0];
   const latestCompleted=challenges.find(c=>challengeStatus(c,now)==="completed");
   const selected=active||upcoming||latestCompleted||null;
   const getBoard=async(challenge:Challenge):Promise<ChallengeBoard>=>{
    const {data,error:boardError}=await supabase!.rpc("get_special_challenge_leaderboard",{p_challenge_id:challenge.id});
    if(boardError)throw boardError;return {challenge,rows:(data||[]) as LeaderboardRow[]};
   };
   if(selected){
    setCurrentBoard(await getBoard(selected));
    const completed=challenges.filter(c=>c.id!==selected.id&&challengeStatus(c,now)==="completed").sort((a,b)=>new Date(b.ends_at).getTime()-new Date(a.ends_at).getTime()).slice(0,12);
    setArchive(await Promise.all(completed.map(getBoard)));
   }else{setCurrentBoard(null);setArchive([]);}
   const {data:overallData,error:overallError}=await supabase.rpc("get_scholarstep_points_leaderboard",{p_scope:"overall"});
   if(overallError)throw overallError;setOverallRows(overallData||[]);setLastUpdated(new Date());
  }catch(err){setError(err instanceof Error?err.message:"Could not load the competition leaderboard.");}
  finally{setBusy(false);}
 },[]);

 useEffect(()=>{void load();const timer=window.setInterval(()=>{void load();},30000);return()=>window.clearInterval(timer);},[load]);
 const currentStatus=useMemo(()=>currentBoard?challengeStatus(currentBoard.challenge,Date.now()):null,[currentBoard,lastUpdated]);

 function renderRows(rows:LeaderboardRow[],empty:string,overall=false){
  if(!rows.length)return <p className="fp-empty">{empty}</p>;
  return <div className="fp-points-table-wrap"><table className="fp-points-table"><thead><tr><th>Rank</th><th>Student</th><th>Points</th>{!overall&&<th>Score</th>}</tr></thead><tbody>{rows.slice(0,20).map(row=><tr key={row.rank}><td><span className={row.rank<=3?"fp-rank-medal":""}>{row.rank<=3?<Medal size={16}/>:("#"+row.rank)}</span></td><td><strong>{row.student_name}</strong></td><td><strong>{Number(overall?(row as any).points:row.points_earned).toLocaleString()}</strong></td>{!overall&&<td>{Number(row.score_percent).toFixed(1)}%</td>}</tr>)}</tbody></table></div>;
 }

 return <section className="fp-admin-panel fp-points-leaderboard">
  <div className="fp-admin-panel-head"><div><small>STUDENT ACHIEVEMENTS</small><h2><Trophy size={20}/> Points leaderboard</h2><p>Each Weekly Challenge has its own leaderboard. Previous weekly winners remain in the results archive.</p></div><button className="fp-secondary" type="button" onClick={()=>void load()} disabled={busy} aria-label="Refresh leaderboard"><RefreshCw size={16}/> Refresh</button></div>
  <div className="fp-university-tabs" role="tablist" aria-label="Leaderboard period"><button type="button" role="tab" aria-selected={scope==="weekly"} className={scope==="weekly"?"active":""} onClick={()=>setScope("weekly")}>Weekly challenge</button><button type="button" role="tab" aria-selected={scope==="overall"} className={scope==="overall"?"active":""} onClick={()=>setScope("overall")}>Overall</button></div>
  {lastUpdated&&<p className="fp-muted">Automatically refreshes every 30 seconds · Updated {lastUpdated.toLocaleTimeString()}</p>}
  {busy&&!lastUpdated?<p className="fp-empty">Loading leaderboard…</p>:error?<p className="fp-alert error">{error}</p>:scope==="overall"?<>{renderRows(overallRows,"No competition points have been earned yet.",true)}<p className="fp-muted">Overall points accumulate across all submitted Weekly Challenges and Grand Finals. They do not reset when a new week begins.</p></>:<>
   {currentBoard?<article className="fp-weekly-current"><div className="fp-weekly-current-head"><div><small>{currentStatus==="active"?"LIVE WEEKLY CHALLENGE":currentStatus==="upcoming"?"NEXT WEEKLY CHALLENGE":"LATEST COMPLETED WEEKLY CHALLENGE"}</small><h3>{currentBoard.challenge.title}</h3><p>{currentBoard.challenge.description}</p></div><span className={"fp-weekly-status "+(currentStatus||"")}>{currentStatus==="active"?"Live":currentStatus==="upcoming"?"Upcoming":"Completed"}</span></div><p className="fp-weekly-dates"><CalendarClock size={15}/> {dateRange(currentBoard.challenge)}</p>{renderRows(currentBoard.rows,"No students have submitted this Weekly Challenge yet.")}</article>:<p className="fp-empty">No Weekly Challenge has been published yet. The leaderboard will appear when the first challenge is scheduled.</p>}
   {!!archive.length&&<div className="fp-weekly-archive"><h3><History size={17}/> Previous weekly results</h3><p>Past winners and results are retained when the next challenge begins.</p>{archive.map(board=><details key={board.challenge.id} className="fp-weekly-archive-item"><summary><span><b>{board.challenge.title}</b><small>{dateRange(board.challenge)}</small></span><strong>{board.rows[0]?"Winner: "+board.rows[0].student_name:"No submitted entries"}</strong></summary>{renderRows(board.rows,"No submitted entries for this challenge.")}</details>)}</div>}
  </>}
 </section>;
}
