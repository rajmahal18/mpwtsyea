import {requireMembership} from '@/lib/auth';
import {notFound,redirect} from 'next/navigation';
import {Shell} from '@/components/Shell';
import {BetGames} from '@/components/BetGames';
import {eventModeStatus} from '@/server/event-mode';
import '../mind-games/mind.css';
import '../bet-agent/bet.css';
export const metadata={title:'Mission: Bridge Drop | Spy Chase'};
export default async function BridgePage({params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,{user,m}=await requireMembership(eventId);
 if((user.accountSwitch && m.role === 'ORGANIZER')||m.event.archivedAt||!['PARTICIPANT','FACILITATOR','ORGANIZER'].includes(m.role))notFound();
 if(m.role!=='ORGANIZER'){const status=await eventModeStatus(user.id,eventId);if(status.destination!==`/events/${eventId}/bridge-building`)redirect(`/events/${eventId}`);}
 return <Shell eventId={eventId} title="Mission: Bridge Drop" role={m.role} name={user.name}><BetGames eventId={eventId} audience={m.role==='ORGANIZER'?'admin':'player'} bridgeOnly/></Shell>;
}
