import {requireMembership} from '@/lib/auth';
import {db} from '@/lib/db';
import {commsAccess} from '@/server/comms';
import {Shell} from '@/components/Shell';
import {AgentComms} from '@/components/AgentComms';
import {InputError} from '@/lib/validation';
import Link from 'next/link';
import {staffRole} from '@/lib/staff-comms';
import {notFound} from 'next/navigation';
export default async function Page({params,searchParams}:{params:Promise<{eventId:string}>;searchParams:Promise<{channel?:string}>}){
 const {eventId}=await params,{user,m}=await requireMembership(eventId);
 if(user.mustChangePassword||!user.active||m.event.archivedAt)notFound();
 const staff=staffRole(m.role)&&!user.accountSwitch;let squad=true;
 try{await commsAccess(db(),eventId,user.id);}catch(e){if(e instanceof InputError)squad=false;else throw e;}
 if(!staff&&!squad)notFound();
 const requested=(await searchParams).channel,staffMode=staff&&(requested!=='squad'||!squad);
 const base=`/events/${eventId}/comms`;
 return <Shell name={user.name} title="Agent Comms" role={m.role} eventId={eventId}>{staff&&squad&&<nav className="comms-tabs" aria-label="Communication channels"><Link href={`${base}?channel=squad`} aria-current={!staffMode?'page':undefined}>Squad Channels</Link><Link href={`${base}?channel=staff`} aria-current={staffMode?'page':undefined}>Staff Comms</Link></nav>}<AgentComms key={`${user.id}:${staffMode}`} eventId={eventId} userId={user.id} staffMode={staffMode}/></Shell>;
}
export const metadata={title:'Agent Comms | Spy Chase'};
