import {currentUser} from '@/lib/auth';
import {InputError} from '@/lib/validation';
import {privateHeaders as headers} from '@/server/json-request';
import {squadUnreadCount} from '@/server/comms';
import {staffUnreadCount} from '@/server/staff-comms';
export const runtime='nodejs';
async function allowedCount(read:()=>Promise<number>){
 try{return await read();}catch(e){if(e instanceof InputError&&e.status===403)return null;throw e;}
}
export async function GET(_request:Request,{params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,user=await currentUser();
 if(!user||user.mustChangePassword||user.accountSwitch&&user.accountSwitch.eventId!==eventId)return Response.json({error:'Sign in again.'},{status:401,headers});
 try{
  const squad=await allowedCount(()=>squadUnreadCount(eventId,user.id));
  const staff=user.accountSwitch?null:await allowedCount(()=>staffUnreadCount(eventId,user.id));
  if(squad===null&&staff===null)return Response.json({error:'No channel access.'},{status:403,headers});
  return Response.json({unreadCount:(squad??0)+(staff??0)},{headers});
 }catch{return Response.json({error:'Comms unavailable.'},{status:503,headers});}
}
