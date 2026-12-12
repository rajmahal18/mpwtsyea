import 'server-only';
import {db} from '@/lib/db';
import {InputError} from '@/lib/validation';
import {runRevision} from './run-revision';
import type {Prisma} from '@/generated/prisma/client';
export type TerminalIdentity={sessionId:string;userId:string;switched:boolean;expiresAt:Date};
export async function terminalAuthorized(tx:Prisma.TransactionClient,eventId:string,run:number,identity?:TerminalIdentity){
 if(!identity||identity.switched||identity.expiresAt<=new Date())return false;
 const grant=await tx.finalTerminalGrant.findUnique({where:{eventId_sessionId_runRevision:{eventId,sessionId:identity.sessionId,runRevision:run}},include:{session:{select:{userId:true,expiresAt:true,parentSessionId:true,actingEventId:true}}}});
 return !!grant&&grant.session.userId===identity.userId&&grant.session.expiresAt>new Date()&&!grant.session.parentSessionId&&!grant.session.actingEventId;
}
async function organizerScope(tx:Prisma.TransactionClient,eventId:string,identity:TerminalIdentity){
 const m=await tx.eventMembership.findUnique({where:{eventId_userId:{eventId,userId:identity.userId}},include:{event:true,user:{select:{active:true,mustChangePassword:true}}}});
 if(identity.switched||!m?.active||m.role!=='ORGANIZER'||!m.user.active||m.user.mustChangePassword)throw new InputError('Organizer access required.',403);
 return m.event;
}
async function eligibleSessions(tx:Prisma.TransactionClient,eventId:string){
 const members=await tx.eventMembership.findMany({where:{eventId,active:true,role:'PARTICIPANT',isCaptain:true,teamId:{not:null},user:{active:true,mustChangePassword:false}},select:{userId:true,user:{select:{name:true}},team:{select:{name:true}}}});
 const sessions=await tx.session.findMany({where:{userId:{in:members.map(m=>m.userId)},expiresAt:{gt:new Date()},parentSessionId:null,actingEventId:null},select:{id:true,userId:true,createdAt:true,expiresAt:true},orderBy:{createdAt:'desc'}});
 return sessions.map(s=>{const m=members.find(m=>m.userId===s.userId)!;return {sessionId:s.id,name:m.user.name,squad:m.team?.name??'',createdAt:s.createdAt.toISOString()};});
}
export async function readTerminals(eventId:string,identity:TerminalIdentity){return db().$transaction(async tx=>{
 const event=await organizerScope(tx,eventId,identity),run=await runRevision(tx,eventId);
 const sessions=event.universalFinalTerminal?await eligibleSessions(tx,eventId):[];
 const grants=event.universalFinalTerminal?await tx.finalTerminalGrant.findMany({where:{eventId,runRevision:run},select:{sessionId:true}}):[];
 return {enabled:event.universalFinalTerminal,runRevision:run,blocked:!!event.archivedAt||['ENDED','FINALIZED'].includes(event.state),sessions:sessions.map(s=>({...s,approved:grants.some(g=>g.sessionId===s.sessionId)}))};
 });}
export async function changeTerminal(eventId:string,identity:TerminalIdentity,value:unknown){
 const v=value as {sessionId?:unknown;approved?:unknown;runRevision?:unknown};
 if(!v||typeof v.sessionId!=='string'||v.sessionId.length>128||typeof v.approved!=='boolean'||!Number.isSafeInteger(v.runRevision))throw new InputError('Select a terminal and refresh its current status.');
 const sessionId=v.sessionId,approved=v.approved;
 return db().$transaction(async tx=>{
  await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${eventId} FOR UPDATE`;
  const event=await organizerScope(tx,eventId,identity),run=await runRevision(tx,eventId);
  if(!event.universalFinalTerminal||event.archivedAt||['ENDED','FINALIZED'].includes(event.state)||run!==v.runRevision)throw new InputError('Terminal settings are closed or changed. Refresh.',409);
  if(approved&&!(await eligibleSessions(tx,eventId)).some(s=>s.sessionId===sessionId))throw new InputError('That captain session is no longer eligible.',409);
  const where={eventId,sessionId,runRevision:run};
  const existing=await tx.finalTerminalGrant.findUnique({where:{eventId_sessionId_runRevision:where}});
  if(approved&&!existing)await tx.finalTerminalGrant.create({data:{...where,approvedBy:identity.userId}});
  else if(!approved&&existing)await tx.finalTerminalGrant.delete({where:{eventId_sessionId_runRevision:where}});
  if(approved!==!!existing)await tx.auditEntry.create({data:{eventId,actorId:identity.userId,action:approved?'FINAL_TERMINAL_APPROVED':'FINAL_TERMINAL_REVOKED',targetId:sessionId,detailsJson:{runRevision:run}}});
  return {message:approved?'Terminal approved.':'Terminal revoked.'};
 });
}
