import {interruptBet} from '@/server/bet-games';
import {interruptMind} from '@/server/mind-games';
import {currentUser} from '@/lib/auth';
import {db} from '@/lib/db';
import {isSameOrigin} from '@/lib/policy';
import {isEventMode} from '@/lib/event-mode';
import {eventModeStatus} from '@/server/event-mode';
import {jsonRequest,privateHeaders as headers} from '@/server/json-request';
import {InputError} from '@/lib/validation';
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers});
export async function GET(_:Request,{params}:{params:Promise<{eventId:string}>}){
 const user=await currentUser(),{eventId}=await params;
 if(!user)return reply({error:'Sign in to continue.'},401);
 if(user.mustChangePassword&&!user.accountSwitch||user.accountSwitch&&user.accountSwitch.eventId!==eventId)return reply({error:'Access unavailable.'},403);
 try{return reply(await eventModeStatus(user.id,eventId));}catch(e){return reply({error:e instanceof InputError?e.message:'Unable to refresh event mode.'},e instanceof InputError?e.status:503);}
}
export async function POST(request:Request,{params}:{params:Promise<{eventId:string}>}){
 const origin=process.env.APP_ORIGIN;if(!origin||!isSameOrigin(request.headers.get('origin'),origin))return reply({error:'Forbidden.'},403);
 const user=await currentUser(),{eventId}=await params;
 if(!user||user.mustChangePassword||user.accountSwitch)return reply({error:'Organizer access required.'},403);
 try{
  const body=await jsonRequest(request) as {participantMode?:unknown;facilitatorMode?:unknown;revision?:unknown};
  if(!body||!isEventMode(body.participantMode)||!isEventMode(body.facilitatorMode)||!Number.isSafeInteger(body.revision))throw new InputError('Invalid mode or revision.');
  const participantMode=body.participantMode,facilitatorMode=body.facilitatorMode,revision=body.revision as number;
  const result=await db().$transaction(async tx=>{
   await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${eventId} FOR UPDATE`;
   const m=await tx.eventMembership.findUnique({where:{eventId_userId:{eventId,userId:user.id}},select:{active:true,role:true,event:{select:{archivedAt:true,modeRevision:true,participantMode:true,facilitatorMode:true}}}});
   if(!m?.active||m.role!=='ORGANIZER')throw new InputError('Organizer access required.',403);
   if(m.event.archivedAt)throw new InputError('Archived events are read-only.',409);
   if(m.event.modeRevision!==revision)throw new InputError('Mode changed elsewhere. Refresh before retrying.',409);
   if(m.event.participantMode===participantMode&&m.event.facilitatorMode===facilitatorMode)return {participantMode,facilitatorMode,modeRevision:revision};
   if(m.event.participantMode==='SPLIT'&&participantMode!=='SPLIT'){const game=await tx.splitDecision.findUnique({where:{eventId},select:{currentId:true}});const set=game?.currentId?await tx.splitSet.findUnique({where:{id:game.currentId},select:{phase:true}}):null;if(set&&['PREPARED','RUNNING'].includes(set.phase))throw new InputError('Finish, void, or reopen the Split Decision set before changing participant mode.',409);}
   if(m.event.participantMode==='MIND'&&participantMode!=='MIND')await interruptMind(tx,eventId,true);
   if(m.event.participantMode==='BET'&&participantMode!=='BET')await interruptBet(tx,eventId);
   const updated=await tx.event.update({where:{id:eventId},data:{participantMode,facilitatorMode,modeRevision:{increment:1}},select:{participantMode:true,facilitatorMode:true,modeRevision:true}});
   await tx.auditEntry.create({data:{eventId,actorId:user.id,action:'EVENT_MODE_CHANGED',detailsJson:{previous:{participantMode:m.event.participantMode,facilitatorMode:m.event.facilitatorMode},...updated}}});return updated;
  });return reply(result);
 }catch(e){return reply({error:e instanceof InputError?e.message:'Unable to change event mode.'},e instanceof InputError?e.status:503);}
}
