import {currentUser} from '@/lib/auth';
import {db} from '@/lib/db';
import {readResults} from '@/server/results';
import {readOverall} from '@/server/overall';
import {readJudging} from '@/server/judging';
import {readVoting} from '@/server/voting';
import {privateHeaders} from '@/server/json-request';
import {InputError} from '@/lib/validation';
import {csvDocument,safeExportFilename} from '@/lib/csv-export';

export async function GET(_request:Request,{params}:{params:Promise<{eventId:string}>}){
 const headers={...privateHeaders,'Content-Type':'text/csv; charset=utf-8','X-Content-Type-Options':'nosniff'};
 try{
  const user=await currentUser();if(!user)return Response.json({error:'Sign in to export results.'},{status:401,headers:privateHeaders});
  const {eventId}=await params;
  const membership=await db().eventMembership.findUnique({where:{eventId_userId:{eventId,userId:user.id}},select:{active:true,role:true,user:{select:{active:true}}}});
  if(!membership?.active||!membership.user.active||membership.role!=='ORGANIZER'||user.accountSwitch)return Response.json({error:'Superadmin access is required to export event results.'},{status:403,headers:privateHeaders});
  const event=await db().event.findUnique({where:{id:eventId},select:{name:true,state:true,slug:true}});
  if(!event)return Response.json({error:'Event not found.'},{status:404,headers:privateHeaders});
  const [race,overall,judging,voting]=await Promise.all([readResults(user.id,eventId),readOverall(user.id,eventId),readJudging(user.id,eventId),readVoting(user.id,eventId)]);
  const rows:unknown[][]=[
   ['Section','Activity','Rank','Team / Participant','Result','Details','Status','Turnout'],
   ['Metadata','Event','','',event.name,'','', ''],
   ['Metadata','Event state','','',event.state,'','', ''],
   ['Metadata','Generated at','','',new Date().toISOString(),'','', '']
  ];
  const raceRule=race.teams[0]?.rule??'POINTS';
  for(const r of race.teams)rows.push(['Amazing Race','Team standings',r.pending?'Pending':r.rank,r.name,r.value,r.pending?'Incomplete route or result':`Rule: ${r.rule??raceRule}`,'Current organizer view','']);
  if(!race.teams.length)rows.push(['Amazing Race','Team standings','','','','','No standings available','']);
  if(race.award){for(const r of race.award.rows)rows.push(['Agent Contact',race.award.label,r.rank,r.name,r.value,`Mode: ${race.award.mode??'Not configured'}`,race.award.winners.includes(r.name)?'Current winner':'Current organizer view','']);}
  if(race.latest){for(const r of race.latest.teams)rows.push(['Approved Amazing Race',`Revision ${race.latest.revision}`,r.pending?'Pending':r.rank,r.name,r.value,r.pending?'Incomplete route or result':`Rule: ${r.rule??raceRule}`,'Approved snapshot',race.latest.createdAt]);if(race.latest.award)for(const r of race.latest.award.rows)rows.push(['Approved Agent Contact',`Revision ${race.latest.revision}`,r.rank,r.name,r.value,`Mode: ${race.latest.award.mode??'Not configured'}`,race.latest.award.winners.includes(r.name)?'Approved winner':'Approved snapshot',race.latest.createdAt]);}
  for(const revision of race.history)rows.push(['Amazing Race history',`Revision ${revision.revision}`,'',revision.actor,'',revision.reason, 'Saved revision',revision.createdAt]);
  const final=overall.finalized as {rows?:{id:string;name:string;rank:number;value:number;contributions?:{eventId:string;rank:number|null;credit:number|null;contribution:number|null}[]}[];finalizedAt?:string}|null;
  if(final&&!overall.stale&&Array.isArray(final.rows))for(const r of final.rows)rows.push(['Overall championship','Approved combined results',r.rank,r.name,r.value,(r.contributions??[]).map(c=>`${c.eventId}: rank ${c.rank??'pending'}, credit ${c.credit??'—'}, points ${c.contribution??'—'}`).join(' | '),`Approved ${final.finalizedAt??''}`,'']);
  else rows.push(['Overall championship','Approved combined results','','','','','Not finalized or requires review','']);
  for(const contest of judging.contests){
   if(!contest.results.length)rows.push(['Judging',contest.name,'','','','',contest.state,'']);
   for(const result of contest.results)rows.push(['Judging',contest.name,result.rank??'Pending',result.name,result.average===null?'Not scored':`${result.average} / ${result.maximum}`,`${result.submitted} / ${result.judges} judges submitted`,contest.resultsStatus??contest.state,'']);
   for(const sheet of contest.breakdown??[]){const candidate=contest.candidates.find(person=>person.id===sheet.candidateId);rows.push(['Judging detail',contest.name,'',candidate?.name??sheet.candidateId,sheet.total,Object.entries(sheet.scores).map(([criterion,score])=>`${criterion}: ${score}`).join(' | '),sheet.active===false?'Submitted by former judge':`Submitted by ${sheet.judgeName}`,sheet.submittedAt]);}
  }
  for(const poll of voting.polls){
   const turnout=poll.eligibleVoterCount===null? 'Unavailable':`${poll.turnoutCount??0}/${poll.eligibleVoterCount} (${poll.turnoutPercent??0}%)`;
   if(!poll.results?.length)rows.push(['Voting',poll.name,'','','',`Ballots: ${poll.ballotCount??'Unavailable'}`,poll.status,turnout]);
   for(const result of poll.results??[])rows.push(['Voting',poll.name,result.rank??'—',result.name,result.votes,`${result.category??result.squadName??''}${result.winner?' · winner':''}`,poll.status,turnout]);
  }
  const body=csvDocument(rows);
  return new Response(body,{headers:{...headers,'Content-Disposition':`attachment; filename="${safeExportFilename(event.slug||event.name)}-results-${new Date().toISOString().slice(0,10)}.csv"`}});
 }catch(error){
  const status=error instanceof InputError?error.status:503;
  return Response.json({error:error instanceof InputError?error.message:'Unable to export results. Refresh and try again.'},{status,headers:privateHeaders});
 }
}
