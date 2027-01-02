import { FormEvent, useEffect, useMemo, useState } from "react";
import { MessageCircle, Star, ThumbsUp, ThumbsDown } from "lucide-react";
import { supabase } from "./lib/supabase";
import "./course-feedback.css";

type CommentRow={id:string;body:string;created_at:string;user_id:string};
type RatingRow={id:string;rating:number;review:string;created_at:string;course_id:string;student_id:string};
type ReactionRow={reaction:number};

export default function CourseFeedback({courseId,lessonId,userId,enrolled,isTeacher,courseCompleted,showCourseFeedback=true,showLessonDiscussion=true}:{courseId:string;lessonId?:string;userId:string;enrolled:boolean;isTeacher:boolean;courseCompleted:boolean;showCourseFeedback?:boolean;showLessonDiscussion?:boolean}){
 const [likeCount,setLikeCount]=useState(0),[liked,setLiked]=useState(false),[comments,setComments]=useState<CommentRow[]>([]),[comment,setComment]=useState("");
 const [ratings,setRatings]=useState<RatingRow[]>([]),[myRating,setMyRating]=useState<RatingRow|null>(null),[rating,setRating]=useState(5),[reviewText,setReviewText]=useState("");
 const [upCount,setUpCount]=useState(0),[downCount,setDownCount]=useState(0),[myReaction,setMyReaction]=useState<number|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const canComment=enrolled||isTeacher;
 const canRate=enrolled&&courseCompleted&&!isTeacher;
 async function load(){
  if(!supabase||!userId)return;
  const [allRatings,ownRating,reactions]=await Promise.all([
   supabase.from("course_ratings").select("id,rating,review,created_at,course_id,student_id").eq("course_id",courseId).order("created_at",{ascending:false}).limit(100),
   supabase.from("course_ratings").select("id,rating,review,created_at,course_id,student_id").eq("course_id",courseId).eq("student_id",userId).maybeSingle(),
   supabase.from("course_reactions").select("reaction,student_id").eq("course_id",courseId)
  ]);
  if(!allRatings.error)setRatings((allRatings.data||[]) as RatingRow[]);
  if(!ownRating.error&&ownRating.data){const row=ownRating.data as RatingRow;setMyRating(row);setRating(row.rating);setReviewText(row.review||"");}
  if(!reactions.error){const rows=(reactions.data||[]) as (ReactionRow&{student_id:string})[];setUpCount(rows.filter(x=>x.reaction===1).length);setDownCount(rows.filter(x=>x.reaction===-1).length);setMyReaction(rows.find(x=>x.student_id===userId)?.reaction??null);}
  if(lessonId){
   const [count,own,rows]=await Promise.all([
    supabase.from("course_lesson_likes").select("id",{count:"exact",head:true}).eq("lesson_id",lessonId),
    supabase.from("course_lesson_likes").select("id").eq("lesson_id",lessonId).eq("user_id",userId).maybeSingle(),
    supabase.from("course_lesson_comments").select("id,body,created_at,user_id").eq("lesson_id",lessonId).eq("visible",true).order("created_at",{ascending:true}).limit(50)
   ]);
   if(!count.error)setLikeCount(count.count||0);if(!own.error)setLiked(!!own.data);if(!rows.error)setComments((rows.data||[]) as CommentRow[]);
  }
 }
 useEffect(()=>{setMyRating(null);setMyReaction(null);void load()},[courseId,lessonId,userId]);
 const average=useMemo(()=>ratings.length?ratings.reduce((sum,r)=>sum+r.rating,0)/ratings.length:0,[ratings]);
 async function vote(value:number){if(!supabase||!canRate||busy)return;setBusy(true);setError("");let result;if(myReaction===value)result=await supabase.from("course_reactions").delete().eq("course_id",courseId).eq("student_id",userId);else result=myReaction===null?await supabase.from("course_reactions").insert({course_id:courseId,student_id:userId,reaction:value}):await supabase.from("course_reactions").update({reaction:value,updated_at:new Date().toISOString()}).eq("course_id",courseId).eq("student_id",userId);if(result.error)setError(result.error.message);else await load();setBusy(false)}
 async function toggleLike(){if(!supabase||!lessonId||!enrolled||busy)return;setBusy(true);setError("");const result=liked?await supabase.from("course_lesson_likes").delete().eq("lesson_id",lessonId).eq("user_id",userId):await supabase.from("course_lesson_likes").insert({lesson_id:lessonId,user_id:userId});if(result.error)setError(result.error.message);else{setLiked(!liked);setLikeCount(n=>Math.max(0,n+(liked?-1:1)))}setBusy(false)}
 async function postComment(e:FormEvent){e.preventDefault();if(!supabase||!lessonId||!comment.trim()||!canComment)return;setBusy(true);setError("");const {error:e2}=await supabase.from("course_lesson_comments").insert({lesson_id:lessonId,user_id:userId,body:comment.trim()});if(e2)setError(e2.message);else{setComment("");await load()}setBusy(false)}
 async function saveRating(e:FormEvent){e.preventDefault();if(!supabase||!canRate)return;setBusy(true);setError("");const payload={course_id:courseId,student_id:userId,rating,review:reviewText.trim()};const {data,error:e2}=await supabase.from("course_ratings").upsert(payload,{onConflict:"course_id,student_id"}).select("id,rating,review,created_at,course_id,student_id").single();if(e2)setError(e2.message);else{setMyRating(data as RatingRow);await load()}setBusy(false)}
 return <section className="sc-feedback">
  {showCourseFeedback&&<><div className="sc-feedback-rating"><div><small>COURSE RATING</small><strong>{average?average.toFixed(1):"New"}</strong><span>{ratings.length} student rating{ratings.length===1?"":"s"}</span></div><div className="sc-feedback-stars" aria-label={average?average.toFixed(1)+" out of 5 stars":"No ratings yet"}>{[1,2,3,4,5].map(n=><Star key={n} size={17} fill={n<=Math.round(average)?"currentColor":"none"}/>)}</div></div>
  <div className="sc-course-vote"><span>Was this course helpful?</span><button type="button" disabled={busy||!canRate} className={myReaction===1?"selected":""} onClick={()=>void vote(1)}><ThumbsUp size={17}/> Helpful · {upCount}</button><button type="button" disabled={busy||!canRate} className={myReaction===-1?"selected":""} onClick={()=>void vote(-1)}><ThumbsDown size={17}/> Not helpful · {downCount}</button></div>
  {!canRate&&!isTeacher&&<p className="sc-feedback-lock">Complete every published lesson in this course to unlock your rating and helpfulness vote.</p>}
  {canRate&&<form className="sc-feedback-review" onSubmit={saveRating}><h4>{myRating?"Update your course rating":"Rate this course"}</h4><div className="sc-feedback-rate-pick">{[1,2,3,4,5].map(n=><button key={n} type="button" aria-label={n+" stars"} onClick={()=>setRating(n)}><Star size={22} fill={n<=rating?"currentColor":"none"}/></button>)}</div><textarea value={reviewText} onChange={e=>setReviewText(e.target.value)} maxLength={800} rows={3} placeholder="Optional: share what you found useful about this course."/><button disabled={busy}>{busy?"Saving…":myRating?"Update rating":"Submit rating"}</button><small>One rating per student for this course. You can update it later.</small></form>}
  {!!ratings.length&&<div className="sc-feedback-review-list"><h4>Recent course feedback</h4>{ratings.slice(0,4).map(row=><article key={row.id}><span>{[1,2,3,4,5].map(n=><Star key={n} size={12} fill={n<=row.rating?"currentColor":"none"}/>)}</span>{row.review&&<p>{row.review}</p>}<small>Student course rating · {new Date(row.created_at).toLocaleDateString()}</small></article>)}</div>}</>}
  {showLessonDiscussion&&lessonId&&<div className="sc-feedback-lessons"><div className="sc-feedback-head"><h4>Lesson discussion</h4><button type="button" disabled={!enrolled||busy} onClick={()=>void toggleLike()} className={liked?"liked":""}><ThumbsUp size={16}/>{liked?"Liked":"Like"} · {likeCount}</button></div><div className="sc-feedback-comments">{comments.map(row=><article key={row.id}><p>{row.body}</p><small>{new Date(row.created_at).toLocaleString()}</small></article>)}{!comments.length&&<p className="sc-feedback-empty">No comments yet. Start a helpful discussion about this lesson.</p>}</div>{canComment&&<form onSubmit={postComment}><input value={comment} onChange={e=>setComment(e.target.value)} maxLength={1200} minLength={2} placeholder="Ask a question or share a helpful comment…"/><button disabled={busy||comment.trim().length<2}><MessageCircle size={15}/> Comment</button></form>}</div>}
  {error&&<p className="sc-feedback-error">{error}</p>}
 </section>
}
