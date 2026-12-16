'use client';
import {useEffect,useState} from 'react';
import {usePathname} from 'next/navigation';
import {inboxBadgeLabel} from '@/lib/inbox';
import {useScreenPreview} from './ScreenPreviewContext';
export function CommsUnreadBadge({eventId,inline=false}:{eventId:string;inline?:boolean}){
 const [count,setCount]=useState(0),path=usePathname(),preview=useScreenPreview();
 useEffect(()=>{
  if(preview)return;
  let active=true,running=false,queued=false;
  const controller=new AbortController();
  async function refresh(){
   if(!active||document.visibilityState!=='visible')return;
   if(running){queued=true;return;}running=true;
   try{
    const r=await fetch(`/api/events/${encodeURIComponent(eventId)}/comms/summary`,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(8000)])});
    if(!active)return;
    if(r.status===401||r.status===403){setCount(0);return;}
    if(!r.ok)return;
    const data=await r.json();
    if(active&&typeof data.unreadCount==='number'&&Number.isFinite(data.unreadCount))setCount(Math.max(0,Math.floor(data.unreadCount)));
   }catch{/* Retain last successful count during temporary network failures. */}
   finally{running=false;if(queued){queued=false;void refresh();}}
  }
  setCount(0);void refresh();
  const timer=window.setInterval(()=>void refresh(),15000);
  window.addEventListener('focus',refresh);window.addEventListener('online',refresh);window.addEventListener('comms-updated',refresh);document.addEventListener('visibilitychange',refresh);
  return()=>{active=false;controller.abort();window.clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('online',refresh);window.removeEventListener('comms-updated',refresh);document.removeEventListener('visibilitychange',refresh);};
 },[eventId,path,preview]);
 const label=inboxBadgeLabel(count);
 return !preview&&label?<span className={`comms-unread-badge${inline?' comms-unread-inline':''}`} role="status" aria-label={`${count} unread chat messages`} title={`${count} unread chat messages`}>{label}</span>:null;
}
