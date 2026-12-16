import 'server-only';
import {randomInt} from 'node:crypto';
import {db} from '@/lib/db';
import {InputError} from '@/lib/validation';
import type {Prisma} from '@/generated/prisma/client';
import {assignQuestions,publicQuestion,applyAnswers,leaders,rankSquads,releaseOrder,validateQuestion,validateBank,QUESTION_COUNT,QUESTION_MS,GRACE_MS,COUNTDOWN_MS,type Question,type Answer} from '@/lib/split-decision';
type Tx=Prisma.TransactionClient;
const json=(v:unknown)=>v as Prisma.InputJsonValue;
const rng=()=>randomInt(0,0x1000000)/0x1000000;
function check(v:unknown,msg:string,status=409):asserts v{if(!v)throw new InputError(msg,status);}

async function member(tx:Tx,eventId:string,userId:string,admin=false){
 const m=await tx.eventMembership.findUnique({where:{eventId_userId:{eventId,userId}},select:{id:true,role:true,active:true,teamId:true,user:{select:{active:true}},event:{select:{archivedAt:true,participantMode:true,state:true,hideStationDetails:true}}}});
 check(m?.active&&m.user.active&&!m.event.archivedAt,'Active event access required.',403);
 check(admin?m.role==='ORGANIZER':m.role==='PARTICIPANT'&&m.teamId,'Access denied.',403);return m;
}
async function standings(tx:Tx,eventId:string,setId:string,teamIds:string[]){
 const [teams,counts]=await Promise.all([tx.team.findMany({where:{eventId,id:{in:teamIds}},select:{id:true,name:true,color:true}}),tx.splitPlayer.groupBy({by:['teamId','ready'],where:{setId},_count:{_all:true},_sum:{correct:true,answered:true,late:true}})]);
 return teams.map(t=>{const rows=counts.filter(r=>r.teamId===t.id);return {...t,joined:rows.reduce((a,r)=>a+r._count._all,0),ready:rows.filter(r=>r.ready).reduce((a,r)=>a+r._count._all,0),correct:rows.reduce((a,r)=>a+(r._sum.correct??0),0),answered:rows.reduce((a,r)=>a+(r._sum.answered??0),0),late:rows.reduce((a,r)=>a+(r._sum.late??0),0)};});
}
export async function splitReleased(tx:Tx,eventId:string,teamId:string|null){const game=await tx.splitDecision.findUnique({where:{eventId},select:{released:true}});return !!teamId&&!!game?.released.includes(teamId);}
export async function requireSplitRelease(tx:Tx,eventId:string,teamId:string|null,mode:string){if(mode==='SPLIT'&&!await splitReleased(tx,eventId,teamId))throw new InputError('Map access has not been granted to your squad.',403);}
export async function readSplit(eventId:string,userId:string,view:'player'|'admin'|'display',includeBank=false){
 const tx=db(),m=await member(tx,eventId,userId,view!=='player');
 const g=await tx.splitDecision.findUnique({where:{eventId},select:{currentId:true,released:true,tied:true}});
 if(!g)return {now:Date.now(),phase:'NONE',released:[],tied:[],rows:[],...(view==='admin'&&includeBank?{bank:[]}:{})};
 const s=g.currentId?await tx.splitSet.findUnique({where:{id:g.currentId}}):null;
 const adminBank=view==='admin'&&includeBank?(await tx.splitDecision.findUnique({where:{eventId},select:{bank:true}}))?.bank:undefined;
 const teams=view==='player'?[]:await tx.team.findMany({where:{eventId},select:{id:true,name:true,color:true}});
 const rows=s&&view!=='player'?await standings(tx,eventId,s.id,s.teamIds):[];
 const p=view==='player'&&s?await tx.splitPlayer.findUnique({where:{setId_memberId:{setId:s.id,memberId:m.id}}}):null;
 return {now:Date.now(),phase:s?.phase??'NONE',setId:s?.id,number:s?.number,startsAt:s?.startsAt?.getTime()??null,graceMs:GRACE_MS,rows:rankSquads(rows).concat(rows.filter(r=>!r.joined)),released:g.released.map(id=>teams.find(t=>t.id===id)).filter(Boolean),tied:g.tied,teamCount:view==='player'?undefined:teams.length,teamIds:s?.teamIds??[],result:view==='player'?null:s?.result??null,...(view==='admin'&&includeBank?{bank:adminBank??[]}:{}),...(view==='player'?{teamId:m.teamId,memberId:m.id,eligible:!!m.teamId&&!!s?.teamIds.includes(m.teamId)&&m.event.participantMode==='SPLIT',deployed:g.released.includes(m.teamId!),joined:!!p,ready:p?.ready??false,packet:p&&s?.phase!=='LOBBY'?(p.questions as unknown as Question[]).map(publicQuestion):null,accepted:p?Object.keys(p.answers as object).map(Number):[]}:{} )};
}
export async function manageSplit(eventId:string,userId:string,b:Record<string,unknown>){
 return db().$transaction(async tx=>{
  await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${eventId} FOR UPDATE`;
  const m=await member(tx,eventId,userId,true);
  let g=await tx.splitDecision.findUnique({where:{eventId}});
  if(!g)g=await tx.splitDecision.create({data:{eventId,bank:json([])}});
  let s=g.currentId?await tx.splitSet.findUnique({where:{id:g.currentId}}):null;
  if(s){await tx.$queryRaw`SELECT id FROM "SplitSet" WHERE id=${s.id} FOR UPDATE`;s=await tx.splitSet.findUniqueOrThrow({where:{id:s.id}});}
  if(b.action==='archive'||b.action==='edit'||b.action==='import'){
   check(!s||['LOBBY','COMPLETE'].includes(s.phase),'Question bank is frozen during a prepared or active set.');
   let bank=g.bank as unknown as Question[];
   if(b.action==='import'){check(validateBank(b.questions),'Invalid bank: use a JSON array of distinct valid questions.',400);check(bank.length===0,'Bank already exists. Edit or archive existing questions instead of replacing it.');bank=b.questions;}
   else if(b.action==='archive'){const q=bank.find(q=>q.id===b.id);check(q&&typeof b.archived==='boolean','Invalid question.',400);q.archived=b.archived;}
   else{const q=b.question as Question;check(q&&validateQuestion(q),'Invalid question.',400);const existing=bank.findIndex(x=>x.id===q.id);check(existing>=0||bank.length<1000,'Question limit reached.');if(existing>=0)bank[existing]=q;else bank.push(q);}
   await tx.splitDecision.update({where:{eventId},data:{bank:json(bank)}});return {ok:true};
  }
  if(b.action==='open'){
   check(!s||s.phase==='COMPLETE','Finish the existing set first.');
   const teams=await tx.team.findMany({where:{eventId},select:{id:true}});
   const remaining=teams.map(t=>t.id).filter(id=>!g!.released.includes(id));const ids=g.tied.length?g.tied:remaining;
   check(ids.length>=2,'No further set required.');
   check(validateBank(g.bank),'Import the question bank before opening the lobby.',400);
   const next=await tx.splitSet.create({data:{eventId,number:(s?.number??0)+1,teamIds:ids}});
   if(s){const first=await tx.splitSet.findUniqueOrThrow({where:{eventId_number:{eventId,number:1}}});
    const roster=await tx.splitPlayer.findMany({where:{setId:first.id,teamId:{in:ids}},select:{memberId:true,teamId:true}});
    check(ids.every(id=>roster.some(p=>p.teamId===id)),'Original roster is incomplete.');
    await tx.splitPlayer.createMany({data:roster.map(p=>({...p,setId:next.id,questions:json([])}))});}
   await tx.splitDecision.update({where:{eventId},data:{currentId:next.id}});return {ok:true};
  }
  check(s&&b.setId===s.id,'Set changed. Refresh.');
  if(b.action==='prepare'){
   check(s.phase==='LOBBY'&&m.event.participantMode==='SPLIT','Open Split Decision mode and lobby first.');
   const ps=await tx.splitPlayer.findMany({where:{setId:s.id}});
   const valid=await tx.eventMembership.findMany({where:{eventId,id:{in:ps.map(p=>p.memberId)},role:'PARTICIPANT',active:true,user:{active:true}},select:{id:true,teamId:true}});
   check(s.number>1||ps.every(p=>valid.some(v=>v.id===p.memberId&&v.teamId===p.teamId)),'A joined agent is no longer eligible. Clear the first lobby and correct membership.');
   check(s.teamIds.every(id=>ps.some(p=>p.teamId===id)),'Every competing squad needs at least one joined agent.');
   const previous=await tx.splitPlayer.findMany({where:{memberId:{in:ps.map(p=>p.memberId)},set:{eventId,id:{not:s.id}}},select:{memberId:true,questions:true}});
   const bank=g.bank as unknown as Question[];
   const usedByTeam=new Map<string,Set<string>[]>();
   const packets=ps.map(p=>{const slots=usedByTeam.get(p.teamId)??Array.from({length:QUESTION_COUNT},()=>new Set<string>());usedByTeam.set(p.teamId,slots);const used=previous.filter(x=>x.memberId===p.memberId).flatMap(x=>(x.questions as unknown as Question[]).map(q=>q.id));try{return {memberId:p.memberId,questions:assignQuestions(bank,used,rng,slots)};}catch(e){throw new InputError((e as Error).message);}});
   // One bulk write, rather than holding the event lock for 150 sequential updates.
   const updated=await tx.$executeRaw`UPDATE "SplitPlayer" p SET questions=x.questions, ready=false FROM jsonb_to_recordset(${JSON.stringify(packets)}::jsonb) AS x("memberId" text, questions jsonb) WHERE p."setId"=${s.id} AND p."memberId"=x."memberId"`;
   check(updated===ps.length,'Roster changed during preparation.');
   await tx.splitSet.update({where:{id:s.id},data:{phase:'PREPARED'}});return {ok:true};
  }
  if(b.action==='reopen'){
   check(['PREPARED','LOBBY'].includes(s.phase),'Only an unstarted set can reopen.');if(s.number===1)await tx.splitPlayer.deleteMany({where:{setId:s.id}});else await tx.splitPlayer.updateMany({where:{setId:s.id},data:{questions:json([]),ready:false}});await tx.splitSet.update({where:{id:s.id},data:{phase:'LOBBY'}});return {ok:true};
  }
  if(b.action==='start'){
   check(s.phase==='PREPARED'&&m.event.participantMode==='SPLIT','Set must be prepared in Split Decision mode.');
   check(m.event.state==='LIVE'&&!m.event.hideStationDetails,'Start the Amazing Race and reveal station details before starting the set.');
   const counts=await standings(tx,eventId,s.id,s.teamIds);check(counts.every(r=>r.ready>0),'Every competing squad needs at least one ready agent.');
   check(b.allowUnready===true||counts.every(r=>r.ready===r.joined),'Wait for every joined agent to download their packet, or explicitly approve starting with unready agents counted.');
   await tx.splitSet.update({where:{id:s.id},data:{phase:'RUNNING',startsAt:new Date(Date.now()+COUNTDOWN_MS)}});await tx.auditEntry.create({data:{eventId,actorId:userId,action:'SPLIT_SET_STARTED',targetId:s.id,detailsJson:json({number:s.number,joined:counts.map(r=>({teamId:r.id,joined:r.joined,ready:r.ready})),allowUnready:b.allowUnready===true})}});return {ok:true};
  }
  if(b.action==='void'){
   check(s.phase==='RUNNING','Only an active set can be voided.');check(typeof b.reason==='string'&&b.reason.trim().length>=5&&b.reason.length<=300,'Provide a reason for voiding.',400);
   await tx.splitSet.update({where:{id:s.id},data:{phase:'COMPLETE',result:json({voided:true,reason:b.reason,rows:rankSquads(await standings(tx,eventId,s.id,s.teamIds)),winners:[]})}});
   await tx.auditEntry.create({data:{eventId,actorId:userId,action:'SPLIT_SET_VOIDED',targetId:s.id,detailsJson:json({reason:b.reason})}});return {ok:true};
  }
  if(b.action==='finish'){
   if(s.phase==='COMPLETE')return {ok:true};
   check(s.phase==='RUNNING'&&s.startsAt&&Date.now()>=s.startsAt.getTime()+QUESTION_COUNT*QUESTION_MS+GRACE_MS,'Wait for the synchronization grace period.');
   const rows=await standings(tx,eventId,s.id,s.teamIds),winners=leaders(rows);check(winners.length,'No joined agents.');
   const teams=await tx.team.findMany({where:{eventId},select:{id:true}});const {released,tied}=releaseOrder(g.released,winners,teams.map(t=>t.id));
   await tx.splitSet.update({where:{id:s.id},data:{phase:'COMPLETE',result:json({rows:rankSquads(rows),winners})}});
   await tx.splitDecision.update({where:{eventId},data:{released,tied}});await tx.auditEntry.create({data:{eventId,actorId:userId,action:'SPLIT_SET_COMPLETED',targetId:s.id,detailsJson:json({number:s.number,winners,released,tied})}});return {ok:true};
  }
  throw new InputError('Unknown organizer action.');
 },{timeout:30000});
}
export async function playerSplit(eventId:string,userId:string,b:Record<string,unknown>){
 const received=Date.now();return db().$transaction(async tx=>{
  const m=await member(tx,eventId,userId);check(m.event.participantMode==='SPLIT','Split Decision is not active.',403);
  const g=await tx.splitDecision.findUnique({where:{eventId},select:{currentId:true,released:true}});check(g?.currentId&&g.currentId===b.setId,'Set changed.');
  await tx.$queryRaw`SELECT id FROM "SplitSet" WHERE id=${g.currentId} FOR SHARE`;
  const s=await tx.splitSet.findUniqueOrThrow({where:{id:g.currentId}});check(m.teamId&&s.teamIds.includes(m.teamId)&&!g.released.includes(m.teamId),'Your squad is not competing.',403);
  const where={setId_memberId:{setId:s.id,memberId:m.id}};
  if(b.action==='join'){check(s.phase==='LOBBY'&&s.number===1,'Original roster is locked.');await tx.splitPlayer.upsert({where,create:{setId:s.id,memberId:m.id,teamId:m.teamId,questions:json([])},update:{}});return {ok:true};}
  await tx.$queryRaw`SELECT "memberId" FROM "SplitPlayer" WHERE "setId"=${s.id} AND "memberId"=${m.id} FOR UPDATE`;
  const p=await tx.splitPlayer.findUnique({where});check(p&&p.teamId===m.teamId,'Join the set first.',403);
  if(b.action==='ready'){check(s.phase==='PREPARED'||s.phase==='RUNNING','No prepared packet.');if(!p.ready)await tx.splitPlayer.update({where,data:{ready:true}});return {ok:true};}
  check(b.action==='answer'&&s.phase==='RUNNING'&&s.startsAt&&p.ready,'No active question packet.');
  check(Array.isArray(b.answers)&&b.answers.length<=QUESTION_COUNT,'Invalid answers.',400);
  const result=applyAnswers(p.questions as unknown as Question[],p.answers as unknown as Record<string,Answer>,b.answers,s.startsAt.getTime(),received);
  if(result.added)await tx.splitPlayer.update({where,data:{answers:json(result.answers),correct:result.correct,answered:result.answered,late:{increment:result.addedLate}}});
  return {ok:true,accepted:result.accepted,rejected:result.rejected};
 },{timeout:15000});
}
