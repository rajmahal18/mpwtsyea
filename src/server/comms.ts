import 'server-only';
import {db} from '@/lib/db';
import type {Prisma} from '@/generated/prisma/client';
import {commsScope,canReadChannel,parseCommsMessage} from '@/lib/comms';
import {InputError} from '@/lib/validation';
export async function commsAccess(tx:Prisma.TransactionClient,eventId:string,userId:string){
 const m=await tx.eventMembership.findUnique({where:{eventId_userId:{eventId,userId}},include:{user:{select:{active:true,name:true}},event:{select:{archivedAt:true,commsEnabled:true,commsFacilitatorIds:true}}}});
 if(!m)throw new InputError('No channel access.',403);
 const scope=commsScope({role:m.role,active:m.active,userActive:m.user.active,isCaptain:m.isCaptain,teamId:m.teamId,finalAssigned:m.event.commsFacilitatorIds.includes(m.id),archived:!!m.event.archivedAt});
 if(!scope)throw new InputError('No channel access.',403);
 return {m,scope};
}
// Squad markers share the existing read-marker table, in a disjoint namespace.
// Staff channels are either 'group' or JSON arrays, never 'squad:' prefixed.
async function squadUnread(tx:Prisma.TransactionClient,eventId:string,memberId:string,scope:string){
 return tx.$queryRaw<{teamId:string;count:bigint}[]>`SELECT x."teamId",COUNT(*) AS count FROM "CommsMessage" x LEFT JOIN "StaffCommsRead" r ON r."eventId"=x."eventId" AND r."memberId"=${memberId} AND r.channel=('squad:' || x."teamId") WHERE x."eventId"=${eventId} AND x."senderId"<>${memberId} AND (${scope}='ALL' OR x."teamId"=${scope}) AND (r."readAt" IS NULL OR (x."createdAt",x.id)>(r."readAt",r."readId")) GROUP BY x."teamId"`;
}
export async function squadUnreadCount(eventId:string,userId:string){
 return db().$transaction(async tx=>{
  const {m,scope}=await commsAccess(tx,eventId,userId);
  if(!m.event.commsEnabled)return 0;
  return (await squadUnread(tx,eventId,m.id,scope)).reduce((n,r)=>n+Number(r.count),0);
 },{isolationLevel:'RepeatableRead'});
}
const messageSelect={id:true,senderId:true,senderName:true,senderRole:true,text:true,mime:true,createdAt:true} as const;
export async function readComms(eventId:string,userId:string,teamId:string|null,before:string|null){
 return db().$transaction(async tx=>{
  const {m,scope}=await commsAccess(tx,eventId,userId);
  const teams=await tx.team.findMany({where:{eventId,...(scope==='ALL'?{}:{id:scope})},select:{id:true,name:true},orderBy:{name:'asc'}});
  const selected=teamId||teams[0]?.id||null;
  if(selected&&!teams.some(t=>t.id===selected))throw new InputError('No channel access.',403);
  const canRead=m.role==='ORGANIZER'||m.event.commsEnabled;
  let cursor: {id:string;createdAt:Date}|null=null;
  if(before&&selected&&canRead){cursor=await tx.commsMessage.findFirst({where:{eventId,teamId:selected,id:before},select:{id:true,createdAt:true}});if(!cursor)throw new InputError('Invalid history cursor.');}
  const messages=selected&&canRead?await tx.commsMessage.findMany({where:{eventId,teamId:selected,...(cursor?{OR:[{createdAt:{lt:cursor.createdAt}},{createdAt:cursor.createdAt,id:{lt:cursor.id}}]}:{})},select:messageSelect,orderBy:[{createdAt:'desc'},{id:'desc'}],take:51}):[];
  const staff=m.role==='ORGANIZER'?await tx.eventMembership.findMany({where:{eventId,role:'FACILITATOR',active:true,user:{active:true}},select:{id:true,user:{select:{name:true}}},orderBy:{user:{name:'asc'}}}):[];
  const unread=new Set((m.event.commsEnabled?await squadUnread(tx,eventId,m.id,scope):[]).map(x=>x.teamId));
  return {staff:staff.map(x=>({id:x.id,name:x.user.name,allowed:m.event.commsFacilitatorIds.includes(x.id)})),enabled:m.event.commsEnabled,organizer:m.role==='ORGANIZER',memberId:m.id,teams:teams.map(t=>({...t,unread:unread.has(t.id)})),teamId:selected,messages:messages.slice(0,50).reverse(),hasOlder:messages.length>50};
 },{isolationLevel:'RepeatableRead'});
}
export async function writeComms(eventId:string,userId:string,raw:unknown){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new InputError('Invalid request.');
 const body=raw as Record<string,unknown>;
 return db().$transaction(async tx=>{
  // Serialize writes with existing event lifecycle and configuration operations.
  await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${eventId} FOR UPDATE`;
  const {m,scope}=await commsAccess(tx,eventId,userId);
  if(body.operation==='enable'){
   if(m.role!=='ORGANIZER'||typeof body.enabled!=='boolean')throw new InputError('Organizer access required.',403);

   await tx.event.update({where:{id:eventId},data:{commsEnabled:body.enabled}});
   return {ok:true};
  }
  if(body.operation==='staff'){
   if(m.role!=='ORGANIZER'||typeof body.memberId!=='string'||typeof body.allowed!=='boolean')throw new InputError('Organizer access required.',403);
   const target=await tx.eventMembership.findFirst({where:{eventId,id:body.memberId,role:'FACILITATOR',active:true,user:{active:true}},select:{id:true}});
   if(!target)throw new InputError('Active facilitator required.',409);
   const ids=new Set(m.event.commsFacilitatorIds);if(body.allowed)ids.add(target.id);else ids.delete(target.id);
   await tx.event.update({where:{id:eventId},data:{commsFacilitatorIds:[...ids]}});return {ok:true};
  }
  if(!m.event.commsEnabled)throw new InputError('Comms is closed.',409);
  if(body.operation==='read'){
   if(typeof body.teamId!=='string'||typeof body.id!=='string'||!canReadChannel(scope,body.teamId))throw new InputError('No channel access.',403);
   const msg=await tx.commsMessage.findFirst({where:{eventId,teamId:body.teamId,id:body.id},select:{id:true,createdAt:true,teamId:true}});
   if(!msg)throw new InputError('No channel access.',403);
   const channel='squad:'+msg.teamId;
   await tx.$executeRaw`INSERT INTO "StaffCommsRead" ("eventId","memberId",channel,"readAt","readId") VALUES (${eventId},${m.id},${channel},${msg.createdAt},${msg.id}) ON CONFLICT ("eventId","memberId",channel) DO UPDATE SET "readAt"=EXCLUDED."readAt","readId"=EXCLUDED."readId" WHERE ("StaffCommsRead"."readAt","StaffCommsRead"."readId")<(EXCLUDED."readAt",EXCLUDED."readId")`;
   return {ok:true};
  }
  const message=parseCommsMessage(body);
  if(!canReadChannel(scope,message.teamId)||!await tx.team.findFirst({where:{eventId,id:message.teamId},select:{id:true}}))throw new InputError('No channel access.',403);
  const old=await tx.commsMessage.findUnique({where:{id:message.id},select:{eventId:true,teamId:true,senderId:true,text:true,mime:true,audio:true}});
  if(old){
   const sameAudio=old.audio===null&&message.audio===null||old.audio!==null&&message.audio!==null&&Buffer.from(old.audio).equals(Buffer.from(message.audio));
   if(old.eventId===eventId&&old.teamId===message.teamId&&old.senderId===m.id&&old.text===message.text&&old.mime===message.mime&&sameAudio)return {ok:true};
   throw new InputError('Message ID conflict.',409);
  }
  const recent=await tx.commsMessage.count({where:{senderId:m.id,createdAt:{gte:new Date(Date.now()-60000)}}});
  if(recent>=20)throw new InputError('Please wait before sending more messages.',429);
  await tx.commsMessage.create({data:{...message,eventId,senderId:m.id,senderName:m.user.name,senderRole:m.role}});
  return {ok:true};
 });
}
export async function readCommsAudio(eventId:string,userId:string,id:string){
 return db().$transaction(async tx=>{
  const {m,scope}=await commsAccess(tx,eventId,userId);
  if(!m.event.commsEnabled&&m.role!=='ORGANIZER')throw new InputError('Comms is closed.',403);
  const file=await tx.commsMessage.findFirst({where:{eventId,id,...(scope==='ALL'?{}:{teamId:scope})},select:{audio:true,mime:true}});
  if(!file?.audio||!file.mime)throw new InputError('Recording not found.',404);
  return file;
 },{isolationLevel:'RepeatableRead'});
}
