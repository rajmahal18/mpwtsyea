'use client';
import {useEffect,useState} from 'react';
import {inboxBadgeLabel} from '@/lib/inbox';
import {usePathname} from 'next/navigation';

/** Lightweight, private unread-count indicator. It never downloads message content. */
export function InboxUnreadBadge({eventId}:{eventId:string}){
 const [count,setCount]=useState(0),pathname=usePathname();
 useEffect(()=>{
  let active=true,running=false;
  async function refresh(){
   if(running||document.visibilityState!=='visible')return;
   running=true;
   try{
    const response=await fetch(`/api/events/${eventId}/inbox?summary=1`,{cache:'no-store',credentials:'same-origin'});
    if(!response.ok)return;
    const result=await response.json() as {unreadCount?:unknown};
    if(active&&typeof result.unreadCount==='number'&&Number.isFinite(result.unreadCount))setCount(Math.max(0,Math.floor(result.unreadCount)));
   }catch{/* Keep the last known count when the network is temporarily unavailable. */}
   finally{running=false;}
  }
  const onVisibility=()=>{if(document.visibilityState==='visible')void refresh();};
  const onInboxUpdated=()=>void refresh();
  void refresh();
  const timer=pathname.endsWith('/inbox')?null:window.setInterval(()=>void refresh(),30000);
  window.addEventListener('focus',onVisibility);
  window.addEventListener('online',onVisibility);
  window.addEventListener('inbox-updated',onInboxUpdated);
  document.addEventListener('visibilitychange',onVisibility);
  return()=>{active=false;if(timer!==null)window.clearInterval(timer);window.removeEventListener('focus',onVisibility);window.removeEventListener('online',onVisibility);window.removeEventListener('inbox-updated',onInboxUpdated);document.removeEventListener('visibilitychange',onVisibility);};
 },[eventId,pathname]);
 const label=inboxBadgeLabel(count);
 return label?<span className="inbox-unread-badge" role="status" aria-live="polite" aria-label={`${count} unread ${count===1?'message':'messages'}`} title={`${count} unread ${count===1?'message':'messages'}`}>{label}</span>:null;
}
