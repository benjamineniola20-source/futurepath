import { useEffect, useState, type ReactNode } from "react";
import { Facebook, MessageCircle, Phone, Send } from "lucide-react";
import { supabase } from "./lib/supabase";

type Contacts = { display_name:string; phone:string; whatsapp_number:string; telegram_url:string; facebook_url:string };
export default function TeacherContactCard({teacherId}:{teacherId:string}) {
  const [contact,setContact]=useState<Contacts|null>(null);
  useEffect(()=>{let live=true;(async()=>{
    if(!supabase||!teacherId)return;
    const {data,error}=await supabase.rpc("get_public_teacher_contacts",{p_teacher_user_id:teacherId});
    if(live&&!error&&Array.isArray(data)&&data[0])setContact(data[0] as Contacts);
  })();return()=>{live=false}},[teacherId]);
  if(!contact)return null;
  const phone=(contact.phone||"").replace(/[^+0-9]/g,"");
  const whatsapp=(contact.whatsapp_number||contact.phone||"").replace(/[^0-9]/g,"");
  const links=[
    phone?{label:"Call teacher",href:"tel:"+phone,icon:<Phone size={16}/>}:null,
    whatsapp?{label:"WhatsApp",href:"https://wa.me/"+whatsapp,icon:<MessageCircle size={16}/>}:null,
    contact.telegram_url?{label:"Telegram",href:contact.telegram_url,icon:<Send size={16}/>}:null,
    contact.facebook_url?{label:"Facebook",href:contact.facebook_url,icon:<Facebook size={16}/>}:null
  ].filter(Boolean) as {label:string;href:string;icon:ReactNode}[];
  if(!links.length)return null;
  return <section className="sc-teacher-contact-card"><div><small>CONTACT YOUR TEACHER</small><h3>{contact.display_name||"Course teacher"}</h3><p>Choose an available contact channel for course questions and learning support.</p></div><div className="sc-teacher-contact-actions">{links.map(link=><a key={link.label} href={link.href} target={link.href.startsWith("http")?"_blank":undefined} rel="noopener noreferrer">{link.icon}{link.label}</a>)}</div></section>;
}
