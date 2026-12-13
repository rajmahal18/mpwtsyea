import {requireMembership} from '@/lib/auth';
import {Shell} from '@/components/Shell';
import {eventModeStatus} from '@/server/event-mode';
import {redirect} from 'next/navigation';
export default async function Standby({params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,{user,m}=await requireMembership(eventId),status=await eventModeStatus(user.id,eventId);
 if(status.destination!==`/events/${eventId}/standby`)redirect(status.destination);
 return <Shell name={user.name} role={m.role} title="Awaiting assignment" eventId={eventId}><section className="panel"><span className="eyebrow">FIELD NETWORK / STANDBY</span><h2>Stand by, agent.</h2><p>Your next activity will appear automatically when the organizer switches the event mode. Keep this page open.</p></section></Shell>;
}

export const metadata = { title: "Standby | Spy Chase" };
