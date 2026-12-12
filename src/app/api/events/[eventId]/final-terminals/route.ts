import {isSameOrigin} from '@/lib/policy';
import {InputError} from '@/lib/validation';
import {jsonRequest,privateHeaders as headers} from '@/server/json-request';
import {finalTerminalIdentity} from '@/server/final-terminal-identity';
import {readTerminals,changeTerminal} from '@/server/final-terminal';
export const runtime='nodejs';
type Context={params:Promise<{eventId:string}>};
function failure(e:unknown){return Response.json({error:e instanceof InputError?e.message:'Unable to confirm terminal settings. Refresh and retry.'},{status:e instanceof InputError?e.status:503,headers});}
export async function GET(_request:Request,{params}:Context){
 try{const identity=await finalTerminalIdentity();if(!identity)return Response.json({error:'Sign in again.'},{status:401,headers});return Response.json(await readTerminals((await params).eventId,identity),{headers});}catch(e){return failure(e);}
}
export async function POST(request:Request,{params}:Context){
 if(!process.env.APP_ORIGIN||!isSameOrigin(request.headers.get('origin'),process.env.APP_ORIGIN))return Response.json({error:'Use the event website.'},{status:403,headers});
 try{const identity=await finalTerminalIdentity();if(!identity)return Response.json({error:'Sign in again.'},{status:401,headers});return Response.json(await changeTerminal((await params).eventId,identity,await jsonRequest(request)),{headers});}catch(e){return failure(e);}
}
