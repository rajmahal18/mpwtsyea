"use client";
import {FinalChallengeGate} from "./FinalChallenge";
import {StationRelease} from "./StationRelease";
import {StationPhoto} from "./StationPhoto";
import {RoleLabel} from "./RoleLabel";
import {SpyIcon} from "./SpyIcon";
import {PersonName} from "./Avatar";
import {ParticipantStations} from "./ParticipantStations";
import {FinalStationNotice} from "./FinalStation";

import {missionInstruction} from "@/lib/mission-guidance";
import {ParticipationList} from "./Participation";
import {VisitTimer} from "./TimePenalties";
import {AppLink as Link} from "./AppLink";
import {StationRequirements} from './StationRequirements';
import {useScreenPreview} from './ScreenPreviewContext';
import {ErrorNotice} from '@/components/ErrorNotice';

import {timeoutSignal} from "@/lib/timeout-signal";
import {Announcements} from "./Announcements";
import {PendingRaceRequests,RaceAction} from "./RaceAction";
import {useCallback,useEffect,useRef,useState} from "react";
import type {MissionData} from "@/lib/mission";
const copy:Record<string,{title:string;instruction:string}>={
 RELEASING:{title:"Result confirmed",instruction:"Stay at the station until the release countdown ends."},
 DETAILS_HIDDEN:{title:"Stations not released yet",instruction:"Wait for the organizer to release the stations."},
 REVIEW_REQUIRED:{title:"Progress needs organizer review",instruction:"A station confirmation needs review. Stay with your team and ask the organizer for help."},
 NO_TEAM:{title:"Waiting for your team",instruction:"Ask the organizer to assign you to a team."},
 NO_ROUTE:{title:"Your route is being prepared",instruction:"Stay with your team. The organizer needs to finish your station assignment."},
 NOT_STARTED:{title:"Awaiting the start",instruction:"Meet your team and wait for the organizer’s start signal. You can preview station details below."},
 COMPLETE:{title:"Operation complete",instruction:"Every required station has been confirmed. Return to the event meeting point and wait for the organizer’s announcement."},
 ENDED:{title:"The operation has ended",instruction:"New station visits are closed. Your confirmed progress is shown below."},
 EVENT_PAUSED:{title:"Operation paused",instruction:"Stay with your team. Wait for the organizer to resume the operation."},
 STATION_PAUSED:{title:"Station unavailable",instruction:"This stop is still required. Ask the organizer where to wait."},
 HEAD_TO_STATION:{title:"Head to this station",instruction:"Go to the location below and meet the assigned facilitator."},
 QUEUED:{title:"Waiting for your turn",instruction:"Stay near the station. The facilitator will call your team when a place is available."},
 ARRIVED:{title:"Waiting for facilitator",instruction:"The assigned facilitator confirms the lineup before play begins."},
 ACTIVE:{title:"Challenge in progress",instruction:"Timing includes reading instructions and preparation. Follow the facilitator’s instructions. Your next stop unlocks after their result confirmation."},
 AWAITING_CONFIRMATION:{title:"Timer stopped — awaiting result",instruction:"Your team is waiting for the facilitator’s confirmed result. Stay at the station until it is recorded."}
};
function time(value:string){return new Date(value).toLocaleTimeString(undefined,{hour:"2-digit",minute:"2-digit",second:"2-digit"});}
export function ParticipantMission({initial,briefing="",voting=false}:{initial:MissionData;briefing?:string;voting?:boolean}){
 const preview=useScreenPreview();
 const [routeOpen,setRouteOpen]=useState(true);
 const [data,setData]=useState<MissionData|null>(initial);const [error,setError]=useState("");const [busy,setBusy]=useState(false);const [selected,setSelected]=useState("");const inFlight=useRef(false);const alive=useRef(true);
 const refresh=useCallback(async()=>{if(preview||inFlight.current)return;if(!navigator.onLine){setError("Connection lost. Showing your last confirmed update.");return;}inFlight.current=true;setBusy(true);
 try{const response=await fetch(`/api/events/${initial.eventId}/mission`,{cache:"no-store",signal:timeoutSignal(8000)});if(!alive.current)return;if([401,403,404].includes(response.status)){setData(null);setError(response.status===401?"Your session has ended. Sign in again.":"Your event access has changed. Ask the organizer for help.");return;}if(!response.ok)throw new Error("Refresh failed");const next=await response.json() as MissionData;if(alive.current){setData(next);setError("");}}
 catch{if(alive.current)setError("Unable to refresh. Showing your last confirmed update. Retry when your connection returns.");}finally{inFlight.current=false;if(alive.current)setBusy(false);}
 },[initial.eventId,preview]);
 useEffect(()=>{if(preview)return;alive.current=true;const interval=setInterval(()=>{if(document.visibilityState==="visible")void refresh();},10000);const online=()=>void refresh();const offline=()=>setError("Connection lost. Showing your last confirmed update.");const visible=()=>{if(document.visibilityState==="visible")void refresh();};window.addEventListener("online",online);window.addEventListener("offline",offline);document.addEventListener("visibilitychange",visible);if(!navigator.onLine)offline();return()=>{alive.current=false;clearInterval(interval);window.removeEventListener("online",online);window.removeEventListener("offline",offline);document.removeEventListener("visibilitychange",visible);};},[refresh,preview]);
 if(!data)return <section className="panel"><h2>Mission access unavailable</h2><ErrorNotice>{error}</ErrorNotice><a className="button" href="/login">Sign in again</a></section>;
 const memberId=data.agent.membershipId;
 const playing=memberId&&data.view.active?.playerIds?.length?data.view.active.playerIds.includes(memberId):undefined;
 const visibleBriefing=data.eventDetailsHidden?"":data.eventBriefing??briefing;
 const {view,stations,stationIds}=data;const policy=data.arrivalPolicy??"CAPTAIN_CONFIRM";const finalWaiting=!!data.finalStation&&stationIds.includes(data.finalStation.stationId)&&!data.finalStation.startedAt&&stationIds.filter(id=>id!==data.finalStation!.stationId).every(id=>data.visits.some(v=>v.stationId===id&&v.state==="COMPLETED"&&v.confirmedAt));const state=copy[view.status];const requiredFirst=!!data.route?.startStationId&&!data.visits.some(v=>v.stationId===data.route?.startStationId&&v.state==="COMPLETED"&&v.confirmedAt);const freeChoice=data.route?.mode==="FREE"&&!requiredFirst&&!view.active&&["HEAD_TO_STATION","NOT_STARTED"].includes(view.status);const currentId=freeChoice&&view.progress.unlocked.includes(selected)?selected:view.currentId;const current=stations.find(s=>s.id===currentId);const isFinished=view.status==="COMPLETE";const showStation=current&&!['NO_TEAM','NO_ROUTE','COMPLETE','REVIEW_REQUIRED'].includes(view.status);
 return <FinalChallengeGate eventId={data.eventId} active={!preview&&data.agent.isCaptain&&view.status==="COMPLETE"&&!data.stationDetailsHidden}><div className="participant-controller"><div className="participant-layout"><div className="mission-main">
 <Announcements items={data.announcements}/><PendingRaceRequests eventId={data.eventId} actorId={data.agent.id} onSuccess={()=>void refresh()}/>
 <div className="agent-strip"><strong>{data.team?.name??"No team assigned"}</strong><span className="mission-roles">{data.agent.isCaptain&&<RoleLabel role="Captain"/>}{(data.agent.squadRole||!data.agent.isCaptain)&&<RoleLabel role={data.agent.squadRole??"Team member"}/>}</span></div>
 {view.status==="HEAD_TO_STATION"&&data.agent.isCaptain&&!data.stationDetailsHidden&&!finalWaiting&&<Link prefetch={false} className="button mission-arrival race-primary-scan" href={`/events/${data.eventId}/check-in`}><SpyIcon name="scan"/><span>SCAN QR CODE<small>Check in at your station</small></span><span aria-hidden="true">&#8594;</span></Link>}
 <section id="current-mission" data-status={view.status} className={`mission participant-card ${isFinished?"mission-complete":""}`} aria-labelledby="mission-state">
 <h2 id="mission-state" tabIndex={-1}><SpyIcon name={isFinished?"mission":view.status==="ACTIVE"?"history":["HEAD_TO_STATION","ARRIVED"].includes(view.status)?"station":"history"}/><span>{finalWaiting?"Regular stations complete. Gather at HQ":freeChoice?(data.agent.isCaptain?"Choose your next station":"Station preview"):view.status==="ARRIVED"?"Waiting for facilitator":state.title}</span></h2>
 {showStation&&<div className="destination"><h3>{current.name}</h3><div className="destination-location"><SpyIcon name="station"/><strong>{current.location||"Ask the organizer for the location"}</strong></div><details className="race-station-info"><summary>Location photo &amp; requirements</summary><StationPhoto eventId={data.eventId} stationId={current.id} photoKey={current.photoKey} name={current.name}/><StationRequirements station={current.id===data.finalStation?.stationId?{...current,playersRequired:data.team?.members.length??null}:current}/></details>{current.id===data.finalStation?.stationId&&<p>All team members play.</p>}</div>}
 <p className="next-action">{finalWaiting?"Wait at HQ with your full squad. The organizer starts the Final Station only after every team clears its regular stations.":view.status==="ARRIVED"?(view.active?.startedAt?"The timer is running. Your facilitator will confirm who plays at this station.":"Your facilitator will select who will not play and confirm the lineup to start timing."):missionInstruction(view.status,data.agent.isCaptain,playing,state.instruction)}</p>{view.status==='ACTIVE'&&playing!==undefined&&<p className="mission-lineup-status">{playing?"You are selected to play this station.":"You are supporting this station; you are not in the playing lineup."}</p>}
 {view.active?.startedAt&&["ARRIVED","ACTIVE"].includes(view.active.state)&&current?.id!==data.finalStation?.stationId&&<VisitTimer visit={{startedAt:view.active.startedAt,finishedAt:view.active.finishedAt??null,timerDeadlineAt:view.active.timerDeadlineAt,timePenaltySeconds:0}} checkedAt={data.checkedAt} limit={current?.timeLimitMinutes??null} onExpire={()=>void refresh()}/>}
 {view.status==="RELEASING"&&view.active?.releaseAt&&<StationRelease releaseAt={view.active.releaseAt} checkedAt={data.checkedAt} onRelease={()=>void refresh()}/>}
 {data.finalStation&&(finalWaiting||view.active?.stationId===data.finalStation.stationId||data.finalStation.ownComplete)&&<FinalStationNotice status={data.finalStation} checkedAt={data.checkedAt}/>}
 {showStation&&!view.active?.startedAt&&!current.briefing&&policy==='CAPTAIN_CONFIRM'&&<p className="fine">Station instructions unlock when the facilitator confirms the lineup.</p>}
 {showStation&&<>
 {freeChoice&&view.progress.unlocked.length>1&&<label className="station-choice">{data.agent.isCaptain?"Choose your next station":"View station details"}<select value={currentId??""} onChange={e=>setSelected(e.target.value)}>{view.progress.unlocked.map(id=><option value={id} key={id}>{stations.find(s=>s.id===id)?.name}</option>)}</select><span className="fine">The captain decides where to go. Check in on arrival; viewing a station does not reserve it.</span></label>}
 {data.route?.mode==="FREE"&&requiredFirst&&<p className="notice">Required first station. Other stops unlock after the facilitator confirms this result.</p>}
 {view.active?.queuePosition&&<p>Queue position: <strong>{view.active.queuePosition}</strong></p>}
 {!current.available&&<p className="notice">Station unavailable. Wait for the organizer's instructions.</p>}
 
 {view.status==="HEAD_TO_STATION"&&!data.agent.isCaptain&&<p>{data.team?.captainName??"Your captain"} handles team check-in.</p>}
 {view.status==="QUEUED"&&data.agent.isCaptain&&view.active?.visitId&&<RaceAction eventId={data.eventId} actorId={data.agent.id} input={{operation:"leaveQueue",visitId:view.active.visitId}} label="Leave waiting queue" description={`Leave queue: ${data.team?.name} at ${current.name}`} confirm="Leave this station's waiting queue?" onSuccess={()=>void refresh()}/>}
 {(current.briefing||current.timeLimitMinutes)&&<details key={current.id} className="mission-directions" open={view.status==='ACTIVE'}><summary>Station instructions</summary>{current.briefing&&<p>{current.briefing}</p>}{current.timeLimitMinutes&&<p>Time limit: {current.timeLimitMinutes} minutes. {current.id===data.finalStation?.stationId?"HQ starts one shared countdown for all squads.":policy==='CAPTAIN_CONFIRM'?"Timing starts when the facilitator confirms the lineup.":policy==='SCAN_APPROVAL_TIMED'?"Timing runs from the recorded QR arrival, including facilitator lineup confirmation.":"Timing starts when the facilitator approves arrival and lineup."}</p>}</details>}
 </>}
 {stationIds.length>0&&<div className="mission-progress"><label htmlFor="mission-progress">{view.progress.completedCount} of {stationIds.length} stations completed</label><progress id="mission-progress" max={stationIds.length} value={view.progress.completedCount}/></div>}
 </section>
 <div className="sync-status" aria-label="Mission updates"><div><p suppressHydrationWarning>{preview?"Sample data · preview only":`Updated ${time(data.checkedAt)}`}</p>{error&&<ErrorNotice>{error}</ErrorNotice>}</div><button className="secondary" disabled={busy||preview} onClick={()=>void refresh()}>{busy?"Refreshing...":"Refresh mission"}</button></div>
 </div>
 <div className="mission-support"><details className="mission-section" open={routeOpen} onToggle={e=>setRouteOpen(e.currentTarget.open)}><summary><SpyIcon name="route"/>Stations <span>{view.progress.completedCount} / {stationIds.length}</span></summary>{data.stationDetailsHidden?<p className="notice">Station names, locations and routes have not been released by the organizer.</p>:<><p className="fine">{data.route?`${data.route.name} | ${data.route.mode==="FREE"?"Choose your order":"Follow the assigned order"}`:"No route assigned yet"}</p><ParticipantStations data={data} canChoose={freeChoice&&data.agent.isCaptain} onChoose={id=>{setSelected(id);requestAnimationFrame(()=>{document.getElementById('mission-state')?.focus({preventScroll:true});document.getElementById('current-mission')?.scrollIntoView({behavior:'instant',block:'start'});});}}/></>}
 </details><div className="mission-team-section"><details id="team-file" className="mission-section"><summary><SpyIcon name="people"/>Team</summary><p>Captain: {data.team?.captainName??"Not assigned yet"}</p>{data.team&&<div className="team-handler-identity"><RoleLabel role="Squad handler"/>{data.team.handler?<PersonName name={data.team.handler.name} avatarUrl={data.team.handler.avatarUrl}/>:<span className="fine">Not assigned yet</span>}</div>}{data.team?<><ParticipationList players={data.team.members.map((m,i)=>({id:m.id??String(i),name:m.name,avatarUrl:m.avatarUrl,squadRole:m.squadRole??null,isCaptain:m.isCaptain,played:m.played??0,explored:m.explored??0,history:m.history??[]}))} selectedIds={view.active?.playerIds}/></>:<p>Ask the organizer to assign your team.</p>}</details>{visibleBriefing&&<details className="mission-briefing"><summary>Event briefing</summary><p className="preserve-lines">{visibleBriefing}</p></details>}{voting&&<div className="voting-notice"><div><strong>Voting events</strong><p>Review the rules and cast your ballot.</p></div><Link prefetch={false} href={`/events/${data.eventId}/voting`} className="button">Open voting</Link></div>}<div className="mission-program-entry"><Link prefetch={false} className="text-action" href={`/events/${data.eventId}/program`}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/></svg>Event Program <span aria-hidden="true">&#8599;</span></Link></div></div></div></div></div></FinalChallengeGate>;
}
