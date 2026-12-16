import {requireMembership} from '@/lib/auth';
import {notFound} from 'next/navigation';
import {Shell} from '@/components/Shell';
import {MindGames} from '@/components/MindGames';
import '../mind.css';
export const metadata={title:'Mind Games Setup | Spy Chase'};
export default async function SetupPage({params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,{user,m}=await requireMembership(eventId);
 if(user.accountSwitch||m.event.archivedAt||m.role!=='ORGANIZER')notFound();
 return <Shell eventId={eventId} title="Mind Games Setup" role={m.role} name={user.name}><MindGames eventId={eventId} audience="admin" setupOnly/></Shell>;
}
