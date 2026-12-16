import {requireMembership} from '@/lib/auth';
import {notFound} from 'next/navigation';
import {SplitDecision} from '@/components/SplitDecision';
import '../split.css';
export default async function Page({params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,{user,m}=await requireMembership(eventId);if(m.role!=='ORGANIZER'||user.accountSwitch||m.event.archivedAt)notFound();
 return <SplitDecision eventId={eventId} view="display" memberId={m.id}/>;
}
