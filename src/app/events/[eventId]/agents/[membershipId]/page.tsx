import type {CSSProperties} from "react";
import {squadColor} from "@/lib/theme";
import {RoleLabel} from "@/components/RoleLabel";
import {teamParticipation} from "@/server/participation";
import {ParticipationList} from "@/components/Participation";
export const metadata = {title:"Agent profile | Spy Chase",robots:{index:false,follow:false}};
import {Avatar} from "@/components/Avatar";
import {avatarUrl} from "@/lib/avatar";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireMembership } from "@/lib/auth";
import { Shell } from "@/components/Shell";
import {ParticipantAccountQR} from "@/components/ParticipantAccountQR";
import "../../people/qr/account-qr.css";

function Insignia({sex}:{sex:string|null}){
  const male=sex==="M",female=sex==="F";
  return <span className="agent-insignia" aria-label={male?"Male":female?"Female":"Not specified"} title={male?"Male":female?"Female":"Not specified"}>
    <svg viewBox="0 0 72 72" width="76" height="76" fill="none" aria-hidden="true">
      <path d="M36 3 65 18v36L36 69 7 54V18L36 3Z" stroke="currentColor" strokeWidth="2"/>
      <path d="M36 11 57 22v28L36 61 15 50V22L36 11Z" stroke="currentColor" strokeOpacity=".4"/>
      <circle cx="33" cy="35" r="12" stroke="currentColor" strokeWidth="3"/>
      {male?<><path d="m42 26 15-15m-11 0h11v11" stroke="currentColor" strokeWidth="3" strokeLinecap="square"/></>:female?<><path d="M33 47v15m-8-7h16" stroke="currentColor" strokeWidth="3"/></>:<path d="M33 30v11" stroke="currentColor" strokeWidth="3"/>}
    </svg>
    <span>{male?"M / AGENT":female?"F / AGENT":"AGENT"}</span>
  </span>;
}
export default async function AgentDossier({params}:{params:Promise<{eventId:string;membershipId:string}>}){
 const {eventId,membershipId:requestedId}=await params;
 const {user,m}=await requireMembership(eventId);
 const membershipId=requestedId==="me"?m.id:requestedId;
 if(m.role!=="ORGANIZER"&&m.role!=="FACILITATOR"&&m.id!==membershipId)notFound();
 const canViewFacilitator=m.role==="ORGANIZER"&&!user.accountSwitch;
 const agent=await db().eventMembership.findFirst({where:{id:membershipId,eventId,active:true,user:{active:true},role:canViewFacilitator?{in:["PARTICIPANT","FACILITATOR"]}:"PARTICIPANT"},include:{user:{select:{email:canViewFacilitator,name:true,avatarKey:true,sex:true,officeSection:true,position:true}},team:{select:{name:true,color:true}}}});
 if(!agent)notFound();
 if(agent.role==="FACILITATOR"){
  const profile=agent.user;
  return <Shell name={user.name} role={m.role} eventId={eventId} title="Facilitator profile">
   <section className="panel agent-biography">
    <div className="eyebrow">FACILITATOR ? ACTIVE</div>
    <Avatar name={profile.name} src={avatarUrl(profile.avatarKey)} size="medium"/>
    <h2>{profile.name}</h2>
    <dl>
     <div><dt>Email</dt><dd style={{overflowWrap:"anywhere"}}>{profile.email}</dd></div>
     <div><dt>Office / Section</dt><dd>{profile.officeSection||"Not provided"}</dd></div>
     <div><dt>Position</dt><dd>{profile.position||"Not provided"}</dd></div>
    </dl>
   </section>
   <ParticipantAccountQR eventId={eventId} membershipId={agent.id} name={profile.name} role="Facilitator"/>
   <Link href={`/events/${eventId}/people`} className="secondary button">Back to Teams &amp; agents</Link>
  </Shell>;
 }
 const participation=agent.teamId?await db().$transaction(tx=>teamParticipation(tx,eventId,agent.teamId!)):[];
 const recordedParticipation=participation.find(p=>p.id===agent.id);
 const ownParticipation=recordedParticipation&&m.role==="PARTICIPANT"&&m.event.hideStationDetails?{...recordedParticipation,history:[]}:recordedParticipation;
 const unit=agent.team?.name??"Unassigned";
 const callsign=`${unit.replace(/\D/g,"").padStart(2,"0")}-${agent.id.slice(-5).toUpperCase()}`;
 return <Shell name={user.name} role={m.role} eventId={eventId} title="Agent dossier">
  {m.role==="PARTICIPANT"&&<Link prefetch={false} href={`/events/${eventId}`} className="button dossier-mission-action">Go to mission</Link>}
  <div className="agent-dossier-shell squad-identity" style={{"--squad-color":squadColor(agent.team?.color)} as CSSProperties}>
   <div className="agent-dossier-top"><span>FIELD INTELLIGENCE / AGENT ID</span><span>{unit}</span></div>
   <div className="agent-dossier-main">
    <div className="agent-monogram"><span className="agent-crosshair">＋</span><Avatar name={agent.user.name} src={avatarUrl(agent.user.avatarKey)} size="portrait" label/><small>IDENTITY VERIFIED</small></div>
    <div className="agent-biography"><div className="eyebrow">FIELD AGENT / ACTIVE DOSSIER</div><h2>{agent.user.name}</h2><div className="agent-callsign">CALLSIGN {callsign}</div><div className="agent-divider"/><dl><div><dt>Assigned unit</dt><dd><span className="team-swatch" style={{background:squadColor(agent.team?.color)}}/>{unit}</dd></div><div><dt>Office / Section</dt><dd>{agent.user.officeSection??"Not recorded"}</dd></div><div><dt>Position</dt><dd>{agent.user.position??"Not recorded"}</dd></div><div><dt>Squad role</dt><dd>{agent.squadRole?<RoleLabel role={agent.squadRole}/>:agent.isCaptain?<RoleLabel role="Captain"/>:"Not assigned"}</dd></div><div><dt>Clearance</dt><dd>Participant · Active</dd></div></dl></div>
    <div className="agent-gender"><span>IDENTITY MARKER</span><Insignia sex={agent.user.sex}/></div>
   </div>
   <div className="agent-dossier-bottom"><span>OUTRUN / OUTSMART / OUTLAST</span><span>PERSONNEL RECORD · PRIVATE</span></div>
  </div>
  {m.role==="ORGANIZER"&&<ParticipantAccountQR eventId={eventId} membershipId={agent.id} name={agent.user.name}/>}
  {ownParticipation&&<section className="panel"><h2>Station participation</h2><ParticipationList players={[ownParticipation]}/></section>}
  <p className="fine">This record is visible to you and authorized event staff. Profile markers reflect event-provided roster data; no photo or sensitive background profile is required.</p>
  {m.role!=="PARTICIPANT"&&<Link href={`/events/${eventId}/people`} className="secondary button">Back to operation</Link>}
 </Shell>;
}
