import {EventRecap} from '@/components/EventRecap';
import {readEventRecap,eventRecapFocused} from '@/server/event-recap';
import {requireMembership} from '@/lib/auth';
import {readResults} from '@/server/results';
import {readResultCenter} from '@/server/result-sharing';
import {Shell} from '@/components/Shell';
import {ResultsReview} from '@/components/ResultsReview';
import {FinalResults} from '@/components/FinalResults';
import {MissionResultTable} from '@/components/MissionResult';
import {ResultCenter} from '@/components/ResultCenter';
import {ResultContext} from '@/components/ResultContext';
import {readVoting} from '@/server/voting';
import {VotingResults} from '@/components/CategoryVoting';
import Link from 'next/link';
export default async function ResultsPage({params,searchParams}:{params:Promise<{eventId:string}>;searchParams:Promise<{section?:string;share?:string;poll?:string;activity?:string}>}){
 const {eventId}=await params,{section,share,poll,activity}=await searchParams;const {user,m}=await requireMembership(eventId);
 if(!section&&m.role!=='ORGANIZER'&&await eventRecapFocused(eventId,m.role,m.event.state))return <Shell name={user.name} title="Event Results" role={m.role} eventId={eventId}><EventRecap data={await readEventRecap(user.id,eventId)}/></Shell>;
 if(!section&&share==='recap'&&m.role==='ORGANIZER')return <Shell name={user.name} title="Event Results" role={m.role} eventId={eventId}><p><Link href={`/events/${eventId}/results`}>Back to result controls</Link></p><EventRecap data={await readEventRecap(user.id,eventId)}/></Shell>;
 const mission=section==='build-bet'?(await readResultCenter(user.id,eventId)).items.find(i=>i.key==='build-bet:'+activity):null;
 const vote=section==='voting'?(await readVoting(user.id,eventId)).polls.find(p=>p.id===poll):null;
 return <Shell name={user.name} title={section==='race'?'Amazing Race results':section==='voting'?'Voting results':section==='build-bet'?'Mission: Build and Bet':'Results'} role={m.role} eventId={eventId}>{m.role==='ORGANIZER'&&<section className="panel results-export-panel"><div><div className="eyebrow">DOCUMENTATION / EXPORT</div><h2>Download event results</h2><p>Export current Amazing Race standings, Agent Contact awards, approved overall results, judging standings and voting totals as a spreadsheet-friendly CSV.</p></div><a className="button" href={`/api/events/${eventId}/exports/results`}>Download results CSV</a></section>}{section==='race'?<><ResultContext actorId={user.id} eventId={eventId} resultKey="race"/>{m.role==='ORGANIZER'?<ResultsReview initial={await readResults(user.id,eventId)}/>:<FinalResults data={await readResults(user.id,eventId)}/>}</>:section==='voting'?<><ResultContext actorId={user.id} eventId={eventId} resultKey={'voting:'+poll}/>{vote?.results?<section className="voting-workspace"><h2>{vote.name}</h2>{m.role==='ORGANIZER'&&<p>{vote.publishedAt?'Approved voting results':'Voting results preview'} · <Link className="text-action" href={`/events/${eventId}/voting`}>Open voting controls</Link></p>}<VotingResults poll={vote}/></section>:<section><h2>Voting results have not been shared yet</h2><p>Results will appear here when your organizer shares them.</p></section>}</>:section==='build-bet'?<><ResultContext actorId={user.id} eventId={eventId} resultKey={'build-bet:'+activity}/>{mission?.mission?<MissionResultTable mission={mission.mission}/>:<section className="sealed-results"><h2>Mission results have not been shared yet</h2><p>Results will appear here when your organizer shares them.</p></section>}</>:<ResultCenter initial={await readResultCenter(user.id,eventId)} share={share}/>}</Shell>;
}

export const metadata = { title: "Results | Spy Chase" };
