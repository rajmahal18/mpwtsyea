'use client';
import {useEffect,useRef,useState} from 'react';
import {SpyIcon} from './SpyIcon';
import {timeoutSignal} from '@/lib/timeout-signal';
export function StationArrivalQR({eventId,stationId,stationName,visitIds,disabled}:{eventId:string;stationId:string;stationName:string;visitIds:string[];disabled:boolean}){
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),baseline=useRef(new Set<string>()),generation=useRef(0);
 const [open,setOpen]=useState(false),[result,setResult]=useState<{image:string;code:string}|null>(null),[error,setError]=useState('');
 function close(){generation.current++;dialog.current?.close();setOpen(false);trigger.current?.focus();}
 useEffect(()=>{if(open&&visitIds.some(id=>!baseline.current.has(id)))close();},[open,visitIds.join('|')]);
 useEffect(()=>{if(open)close();return()=>{generation.current++;};},[stationId,eventId]);
 useEffect(()=>{if(!open)return;const receive=(event:Event)=>{const arrivals=(event as CustomEvent<{id:string;stationId:string}[]>).detail;if(arrivals.some(v=>v.stationId===stationId&&!baseline.current.has(v.id)))close();};window.addEventListener("spy-field-arrivals",receive);return()=>window.removeEventListener("spy-field-arrivals",receive);},[open,stationId]);
 async function show(){baseline.current=new Set(visitIds);setResult(null);setError('');setOpen(true);dialog.current?.showModal();const ticket=++generation.current;
 try{const r=await fetch(`/api/events/${eventId}/station-qr?stationId=${encodeURIComponent(stationId)}`,{cache:'no-store',signal:timeoutSignal(10000)});const body=await r.json();if(!r.ok)throw Error(body.error??'Unable to open QR.');if(ticket===generation.current)setResult(body);}catch(e){if(ticket===generation.current)setError(e instanceof Error?e.message:'Unable to open QR.');}}
 return <><button ref={trigger} type="button" disabled={disabled} className="race-show-qr" onClick={()=>void show()}><SpyIcon name="scan"/><span>Show arrival QR<small>Let the arriving captain scan this</small></span></button><dialog ref={dialog} className="race-qr-dialog" aria-label={`Arrival QR for ${stationName}`} onCancel={e=>{e.preventDefault();close();}}><h2>{stationName}</h2><p>Captain: scan to check in.</p>{result?<><img src={result.image} alt={`Arrival QR for ${stationName}`} width={360} height={360}/><p>Manual code: <strong>{result.code}</strong></p></>:<p role="status">{error||'Generating station QR…'}</p>}<button type="button" onClick={close}>Back to station</button></dialog></>;
}
