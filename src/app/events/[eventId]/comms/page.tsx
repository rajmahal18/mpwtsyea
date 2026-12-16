import {requireMembership} from '@/lib/auth';
import {db} from '@/lib/db';
import {commsAccess} from '@/server/comms';
import {Shell} from '@/components/Shell';
import {AgentComms} from '@/components/AgentComms';
import {InputError} from '@/lib/validation';
import {notFound} from 'next/navigation';
export default async function Page({params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,{user,m}=await requireMembership(eventId);
 if(user.mustChangePassword)notFound();
 try{await commsAccess(db(),eventId,user.id);}catch(e){if(e instanceof InputError)notFound();throw e;}
 return <Shell name={user.name} title="Agent Comms" role={m.role} eventId={eventId}><AgentComms eventId={eventId} userId={user.id}/></Shell>;
}
export const metadata={title:'Agent Comms | Spy Chase'};
