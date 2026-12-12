import {currentUser} from '@/lib/auth';
import {isSameOrigin} from '@/lib/policy';
import {InputError} from '@/lib/validation';
import {jsonRequest,privateHeaders as headers} from '@/server/json-request';
import {inboxAction,markInboxMessageRead,readInbox,readInboxSummary} from '@/server/inbox';
export const runtime='nodejs';
export const maxDuration=300;
export async function GET(request:Request,{params}:{params:Promise<{eventId:string}>}){
 const user=await currentUser();if(!user)return Response.json({error:'Sign in again.'},{status:401,headers});
 try{const eventId=(await params).eventId;return Response.json(new URL(request.url).searchParams.get('summary')==='1'?await readInboxSummary(user.id,eventId):await readInbox(user.id,eventId),{headers});}catch(e){return Response.json({error:e instanceof InputError?e.message:'Unable to load inbox.'},{status:e instanceof InputError?e.status:503,headers});}
}
export async function POST(request:Request,{params}:{params:Promise<{eventId:string}>}){
 if(!process.env.APP_ORIGIN||!isSameOrigin(request.headers.get('origin'),process.env.APP_ORIGIN))return Response.json({error:'Use the event website to answer or send offers.'},{status:403,headers});
 const user=await currentUser();if(!user)return Response.json({error:'Sign in again.'},{status:401,headers});
 try{const eventId=(await params).eventId,body=await jsonRequest(request);if(body&&typeof body==='object'&&!Array.isArray(body)&&(body as Record<string,unknown>).operation==='read')return Response.json(await markInboxMessageRead(user.id,eventId,String((body as Record<string,unknown>).id??'')),{headers});return Response.json(await inboxAction(user.id,eventId,body),{headers});}catch(e){return Response.json({error:e instanceof InputError?e.message:'Unable to confirm. Refresh your inbox before retrying.'},{status:e instanceof InputError?e.status:503,headers});}
}
