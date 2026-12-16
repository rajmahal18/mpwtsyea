'use client';
import {useEffect,useRef,useState} from 'react';
import {usePathname,useRouter} from 'next/navigation';
import type {EventModeStatus} from '@/server/event-mode';
export function useEventMode(eventId:string|undefined,initial:EventModeStatus|undefined){
 const router=useRouter(),path=usePathname(),[status,setStatus]=useState(initial),previous=useRef(initial),pathRef=useRef(path),pending=useRef<{target:string;refresh:boolean}|null>(null);pathRef.current=path;
 useEffect(()=>{previous.current=initial;setStatus(initial);pending.current=null;},[eventId,initial?.revision,initial?.destination,initial?.focused,initial?.judgingEnabled]);
 useEffect(()=>{if(!eventId||!initial)return;let disposed=false,busy=false;const controller=new AbortController();
 const refresh=async()=>{if(busy||document.visibilityState!=='visible')return;busy=true;try{const r=await fetch(`/api/events/${eventId}/event-mode`,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])});if(!r.ok)return;const next=await r.json() as EventModeStatus;if(disposed||!next.destination.startsWith(`/events/${eventId}`))return;const old=previous.current;previous.current=next;setStatus(next);
 if(old&&(old.mode!==next.mode||old.destination!==next.destination))pending.current={target:next.destination,refresh:true};
 if(next.mode==='AUTO'&&next.focused&&pathRef.current!==`/events/${eventId}/inbox`&&pathRef.current!==`/events/${eventId}/comms`&&(pathRef.current!==next.destination||new URLSearchParams(location.search).get('view')==='results'))pending.current={target:next.destination,refresh:false};
 if(pending.current&&pathRef.current===`/events/${eventId}/comms`&&next.role==='FACILITATOR')pending.current=null;
 if(pending.current&&!document.querySelector('[data-result-dirty="true"],dialog[open]')){const {target,refresh}=pending.current;pending.current=null;if(pathRef.current!==target||target.endsWith("/judging")&&new URLSearchParams(location.search).get("view")==="results")router.replace(target);else if(refresh)router.refresh();}
 }catch{}finally{busy=false;}};
 void refresh();const timer=setInterval(()=>void refresh(),10000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);window.addEventListener('results-changed',refresh);
 return()=>{disposed=true;controller.abort();clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('results-changed',refresh);};
 },[eventId,!!initial,router]);return status;
}
