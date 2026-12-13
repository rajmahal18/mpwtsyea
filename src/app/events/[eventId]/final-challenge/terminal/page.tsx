import {notFound} from 'next/navigation';
import {requireMembership} from '@/lib/auth';
import {Shell} from '@/components/Shell';
import {UniversalFinalTerminal} from '@/components/FinalChallenge';
export default async function Page({params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,{user,m}=await requireMembership(eventId);
 if(m.role!=='PARTICIPANT'||!m.isCaptain||!m.teamId||!m.event.universalFinalTerminal)notFound();
 return <Shell name={user.name} title="Final Mission terminal" role="PARTICIPANT" eventId={eventId}><UniversalFinalTerminal eventId={eventId}/></Shell>;
}

export const metadata = { title: "Challenge terminal | Spy Chase" };
