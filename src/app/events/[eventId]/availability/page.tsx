import {notFound} from 'next/navigation';
import {requireMembership} from '@/lib/auth';
import {db} from '@/lib/db';
import {Shell} from '@/components/Shell';
import {SquadAvailability} from '@/components/SquadAvailability';
export default async function Page({params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,{user,m}=await requireMembership(eventId);
 if((user.accountSwitch && m.role === 'ORGANIZER')||!(m.role==='ORGANIZER'||m.role==='PARTICIPANT'&&m.isCaptain&&m.teamId))notFound();
 const members=await db().eventMembership.findMany({where:{eventId,active:true,role:'PARTICIPANT',user:{active:true},teamId:m.role==='ORGANIZER'?{not:null}:m.teamId},select:{id:true,isCaptain:true,gameplayExclusions:true,user:{select:{name:true}},team:{select:{name:true}}},orderBy:{user:{name:'asc'}}});
 return <Shell name={user.name} role={m.role} eventId={eventId} title="Squad Availability"><SquadAvailability eventId={eventId} members={members.map(p=>({id:p.id,name:p.user.name,squad:p.team?.name??'',captain:p.isCaptain,exclusions:p.gameplayExclusions}))}/></Shell>;
}
