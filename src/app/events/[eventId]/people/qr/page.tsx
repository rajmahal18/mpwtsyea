import type {CSSProperties} from 'react';
import QRCode from 'qrcode';
import {notFound} from 'next/navigation';
import Link from 'next/link';
import {requireMembership} from '@/lib/auth';
import {db} from '@/lib/db';
import {accountQrUrl} from '@/lib/account-qr';
import {Shell} from '@/components/Shell';
import {PrintAccountQrs} from '@/components/PrintAccountQrs';
import './account-qr.css';

export const dynamic='force-dynamic';
export const metadata={title:"Account QR sheets | Spy Chase",robots:{index:false,follow:false}};

export default async function ParticipantQrSheets({params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params;const {user,m}=await requireMembership(eventId);
 if(m.role!=='ORGANIZER'||user.accountSwitch)notFound();
 const origin=process.env.APP_ORIGIN;
 let originError='';
 if(!origin)originError='Set APP_ORIGIN to the canonical HTTPS address of this deployment.';
 else try{const parsed=new URL(origin);if(process.env.NODE_ENV==='production'&&parsed.protocol!=='https:')originError='APP_ORIGIN must use HTTPS in production.';}catch{originError='APP_ORIGIN must be a valid absolute website URL.';}
 const teams=await db().team.findMany({where:{eventId},orderBy:{name:'asc'},include:{members:{where:{active:true,role:'PARTICIPANT',user:{active:true}},include:{user:{select:{id:true,name:true}}},orderBy:{user:{name:'asc'}}}}});
 const unassigned=await db().eventMembership.findMany({where:{eventId,active:true,role:'PARTICIPANT',teamId:null,user:{active:true}},include:{user:{select:{id:true,name:true}}},orderBy:{user:{name:'asc'}}});
 const total=teams.reduce((n,t)=>n+t.members.length,0)+unassigned.length;
 const groups=[...teams.map(t=>({id:t.id,name:t.name,color:t.color,members:t.members})),...(unassigned.length?[{id:'unassigned',name:'Unassigned',color:'#64748b',members:unassigned}]:[])];
 const rendered=[] as {id:string;groupId:string;name:string;team:string;color:string;svg:string}[];
 if(origin&&!originError){
  for(const group of groups)for(const member of group.members){
   const url=accountQrUrl(member.user.id,origin);
   const svg=await QRCode.toString(url,{type:'svg',errorCorrectionLevel:'M',margin:4,width:260,color:{dark:'#111827ff',light:'#ffffffff'}});
   rendered.push({id:member.id,groupId:group.id,name:member.user.name,team:group.name,color:group.color,svg:`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`});
  }
 }
 return <Shell name={user.name} title="Participant account QR sheets" role="ORGANIZER" eventId={eventId}>
  <div className="account-qr-toolbar"><div><p className="eyebrow">IDENTITY & ACCESS / PRINT MASTER</p><h2>Participant account QR codes</h2><p>{total} active participants · {groups.length} squad groups. Each QR opens that participant's account sign-in page; it does not authenticate them by itself.</p></div><PrintAccountQrs/></div>
  {originError?<section className="panel"><h2>Public website URL is not configured correctly</h2><p>{originError} QR links are generated from that setting; no domain is hardcoded.</p></section>:<>
   {groups.map(group=>{const members=rendered.filter(r=>r.groupId===group.id);return <section className="account-qr-group" key={group.id} style={{'--squad-color':group.color} as CSSProperties}><header><span className="account-qr-swatch"/><div><p className="eyebrow">SQUAD DOSSIER</p><h2>{group.name}</h2></div><strong>{members.length} agents</strong></header><div className="account-qr-grid">{members.map(member=><article className="account-qr-card" key={member.id}><img src={member.svg} alt={`Account access QR for ${member.name}`} width="156" height="156"/><strong>{member.name}</strong><span>{member.team}</span><small>SCAN TO OPEN ACCOUNT</small></article>)}</div></section>})}
   {!rendered.length&&<section className="panel"><h2>No active participants found</h2><p>Add or activate participants before generating QR sheets.</p></section>}
  </>}
  <p className="fine account-qr-footer">Print at 100% scale and preserve the white quiet zone around each QR. If APP_ORIGIN changes, reopen and print the sheets again. Account IDs remain stable; the generated URL uses the current configured origin.</p>
  <Link className="text-action account-qr-back" href={`/events/${eventId}/people`}>← Back to teams & agents</Link>
 </Shell>;
}
