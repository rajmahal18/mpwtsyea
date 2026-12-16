// Isolated only: creates its own in-memory PostgreSQL-compatible database and Next server.
import {PGlite} from '@electric-sql/pglite';
import {PGLiteSocketServer} from '@electric-sql/pglite-socket';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const pg=await PGlite.create();let socket,app;
const origin='http://127.0.0.1:3217';
const env={...process.env,DATABASE_URL:'postgresql://postgres:postgres@127.0.0.1:5577/postgres',DIRECT_URL:'postgresql://postgres:postgres@127.0.0.1:5577/postgres',APP_ORIGIN:origin,DB_POOL_SIZE:'1',SEED_PASSWORD:'isolated-split-password',GMAIL_USER:'',GMAIL_APP_PASSWORD:''};
const bank=(['en','fil']).flatMap(language=>['easy','medium','tricky'].flatMap(difficulty=>Array.from({length:12},(_,i)=>({id:`${language}-${difficulty}-${i}`,language,difficulty,category:'Fixture',prompt:`${i}+1?`,choices:[String(i+1),String(i+2)],correct:0,archived:false}))));
try{
 for(const dir of fs.readdirSync('prisma/migrations').sort()){const f=`prisma/migrations/${dir}/migration.sql`;if(fs.existsSync(f))await pg.exec(fs.readFileSync(f,'utf8'));}
 socket=new PGLiteSocketServer({db:pg,host:'127.0.0.1',port:5577});await socket.start();
 await new Promise((resolve,reject)=>{const child=spawn(process.execPath,['--import','tsx','prisma/seed.ts'],{env,stdio:'ignore'});child.on('error',reject);child.on('exit',code=>code?reject(Error('Seed failed')):resolve());});
 const event=(await pg.query('SELECT id FROM "Event" WHERE slug=$1',['classified-demo'])).rows[0].id;
 const teamA=(await pg.query('SELECT id FROM "Team" WHERE "eventId"=$1',[event])).rows[0].id;
 const teams=[teamA,'split-team-b','split-team-c'];
 for(const id of teams.slice(1))await pg.query('INSERT INTO "Team" (id,"eventId",name) VALUES ($1,$2,$3)',[id,event,id]);
 await pg.query('UPDATE "Event" SET state=$1,"participantMode"=$2,"facilitatorMode"=$3,"hideStationDetails"=false WHERE id=$4',['LIVE','SPLIT','RACE',event]);
 await pg.query('UPDATE "EventMembership" SET "isCaptain"=true WHERE "eventId"=$1 AND role=$2',[event,'PARTICIPANT']);
 for(const [i,id] of teams.slice(1).entries()){
  const account='split-agent-'+i;await pg.query('INSERT INTO "User" (id,email,name,"passwordHash") SELECT $1,$2,$3,"passwordHash" FROM "User" WHERE email=$4',[account,account+'@example.test',account,'agent@example.test']);
  await pg.query('INSERT INTO "EventMembership" (id,"eventId","userId",role,"teamId","isCaptain") VALUES ($1,$2,$1,$3,$4,true)',[account,event,'PARTICIPANT',id]);
 }
 app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3217'],{env,stdio:'ignore'});
 let up=false;for(let i=0;i<80;i++){try{if((await fetch(origin)).ok){up=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}assert(up,'Isolated app failed to start');
 const cookies={},players=['agent','split-agent-0','split-agent-1'];for(const name of ['organizer','facilitator',...players]){const r=await fetch(origin+'/api/auth/login',{method:'POST',headers:{origin,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({email:name+'@example.test',password:env.SEED_PASSWORD}),redirect:'manual'});assert.equal(r.status,303);cookies[name]=r.headers.get('set-cookie').split(';')[0];}
 const base=`${origin}/api/events/${event}`;
 const get=async(name,view='player',bank=false)=>{const r=await fetch(`${base}/split-decision?view=${view}${bank?'&bank=1':''}`,{headers:{cookie:cookies[name]??''}});const d=await r.json();return {status:r.status,d};};
 const post=async(name,view,body,expect=200)=>{const r=await fetch(`${base}/split-decision?view=${view}`,{method:'POST',headers:{cookie:cookies[name],origin,'content-type':'application/json'},body:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,expect,JSON.stringify(d));return d;};
 const mode=async(name)=>(await (await fetch(`${base}/event-mode`,{headers:{cookie:cookies[name]}})).json());
 assert.equal((await get('agent','admin',true)).status,403);assert.equal((await get('facilitator')).status,403);assert.equal((await mode('agent')).mode,'SPLIT');
 await post('organizer','admin',{action:'import',questions:bank});
 await post('organizer','admin',{action:'archive',id:bank[0].id,archived:true});
 assert.equal((await get('organizer','admin',true)).d.bank.find(q=>q.id===bank[0].id).archived,true);
 await post('organizer','admin',{action:'open'});let set=(await get('organizer','admin')).d.setId;
 for(const p of players)await post(p,'player',{action:'join',setId:set});
 await post('organizer','admin',{action:'prepare',setId:set});
 for(const p of players){const d=(await get(p)).d;assert.equal(d.packet.length,10);assert.equal(d.packet.filter(q=>q.id.startsWith('fil-')).length,3);assert(d.packet.every(q=>!('correct' in q)&&q.id!==bank[0].id));assert(!('bank' in d));await post(p,'player',{action:'ready',setId:set});}
 await post('organizer','admin',{action:'start',setId:set});
 // Accelerate time in the isolated fixture only; never perform this on a live event.
 const start=Date.now()-99000;await pg.query('UPDATE "SplitSet" SET "startsAt"=$1 WHERE id=$2',[new Date(start).toISOString(),set]);
 const records=(await pg.query('SELECT "memberId", "teamId",questions FROM "SplitPlayer" WHERE "setId"=$1',[set])).rows;
 const answerBatch=(teamId,n)=>records.find(r=>r.teamId===teamId).questions.slice(0,n).map((q,i)=>({index:i,choice:q.correct,at:start+i*10000+100}));
 await Promise.all(players.map((p,i)=>post(p,'player',{action:'answer',setId:set,answers:answerBatch(teams[i],i===0?10:i===1?9:8)})));
 await post(players[0],'player',{action:'answer',setId:set,answers:answerBatch(teamA,10)});
 const board=(await get('organizer','display')).d;assert.equal(board.rows[0].id,teamA);assert.equal(board.rows[0].correct,10);assert.equal(board.rows[0].answered,10);assert.equal(board.rows[0].joined,1);assert(board.rows[0].late>0);assert(!('bank' in board));
 await post('organizer','admin',{action:'finish',setId:set},409);
 await pg.query('UPDATE "SplitSet" SET "startsAt"=$1 WHERE id=$2',[new Date(Date.now()-120000).toISOString(),set]);
 await post('organizer','display',{action:'finish',setId:set});assert.equal((await mode('agent')).mode,'RACE');assert.equal((await mode(players[1])).mode,'SPLIT');
 assert.equal((await get('organizer','admin')).d.released[0].id,teamA);
 await post('organizer','admin',{action:'open'});set=(await get('organizer','admin')).d.setId;assert.equal((await get(players[1])).d.joined,true);assert.equal((await get('agent')).d.eligible,false);
 await post('organizer','admin',{action:'prepare',setId:set});for(const p of players.slice(1))await post(p,'player',{action:'ready',setId:set});await post('organizer','admin',{action:'start',setId:set});
 await pg.query('UPDATE "SplitSet" SET "startsAt"=$1 WHERE id=$2',[new Date(Date.now()-120000).toISOString(),set]);
 await post('organizer','admin',{action:'finish',setId:set});assert.equal((await get('organizer','admin')).d.tied.length,2);assert.equal((await get('organizer','admin')).d.released.length,1);
 assert.equal((await pg.query('SELECT COUNT(*)::int AS n FROM "StationVisit"')).rows[0].n,0);
 console.log('PASS: isolated migrations, private bank import/archive, roster lock, private packets, offline batch, idempotency, leaderboard, winner-specific race mode, fixed next roster, tie and no race-record mutations.');
}finally{if(app){app.kill();await new Promise(r=>{app.once('exit',r);setTimeout(r,2000);});}if(socket)await socket.stop();await pg.close();}
