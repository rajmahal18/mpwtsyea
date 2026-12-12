import 'dotenv/config';
import {readFileSync} from 'node:fs';
import {PrismaClient} from '../src/generated/prisma/client';
import {PrismaPg} from '@prisma/adapter-pg';
import {hashPassword,validPassword} from '../src/lib/password';
import {eventFallbackPassword,rosterSex} from '../src/lib/tech-services-credentials';
type Person={id:string;name:string;role:string|null;details_status?:string;details?:{email?:string;office_section?:string;sex?:string;position?:string}};
type Squad={id:string;name:string;color_hex:string;commander_id:string|null;participants:Person[]};
const {squads}=JSON.parse(readFileSync(new URL('./tech-services-roster.json',import.meta.url),'utf8')) as {squads:Squad[]};
const slug='tech-services-yea-2026';
async function main(){
 if(process.env.TECH_SERVICES_SEED_CONFIRM!==slug)throw Error('Explicit confirmation required: TECH_SERVICES_SEED_CONFIRM=tech-services-yea-2026');
 const url=process.env.DATABASE_URL;const email=process.env.TECH_SERVICES_ADMIN_EMAIL?.trim().toLowerCase();
 const name=process.env.TECH_SERVICES_ADMIN_NAME?.trim();
 if(!email||!/^\S+@\S+\.\S+$/.test(email)||!name)throw Error('Set TECH_SERVICES_ADMIN_EMAIL and TECH_SERVICES_ADMIN_NAME before seeding.');
 const adminPassword=process.env.TECH_SERVICES_ADMIN_PASSWORD||'';
 const participantPassword=eventFallbackPassword(slug,'PARTICIPANT');
 const staffPassword=eventFallbackPassword(slug,'FACILITATOR');
 if(!url||!participantPassword||!staffPassword||!validPassword(adminPassword)||new Set([participantPassword,staffPassword,adminPassword]).size!==3)throw Error('Set DATABASE_URL, TECH_SERVICES_SHARED_FALLBACK=yes and three distinct valid fallback/admin passwords.');
 const db=new PrismaClient({adapter:new PrismaPg({connectionString:url})});
 try{
  if(await db.user.findUnique({where:{email}}))throw Error('Organizer email already exists. This fresh seed will not overwrite or elevate an existing account.');
  if(await db.event.findUnique({where:{slug}}))throw Error('Event already exists. Refusing to overwrite roster or event data.');
  const agents=squads.flatMap(s=>s.participants);
  if(squads.length!==7||agents.length!==153||new Set(agents.map(p=>p.id)).size!==153)throw Error('Invalid roster.');
  for(const s of squads){
   const commanders=s.participants.filter(p=>p.role==='commander');
   if(s.commander_id===null){if(s.id!=='S01'||commanders.length!==0)throw Error('Invalid pending commander.');}
   else if(commanders.length!==1||commanders[0].id!==s.commander_id)throw Error('Invalid squad commander.');
  }
  const unresolved=agents.filter(p=>p.details_status!=='matched'||!p.details?.email);
  if(unresolved.length && process.env.TECH_SERVICES_ALLOW_INCOMPLETE_DETAILS!=='yes')throw Error(`Unresolved participant details: ${unresolved.map(p=>p.name).join(', ')}. Resolve roster first or explicitly set TECH_SERVICES_ALLOW_INCOMPLETE_DETAILS=yes to use placeholder emails.`);
  const realEmails=agents.filter(p=>p.details_status==='matched').map(p=>p.details!.email!.trim().toLowerCase());
  if(realEmails.includes(email)||new Set(realEmails).size!==realEmails.length||realEmails.some(e=>!/^\S+@[^\s@]+\.[^\s@]+$/.test(e)))throw Error('Invalid or duplicate participant emails.');
  if(await db.user.count({where:{email:{in:realEmails}}}))throw Error('One or more participant emails already exist; refusing to merge accounts automatically.');
  // Independent salts; the explicitly enabled shared password is a fallback only.
  const accounts=[];
  for(const p of agents)accounts.push({id:p.id,email:p.details_status==='matched'&&p.details?.email?p.details.email.trim().toLowerCase():`ts-yea-2026.${p.id.toLowerCase()}@agents.invalid`,name:p.name,officeSection:p.details_status==='matched'?p.details?.office_section:undefined,position:p.details_status==='matched'?p.details?.position:undefined,sex:rosterSex(p.details?.sex),passwordHash:await hashPassword(participantPassword)});
  if(await db.user.count({where:{email:{in:accounts.map(a=>a.email)}}}))throw Error('One or more participant emails already exist; no accounts were changed.');
  const adminHash=await hashPassword(adminPassword);
  const byId=new Map(accounts.map(a=>[a.id,a]));
  await db.$transaction(async tx=>{
   const organizer=await tx.user.create({data:{email,name,
    officeSection:process.env.TECH_SERVICES_ADMIN_OFFICE?.trim()||undefined,
    position:process.env.TECH_SERVICES_ADMIN_POSITION?.trim()||undefined,
    sex:rosterSex(process.env.TECH_SERVICES_ADMIN_SEX),passwordHash:adminHash,canCreateEvents:true,mustChangePassword:false}});
   await tx.auditEntry.create({data:{targetUserId:organizer.id,action:'OPERATOR_CREATED'}});
   const event=await tx.event.create({data:{slug,name:'Tech Services Team Building 2026',codename:'TECH SERVICES',timezone:'Asia/Manila',isDemo:true,universalFinalTerminal:true}});
   await tx.eventMembership.create({data:{eventId:event.id,userId:organizer.id,role:'ORGANIZER'}});
   for(const s of squads){
    const team=await tx.team.create({data:{eventId:event.id,name:s.name,color:s.color_hex}});
    for(const p of s.participants){
     const a=byId.get(p.id)!;
     const user=await tx.user.create({data:{email:a.email,name:a.name,officeSection:a.officeSection,position:a.position,sex:a.sex,passwordHash:a.passwordHash,mustChangePassword:false}});
     const captain=p.id===s.commander_id;
     await tx.eventMembership.create({data:{eventId:event.id,userId:user.id,role:'PARTICIPANT',teamId:team.id,isCaptain:captain,squadRole:captain?'Team Commander':null}});
    }
   }
  },{timeout:120000});
  console.log('Created Superadmin and separate PREPARING demo event with 153 participants. No station, score or official event settings created.');
 }finally{await db.$disconnect();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
