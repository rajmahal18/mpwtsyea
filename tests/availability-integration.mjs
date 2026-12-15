import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

// Only called with the multiplayer suite's synthetic accounts and in-memory database.
export async function checkAvailability({pg,req,ok,availability,cookies,origin}){
  const qm=cookies.length-1;
  const snapshot=async()=> (await pg.query(`
    SELECT (SELECT jsonb_agg(to_jsonb(m)-'gameplayExclusions' ORDER BY id) FROM "EventMembership" m) AS memberships,
      (SELECT array_agg(id ORDER BY id) FROM "User") AS accounts,
      (SELECT array_agg(id ORDER BY id) FROM "Session") AS sessions,
      (SELECT array_agg(id ORDER BY id) FROM "MindAnswer") AS history,
      (SELECT jsonb_agg(l ORDER BY "gameId",revision,seq) FROM "BetLedger" l) AS ledger,
      (SELECT config FROM "OverallRanking" WHERE "eventId"='mind') AS scores
  `)).rows[0];
  const before=await snapshot();
  assert.equal((await availability(8,8,['RACE'])).status,403);
  assert.equal((await availability(qm,8,['RACE'])).status,403);
  assert.equal((await availability(2,8,['RACE'])).status,404);
  assert.equal((await availability(0,8,['UNKNOWN'])).status,400);
  ok(await availability(1,8,['MIND']));
  assert.equal((await availability(0,8,[])).status,409);
  ok(await availability(0,8,[],['MIND']));
  ok(await availability(2,9,['ALL'],['BET']));
  const read=async id=>(await pg.query('SELECT "gameplayExclusions" FROM "EventMembership" WHERE id=$1',[id])).rows[0].gameplayExclusions;
  assert.deepEqual(await read('m9'),['ALL']);
  assert.deepEqual(await read('m1'),['BET']);
  assert.deepEqual(await snapshot(),before);
  if(process.env.MIND_BROWSER==='1'){
    const {checkScreens}=await import('./mind-games-browser.mjs');
    await checkScreens(origin,cookies,null,false,true);
  }
  await pg.exec(`
   UPDATE "Event" SET state='LIVE' WHERE id='mind';
   INSERT INTO "Station" (id,"eventId",name,location,briefing,configured,"playersRequired") VALUES ('s','mind','Station','Venue','Test',true,1);
   INSERT INTO "FacilitatorAssignment" (id,"membershipId","stationId") VALUES ('fa','mqm','s');
   INSERT INTO "StationVisit" (id,"eventId","teamId","stationId",state,"arrivalAt","updatedAt") VALUES ('visit','mind','t2','s','ARRIVED',now(),now());
  `);
  const players=ok(await req(qm,'field?stationId=s')).visits[0].players.map(p=>p.id);
  assert(!players.includes('m9')&&players.includes('m2'));
  const lineup=expectedRosterIds=>req(qm,'race',{operation:'confirmLineup',requestKey:randomUUID(),runRevision:0,visitId:'visit',expectedPlayersRequired:1,expectedRosterIds,excludedPlayerIds:players.filter(x=>x!=='m2')});
  assert.equal((await lineup([...players,'m9'])).status,409);
  assert.equal((await availability(2,9,['BET'],['ALL'])).status,409);
  ok(await lineup(players));
  assert.equal((await availability(0,9,['BET'],['ALL'])).status,409);
  assert.deepEqual((await pg.query('SELECT "membershipId" FROM "StationVisitPlayer" WHERE "visitId"=$1',['visit'])).rows,[{membershipId:'m2'}]);
  console.log('PASS availability permissions, persistence, stale saves, preserved history, field roster and lineup validation');
}
