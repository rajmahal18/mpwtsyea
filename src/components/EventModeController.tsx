'use client';
import {useState} from 'react';
import {eventModes,modeLabels,isEventMode,organizerModePath,type EventMode} from '@/lib/event-mode';
export function EventModeController({eventId,initial,disabled=false}:{eventId:string;initial:{participantMode:string;facilitatorMode:string;modeRevision:number};disabled?:boolean}){
 const [saved,setSaved]=useState(initial),[participant,setParticipant]=useState<EventMode>(isEventMode(initial.participantMode)?initial.participantMode:'AUTO'),[facilitator,setFacilitator]=useState<EventMode>(isEventMode(initial.facilitatorMode)?initial.facilitatorMode:'AUTO'),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function apply(p:EventMode,f:EventMode,navigate=false){if(busy||disabled)return;if(saved.participantMode==='SPLIT'&&p!=='SPLIT'&&!confirm('Leaving Split Decision removes its squad-specific race access gate. Continue?'))return;setBusy(true);setMessage('');try{const response=await fetch(`/api/events/${eventId}/event-mode`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({participantMode:p,facilitatorMode:f,revision:saved.modeRevision})});const data=await response.json();if(!response.ok)throw new Error(data.error||'Unable to update mode.');setSaved(data);setParticipant(p);setFacilitator(f);setMessage('Mode updated. Connected attendees will switch automatically.');if(navigate&&organizerModePath(p))window.location.assign(`/events/${eventId}${organizerModePath(p)}`);}catch(e){setMessage(e instanceof Error?e.message:'Unable to update mode.');}finally{setBusy(false);}}
 const participantLabel=modeLabels[isEventMode(saved.participantMode)?saved.participantMode:'AUTO'];
 const facilitatorLabel=modeLabels[isEventMode(saved.facilitatorMode)?saved.facilitatorMode:'AUTO'];
 return <details className="panel event-mode-controller">
   <summary>
     Event Mode Controller
     <span>{participantLabel===facilitatorLabel?participantLabel:`Participants: ${participantLabel} / Facilitators: ${facilitatorLabel}`}</span>
   </summary>
   <p>Change the primary screen without changing event state, opening ballots, or starting timers.</p>
   <div className="event-mode-buttons">{eventModes.map(mode=><button type="button" key={mode} className={saved.participantMode===mode&&saved.facilitatorMode===mode?'button':'button secondary'} disabled={busy||disabled} onClick={()=>void apply(mode,mode==='SPLIT'?'RACE':mode,true)}>{modeLabels[mode]}</button>)}</div><details><summary>Role-specific overrides</summary><label>Participants<select value={participant} disabled={busy||disabled} onChange={e=>{if(isEventMode(e.target.value))setParticipant(e.target.value);}}>{eventModes.map(m=><option key={m} value={m}>{modeLabels[m]}</option>)}</select></label><label>Facilitators / judges<select value={facilitator} disabled={busy||disabled} onChange={e=>{if(isEventMode(e.target.value))setFacilitator(e.target.value);}}>{eventModes.map(m=><option key={m} value={m}>{modeLabels[m]}</option>)}</select></label><button disabled={busy||disabled} onClick={()=>void apply(participant,facilitator)}>Apply overrides</button></details><p role="status">{busy?'Applying…':message}</p>
   <small>Judging requires an assigned judge. Results remain subject to publication rules.</small>
 </details>;
}
