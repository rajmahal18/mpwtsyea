import {requireMembership} from '@/lib/auth';
import {notFound,redirect} from 'next/navigation';
import {Shell} from '@/components/Shell';
import {SplitDecision} from '@/components/SplitDecision';
import {splitReleased} from '@/server/split-decision';
import {db} from '@/lib/db';
import './split.css';
export default async function Page({params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,{user,m}=await requireMembership(eventId);
 if(m.event.archivedAt||!['ORGANIZER','PARTICIPANT'].includes(m.role)||user.accountSwitch&&m.role==='ORGANIZER')notFound();
 if(m.role==='PARTICIPANT'&&(m.event.participantMode!=='SPLIT'||await splitReleased(db(),eventId,m.teamId)))redirect(`/events/${eventId}`);
 return <Shell name={user.name} role={m.role} title="Operation: Split Decision" eventId={eventId}><SplitDecision eventId={eventId} view={m.role==='ORGANIZER'?'admin':'player'} memberId={m.id}/></Shell>;
}
