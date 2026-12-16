import {currentUser} from '@/lib/auth';
import {isSameOrigin} from '@/lib/policy';
import {InputError} from '@/lib/validation';
import {jsonRequest,privateHeaders as headers} from '@/server/json-request';
import {readComms,writeComms} from '@/server/comms';
export const runtime='nodejs';
function fail(e:unknown){return Response.json({error:e instanceof InputError?e.message:'Comms unavailable. Retry shortly.'},{status:e instanceof InputError?e.status:503,headers});}
export async function GET(request:Request,{params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params,user=await currentUser();
 if(!user||user.mustChangePassword||user.accountSwitch&&user.accountSwitch.eventId!==eventId)return Response.json({error:'Sign in again.'},{status:401,headers});
 try{const q=new URL(request.url).searchParams;return Response.json(await readComms(eventId,user.id,q.get('team'),q.get('before')),{headers});}catch(e){return fail(e);}
}
export async function POST(request:Request,{params}:{params:Promise<{eventId:string}>}){
 if(!process.env.APP_ORIGIN||!isSameOrigin(request.headers.get('origin'),process.env.APP_ORIGIN))return Response.json({error:'Use the event website.'},{status:403,headers});
 const {eventId}=await params,user=await currentUser();
 if(!user||user.mustChangePassword||user.accountSwitch&&user.accountSwitch.eventId!==eventId)return Response.json({error:'Sign in again.'},{status:401,headers});
 try{return Response.json(await writeComms(eventId,user.id,await jsonRequest(request,710000)),{headers});}catch(e){return fail(e);}
}
