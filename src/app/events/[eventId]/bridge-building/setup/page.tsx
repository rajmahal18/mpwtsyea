import {requireMembership} from '@/lib/auth';
import {notFound} from 'next/navigation';
import {Shell} from '@/components/Shell';
import {BetGames} from '@/components/BetGames';
import '../../mind-games/mind.css';
import '../../bet-agent/bet.css';
export const metadata={title:'Bridge Building Setup | Spy Chase'};
export default async function SetupPage({params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,{user,m}=await requireMembership(eventId);
 if(user.accountSwitch||m.event.archivedAt||m.role!=='ORGANIZER')notFound();
 return <Shell eventId={eventId} title="Bridge Building Setup" role={m.role} name={user.name}><BetGames eventId={eventId} audience="admin" setupOnly bridgeOnly/></Shell>;
}
