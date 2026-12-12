// Run after npm run build. The configured HTTPS origin deliberately differs from the local listener.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {PGLiteSocketServer} from '@electric-sql/pglite-socket';
import QRCode from 'qrcode';

const pg=await PGlite.create();
for(const dir of fs.readdirSync('prisma/migrations').sort()){
 const file=`prisma/migrations/${dir}/migration.sql`;
 if(fs.existsSync(file))await pg.exec(fs.readFileSync(file,'utf8'));
}
const socket=new PGLiteSocketServer({db:pg,host:'127.0.0.1',port:5578});
await socket.start();
const database='postgresql://postgres:postgres@127.0.0.1:5578/postgres';
const base='http://127.0.0.1:3278',origin='https://print.example.test';
const env={...process.env,DATABASE_URL:database,DIRECT_URL:database,APP_ORIGIN:origin,DB_POOL_SIZE:'1',
 SEED_PASSWORD:'disposable-qr-fixture',GMAIL_USER:'',GMAIL_APP_PASSWORD:'',NEXT_TELEMETRY_DISABLED:'1'};
const start=args=>spawn(process.execPath,args,{env,stdio:'ignore'});
let app;
try{
 const [code]=await once(start(['--import','tsx','prisma/seed.ts']),'exit');
 assert.equal(code,0);
 const {rows:members}=await pg.query('SELECT id,role,"eventId","userId" FROM "EventMembership"');
 const {eventId}=members[0],fac=members.find(m=>m.role==='FACILITATOR');
 const root=`/events/${eventId}`;
 app=start(['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3278']);
 for(let i=0;i<60;i++){
  if(app.exitCode!==null)throw Error('Test server exited');
  if(await fetch(base+'/login').then(r=>r.ok,()=>false))break;
  await new Promise(resolve=>setTimeout(resolve,200));
 }
 const login=async role=>{
  const response=await fetch(base+'/api/auth/login',{method:'POST',redirect:'manual',headers:{origin},
   body:new URLSearchParams({email:role+'@example.test',password:env.SEED_PASSWORD})});
  assert.equal(response.status,303);
  return response.headers.get('set-cookie').split(';')[0];
 };
 const admin=await login('organizer'),staff=await login('facilitator'),agent=await login('agent');
 const get=(path,cookie=admin)=>fetch(base+path,{redirect:'manual',headers:cookie?{cookie}:{}});
 const profile=id=>`${root}/agents/${id}`;
 const qr=id=>`/api${root}/members/${id}/account-qr`;
 for(const page of ['/people','/staff']){
  const html=await (await get(root+page)).text();
  assert(html.includes(`href="${profile(fac.id)}"`),page);
 }
 // No assignment is required for an account QR.
 await pg.query('DELETE FROM "FacilitatorAssignment" WHERE "membershipId"=$1',[fac.id]);
 for(const m of members.filter(m=>m.role!=='ORGANIZER')){
  const page=await get(profile(m.id));
  assert.equal(page.status,200);
  const html=await page.text();
  assert.equal(html.includes('CALLSIGN '),m.role==='PARTICIPANT');
  assert(html.includes(`src="${qr(m.id)}"`)&&html.includes('Download PNG')&&html.includes('Download SVG'));
  const url=`${origin}/players/${m.userId}`;
  const preview=await get(qr(m.id));
  assert.equal(preview.status,200);
  assert.match(preview.headers.get('content-disposition'),/^inline/);
  const png=await QRCode.toBuffer(url,{errorCorrectionLevel:'M',margin:4,width:900});
  assert(Buffer.from(await preview.arrayBuffer()).equals(png));
  for(const format of ['png','svg']){
   const file=await get(qr(m.id)+'?format='+format+'&download=1');
   assert.equal(file.status,200);
   assert.match(file.headers.get('content-disposition'),/^attachment/);
   assert(file.headers.get('content-type').startsWith('image/'+format));
   if(format==='png')assert(Buffer.from(await file.arrayBuffer()).equals(png));
   else assert.equal(await file.text(),await QRCode.toString(url,{type:'svg',margin:4,width:720,errorCorrectionLevel:'M',color:{dark:'#111827ff',light:'#ffffffff'}}));
  }
 }
 for(const cookie of [staff,agent,'']){
  assert.equal((await get(qr(fac.id),cookie)).status,cookie?403:401);
  assert.equal((await get(profile(fac.id),cookie)).status,cookie?404:307);
 }
 const denied=async id=>{
  for(const path of [profile(id),qr(id)])assert.equal((await get(path)).status,404);
 };
 await denied(members.find(m=>m.role==='ORGANIZER').id);
 await pg.query('UPDATE "EventMembership" SET active=false WHERE id=$1',[fac.id]);
 await denied(fac.id);
 await pg.query('UPDATE "EventMembership" SET active=true WHERE id=$1',[fac.id]);
 await pg.query('UPDATE "User" SET active=false WHERE id=$1',[fac.userId]);
 await denied(fac.id);
 await pg.query('UPDATE "User" SET active=true WHERE id=$1',[fac.userId]);
 await pg.query('INSERT INTO "Event" (id,slug,name) VALUES ($1,$1,$1)',['other']);
 await pg.query('INSERT INTO "EventMembership" (id,"eventId","userId",role) VALUES ($1,$2,$3,$4)',['outside','other',fac.userId,'FACILITATOR']);
 await denied('outside');
 console.log('PASS: roster links, facilitator and participant profiles, canonical QR preview and downloads, role, status and event isolation');
}finally{
 app?.kill();
 await socket.stop();
 await pg.close();
}
