import 'server-only';
import {splitReleased} from './split-decision';
import {runRevision} from './run-revision';
import {db} from '@/lib/db';
import {effectiveMode,modeDestination} from '@/lib/event-mode';
import {participantVotingFocused} from '@/lib/participant-navigation';
import {eventRecapFocused} from './event-recap';
import {InputError} from '@/lib/validation';
import type {BetState} from '@/lib/bet-game';
export async function eventModeStatus(userId:string,eventId:string){
 const m=await db().eventMembership.findUnique({where:{eventId_userId:{eventId,userId}},select:{id:true,active:true,role:true,isCaptain:true,teamId:true,user:{select:{active:true}},event:{select:{participantMode:true,facilitatorMode:true,universalFinalTerminal:true,commsEnabled:true,commsFacilitatorIds:true,modeRevision:true,archivedAt:true,state:true,participantVotingOnly:true}},judgingAssignments:{where:{active:true},select:{contest:{select:{state:true}}}}}});
 if(!m?.active||!m.user.active)throw new InputError('Active event membership required.',403);
 const configured=effectiveMode(m.event,m.role);
 const mode=configured==='SPLIT'?(m.role==='PARTICIPANT'?(await splitReleased(db(),eventId,m.teamId)?'RACE':'SPLIT'):'RACE'):configured,judgingEnabled=m.judgingAssignments.length>0;
 const focused=m.role==='FACILITATOR'&&!m.event.archivedAt&&(mode==='AUTO'?m.judgingAssignments.some(a=>a.contest.state==='OPEN'):mode==='JUDGING'&&judgingEnabled);
 const recap=mode==='AUTO'&&await eventRecapFocused(eventId,m.role,m.event.state);
 const voting=m.role==='PARTICIPANT'&&(mode==='VOTING'||mode==='AUTO'&&participantVotingFocused(m.event));
 const base=`/events/${eventId}`;
 const access={captain:!!(m.isCaptain&&m.teamId),selected:false,quartermaster:false,betJudge:false};
 const modeActive=(mode==='BET'||mode==='BRIDGE')&&m.event.participantMode===mode;
 if(modeActive&&(m.role==='FACILITATOR'||m.role==='PARTICIPANT'&&mode==='BET'&&!access.captain)){
  const game=await db().betGame.findUnique({where:{currentFor:eventId},select:{data:true}});
  const d=game?.data as unknown as BetState|undefined;
  if(d){
   access.selected=mode==='BET'&&d.stage!=='COMPLETE'&&d.teams.some(t=>t.id===m.teamId&&!t.skip&&t.reps.includes(m.id));
   access.quartermaster=mode==='BRIDGE'&&d.stage==='DRAFT'&&!!d.depot?.handlers.includes(m.id);
   access.betJudge=mode==='BET'&&['VISIBLE','RUNNING','REVIEW','FINAL'].includes(d.stage)&&d.config.challenges[d.round-1]?.judge===m.id;
  }
 }
 const dualFinal=m.role==='PARTICIPANT'&&mode==='FINAL'&&!!m.teamId&&(await db().finalChallenge.findUnique({where:{eventId_runRevision:{eventId,runRevision:await runRevision(db(),eventId)},enabled:true},select:{dualConfig:true}}))?.dualConfig;
 const destination=dualFinal?base+'/final-challenge/terminal':(mode==='BET'||mode==='BRIDGE')&&!modeActive?base:m.role==='PARTICIPANT'&&mode==='FINAL'&&m.event.universalFinalTerminal?(m.isCaptain&&m.teamId?`${base}/final-challenge/terminal`:`${base}/standby`):modeDestination(eventId,m.role,mode,judgingEnabled,access)??(recap?`${base}/results`:focused?`${base}/judging`:voting?`${base}/voting`:base);
 return {mode,revision:m.event.modeRevision,destination,focused:focused&&!recap,judgingEnabled,voting,recap,role:m.role,captain:access.captain,commsAvailable:!m.event.archivedAt&&(m.role==='FACILITATOR'||m.event.commsEnabled&&m.role==='PARTICIPANT'&&access.captain)};
}
export type EventModeStatus=Awaited<ReturnType<typeof eventModeStatus>>;
