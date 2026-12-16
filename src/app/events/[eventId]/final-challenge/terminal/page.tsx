import {notFound} from 'next/navigation';
import {requireMembership} from '@/lib/auth';
import {db} from '@/lib/db';
import {runRevision} from '@/server/run-revision';
import {Shell} from '@/components/Shell';
import {UniversalFinalTerminal} from '@/components/FinalChallenge';
export default async function Page({params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,{user,m}=await requireMembership(eventId);
 const dual=m.event.participantMode==='FINAL'&&(await db().finalChallenge.findUnique({where:{eventId_runRevision:{eventId,runRevision:await runRevision(db(),eventId)},enabled:true},select:{dualConfig:true}}))?.dualConfig;
 if(m.role!=='PARTICIPANT'||!m.teamId||(!dual&&(!m.isCaptain||!m.event.universalFinalTerminal)))notFound();
 return <Shell name={user.name} title="Final Mission terminal" role="PARTICIPANT" eventId={eventId}><UniversalFinalTerminal eventId={eventId}/></Shell>;
}

export const metadata = { title: "Challenge terminal | Spy Chase" };
