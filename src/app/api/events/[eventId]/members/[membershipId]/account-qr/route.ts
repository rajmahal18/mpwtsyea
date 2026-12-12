import QRCode from 'qrcode';
import {currentUser} from '@/lib/auth';
import {db} from '@/lib/db';
import {accountQrFilename,accountQrUrl} from '@/lib/account-qr';
import {privateHeaders} from '@/server/json-request';

export async function GET(request:Request,{params}:{params:Promise<{eventId:string;membershipId:string}>}){
 const headers={...privateHeaders,'X-Content-Type-Options':'nosniff'};
 try{
  const user=await currentUser();
  if(!user||user.mustChangePassword&&!user.accountSwitch)return Response.json({error:'Complete password setup before viewing account QR codes.'},{status:401,headers});
  const {eventId,membershipId}=await params;
  if(!membershipId||membershipId.length>120)return Response.json({error:'Member not found.'},{status:404,headers});
  const organizer=await db().eventMembership.findUnique({where:{eventId_userId:{eventId,userId:user.id}},select:{active:true,role:true,user:{select:{active:true}}}});
  if(!organizer?.active||!organizer.user.active||organizer.role!=='ORGANIZER'||user.accountSwitch)return Response.json({error:'Superadmin access is required.'},{status:403,headers});
  const member=await db().eventMembership.findFirst({where:{id:membershipId,eventId,active:true,role:{in:['PARTICIPANT','FACILITATOR']},user:{active:true}},select:{userId:true,user:{select:{name:true}}}});
  if(!member)return Response.json({error:'Eligible active member not found in this event.'},{status:404,headers});
  const configured=process.env.APP_ORIGIN;
  if(!configured)return Response.json({error:'Configure APP_ORIGIN to generate account QR codes.'},{status:409,headers});
  const accountUrl=accountQrUrl(member.userId,configured);
  if(new URL(accountUrl).protocol!=='https:'&&process.env.NODE_ENV==='production')return Response.json({error:'APP_ORIGIN must use HTTPS in production.'},{status:500,headers});
  const query=new URL(request.url).searchParams;
  const download=query.get('download')==='1';
  const format=query.get('format')==='svg'?'svg':'png';
  const filename=accountQrFilename(member.user.name,format);
  if(format==='svg'){
   const svg=await QRCode.toString(accountUrl,{type:'svg',errorCorrectionLevel:'M',margin:4,width:720,color:{dark:'#111827ff',light:'#ffffffff'}});
   return new Response(svg,{headers:{...headers,'Content-Type':'image/svg+xml; charset=utf-8','Content-Disposition':`${download?'attachment':'inline'}; filename="${filename}"`}});
  }
  const png=await QRCode.toBuffer(accountUrl,{type:'png',errorCorrectionLevel:'M',margin:4,width:900});
  return new Response(new Uint8Array(png),{headers:{...headers,'Content-Type':'image/png','Content-Disposition':`${download?'attachment':'inline'}; filename="${filename}"`}});
 }catch{
  return Response.json({error:'Unable to generate this account QR. Retry or contact the system administrator.'},{status:503,headers});
 }
}
