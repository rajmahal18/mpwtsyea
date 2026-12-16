import 'server-only';
import {requireSplitRelease} from './split-decision';
import {db} from '@/lib/db';
import {hashPassword,verifyPassword} from '@/lib/password';
import {InputError} from '@/lib/validation';
import {validDefusalPin,finalSubmissionTeam,finalTerminalModeOpen,validDualCodes,validFinalCode,normalizeFinalCode,syncDual,type DualCodes,type DualConfig,type DualState,type DefusalData,type DualView} from '@/lib/final-challenge';
import {passwordSetupRequired} from './password-setup';
import {runRevision,requireRunRevision} from './run-revision';
import {terminalAuthorized,type TerminalIdentity} from './final-terminal';
import {invalidateOverall} from './overall-invalidation';
import type {Prisma} from '@/generated/prisma/client';
type Tx=Prisma.TransactionClient;
async function scope(tx:Tx,actorId:string,eventId:string){
 const m=await tx.eventMembership.findUnique({where:{eventId_userId:{eventId,userId:actorId}},include:{user:{select:{active:true,mustChangePassword:true}},event:true}});
 if(!m?.active||!m.user.active||await passwordSetupRequired(tx,actorId,eventId,m.user.mustChangePassword)||!['ORGANIZER','PARTICIPANT'].includes(m.role))throw new InputError('Active captain or organizer access is required.',403);
 if(m.role==='PARTICIPANT')await requireSplitRelease(tx,eventId,m.teamId,m.event.participantMode);
 if(m.role==='PARTICIPANT'&&!m.teamId)throw new InputError('Squad membership required.',403);return m;
}
export async function finalChallengeReadiness(tx:Tx,eventId:string){
 const config=(await tx.overallRanking.findUnique({where:{eventId},select:{config:true}}))?.config as {raceRule?:string;raceScoring?:{stationIds?:string[]}}|undefined;
 const ids=config?.raceScoring?.stationIds;
 const teams=await tx.team.findMany({where:{eventId},include:{routeAssignment:true}});
 const outcomes=await tx.stationOutcome.findMany({where:{eventId},select:{teamId:true,stationId:true,visit:{select:{state:true,confirmedAt:true,releaseAt:true}}}});
 const now=new Date();
 const eligible=config?.raceRule==='STATION_PLACEMENTS'&&Array.isArray(ids)&&ids.length>0;
 const readyTeams=eligible?teams.filter(t=>Array.isArray(t.routeAssignment?.stationIds)&&ids.every(id=>(t.routeAssignment!.stationIds as string[]).includes(id)&&outcomes.some(o=>o.teamId===t.id&&o.stationId===id&&o.visit.state==='COMPLETED'&&o.visit.confirmedAt&&(!o.visit.releaseAt||o.visit.releaseAt<=now)))).length:0;
 const open=await tx.stationVisit.count({where:{eventId,state:{in:['QUEUED','ARRIVED','ACTIVE','AWAITING_CONFIRMATION']}}});
 return {teams,readyTeams,ready:!!eligible&&teams.length>0&&readyTeams===teams.length&&!open};
}
// Called with the event lock. Never overwrite manual or previously decided results.
async function settle(tx:Tx,c:NonNullable<Awaited<ReturnType<Tx['finalChallenge']['findUnique']>>>,eventId:string){
 if(!c.enabled||!c.startedAt||!c.deadlineAt||c.endedAt)return;
 const now=new Date();if(now<c.deadlineAt)return;
 const pending=await tx.finalChallengeTeam.findMany({where:{challengeId:c.id,successful:null}});
 for(const team of pending){
  await tx.finalChallengeTeam.update({where:{challengeId_teamId:{challengeId:c.id,teamId:team.teamId}},data:{successful:false}});
  if(!await tx.raceFinalResult.findUnique({where:{eventId_teamId:{eventId,teamId:team.teamId}}}))await tx.raceFinalResult.create({data:{eventId,teamId:team.teamId,actorId:c.ownerId,successful:false}});
 }
 await tx.finalChallenge.update({where:{id:c.id},data:{endedAt:c.deadlineAt}});
 if(pending.length){await invalidateOverall(tx,eventId,c.ownerId,'Final Challenge deadline reached. Review the race results.');await tx.auditEntry.create({data:{eventId,actorId:c.ownerId,action:'FINAL_CHALLENGE_EXPIRED',targetId:c.id,detailsJson:{failedTeamIds:pending.map(t=>t.teamId),deadlineAt:c.deadlineAt.toISOString()}}});}
}
export async function settleFinalChallengeForEvent(tx:Tx,eventId:string){
 const run=await runRevision(tx,eventId);let c=await tx.finalChallenge.findUnique({where:{eventId_runRevision:{eventId,runRevision:run}}});
 if(!c?.enabled||!c.startedAt||!c.deadlineAt||c.endedAt||new Date()<c.deadlineAt)return;
 await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${eventId} FOR UPDATE`;
 const event=await tx.event.findUniqueOrThrow({where:{id:eventId},select:{archivedAt:true}});if(event.archivedAt)return;
 c=await tx.finalChallenge.findUniqueOrThrow({where:{id:c.id}});await settle(tx,c,eventId);
}
export async function readFinalChallenge(actorId:string,eventId:string,identity?:TerminalIdentity):Promise<DefusalData>{return db().$transaction(async tx=>{
 const m=await scope(tx,actorId,eventId),revision=await runRevision(tx,eventId);let c=await tx.finalChallenge.findUnique({where:{eventId_runRevision:{eventId,runRevision:revision}}});
 if(c?.enabled&&c.startedAt&&!c.endedAt&&!m.event.archivedAt){await settleFinalChallengeForEvent(tx,eventId);c=await tx.finalChallenge.findUniqueOrThrow({where:{id:c.id}});}
 const organizer=m.role==='ORGANIZER',dualConfig=c?.dualConfig as DualConfig|null|undefined,dualEnabled=!!dualConfig&&!!c?.enabled;
 if(!organizer&&!dualEnabled&&!m.isCaptain)throw new InputError('Only captains can access the Final Challenge.',403);
 const terminalRequired=m.event.universalFinalTerminal&&!dualEnabled,authorized=terminalRequired&&!organizer&&identity?.userId===actorId?await terminalAuthorized(tx,eventId,revision,identity):false;
 const readiness=organizer?(c?.startedAt?{teams:await tx.team.findMany({where:{eventId},select:{id:true,name:true,color:true}}),readyTeams:await tx.finalChallengeTeam.count({where:{challengeId:c.id}}),ready:true}:await finalChallengeReadiness(tx,eventId)):(!c?.startedAt&&!!c&&!terminalRequired&&!dualEnabled)?await finalChallengeReadiness(tx,eventId):{teams:[],readyTeams:0,ready:!!c?.startedAt};
 const records=c&&(organizer||!terminalRequired||authorized)?await tx.finalChallengeTeam.findMany({where:{challengeId:c.id,...(!organizer&&!terminalRequired?{teamId:m.teamId!}:{})},include:{team:{select:{name:true,color:true}}},orderBy:{team:{name:'asc'}}}):[];
 const visible=organizer||!!c?.enabled&&!m.event.hideStationDetails;
 let dual:DualView|undefined;
 if(!organizer&&dualEnabled&&visible&&m.event.participantMode==='FINAL'&&c?.startedAt&&!identity?.switched){
  const state=(records[0]?.dualState??{}) as DualState;
  const role=m.isCaptain?'captain':'partner';
  const unlocked=!!state.unlocked&&(role!=='captain'||state.captainId===m.id);
  dual={role,unlocked,boxPin:role==='captain'&&unlocked?dualConfig!.boxPin:undefined,pending:state.pending&&Date.now()-state.pending.at<=dualConfig!.windowMs?state.pending:undefined,feedback:state.pending&&Date.now()-state.pending.at>dualConfig!.windowMs?`Synchronization failed: ${dualConfig!.windowMs/1000}-second window expired. Both agents retry.`:state.feedback};
 }

 return {dualEnabled:organizer?!!dualConfig:dualEnabled,dualWindowMs:dualConfig?.windowMs,dual,terminalRequired,terminalAuthorized:authorized,terminalReference:!organizer&&terminalRequired&&identity&&!identity.switched?identity.sessionId:undefined,enabled:visible&&!!c?.enabled,organizer,runRevision:revision,revision:c?.revision??0,ready:visible&&readiness.ready,readyTeams:organizer?readiness.readyTeams:0,teamCount:organizer?readiness.teams.length:0,durationSeconds:visible?c?.durationSeconds??null:null,startedAt:visible?c?.startedAt?.toISOString()??null:null,deadlineAt:visible?c?.deadlineAt?.toISOString()??null:null,endedAt:visible?c?.endedAt?.toISOString()??null:null,checkedAt:new Date().toISOString(),blocked:m.event.archivedAt!==null||!['PREPARING','READY','LIVE'].includes(m.event.state)||(!organizer&&dualEnabled&&m.event.participantMode!=='FINAL')||(!organizer&&terminalRequired&&(!authorized||!finalTerminalModeOpen(m.event.participantMode))),teams:visible?(organizer?(readiness.teams.map(t=>records.find(r=>r.teamId===t.id)??({teamId:t.id,team:{name:t.name,color:t.color},attempts:0,defusedAt:null,successful:null,pinHash:''}))):terminalRequired?(authorized?records:[]):records.filter(t=>t.teamId===m.teamId)).map(t=>({id:t.teamId,name:t.team.name,color:t.team.color,status:t.successful===true?'DEFUSED':t.successful===false?'EXPIRED':c?.startedAt?'ALERT':'WAITING',attempts:t.attempts,defusedAt:t.defusedAt?.toISOString()??null,...(organizer?{pinConfigured:!!t.pinHash}:{})})):[]};
 },{timeout:15000});}
export async function finalChallengeAction(actorId:string,eventId:string,value:unknown,identity?:TerminalIdentity){
 const v=value as {operation?:string;requestKey?:string;runRevision?:number;revision?:number;enabled?:boolean;durationSeconds?:number;pins?:Record<string,string>;pin?:string;teamId?:string;dual?:unknown};
 if(!v||!['configure','start','submit','dual-unlock','dual-activate'].includes(v.operation??'')||typeof v.requestKey!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v.requestKey))throw new InputError('Choose a Final Challenge action.');
 if(['submit','dual-unlock'].includes(v.operation??'')&&!validDefusalPin(v.pin))throw new InputError('Enter exactly six digits.');
 if(v.operation==='dual-activate'&&!validFinalCode(v.pin))throw new InputError('Enter your assigned alphanumeric CODE, including hyphens.');
 const receivedAt=Date.now(),requestKey=v.requestKey,requestBody=JSON.stringify({eventId,...v});
 return db().$transaction(async tx=>{
  await tx.$queryRaw`SELECT id FROM "User" WHERE id=${actorId} FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${eventId} FOR UPDATE`;
  const m=await scope(tx,actorId,eventId);await requireRunRevision(tx,eventId,v.runRevision);
  const dualAction=v.operation!.startsWith('dual-');
  if(v.operation==='submit'||dualAction?m.role!=='PARTICIPANT':m.role!=='ORGANIZER')throw new InputError('This action is not available for your role.',403);
  if(m.event.archivedAt||m.event.state==='PAUSED'||m.event.state==='FINALIZED')throw new InputError('Final Challenge actions are closed.',409);
  const run=await runRevision(tx,eventId);
  let c=await tx.finalChallenge.findUnique({where:{eventId_runRevision:{eventId,runRevision:run}}});
  const dualConfig=c?.dualConfig as DualConfig|null|undefined;
  if(v.operation==='submit'&&(dualConfig||!m.isCaptain))throw new InputError('Use the designated Final Mission protocol.',403);
  if(dualAction&&(!dualConfig||identity?.switched||m.event.participantMode!=='FINAL'))throw new InputError('Dual-key Final Mission is not active for this account.',403);
  const universal=m.event.universalFinalTerminal&&!dualConfig;
  const authorized=v.operation==='submit'&&universal&&identity?.userId===actorId?await terminalAuthorized(tx,eventId,run,identity):false;
  const targetTeam=v.operation==='submit'?finalSubmissionTeam(universal,m.teamId,v.teamId,authorized):null;
  if(v.operation==='submit'&&!targetTeam)throw new InputError(universal?'Use an approved terminal and select a squad.':'Choose your own squad.',403);
  if(v.operation==='submit'&&universal&&!finalTerminalModeOpen(m.event.participantMode))throw new InputError('Final Mission mode is not active.',409);
  const old=await tx.managementReceipt.findUnique({where:{actorId_requestKey:{actorId,requestKey}}});
  if(old){if(old.operation!=='final-challenge:'+v.operation||!await verifyPassword(requestBody,old.requestHash))throw new InputError('Retry the original request or refresh.',409);return old.responseJson;}
  if(c?.startedAt)await settle(tx,c,eventId);
  let response:{message:string;correct?:boolean;expired?:boolean};
  if(v.operation==='configure'){
   if(!['PREPARING','READY','LIVE'].includes(m.event.state))throw new InputError('Configure the challenge before the race ends.',409);
   if(c?.startedAt)throw new InputError('The challenge has started. Its PINs and duration are locked.',409);
   if((c?.revision??0)!==v.revision)throw new InputError('Settings changed. Refresh before saving.',409);
   if(typeof v.enabled!=='boolean'||!Number.isInteger(v.durationSeconds)||v.durationSeconds!<60||v.durationSeconds!>7200||!v.pins||typeof v.pins!=='object'||Array.isArray(v.pins))throw new InputError('Choose a duration from 1 to 120 minutes and six-digit PINs.');
   const readiness=await finalChallengeReadiness(tx,eventId);
   if(m.event.finalStationId)throw new InputError('This event uses the existing station-based finale. Keep that flow or review the configuration separately.',409);
   if(await tx.raceFinalResult.count({where:{eventId}}))throw new InputError('Final results already exist. They will not be replaced by a PIN challenge.',409);
   if(Object.keys(v.pins).some(id=>!readiness.teams.some(t=>t.id===id)))throw new InputError('Choose squads from this event.');
   if(v.dual!==undefined&&!validDualCodes(v.dual))throw new InputError('Enter the shared six-digit PIN, four-digit lockbox PIN and distinct CODE 1/CODE 2 for every squad.');
   const dual=v.dual as DualCodes|undefined;
   if(dualConfig&&!dual)throw new InputError('Dual-key configuration is locked to this protocol. Enter the codes to update settings.');
   if(dual&&(Object.keys(dual.keys).length!==readiness.teams.length||readiness.teams.some(t=>!Object.hasOwn(dual.keys,t.id))))throw new InputError('Enter CODE 1 and CODE 2 for every squad in this event.');
   const newDual: DualConfig|undefined=dual?{commonHash:await hashPassword(dual.unlockPin),boxPin:dual.boxPin,keys:Object.fromEntries(await Promise.all(readiness.teams.map(async t=>[t.id,{code1Hash:await hashPassword(normalizeFinalCode(dual.keys[t.id].code1)),code2Hash:await hashPassword(normalizeFinalCode(dual.keys[t.id].code2))}]))),windowMs:dual.windowMs}:undefined;
   for(const pin of Object.values(v.pins))if(pin!==''&&!validDefusalPin(pin))throw new InputError('PINs must contain exactly six digits.');
   const saved=c?await tx.finalChallengeTeam.findMany({where:{challengeId:c.id}}):[];
   if(!newDual&&v.enabled&&readiness.teams.some(t=>!v.pins![t.id]&&!saved.some(s=>s.teamId===t.id)))throw new InputError('Set a PIN for every squad before enabling.');
   c=await tx.finalChallenge.upsert({where:{eventId_runRevision:{eventId,runRevision:run}},create:{eventId,runRevision:run,ownerId:actorId,enabled:v.enabled,durationSeconds:v.durationSeconds!,...(newDual?{dualConfig:newDual}:{})},update:{ownerId:actorId,enabled:v.enabled,durationSeconds:v.durationSeconds!,revision:{increment:1},...(newDual?{dualConfig:newDual}:{})}});
   for(const t of readiness.teams){const pinHash=newDual?newDual.commonHash:v.pins[t.id]?await hashPassword(v.pins[t.id]):undefined;if(pinHash)await tx.finalChallengeTeam.upsert({where:{challengeId_teamId:{challengeId:c.id,teamId:t.id}},create:{challengeId:c.id,teamId:t.id,pinHash},update:{pinHash}});}
   response={message:v.enabled?(newDual?'Dual-key finale saved. Switch participants to Final Mission after regular stations finish.':universal?'Final Challenge enabled. Approve room terminals and start after all squads finish and release.':'Final Challenge enabled. Captains switch only after all squads finish and release.'):'Final Challenge saved and disabled.'};
  }else if(v.operation==='start'){
   if(m.event.state!=='LIVE'||!c?.enabled||c.startedAt)throw new InputError('Enable the challenge first. It can start only once while the race is Live.',409);
   if(c.revision!==v.revision)throw new InputError('Settings changed. Refresh before starting.',409);
   if(dualConfig&&m.event.participantMode!=='FINAL')throw new InputError('Switch participants to Final Mission before starting.',409);
   if(universal&&!finalTerminalModeOpen(m.event.participantMode))throw new InputError('Switch participants to Final Mission or Automatic before starting.',409);
   if(universal){const grants=await tx.finalTerminalGrant.findMany({where:{eventId,runRevision:run,session:{expiresAt:{gt:new Date()},parentSessionId:null,actingEventId:null,user:{active:true,mustChangePassword:false,memberships:{some:{eventId,active:true,role:"PARTICIPANT",isCaptain:true,teamId:{not:null}}}}}},select:{sessionId:true}});if(!grants.length)throw new InputError('Approve at least one room terminal before starting.',409);}
   const ready=await finalChallengeReadiness(tx,eventId),configured=await tx.finalChallengeTeam.findMany({where:{challengeId:c.id}});
   if(!ready.ready||configured.length!==ready.teams.length||ready.teams.some(t=>!configured.some(s=>s.teamId===t.id)||dualConfig&&!dualConfig.keys?.[t.id]))throw new InputError('All squads must finish and release from all regular stations, and each needs a PIN.',409);
   if(await tx.raceFinalResult.count({where:{eventId}}))throw new InputError('Final results already exist. Nothing was started.',409);
   const now=new Date();await tx.finalChallenge.update({where:{id:c.id},data:{ownerId:actorId,startedAt:now,deadlineAt:new Date(now.getTime()+c.durationSeconds*1000),revision:{increment:1}}});response={message:'Shared countdown started for all squads.'};
   }else if(dualAction){
   if(!dualConfig||!c?.enabled||!c.startedAt||!c.deadlineAt||c.endedAt||m.event.state!=='LIVE'||m.event.hideStationDetails||Date.now()>=c.deadlineAt.getTime())throw new InputError('Final Mission is not open or time expired.',409);
   const team=await tx.finalChallengeTeam.findUnique({where:{challengeId_teamId:{challengeId:c.id,teamId:m.teamId!}}});if(!team||team.successful!==null)throw new InputError('Squad finale is already closed.',409);
   const state=(team.dualState??{}) as DualState;
   const role=m.isCaptain?'captain':'partner';
   const keys=dualConfig.keys?.[m.teamId!];if(!keys)throw new InputError('Squad codes are not configured. Contact HQ.',409);
   let next:DualState={...state};
   let success=false;
   const last=role==='captain'?state.lastCaptainAttemptAt:state.memberAttempts?.[m.id];
   if(receivedAt-(last??0)<1000)throw new InputError('Wait one second before retrying your code.',429);
   if(v.operation==='dual-unlock'){
    if(role!=='captain')throw new InputError('Only the commander can unlock the box.',403);
    if(state.unlocked&&state.captainId===m.id)next.feedback='Lockbox already unlocked.';
    else if(await verifyPassword(v.pin!,dualConfig.commonHash)){next={...state,captainId:m.id,unlocked:true,pending:undefined,pendingActorId:undefined,feedback:'PIN accepted. Open the physical lockbox.'};}
    else next.feedback='Invalid common PIN. Try again.';
   }else{
    if(!state.unlocked||!state.captainId)throw new InputError('Commander must unlock the box first.',409);
    if(role==='captain'&&state.captainId!==m.id)throw new InputError('Enter the common PIN before activating.',409);
    const captainValid=await tx.eventMembership.findFirst({where:{id:state.captainId,eventId,teamId:m.teamId,active:true,role:'PARTICIPANT',isCaptain:true,user:{active:true,mustChangePassword:false}}});
    if(!captainValid)throw new InputError('Commander unavailable. Current commander must unlock the box again.',409);
    const code=normalizeFinalCode(v.pin!);
    const correct=await verifyPassword(code,role==='captain'?keys.code1Hash:keys.code2Hash);
    if(!correct){const swapped=await verifyPassword(code,role==='captain'?keys.code2Hash:keys.code1Hash);next.pending=undefined;next.pendingActorId=undefined;next.feedback=swapped?(role==='captain'?'Wrong terminal — enter CODE 1.':'Wrong terminal — enter CODE 2.'):'Invalid activation code for your squad. Both agents retry.';}
    else {
     let pending=state.pending;
     if(pending&&pending.role!==role){
      const prior=state.pendingActorId&&await tx.eventMembership.findFirst({where:{id:state.pendingActorId,eventId,teamId:m.teamId,active:true,role:'PARTICIPANT',isCaptain:pending.role==='captain',user:{active:true,mustChangePassword:false}}});
      if(!prior||state.pendingActorId===m.id)pending=undefined;
     }
     const result=syncDual(pending,role,receivedAt,dualConfig.windowMs);
     next.pending=result.pending;next.pendingActorId=result.pending?(result.pending===pending?state.pendingActorId:m.id):undefined;next.feedback=result.message;success=result.success;
    }
   }
   const acceptedAt=new Date();
   if(role==='captain')next.lastCaptainAttemptAt=receivedAt;else next.memberAttempts={...state.memberAttempts,[m.id]:receivedAt};
   if(acceptedAt>=c.deadlineAt)throw new InputError('Time expired. No more attempts are accepted.',409);
   await tx.finalChallengeTeam.update({where:{challengeId_teamId:{challengeId:c.id,teamId:m.teamId!}},data:{dualState:JSON.parse(JSON.stringify(next)),attempts:{increment:1},lastAttemptAt:acceptedAt,...(success?{successful:true,defusedAt:acceptedAt}:{})}});
   if(success){
    if(await tx.raceFinalResult.findUnique({where:{eventId_teamId:{eventId,teamId:m.teamId!}}}))throw new InputError('A final result already exists. Ask the organizer to review.',409);
    await tx.raceFinalResult.create({data:{eventId,teamId:m.teamId!,actorId:c.ownerId,successful:true}});
    await invalidateOverall(tx,eventId,c.ownerId,'Final Challenge defused. Review race results.');
    if(!await tx.finalChallengeTeam.count({where:{challengeId:c.id,successful:null}}))await tx.finalChallenge.update({where:{id:c.id},data:{endedAt:acceptedAt}});
   }
   response={message:next.feedback!,correct:success};
  }else{
   if(!c?.enabled||!c.startedAt||!c.deadlineAt||m.event.hideStationDetails)throw new InputError('Wait for the organizer to start the Final Challenge.',409);
   const team=await tx.finalChallengeTeam.findUnique({where:{challengeId_teamId:{challengeId:c.id,teamId:targetTeam!}}});if(!team)throw new InputError('That squad is not part of this challenge.',403);
   if(team.successful===true&&universal)throw new InputError('That squad has already completed the Final Mission.',409);
   if(team.successful===true)response={message:'Threat neutralized. Your squad has already defused the threat.',correct:true};
   else if(team.successful===false||new Date()>=c.deadlineAt)response={message:'Time expired. No more attempts are accepted.',expired:true};
   else{
    if(m.event.state!=='LIVE')throw new InputError('Submissions are closed.',409);
    if(universal&&identity){const grant=await tx.finalTerminalGrant.findUniqueOrThrow({where:{eventId_sessionId_runRevision:{eventId,sessionId:identity.sessionId,runRevision:run}}});if(grant.lastAttemptAt&&Date.now()-grant.lastAttemptAt.getTime()<1000)throw new InputError('Wait one second before the next attempt.',429);}
    if(team.lastAttemptAt&&Date.now()-team.lastAttemptAt.getTime()<1000)throw new InputError('Wait one second before the next attempt.',429);
    const acceptedAt=new Date(),correct=await verifyPassword(v.pin!,team.pinHash);
    if(universal&&identity)await tx.finalTerminalGrant.update({where:{eventId_sessionId_runRevision:{eventId,sessionId:identity.sessionId,runRevision:run}},data:{lastAttemptAt:acceptedAt}});
    await tx.finalChallengeTeam.update({where:{challengeId_teamId:{challengeId:c.id,teamId:targetTeam!}},data:{attempts:{increment:1},lastAttemptAt:acceptedAt,...(correct?{successful:true,defusedAt:acceptedAt}:{})}});
    if(correct){
     if(await tx.raceFinalResult.findUnique({where:{eventId_teamId:{eventId,teamId:targetTeam!}}}))throw new InputError('A final result already exists. Ask the organizer to review.',409);
     await tx.raceFinalResult.create({data:{eventId,teamId:targetTeam!,actorId:universal?actorId:c.ownerId,successful:true}});
     await invalidateOverall(tx,eventId,c.ownerId,'Final Challenge defused. Review race results.');
     if(!await tx.finalChallengeTeam.count({where:{challengeId:c.id,successful:null}}))await tx.finalChallenge.update({where:{id:c.id},data:{endedAt:acceptedAt}});
    }
    response={message:correct?(universal?'Threat neutralized. Selected squad is defused.':'Threat neutralized. Your squad is defused.'):'Incorrect PIN. Try again while time remains.',correct};
   }
  }
  await tx.auditEntry.create({data:{eventId,actorId,action:'FINAL_CHALLENGE_'+v.operation!.toUpperCase(),targetId:c?.id,detailsJson:{...(dualAction?{teamId:m.teamId,message:response.message,correct:response.correct??false}:v.operation==='submit'?{teamId:targetTeam,terminalSessionId:universal?identity?.sessionId:null,correct:response.correct??false,expired:response.expired??false}:{enabled:v.enabled??true,durationSeconds:v.durationSeconds??c?.durationSeconds})}}});
  await tx.managementReceipt.create({data:{actorId,requestKey,requestHash:await hashPassword(requestBody),operation:'final-challenge:'+v.operation,responseJson:response}});return response;
 },{timeout:20000,maxWait:15000});
}
