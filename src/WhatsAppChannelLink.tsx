import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { supabase } from "./lib/supabase";
export default function WhatsAppChannelLink(){
 const [url,setUrl]=useState("");
 useEffect(()=>{let live=true;(async()=>{if(!supabase)return;const {data}=await supabase.rpc("get_scholarstep_whatsapp_channel");if(live&&typeof data==="string")setUrl(data)})();return()=>{live=false}},[]);
 if(!url)return null;
 return <a className="sc-whatsapp-channel-link" href={url} target="_blank" rel="noopener noreferrer"><MessageCircle size={17}/> Join the ScholarStep WhatsApp Channel</a>;
}
