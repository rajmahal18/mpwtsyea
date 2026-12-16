import 'server-only';
import {db} from '@/lib/db';
import type {Prisma} from '@/generated/prisma/client';
import {parseCommsMessage} from '@/lib/comms';
import {staffRole,staffChannel,staffMessageVisible} from '@/lib/staff-comms';
import {InputError} from '@/lib/validation';
const messageSelect={id:true,senderId:true,senderName:true,senderRole:true,text:true,mime:true,createdAt:true} as const;
async function access(tx:Prisma.TransactionClient,eventId:string,userId:string){
 const m=await tx.eventMembership.findUnique({where:{eventId_userId:{eventId,userId}},include:{user:{select:{active:true,name:true}},event:{select:{archivedAt:true,staffCommsEnabled:true}}}});
 if(!m||!m.active||!m.user.active||m.event.archivedAt||!staffRole(m.role))throw new InputError('Staff access required.',403);
 return m;
}
async function directory(tx:Prisma.TransactionClient,eventId:string,self:string){
 return tx.eventMembership.findMany({where:{eventId,id:{not:self},role:{in:['ORGANIZER','FACILITATOR']},active:true,user:{active:true}},select:{id:true,role:true,user:{select:{name:true}}},orderBy:{user:{name:'asc'}}});
}
async function staffUnread(tx:Prisma.TransactionClient,eventId:string,self:string,peers:string[]){
 const rows=await tx.$queryRaw<{channel:string;count:bigint}[]>`SELECT x.channel,COUNT(*) AS count FROM "StaffCommsMessage" x LEFT JOIN "StaffCommsRead" r ON r."eventId"=x."eventId" AND r."memberId"=${self} AND r.channel=x.channel WHERE x."eventId"=${eventId} AND x."senderId"<>${self} AND ((x.channel='group' AND x."recipientId" IS NULL) OR (x."recipientId"=${self} AND x.channel<>'group')) AND (r."readAt" IS NULL OR (x."createdAt",x.id)>(r."readAt",r."readId")) GROUP BY x.channel`;
 const allowed=new Set(['group',...peers.map(p=>staffChannel(self,p))]);
 return rows.filter(r=>allowed.has(r.channel));
}
export async function staffUnreadCount(eventId:string,userId:string){
 return db().$transaction(async tx=>{
  const m=await access(tx,eventId,userId);
  if(!m.event.staffCommsEnabled)return 0;
  const people=await directory(tx,eventId,m.id);
  return (await staffUnread(tx,eventId,m.id,people.map(p=>p.id))).reduce((n,r)=>n+Number(r.count),0);
 },{isolationLevel:'RepeatableRead'});
}
export async function readStaffComms(eventId:string,userId:string,peer:string|null,before:string|null){
 return db().$transaction(async tx=>{
  const m=await access(tx,eventId,userId),enabled=m.event.staffCommsEnabled;
  const people=await directory(tx,eventId,m.id);
  const selected=peer||'group';if(selected!=='group'&&!people.some(p=>p.id===selected))throw new InputError('No conversation access.',403);
  const channel=staffChannel(m.id,selected),visible=enabled||m.role==='ORGANIZER';
  const scope={eventId,channel,OR:[{recipientId:null,channel:'group'},{senderId:m.id},{recipientId:m.id}]};
  const cursor=before&&visible?await tx.staffCommsMessage.findFirst({where:{...scope,id:before},select:{id:true,createdAt:true}}):null;
  if(before&&visible&&!cursor)throw new InputError('Invalid history cursor.');
  const messages=visible?await tx.staffCommsMessage.findMany({where:{AND:[scope,...(cursor?[{OR:[{createdAt:{lt:cursor.createdAt}},{createdAt:cursor.createdAt,id:{lt:cursor.id}}]}]:[])]},select:messageSelect,orderBy:[{createdAt:'desc'},{id:'desc'}],take:51}):[];
  const teams=[{id:'group',name:'All staff'},...people.map(p=>({id:p.id,name:p.user.name+' · '+(p.role==='ORGANIZER'?'HQ':'Facilitator')}))];
  // Single query for latest incoming message and durable read markers; no audio payloads.
  const unread=visible?await tx.$queryRaw<{channel:string}[]>`SELECT DISTINCT x.channel FROM "StaffCommsMessage" x LEFT JOIN "StaffCommsRead" r ON r."eventId"=x."eventId" AND r."memberId"=${m.id} AND r.channel=x.channel WHERE x."eventId"=${eventId} AND x."senderId"<>${m.id} AND (x.channel='group' OR x."recipientId"=${m.id}) AND (r."readAt" IS NULL OR (x."createdAt",x.id)>(r."readAt",r."readId"))`:[];
  const unreadChannels=new Set(unread.map(x=>x.channel));
  return {staff:[],enabled,organizer:m.role==='ORGANIZER',memberId:m.id,teams:teams.map(t=>({...t,unread:unreadChannels.has(staffChannel(m.id,t.id))})),teamId:selected,messages:messages.slice(0,50).reverse(),hasOlder:messages.length>50};
 },{isolationLevel:'RepeatableRead'});
}
export async function writeStaffComms(eventId:string,userId:string,raw:unknown){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new InputError('Invalid request.');const body=raw as Record<string,unknown>;
 return db().$transaction(async tx=>{
  await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${eventId} FOR UPDATE`;
  const m=await access(tx,eventId,userId);
  if(body.operation==='enable'){
   if(m.role!=='ORGANIZER'||typeof body.enabled!=='boolean')throw new InputError('Organizer access required.',403);
   await tx.event.update({where:{id:eventId},data:{staffCommsEnabled:body.enabled}});return {ok:true};
  }
  if(!m.event.staffCommsEnabled)throw new InputError('Staff Comms is closed.',409);
  const peer=body.teamId;
  if(typeof peer!=='string'||peer===m.id||peer.length>120||peer!=='group'&&!(await directory(tx,eventId,m.id)).some(p=>p.id===peer))throw new InputError('No conversation access.',403);
  const channel=staffChannel(m.id,peer),recipientId=peer==='group'?null:peer;
  if(body.operation==='read'){
   if(typeof body.id!=='string')throw new InputError('Invalid read marker.');
   const msg=await tx.staffCommsMessage.findFirst({where:{eventId,channel,id:body.id},select:{id:true,createdAt:true,channel:true,senderId:true,recipientId:true}});
   if(!msg||!staffMessageVisible(msg,m.id))throw new InputError('No conversation access.',403);
   await tx.$executeRaw`INSERT INTO "StaffCommsRead" ("eventId","memberId",channel,"readAt","readId") VALUES (${eventId},${m.id},${channel},${msg.createdAt},${msg.id}) ON CONFLICT ("eventId","memberId",channel) DO UPDATE SET "readAt"=EXCLUDED."readAt","readId"=EXCLUDED."readId" WHERE ("StaffCommsRead"."readAt","StaffCommsRead"."readId")<(EXCLUDED."readAt",EXCLUDED."readId")`;
   return {ok:true};
  }
  if(body.operation!==undefined)throw new InputError('Invalid operation.');
  const {teamId:_,...message}=parseCommsMessage(body);
  const old=await tx.staffCommsMessage.findUnique({where:{id:message.id}});
  if(old){const same=old.audio===null&&message.audio===null||old.audio!==null&&message.audio!==null&&Buffer.from(old.audio).equals(Buffer.from(message.audio));if(old.eventId===eventId&&old.channel===channel&&old.senderId===m.id&&old.text===message.text&&old.mime===message.mime&&same)return {ok:true};throw new InputError('Message ID conflict.',409);}
  const recent=await tx.staffCommsMessage.count({where:{senderId:m.id,createdAt:{gte:new Date(Date.now()-60000)}}});if(recent>=20)throw new InputError('Please wait before sending more messages.',429);
  await tx.staffCommsMessage.create({data:{...message,eventId,channel,recipientId,senderId:m.id,senderName:m.user.name,senderRole:m.role}});return {ok:true};
 });
}
export async function readStaffAudio(eventId:string,userId:string,id:string){
 return db().$transaction(async tx=>{
  const m=await access(tx,eventId,userId);if(!m.event.staffCommsEnabled&&m.role!=='ORGANIZER')throw new InputError('Staff Comms is closed.',403);
  const file=await tx.staffCommsMessage.findFirst({where:{eventId,id,OR:[{channel:'group',recipientId:null},{senderId:m.id},{recipientId:m.id}]},select:{audio:true,mime:true,channel:true,senderId:true,recipientId:true}});
  if(!file?.audio||!file.mime||!staffMessageVisible(file,m.id))throw new InputError('Recording not found.',404);
  const peer=file.senderId===m.id?file.recipientId:file.senderId;if(file.channel!=='group'&&!(await directory(tx,eventId,m.id)).some(p=>p.id===peer))throw new InputError('Recording not found.',404);
  return file;
 },{isolationLevel:'RepeatableRead'});
}
