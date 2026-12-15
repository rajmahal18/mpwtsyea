import {currentUser} from '@/lib/auth';
import {db} from '@/lib/db';
import {isSameOrigin} from '@/lib/policy';
import {InputError} from '@/lib/validation';
import {jsonRequest,privateHeaders as headers} from '@/server/json-request';
import {normalizeExclusions,excludedFrom} from '@/lib/gameplay-availability';
import type {BetState} from '@/lib/bet-game';
import type {GameData} from '@/lib/mind-games';
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers});
export async function POST(request:Request,{params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,origin=process.env.APP_ORIGIN;
 if(!origin||!isSameOrigin(request.headers.get('origin'),origin))return reply({error:'Forbidden.'},403);
 const user=await currentUser();if(!user||(user.accountSwitch?user.accountSwitch.eventId!==eventId:user.mustChangePassword))return reply({error:'Sign in to manage availability.'},403);
 try{
  const b=await jsonRequest(request) as {memberId?:unknown;exclusions?:unknown;expected?:unknown};
  if(!b||typeof b.memberId!=='string'||b.memberId.length>120)throw new InputError('Invalid squad member.');
  const memberId=b.memberId;let exclusions,expected;
  try{exclusions=normalizeExclusions(b.exclusions);expected=normalizeExclusions(b.expected);}catch{throw new InputError('Invalid activity exclusions.');}
  const result=await db().$transaction(async tx=>{
   await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${eventId} FOR UPDATE`;
   const actor=await tx.eventMembership.findUnique({where:{eventId_userId:{eventId,userId:user.id}},include:{event:true,user:{select:{active:true}}}});
   if(!actor?.active||!actor.user.active||!((!user.accountSwitch&&actor.role==='ORGANIZER')||actor.role==='PARTICIPANT'&&actor.isCaptain&&actor.teamId))throw new InputError('Commander or organizer access required.',403);
   if(actor.event.archivedAt||['ENDED','FINALIZED'].includes(actor.event.state))throw new InputError('Event is read-only.',409);
   const target=await tx.eventMembership.findFirst({where:{id:memberId,eventId,active:true,role:'PARTICIPANT',user:{active:true},...(actor.role==='ORGANIZER'?{}:{teamId:actor.teamId})}});
   if(!target?.teamId)throw new InputError('Member not found in your squad.',404);
   if(JSON.stringify(normalizeExclusions(target.gameplayExclusions))!==JSON.stringify(expected))throw new InputError('Availability changed elsewhere. Refresh first.',409);
   const changed=(activity:'BET'|'MIND'|'RACE')=>excludedFrom(target.gameplayExclusions,activity)!==excludedFrom(exclusions,activity);
   if(changed('BET')){const game=await tx.betGame.findUnique({where:{currentFor:eventId},select:{data:true}});const state=game?.data as unknown as BetState|undefined;if(state&&!['DRAFT','COMPLETE'].includes(state.stage))throw new InputError('BOYA roster is locked for the current session.',409);}
   if(changed('MIND')){const game=await tx.mindGame.findUnique({where:{currentFor:eventId},select:{phase:true,data:true}});const data=game?.data as unknown as GameData|undefined;if(game&&game.phase!=='LOBBY'&&(game.phase!=='COMPLETE'||data?.finalized&&(data.priorSets?.length??0)+1<(data.sets??1)))throw new InputError('Mind Games roster is locked for the current session.',409);}
   if(changed('RACE')&&await tx.stationVisit.count({where:{eventId,teamId:target.teamId,state:{in:['ARRIVED','ACTIVE','AWAITING_CONFIRMATION']}}}))throw new InputError('Finish the current station before changing race availability.',409);
   await tx.eventMembership.update({where:{id:target.id},data:{gameplayExclusions:exclusions}});
   await tx.auditEntry.create({data:{eventId,actorId:user.id,targetId:target.id,targetUserId:target.userId,action:'GAMEPLAY_AVAILABILITY_CHANGED',detailsJson:{before:target.gameplayExclusions,after:exclusions}}});
   return {exclusions};
  });return reply(result);
 }catch(e){return reply({error:e instanceof InputError?e.message:'Unable to save availability. Refresh and retry.'},e instanceof InputError?e.status:503);}
}
