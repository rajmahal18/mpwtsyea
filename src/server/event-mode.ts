import 'server-only';
import {db} from '@/lib/db';
import {effectiveMode,modeDestination} from '@/lib/event-mode';
import {participantVotingFocused} from '@/lib/participant-navigation';
import {eventRecapFocused} from './event-recap';
import {InputError} from '@/lib/validation';
export async function eventModeStatus(userId:string,eventId:string){
 const m=await db().eventMembership.findUnique({where:{eventId_userId:{eventId,userId}},select:{active:true,role:true,isCaptain:true,teamId:true,user:{select:{active:true}},event:{select:{participantMode:true,facilitatorMode:true,universalFinalTerminal:true,modeRevision:true,archivedAt:true,state:true,participantVotingOnly:true}},judgingAssignments:{where:{active:true},select:{contest:{select:{state:true}}}}}});
 if(!m?.active||!m.user.active)throw new InputError('Active event membership required.',403);
 const mode=effectiveMode(m.event,m.role),judgingEnabled=m.judgingAssignments.length>0;
 const focused=m.role==='FACILITATOR'&&!m.event.archivedAt&&(mode==='AUTO'?m.judgingAssignments.some(a=>a.contest.state==='OPEN'):mode==='JUDGING'&&judgingEnabled);
 const recap=mode==='AUTO'&&await eventRecapFocused(eventId,m.role,m.event.state);
 const voting=m.role==='PARTICIPANT'&&(mode==='VOTING'||mode==='AUTO'&&participantVotingFocused(m.event));
 const base=`/events/${eventId}`;
 const destination=mode==='BET'&&m.event.participantMode!=='BET'?base+'/standby':m.role==='PARTICIPANT'&&mode==='FINAL'&&m.event.universalFinalTerminal?(m.isCaptain&&m.teamId?`${base}/final-challenge/terminal`:`${base}/standby`):modeDestination(eventId,m.role,mode,judgingEnabled)??(recap?`${base}/results`:focused?`${base}/judging`:voting?`${base}/voting`:base);
 return {mode,revision:m.event.modeRevision,destination,focused:focused&&!recap,judgingEnabled,voting,recap,role:m.role};
}
export type EventModeStatus=Awaited<ReturnType<typeof eventModeStatus>>;
