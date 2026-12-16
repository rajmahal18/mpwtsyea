import {currentUser} from '@/lib/auth';
import {InputError} from '@/lib/validation';
import {commsByteRange} from '@/lib/comms';
import {privateHeaders} from '@/server/json-request';
import {readCommsAudio} from '@/server/comms';
export const runtime='nodejs';
export async function GET(request:Request,{params}:{params:Promise<{eventId:string;messageId:string}>}){
 const {eventId,messageId}=await params,user=await currentUser();
 const headers={...privateHeaders,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'"};
 if(!user||user.mustChangePassword||user.accountSwitch&&user.accountSwitch.eventId!==eventId)return Response.json({error:'Sign in again.'},{status:401,headers});
 try{
  const file=await readCommsAudio(eventId,user.id,messageId),bytes=new Uint8Array(file.audio!),length=bytes.length;
  const range=commsByteRange(request.headers.get('range'),length);
  const mediaHeaders={...headers,'Content-Type':file.mime!,'Accept-Ranges':'bytes'};
  if(range===false)return new Response(null,{status:416,headers:{...mediaHeaders,'Content-Range':`bytes */${length}`}});
  if(range){const body=bytes.slice(range.start,range.end+1);return new Response(body,{status:206,headers:{...mediaHeaders,'Content-Length':String(body.length),'Content-Range':`bytes ${range.start}-${range.end}/${length}`}});}
  return new Response(bytes,{headers:{...mediaHeaders,'Content-Length':String(length)}});
 }catch(e){return Response.json({error:e instanceof InputError?e.message:'Recording unavailable.'},{status:e instanceof InputError?e.status:503,headers});}
}
