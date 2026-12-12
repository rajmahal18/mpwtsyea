import QRCode from 'qrcode';
import {currentUser} from '@/lib/auth';
import {db} from '@/lib/db';
import {mayOperateStation} from '@/lib/policy';
import {privateHeaders as headers} from '@/server/json-request';
export async function GET(request:Request,{params}:{params:Promise<{eventId:string}>}){
 try{const user=await currentUser();const {eventId}=await params;const stationId=new URL(request.url).searchParams.get('stationId');
 if(!user||user.mustChangePassword&&!user.accountSwitch)return Response.json({error:'Sign in to view the station QR.'},{status:401,headers});
 if(user.accountSwitch&&user.accountSwitch.eventId!==eventId||!stationId||stationId.length>120)return Response.json({error:'Station access unavailable.'},{status:403,headers});
 const m=await db().eventMembership.findUnique({where:{eventId_userId:{eventId,userId:user.id}},include:{event:true,assignments:true}});
 if(!m?.active||!mayOperateStation(m.role,m.assignments.some(a=>a.stationId===stationId)))return Response.json({error:'Station access unavailable.'},{status:403,headers});
 const station=await db().station.findFirst({where:{id:stationId,eventId},select:{arrivalCode:true}});
 if(!station?.arrivalCode||!process.env.APP_ORIGIN)return Response.json({error:'Ask the organizer to issue the arrival code and configure the public URL.'},{status:409,headers});
 const url=new URL(`/events/${eventId}/check-in?code=${encodeURIComponent(station.arrivalCode)}`,process.env.APP_ORIGIN).toString();
 const image=await QRCode.toDataURL(url,{margin:4,width:360,errorCorrectionLevel:'M'});
 return Response.json({image,code:station.arrivalCode},{headers});}catch{return Response.json({error:'Unable to generate the station QR. Retry or use the printed sign.'},{status:503,headers});}
}
