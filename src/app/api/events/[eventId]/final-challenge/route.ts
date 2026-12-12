import {finalTerminalIdentity} from '@/server/final-terminal-identity';
import {isSameOrigin} from '@/lib/policy';
import {InputError} from '@/lib/validation';
import {jsonRequest,privateHeaders as headers} from '@/server/json-request';
import {readFinalChallenge,finalChallengeAction} from '@/server/final-challenge';
export const runtime='nodejs';
type Context={params:Promise<{eventId:string}>};
export async function GET(_request:Request,{params}:Context){
 const identity=await finalTerminalIdentity();if(!identity)return Response.json({error:'Sign in again.'},{status:401,headers});
 try{const {eventId}=await params;if(identity.switched&&identity.actingEventId!==eventId)throw new InputError('Event access required.',403);return Response.json(await readFinalChallenge(identity.userId,eventId,identity),{headers});}catch(e){return Response.json({error:e instanceof InputError?e.message:'Unable to refresh Final Challenge.'},{status:e instanceof InputError?e.status:503,headers});}
}
export async function POST(request:Request,{params}:Context){
 if(!process.env.APP_ORIGIN||!isSameOrigin(request.headers.get('origin'),process.env.APP_ORIGIN))return Response.json({error:'Use the event website.'},{status:403,headers});
 const identity=await finalTerminalIdentity();if(!identity)return Response.json({error:'Sign in again.'},{status:401,headers});
 try{const {eventId}=await params;if(identity.switched&&identity.actingEventId!==eventId)throw new InputError('Event access required.',403);return Response.json(await finalChallengeAction(identity.userId,eventId,await jsonRequest(request),identity),{headers});}catch(e){return Response.json({error:e instanceof InputError?e.message:'Unable to confirm. Refresh and retry the original request.'},{status:e instanceof InputError?e.status:503,headers});}
}
