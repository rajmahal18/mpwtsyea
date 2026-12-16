// Disposable in-memory database only. Requires npm run build first.
import {PGlite} from '@electric-sql/pglite';
import {PGLiteSocketServer} from '@electric-sql/pglite-socket';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const pg=await PGlite.create();let socket,app;
const origin='http://127.0.0.1:3219';
const env={...process.env,DATABASE_URL:'postgresql://postgres:postgres@127.0.0.1:5579/postgres',DIRECT_URL:'postgresql://postgres:postgres@127.0.0.1:5579/postgres',APP_ORIGIN:origin,DB_POOL_SIZE:'1',SEED_PASSWORD:'isolated-comms-fixture',GMAIL_USER:'',GMAIL_APP_PASSWORD:''};
try{
 for(const dir of fs.readdirSync('prisma/migrations').sort()){const file=`prisma/migrations/${dir}/migration.sql`;if(fs.existsSync(file))await pg.exec(fs.readFileSync(file,'utf8'));}
 socket=new PGLiteSocketServer({db:pg,host:'127.0.0.1',port:5579});await socket.start();
 await new Promise((resolve,reject)=>{const c=spawn(process.execPath,['--import','tsx','prisma/seed.ts'],{env,stdio:'inherit'});c.on('error',reject);c.on('exit',code=>code?reject(Error('Seed failed')):resolve());});
 const event=(await pg.query('SELECT id FROM "Event" WHERE slug=$1',['classified-demo'])).rows[0].id;
 const first=(await pg.query('SELECT id,"teamId","userId" FROM "EventMembership" WHERE "eventId"=$1 AND role=$2',[event,'PARTICIPANT'])).rows[0];
 const faci=(await pg.query('SELECT id FROM "EventMembership" WHERE "eventId"=$1 AND role=$2',[event,'FACILITATOR'])).rows[0].id;
 await pg.query('UPDATE "EventMembership" SET "isCaptain"=true WHERE id=$1',[first.id]);
 await pg.query('INSERT INTO "Team" (id,"eventId",name) VALUES ($1,$2,$3)',['other-squad',event,'Other squad']);
 for(const [name,team,cap] of [['other','other-squad',true],['member',first.teamId,false]]){
  await pg.query('INSERT INTO "User" (id,email,name,"passwordHash") SELECT $1,$2,$1,"passwordHash" FROM "User" WHERE id=$3',[name,`${name}@example.test`,first.userId]);
  await pg.query('INSERT INTO "EventMembership" (id,"eventId","userId",role,"teamId","isCaptain") VALUES ($1,$2,$1,$3,$4,$5)',[name,event,'PARTICIPANT',team,cap]);
 }
 await pg.query('INSERT INTO "User" (id,email,name,"passwordHash") SELECT $1,$2,$1,"passwordHash" FROM "User" WHERE id=$3',['second-faci','second-faci@example.test',first.userId]);
 await pg.query('INSERT INTO "EventMembership" (id,"eventId","userId",role) VALUES ($1,$2,$1,$3)',['second-faci',event,'FACILITATOR']);
 const hq=(await pg.query('SELECT id FROM "EventMembership" WHERE "eventId"=$1 AND role=$2',[event,'ORGANIZER'])).rows[0].id;
 app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3219'],{env,stdio:'inherit'});
 let ready=false;for(let i=0;i<80;i++){try{if((await fetch(origin)).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}assert(ready,'Local server failed to start');
 const cookies={};for(const role of ['organizer','agent','facilitator','other','member','second-faci']){const r=await fetch(origin+'/api/auth/login',{method:'POST',headers:{origin,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({email:role+'@example.test',password:env.SEED_PASSWORD}),redirect:'manual'});assert.equal(r.status,303);cookies[role]=r.headers.get('set-cookie').split(';')[0];}
 const api=origin+'/api/events/'+event+'/comms',get=(role,path='')=>fetch(api+path,{headers:{cookie:cookies[role]??''}}),post=(role,body,requestOrigin=origin)=>fetch(api,{method:'POST',headers:{origin:requestOrigin,cookie:cookies[role]??'','content-type':'application/json'},body:JSON.stringify(body)});
 const send={id:randomUUID(),teamId:first.teamId,text:'HQ copy'};
 const before=(await pg.query('SELECT count(*)::int AS n FROM "CommsMessage"')).rows[0].n;assert.equal(before,0);
 assert.equal((await get('anonymous')).status,401);assert.equal((await get('member')).status,403);assert.equal((await get('facilitator')).status,403);assert.equal((await (await get('agent')).json()).enabled,false);
 assert.equal((await post('agent',send)).status,409);assert.equal((await post('agent',{operation:'enable',enabled:true})).status,403);assert.equal((await post('organizer',{operation:'enable',enabled:true},'https://foreign.invalid')).status,403);
 assert.equal((await post('organizer',{operation:'staff',memberId:faci,allowed:true})).status,200);assert.equal((await post('organizer',{operation:'enable',enabled:true})).status,200);
 assert.equal((await post('agent',send)).status,200);assert.equal((await post('agent',send)).status,200);assert.equal((await post('agent',{...send,text:'changed payload'})).status,409);assert.equal((await post('other',send)).status,403);
 assert.equal((await get('other','?team='+encodeURIComponent(first.teamId))).status,403);assert.equal((await (await get('other')).json()).messages.length,0);
 const read=await (await get('agent')).json();assert.equal(read.teams.length,1);assert.equal(read.messages.length,1);assert.equal(read.messages[0].text,'HQ copy');assert.equal(read.staff.length,0);
 const reply={id:randomUUID(),teamId:first.teamId,text:'HQ received'};assert.equal((await post('facilitator',reply)).status,200);
 const unreadCount=async role=>{const response=await get(role,'/summary');assert.equal(response.status,200);return (await response.json()).unreadCount;};
 assert.equal(await unreadCount('agent'),1);assert.equal(await unreadCount('other'),0);assert.equal((await get('member','/summary')).status,403);assert.equal((await get('anonymous','/summary')).status,401);
 assert.equal((await (await get('agent')).json()).teams[0].unread,true);
 assert.equal((await post('other',{operation:'read',teamId:first.teamId,id:reply.id})).status,403);
 assert.equal((await post('agent',{operation:'read',teamId:first.teamId,id:reply.id})).status,200);
 assert.equal(await unreadCount('agent'),0);assert.equal((await (await get('agent')).json()).teams[0].unread,false);

 const audio=Buffer.from([26,69,223,163,1]),voice={id:randomUUID(),teamId:first.teamId,mime:'audio/webm',audio:audio.toString('base64')};assert.equal((await post('agent',voice)).status,200);
 const download=await get('agent','/audio/'+voice.id);assert.equal(download.status,200);assert.equal(download.headers.get('content-type'),'audio/webm');assert.deepEqual(Buffer.from(await download.arrayBuffer()),audio);const partial=await fetch(api+'/audio/'+voice.id,{headers:{cookie:cookies.agent,range:'bytes=0-1'}});assert.equal(partial.status,206);assert.equal(partial.headers.get('content-range'),'bytes 0-1/5');assert.deepEqual(Buffer.from(await partial.arrayBuffer()),audio.subarray(0,2));
 assert.equal((await get('other','/audio/'+voice.id)).status,404);assert.equal((await get('anonymous','/audio/'+voice.id)).status,401);
 assert.equal((await post('organizer',{operation:'staff',memberId:faci,allowed:false})).status,200);assert.equal((await get('facilitator')).status,403);
 assert.equal((await post('organizer',{operation:'enable',enabled:false})).status,200);assert.equal((await post('agent',{...send,id:randomUUID()})).status,409);assert.equal((await get('agent','/audio/'+voice.id)).status,403);
 assert.equal((await (await get('agent')).json()).messages.length,0);assert.equal((await (await get('organizer','?team='+first.teamId)).json()).messages.length,3);
 assert.equal((await pg.query('SELECT count(*)::int AS n FROM "CommsMessage"')).rows[0].n,3);
 console.log('PASS isolated comms HTTP authorization, activation, idempotency, audio and retained history');
 const staffGet=(role,path='')=>get(role,'/staff'+path);
 const staffPost=(role,body)=>fetch(api+'/staff',{method:'POST',headers:{origin,cookie:cookies[role]??'','content-type':'application/json'},body:JSON.stringify(body)});
 const dm={id:randomUUID(),teamId:faci,text:'Private HQ message'};
 assert.equal((await staffGet('agent')).status,403);assert.equal((await staffGet('anonymous')).status,401);assert.equal((await staffGet('facilitator')).status,200);
 assert.equal((await staffPost('organizer',dm)).status,409);assert.equal((await staffPost('facilitator',{operation:'enable',enabled:true})).status,403);
 assert.equal((await staffPost('organizer',{operation:'enable',enabled:true})).status,200);
 assert.equal((await (await get('agent')).json()).enabled,false);
 assert.equal((await staffPost('organizer',dm)).status,200);assert.equal((await staffPost('organizer',dm)).status,200);
 assert.equal((await staffPost('organizer',{...dm,text:'different'})).status,409);
 const incoming=await (await staffGet('facilitator','?team='+hq)).json();assert.equal(incoming.messages.length,1);assert.equal(incoming.messages[0].text,dm.text);assert.equal(incoming.teams.find(t=>t.id===hq).unread,true);
 assert.equal(await unreadCount('facilitator'),1);assert.equal(await unreadCount('second-faci'),0);
 assert.equal((await staffPost('facilitator',{operation:'read',teamId:hq,id:dm.id})).status,200);
 assert.equal(await unreadCount('facilitator'),0);
 assert.equal((await (await staffGet('facilitator','?team='+hq)).json()).teams.find(t=>t.id===hq).unread,false);
 assert.equal((await (await staffGet('second-faci','?team='+hq)).json()).messages.length,0);
 assert.equal((await staffPost('second-faci',{operation:'read',teamId:hq,id:dm.id})).status,403);
 const staffVoice={...voice,id:randomUUID(),teamId:hq};assert.equal((await staffPost('facilitator',staffVoice)).status,200);
 assert.equal((await staffGet('organizer','/audio/'+staffVoice.id)).status,200);assert.equal((await staffGet('second-faci','/audio/'+staffVoice.id)).status,404);assert.equal((await staffGet('agent','/audio/'+staffVoice.id)).status,403);
 const peerDM={id:randomUUID(),teamId:'second-faci',text:'Facilitator to facilitator'};assert.equal((await staffPost('facilitator',peerDM)).status,200);
 assert.equal((await (await staffGet('second-faci','?team='+faci)).json()).messages[0].text,peerDM.text);
 assert.equal((await (await staffGet('organizer','?team='+faci)).json()).messages.length,2);
 assert.equal((await staffPost('organizer',{id:randomUUID(),teamId:first.id,text:'No participant DM'})).status,403);
 assert.equal((await staffPost('organizer',{id:randomUUID(),teamId:'group',text:'All staff announcement'})).status,200);
 assert.equal((await (await staffGet('second-faci')).json()).messages[0].text,'All staff announcement');
 assert.equal(await unreadCount('second-faci'),2);assert.equal(await unreadCount('facilitator'),1);
 assert.equal((await post('organizer',{operation:'enable',enabled:true})).status,200);
 assert.equal(await unreadCount('organizer'),4);
 assert.equal((await post('organizer',{operation:'enable',enabled:false})).status,200);
 assert.equal((await staffPost('organizer',{operation:'enable',enabled:false})).status,200);
 assert.equal((await (await staffGet('facilitator','?team='+hq)).json()).messages.length,0);
 assert.equal((await (await staffGet('organizer','?team='+faci)).json()).messages.length,2);
 assert.equal((await pg.query('SELECT count(*)::int AS n FROM "CommsMessage"')).rows[0].n,3);
 console.log('PASS isolated staff DM, group, unread, audio privacy and independent activation');
}finally{if(app){app.kill();await new Promise(resolve=>app.once('exit',resolve));}if(socket)await socket.stop();await pg.close();}
