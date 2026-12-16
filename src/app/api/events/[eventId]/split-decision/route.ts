import {currentUser} from '@/lib/auth';
import {isSameOrigin} from '@/lib/policy';
import {InputError} from '@/lib/validation';
import {jsonRequest,privateHeaders} from '@/server/json-request';
import {readSplit,manageSplit,playerSplit} from '@/server/split-decision';
type Ctx={params:Promise<{eventId:string}>};
async function handle(req:Request,{params}:Ctx,write:boolean){
 const reply=(v:unknown,status=200)=>Response.json(v,{status,headers:privateHeaders});
 try{const {eventId}=await params,u=await currentUser(),url=new URL(req.url),view=url.searchParams.get('view')??'player';
 if(view!=='player'&&view!=='admin'&&view!=='display')throw new InputError('Invalid audience.');
 if(!u||u.mustChangePassword&&!u.accountSwitch||u.accountSwitch&&(u.accountSwitch.eventId!==eventId||view!=='player'))throw new InputError('Sign in required.',403);
 if(!write)return reply(await readSplit(eventId,u.id,view,url.searchParams.has('bank')));
 if(!process.env.APP_ORIGIN||!isSameOrigin(req.headers.get('origin'),process.env.APP_ORIGIN))throw new InputError('Forbidden.',403);
 const body=await jsonRequest(req,view==='admin'?524288:8192);if(!body||typeof body!=='object'||Array.isArray(body))throw new InputError('Invalid request.');
 const command=body as Record<string,unknown>;if(view==='display'&&command.action!=='finish')throw new InputError('Projector may only finalize an expired set.',403);
 return reply(await (view==='player'?playerSplit:manageSplit)(eventId,u.id,command));
 }catch(e){return reply({error:e instanceof InputError?e.message:'Synchronization failed. Retry shortly.'},e instanceof InputError?e.status:503);}
}
export const GET=(r:Request,c:Ctx)=>handle(r,c,false);
export const POST=(r:Request,c:Ctx)=>handle(r,c,true);
