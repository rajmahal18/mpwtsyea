import {eventModeStatus} from "@/server/event-mode";
import {EventModeController} from "@/components/EventModeController";
import {redirect} from "next/navigation";
import {FinalStationControl} from "@/components/FinalStation";
import {finalStationStatus} from "@/server/final-station";
import Link from "next/link";
import {MissionControl} from "@/components/MissionControl";
import {readControl} from "@/server/control-view";
import {FacilitatorBoard} from "@/components/FacilitatorBoard";
import {readField} from "@/server/field";
import {ReadinessCard} from "@/components/ReadinessCard";
import {readiness} from "@/server/readiness";
import { ParticipantMission } from "@/components/ParticipantMission";
import { readMission } from "@/server/mission";
import { EventIdentity } from "@/components/EventIdentity";
import { requireMembership } from "@/lib/auth";
import { db } from "@/lib/db";
import { Shell } from "@/components/Shell";
export default async function EventPage({params}:{params:Promise<{eventId:string}>}){const {eventId}=await params;const {user,m}=await requireMembership(eventId);if(m.role!=="ORGANIZER"){const status=await eventModeStatus(user.id,eventId);if(status.destination!==`/events/${eventId}`)redirect(status.destination);}if(m.role==="PARTICIPANT"){const initial=await readMission(user.id,eventId);const votingCount=await db().votingEvent.count({where:{eventId}});return <Shell name={user.name} title="Current mission" role={m.role} eventId={eventId}><div className="controller-event-label">{m.event.name}{m.event.archivedAt&&<span>Archived</span>}{m.event.isDemo&&<span>Demo</span>}</div><ParticipantMission initial={initial} briefing={m.event.briefing} voting={votingCount>0}/></Shell>;}if(m.role==="FACILITATOR")return <Shell name={user.name} title="Your field station" role={m.role} eventId={eventId}><div className="controller-event-label">{m.event.name}{m.event.isDemo&&<span>Demo</span>}</div><FacilitatorBoard controller initial={await readField(user.id,eventId)}/></Shell>;return <Shell name={user.name} title="Mission Control" role="ORGANIZER" eventId={eventId}><EventIdentity event={m.event} showState={false}/><EventModeController eventId={eventId} initial={{participantMode:m.event.participantMode,facilitatorMode:m.event.facilitatorMode,modeRevision:m.event.modeRevision}} disabled={!!m.event.archivedAt||!!user.accountSwitch}/><FinalStationControl eventId={eventId} actorId={user.id} initial={await db().$transaction(tx=>finalStationStatus(tx,eventId))} checkedAt={new Date().toISOString()} state={m.event.archivedAt?"ARCHIVED":m.event.state}/><MissionControl initial={await readControl(user.id,eventId)}>{["PREPARING","READY"].includes(m.event.state)&&<ReadinessCard eventId={eventId} actorId={user.id} eventName={m.event.name} state={m.event.state} ready={await db().$transaction(tx=>readiness(tx,eventId))}/>}</MissionControl></Shell>;}

export const metadata = { title: "Mission Control | Spy Chase" };
