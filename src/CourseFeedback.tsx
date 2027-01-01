import { FormEvent, useEffect, useMemo, useState } from "react";
import { MessageCircle, Star, ThumbsUp, UserPlus, UserCheck } from "lucide-react";
import { supabase } from "./lib/supabase";
import "./course-feedback.css";

type CommentRow={id:string;body:string;created_at:string;user_id:string};
type ReviewRow={id:string;rating:number;review:string;created_at:string;course_id:string;student_id:string};

export default function CourseFeedback({courseId,lessonId,teacherId,userId,enrolled,isTeacher}:{courseId:string;lessonId?:string;teacherId:string;userId:string;enrolled:boolean;isTeacher:boolean}){
 const [likeCount,setLikeCount]=useState(0),[liked,setLiked]=useState(false),[comments,setComments]=useState<CommentRow[]>([]),[comment,setComment]=useState("");
 const [reviews,setReviews]=useState<ReviewRow[]>([]),[myReview,setMyReview]=useState<ReviewRow|null>(null),[rating,setRating]=useState(5),[reviewText,setReviewText]=useState("");
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const [following,setFollowing]=useState(false);
 const canComment=enrolled||isTeacher;
 async function load(){
  if(!supabase||!userId)return;
  if(lessonId){
   const [count,own,rows]=await Promise.all([
    supabase.from("course_lesson_likes").select("id",{count:"exact",head:true}).eq("lesson_id",lessonId),
    supabase.from("course_lesson_likes").select("id").eq("lesson_id",lessonId).eq("user_id",userId).maybeSingle(),
    supabase.from("course_lesson_comments").select("id,body,created_at,user_id").eq("lesson_id",lessonId).eq("visible",true).order("created_at",{ascending:true}).limit(50)
   ]);
   if(!count.error)setLikeCount(count.count||0);
   if(!own.error)setLiked(!!own.data);
   if(!rows.error)setComments((rows.data||[]) as CommentRow[]);
  }
  const [all,ownReview,followRow]=await Promise.all([
   supabase.from("course_tutor_reviews").select("id,rating,review,created_at,course_id,student_id").eq("teacher_id",teacherId).order("created_at",{ascending:false}).limit(100),
   supabase.from("course_tutor_reviews").select("id,rating,review,created_at,course_id,student_id").eq("course_id",courseId).eq("student_id",userId).maybeSingle(),
   supabase.from("teacher_follows").select("id").eq("teacher_id",teacherId).eq("student_id",userId).maybeSingle()
  ]);
  if(!followRow.error)setFollowing(!!followRow.data);
  if(!all.error)setReviews((all.data||[]) as ReviewRow[]);
  if(!ownReview.error&&ownReview.data){const row=ownReview.data as ReviewRow;setMyReview(row);setRating(row.rating);setReviewText(row.review||"")}
 }
 useEffect(()=>{void load()},[courseId,lessonId,teacherId,userId]);
 const average=useMemo(()=>reviews.length?reviews.reduce((sum,r)=>sum+r.rating,0)/reviews.length:0,[reviews]);
 async function toggleLike(){if(!supabase||!lessonId||!enrolled||busy)return;setBusy(true);setError("");const result=liked?await supabase.from("course_lesson_likes").delete().eq("lesson_id",lessonId).eq("user_id",userId):await supabase.from("course_lesson_likes").insert({lesson_id:lessonId,user_id:userId});if(result.error)setError(result.error.message);else{setLiked(!liked);setLikeCount(n=>Math.max(0,n+(liked?-1:1)))}setBusy(false)}
 async function postComment(e:FormEvent){e.preventDefault();if(!supabase||!lessonId||!comment.trim()||!canComment)return;setBusy(true);setError("");const {error:e2}=await supabase.from("course_lesson_comments").insert({lesson_id:lessonId,user_id:userId,body:comment.trim()});if(e2)setError(e2.message);else{setComment("");await load()}setBusy(false)}
 async function toggleFollow(){if(!supabase||!userId||teacherId===userId||busy)return;setBusy(true);setError("");const result=following?await supabase.from("teacher_follows").delete().eq("teacher_id",teacherId).eq("student_id",userId):await supabase.from("teacher_follows").insert({teacher_id:teacherId,student_id:userId});if(result.error)setError(result.error.message);else{setFollowing(!following)}setBusy(false)}
 async function saveReview(e:FormEvent){e.preventDefault();if(!supabase||!enrolled||isTeacher)return;setBusy(true);setError("");const {data,error:e2}=await supabase.from("course_tutor_reviews").upsert({course_id:courseId,teacher_id:teacherId,student_id:userId,rating,review:reviewText.trim()},{onConflict:"course_id,student_id"}).select("id,rating,review,created_at,course_id,student_id").single();if(e2)setError(e2.message);else{setMyReview(data as ReviewRow);await load()}setBusy(false)}
 return <section className="sc-feedback">
  <div className="sc-feedback-rating"><div><small>TUTOR RATING</small><strong>{average?average.toFixed(1):"New"}</strong><span>{reviews.length} verified course review{reviews.length===1?"":"s"}</span></div><div className="sc-feedback-stars" aria-label={average?average.toFixed(1)+" out of 5 stars":"No ratings yet"}>{[1,2,3,4,5].map(n=><Star key={n} size={17} fill={n<=Math.round(average)?"currentColor":"none"}/>)}</div></div>
  {!isTeacher&&<button type="button" className="sc-feedback-follow" disabled={busy} onClick={()=>void toggleFollow()}>{following?<UserCheck size={16}/>:<UserPlus size={16}/>} {following?"Following tutor":"Follow tutor"}</button>}
  {lessonId&&<div className="sc-feedback-lessons"><div className="sc-feedback-head"><h4>Lesson discussion</h4><button type="button" disabled={!enrolled||busy} onClick={()=>void toggleLike()} className={liked?"liked":""}><ThumbsUp size={16}/>{liked?"Liked":"Like"} · {likeCount}</button></div><div className="sc-feedback-comments">{comments.map(row=><article key={row.id}><p>{row.body}</p><small>{new Date(row.created_at).toLocaleString()}</small></article>)}{!comments.length&&<p className="sc-feedback-empty">No comments yet. Start a helpful discussion about this lesson.</p>}</div>{canComment&&<form onSubmit={postComment}><input value={comment} onChange={e=>setComment(e.target.value)} maxLength={1200} minLength={2} placeholder="Ask a question or share a helpful comment…"/><button disabled={busy||comment.trim().length<2}><MessageCircle size={15}/> Comment</button></form>}</div>}
  {enrolled&&!isTeacher&&<form className="sc-feedback-review" onSubmit={saveReview}><h4>{myReview?"Update your tutor review":"Rate this tutor"}</h4><div className="sc-feedback-rate-pick">{[1,2,3,4,5].map(n=><button key={n} type="button" aria-label={n+" stars"} onClick={()=>setRating(n)}><Star size={22} fill={n<=rating?"currentColor":"none"}/></button>)}</div><textarea value={reviewText} onChange={e=>setReviewText(e.target.value)} maxLength={800} rows={3} placeholder="Optional: what helped you learn? Keep feedback respectful and specific."/><button disabled={busy}>{busy?"Saving…":myReview?"Update review":"Submit review"}</button><small>Only students enrolled in this course can review its tutor. One review per course.</small></form>}
  {error&&<p className="sc-feedback-error">{error}</p>}
  {!!reviews.length&&<div className="sc-feedback-review-list"><h4>Recent tutor feedback</h4>{reviews.slice(0,4).map(row=><article key={row.id}><span>{[1,2,3,4,5].map(n=><Star key={n} size={12} fill={n<=row.rating?"currentColor":"none"}/>)}</span>{row.review&&<p>{row.review}</p>}<small>Verified course review · {new Date(row.created_at).toLocaleDateString()}</small></article>)}</div>}
 </section>
}
