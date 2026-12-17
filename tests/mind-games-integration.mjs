// No external database inputs. The HTTP app connects only to this in-memory Postgres fixture.
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
const count = Number(process.argv[2] ?? 8);
assert(Number.isInteger(count) && count >= 4 && count <= 200);
const origin = 'http://127.0.0.1:3144',
  pg = await PGlite.create();
for (const f of fs.readdirSync('prisma/migrations').sort()) {
  const path = 'prisma/migrations/' + f + '/migration.sql';
  if (fs.existsSync(path)) await pg.exec(fs.readFileSync(path, 'utf8'));
}
const socket = new PGLiteSocketServer({ db: pg, host: '127.0.0.1', port: 5549 });
await socket.start();
const local = new URL('postgresql://127.0.0.1:5549/postgres');
local.username = 'postgres';
local.password = 'postgres';
const env = {
  ...process.env,
  APP_ORIGIN: origin,
  DATABASE_URL: local.href,
  DIRECT_URL: local.href,
  DB_POOL_SIZE: '1',
  NEXT_TELEMETRY_DISABLED: '1',
};
const cookies = [];
const app = spawn(
  process.execPath,
  [
    '--import',
    './tests/fixtures/mind-process.mjs',
    'node_modules/next/dist/bin/next',
    'start',
    '-H',
    '127.0.0.1',
    '-p',
    '3144',
  ],
  { env, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] },
);
let peak = 0,
  appPeak = 0,
  cpuMs = 0;
app.on('message', (m) => {
  if (m.kind === 'usage') {
    appPeak = Math.max(appPeak, m.rss);
    cpuMs = (m.cpu.user + m.cpu.system) / 1000;
  }
});
const monitor = setInterval(() => {
  peak = Math.max(peak, process.memoryUsage().rss);
}, 100);
try {
  await pg.exec(`INSERT INTO "Event"(id,slug,name) VALUES ('mind','mind','Mind test');
 INSERT INTO "Team"(id,"eventId",name) SELECT 't'||i,'mind','Unit '||i FROM generate_series(0,6) i;`);
  for (let i = 0; i <= count; i++) {
    const id = 'u' + i,
      secret = randomBytes(32).toString('hex');
    await pg.query('INSERT INTO "User"(id,email,name,"passwordHash") VALUES ($1,$2,$3,$4)', [
      id,
      id + '@example.invalid',
      'Agent ' + i,
      randomBytes(24).toString('hex'),
    ]);
    await pg.query(
      'INSERT INTO "EventMembership"(id,"userId","eventId",role,"teamId") VALUES ($1,$2,$3,$4,$5)',
      ['m' + i, id, 'mind', i ? 'PARTICIPANT' : 'ORGANIZER', i ? 't' + (i % 7) : null],
    );
    await pg.query('INSERT INTO "Session"(id,"userId","tokenHash","expiresAt") VALUES ($1,$2,$3,$4)', [
      id,
      id,
      createHash('sha256').update(secret).digest('hex'),
      new Date(Date.now() + 600000),
    ]);
    cookies.push('__Host-spy-session=' + secret);
  }
  for (let i = 0; i < 80; i++) {
    assert.equal(app.exitCode, null, 'Test application exited before startup');
    try {
      if ((await fetch(origin + '/login')).ok) break;
    } catch {}
    await sleep(250);
  }
  const base = '/api/events/mind/',
    admin = 'mind-games?view=admin',
    player = 'mind-games',
    display = 'mind-games?view=display';
  async function req(i, path, body) {
    const response = await fetch(origin + base + path, {
      headers: { origin, cookie: cookies[i] ?? '', 'content-type': 'application/json' },
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(60000),
    });
    const data = response.headers.get('content-type')?.includes('text/csv')
      ? await response.text()
      : await response.json();
    return { status: response.status, data };
  }
  async function switched(target, page, action) {
    const jar = response => response.headers.getSetCookie().map(c => c.split(';')[0])
      .filter(c => !c.endsWith('=')).join('; ');
    const call = (path, cookie, body, identity = 'u' + target) => fetch(origin + path, {
      redirect: 'manual', method: body ? 'POST' : 'GET',
      headers: {origin, cookie, 'content-type': 'application/json', 'x-spy-account-user': identity},
      body: body ? JSON.stringify(body) : undefined,
    });
    const start = await call('/api/auth/switch-account', cookies[0],
      {eventId:'mind', membershipId:'m' + target}, 'u0');
    assert.equal(start.status, 200);
    const cookie = jar(start);
    const view = await call('/events/mind/' + page, cookie);
    assert.equal(view.status, 200, page);
    assert.ok((await view.text()).includes('Return to organizer'));
    const api = page === 'bridge-building' ? 'bet-agent' : page;
    if (api !== 'availability') {
      assert.equal((await call(base + api, cookie)).status, 200);
      for (const audience of ['admin','display'])
        assert.equal((await call(base + api + '?view=' + audience, cookie)).status, 403);
    }
    assert.equal((await call('/api/events/other/' + api, cookie)).status, 403);
    assert.equal((await call(base + api, cookie, {}, 'u0')).status, 409);
    await action(async body => (await call(base + api, cookie, body)).status);
    const back = await call('/api/auth/switch-account/return', cookie, {});
    assert.equal(back.status, 303);
    assert.equal((await call('/events/mind/switch-account', jar(back))).status, 200);
    assert.equal((await call(base + api, cookie)).status, 401);
  }
  function ok(r) {
    assert.equal(r.status, 200, r.data.error ?? 'Unexpected status');
    return r.data;
  }
  const read = async (i = 0, path = admin) => ok(await req(i, path)).view;
  const mode = async (name, revision) =>
    ok(await req(0, 'event-mode', { revision, participantMode: name, facilitatorMode: name }));
  const ids = Array.from({ length: count }, (_, i) => i + 1);
  const config = {
    title: 'Test',
    sets: 2,
    rounds: 3,
    rehearsal: true,
    seconds: 60,
    selected: ids.map((i) => 'm' + i),
    questions: [
      { prompt: 'First?', host: 'SecretRed', aliases: ['pula'] },
      { prompt: 'Second?', host: 'Blue', aliases: [] },
      { prompt: 'Unused?', host: 'Green', aliases: [] },
    ],
  };
  let v;
  const command = (action, fields = {}) => ({
    id: v?.id ?? '',
    revision: v?.revision ?? 0,
    action,
    ...fields,
  });
  async function act(action, fields) {
    const body = command(action, fields);
    let result = await req(0, admin, body);
    // A scripted operator may reach the per-user write limit. Never retry agent bursts.
    if (result.status === 429) {
      await sleep(10100);
      result = await req(0, admin, body);
    }
    ok(result);
    v = await read();
  }
  const reason = { reason: 'fixture correction' };
  assert.equal((await req(-1, admin)).status, 403);
  assert.equal((await req(1, admin, command('create', { config }))).status, 403);
  assert.equal((await req(0, display, command('create', { config }))).status, 403);
  assert.equal((await req(0, admin, command('create', { config }))).status, 409);
  const availability=(actor,target,exclusions,expected=[])=>req(actor,'availability',{memberId:'m'+target,exclusions,expected});
  await act('create',{config:{...config,voluntary:true,questions:[]}});
  assert.equal(v.phase,'LOBBY');assert.equal(v.admin.config.selected.length,0);
  await act('save',{config:{...config,voluntary:true}});
  assert.equal((await req(0,admin,command('start'))).status,409);
  assert.equal((await req(1,player,{action:'join',id:v.id})).status,403);
  await mode('MIND', 0);
  v=await read();
  await act('end',reason);
  await act('create', { config });
  await act('start');
  assert.equal(v.roster.length, count);

  assert.equal(ok(await req(1, 'event-mode')).destination, '/events/mind/mind-games');
  assert.equal((await req(0, admin, command('finalize'))).status, 409);
  const publish = command('publish');
  const simultaneous = await Promise.all([req(0, admin, publish), req(0, admin, publish)]);
  assert.deepEqual(simultaneous.map((r) => r.status).sort(), [200, 409]);
  v = await read();
  await act('open');
  const submit = (i, answer, extra = {}) =>
    req(i, player, { action: 'submit', id: v.id, attempt: v.attempt, answer, ...extra });
  assert.equal((await submit(1, 'x', { memberId: 'm2' })).status, 400);
  assert.equal((await submit(1, '<script>')).status, 400);
  await act('pause');
  assert.equal((await submit(1, 'x')).status, 409);
  await act('extend', { seconds: 15 });
  await act('resume');
  const before = v.deadline;
  await mode('RACE', 1);
  assert.equal((await submit(1, 'x')).status, 403);
  await mode('MIND', 2);
  v = await read();
  assert.equal(v.phase, 'PAUSED');
  assert(v.remaining > 0 && v.remaining <= before - Date.now() + 2000);
  await act('resume');
  if (process.env.MIND_BROWSER === '1')
    await (
      await import('./mind-games-browser.mjs')
    ).checkScreens(origin, cookies, async () => ok(await submit(2, 'PrivateBlue')));
  const answer = (i) => (i % 3 === 0 ? 'Pula' : 'PrivateBlue');
  const start = performance.now();
  const times = await Promise.all(
    ids.map(async (i) => {
      const t = performance.now();
      ok(await submit(i, answer(i)));
      return performance.now() - t;
    }),
  );
  const elapsed = performance.now() - start;
  times.sort((a, b) => a - b);
  const duplicate = await Promise.all([
    submit(1, answer(1)),
    submit(1, answer(1)),
    submit(1, 'changed'),
  ]);
  assert.deepEqual(
    duplicate.map((r) => r.status),
    [200, 200, 409],
  );
  const snapshot = await read(0, display);
  assert(!JSON.stringify(snapshot).match(/PrivateBlue|SecretRed|Pula/));
  assert.equal(snapshot.deadline, v.deadline);
  assert.equal((await read(1, player)).deadline, v.deadline);
  assert.equal(
    snapshot.bubbles.reduce((n, b) => n + b.count, 0),
    count,
  );
  await Promise.all(
    ids.map(async (i) => {
      const first = ok(await req(i, player));
      assert.equal(first.view.own, answer(i));
      assert(!JSON.stringify(first).includes('SecretRed'));
      const again = ok(await req(i, player + '?known=' + encodeURIComponent(first.key)));
      assert.equal(again.own, answer(i));
      assert(!again.view);
    }),
  );
  assert.equal(Number((await pg.query('SELECT count(*) FROM "MindAnswer"')).rows[0].count), count);
  await act('lock');
  const valid = v.admin.decisions.find((d) => d.status === 'PENDING');
  await act('review', { key: valid.key, status: 'VALID' });
  await act('labels');
  assert(!(await read(0, display)).host);
  await act('host');
  assert.equal((await read(1, player)).host, 'SecretRed');
  const final = command('finalize');
  await act('finalize');
  assert.equal((await req(0, admin, final)).status, 409);
  assert.equal(v.roster.filter((a) => a.out).length, Math.floor(count / 3));
  console.log(
    JSON.stringify({
      agents: count,
      accepted: count,
      duplicates: 0,
      elapsedMs: Math.round(elapsed),
      p50Ms: Math.round(times[Math.floor(count * 0.5)]),
      p95Ms: Math.round(times[Math.ceil(count * 0.95) - 1]),
      maxMs: Math.round(times.at(-1)),
      appPeakMiB: Math.round(appPeak / 1048576),
      appCpuMs: Math.round(cpuMs),
      driverAndDatabasePeakMiB: Math.round(peak / 1048576),
    }),
  );
  await sleep(10100); // Separate operator sequences to respect the write limit.
  await act('undo', reason);
  assert(!v.roster.some((a) => a.out));
  assert.deepEqual(v.history, []);
  await act('labels');
  await act('host');
  await act('finalize');
  await act('results');
  await act('next');
  assert.equal((await req(0, admin, command('undo', reason))).status, 409);
  await act('publish');
  await act('open');
  assert.equal((await submit(3, 'late')).status, 403);
  // A submission just inside the DB deadline is accepted, and cancellation retains it.
  await pg.query(
    "UPDATE \"MindGame\" SET deadline=(clock_timestamp() AT TIME ZONE 'UTC')+interval '2 seconds' WHERE id=$1",
    [v.id],
  );
  ok(await submit(1, 'Near deadline'));
  await act('cancel', reason);
  await act('publish');
  await act('open');
  assert.equal(v.submitted, 0);
  await pg.query(
    "UPDATE \"MindGame\" SET deadline=(clock_timestamp() AT TIME ZONE 'UTC')-interval '1 millisecond' WHERE id=$1",
    [v.id],
  );
  assert.equal((await submit(1, 'late')).status, 409);
  const expired = await Promise.all(ids.slice(0, 8).map((i) => read(i, player)));
  assert(expired.every((view) => view.phase === 'LOCKED'));
  v = await read();
  await act('labels');
  await act('host');
  await act('finalize');
  assert.equal(v.phase, 'COMPLETE');
  assert(v.completed < v.rounds);
  assert.equal((await availability(0,1,['MIND'])).status,409,'Between sets remains locked');
  assert(v.roster.every((a) => a.out));
  assert.equal(v.history.length, 2);
  assert.equal(v.history[0].submitted, count);
  const teams = [...new Set(v.roster.map((a) => a.team))];
  for (const [i, summary] of v.history.entries()) {
    assert.deepEqual(
      summary.survivors,
      Object.fromEntries(
        teams.map((team) => [team, v.roster.filter((a) => a.team === team && a.out > i + 1).length]),
      ),
    );
  }
  assert.deepEqual((await read(0, display)).history, v.history);
  assert.deepEqual((await read(1, player)).history, v.history);
  const persisted = await pg.query('SELECT data FROM "MindGame" WHERE id=$1', [v.id]);
  assert.deepEqual(persisted.rows[0].data.history, v.history);
  await act('undo', reason);
  assert.equal(v.phase, 'LOCKED');
  assert.equal(v.history.length, 1);
  await act('excuse', { member: 'm1', ...reason });
  await act('labels');
  await act('host');
  await act('finalize');
  assert.equal(v.phase, 'REVEAL');
  assert.deepEqual(v.history[0], persisted.rows[0].data.history[0]);
  assert.equal(v.history.length, 2);
  assert.equal(v.history[1].survivors.t1, 1);
  assert.equal(
    Object.values(v.history[1].survivors).reduce((n, x) => n + x, 0),
    1,
  );
  await act('end', reason);
  await sleep(10100);
  await act('create', { config: { ...config, rehearsal: false } });
  ok(await availability(0,count,['MIND']));
  assert.equal(v.roster.length, 0);
  assert.equal(v.rehearsal, false);
  await act('start');
  await act('publish');
  await act('open');
  assert(!v.roster.some(a=>a.id==='m'+count));
  assert.equal((await availability(0,count,[],['MIND'])).status,409);
  await switched(1, 'mind-games', async send => {
    assert.equal(await send({action:'submit', id:v.id, attempt:v.attempt, answer:'Coffee'}), 200);
  });
  ok(await submit(2, 'Kape'));
  await act('lock');
  const [first, second] = v.admin.decisions;
  await act('review', { key: second.key, merge: first.key });
  assert.equal(v.admin.decisions.length, 1);
  await act('review', { key: first.key, status: 'INVALID' });
  await act('excuse', { member: 'm1', ...reason });
  await act('excuse', { member: 'm3', ...reason });
  await act('labels');
  await act('host');
  await act('finalize');
  assert.deepEqual(
    v.roster
      .filter((a) => !a.out)
      .map((a) => a.id)
      .sort(),
    ['m1', 'm3'],
  );
  await act('end', reason);
  assert.equal(v.phase, 'COMPLETE');
  await act('nextSet');
  assert.equal(v.phase,'READY');
  assert.equal(v.priorSets.length,1);
  assert(!v.roster.some(a=>a.id==='m'+count));
  assert(v.roster.every(a=>!a.out));
  assert.equal(v.completed,0);
  assert.equal((await read()).priorSets.length,1);
  assert.equal((await availability(0,1,['MIND'])).status,409);
  await act('end',reason);
  ok(await availability(0,count,[],['MIND']));
  ok(await availability(0,1,['MIND']));
  assert.equal((await req(0,admin,command('undo',reason))).status,409);
  ok(await availability(0,1,[],['MIND']));
  console.log(
    'PASS: authenticated burst, reconnects, privacy, mode pause, reconciliation, results and recovery',
  );
  await act('create', {
    config: {
      ...config,
      rules: { revise: true, automatic: false, fold: false },
      questions: [{ prompt: 'Pick', host: 'A', aliases: [], choices: ['A', 'B'] }],
      rounds: 1,
    },
  });
  await act('start');
  await act('publish');
  await act('open');
  assert.equal(v.deadline, null);
  assert.equal((await submit(1, 'a')).status, 400);
  ok(await submit(1, 'A'));
  ok(await submit(1, 'B'));
  await act('pause');
  await act('resume');
  await act('simulate');
  await act('lock');
  assert.equal(v.admin.answers.length, count);
  assert.equal(v.admin.answers.find((a) => a.memberId === 'm1').original, 'B');
  await act('end', reason);
  // Ending an unfinished first set must not leave the event locked.
  ok(await availability(0,1,['MIND']));
  ok(await availability(0,1,[],['MIND']));
  assert(ok(await req(0, admin + '&report=csv&id=' + v.id)).includes('Normalized'));
  assert.equal((await req(1, admin + '&report=csv&id=' + v.id)).status, 403);
  // New opt-in lobby: explicit joins, no admin roster injection, and pre-publish key editing.
  await act('create',{config:{...config,voluntary:true,rounds:1,sets:1,questions:[{prompt:'Lobby choice?',host:'A',aliases:['old'],choices:['A','B']}]}});
  assert.equal(v.admin.config.selected.length,0);
  const lobbyId=v.id;
  let pv=await read(1,player);
  assert.equal(pv.lobbyEligible,true);assert.equal(pv.lobbyJoined,false);assert.equal(pv.host,undefined);
  ok(await availability(0,3,['MIND']));
  assert.equal((await req(3,player,{action:'join',id:lobbyId})).status,403);
  ok(await req(1,player,{action:'join',id:lobbyId}));
  ok(await req(1,player,{action:'join',id:lobbyId}));
  ok(await req(2,player,{action:'join',id:lobbyId}));
  v=await read();
  assert.deepEqual(v.admin.config.selected.sort(),['m1','m2']);
  assert.equal((await read(1,player)).lobbyJoined,true);
  assert.equal((await read(4,player)).lobbyJoined,false);
  await act('save',{config:{...v.admin.config,selected:['m4']}});
  assert.deepEqual(v.admin.config.selected.sort(),['m1','m2']);
  await act('start');
  assert.equal(v.roster.length,2);
  assert.equal((await req(4,player,{action:'join',id:lobbyId})).status,409);
  await act('hostAnswer',{answer:'B'});
  assert.equal(v.admin.config.questions[0].host,'B');
  assert.deepEqual(v.admin.config.questions[0].aliases,[]);
  assert.equal((await read(1,player)).host,undefined);
  await act('publish');
  let lockedAnswer=await req(0,admin,command('hostAnswer',{answer:'A'}));
  if(lockedAnswer.status===429){await sleep(10100);lockedAnswer=await req(0,admin,command('hostAnswer',{answer:'A'}));}
  assert.equal(lockedAnswer.status,409);
  assert.equal((await read(1,player)).host,undefined);
  await act('end',reason);
  ok(await availability(0,3,[],['MIND']));
  console.log('PASS: voluntary lobby, duplicate join, exclusions, frozen roster, private host answer edit');
  // Live host toggle works with an existing lobby and preserves the question bank.
  await act('create',{config:{...config,selected:['m1','m2'],rounds:1,sets:1,seconds:10,questions:[{prompt:'Pick?',host:'A',aliases:['old'],choices:['A','B']}]}});
  await act('hostMode',{enabled:true});
  assert.equal(v.rules.liveHost,true);
  assert.equal(v.admin.config.questions[0].host,'A');
  await act('start');
  await act('publish');
  assert.equal(v.phase,'QUESTION');
  assert.equal(v.deadline,null);
  assert.equal((await read(1,player)).host,undefined);
  assert.equal((await read(0,display)).host,undefined);
  assert.equal((await submit(1,'A')).status,409);
  async function rejectHost(action,fields,status){
    let r=await req(0,admin,command(action,fields));
    if(r.status===429){await sleep(10100);r=await req(0,admin,command(action,fields));}
    assert.equal(r.status,status,r.data.error);
  }
  await rejectHost('open',{},409);
  await rejectHost('hostOpen',{answer:'invalid'},400);
  assert.equal((await read()).deadline,null);
  assert.equal((await req(1,admin,command('hostOpen',{answer:'B'}))).status,403);
  const opened=command('hostOpen',{answer:'B'});
  let responses=await Promise.all([req(0,admin,opened),req(0,admin,opened)]);
  if(responses.every(r=>r.status===429)){await sleep(10100);responses=await Promise.all([req(0,admin,opened),req(0,admin,opened)]);}
  assert.equal(responses.filter(r=>r.status===200).length,1);
  assert(responses.some(r=>r.status===409||r.status===429));
  v=await read();
  assert.equal(v.phase,'ANSWERING');
  assert.equal(v.deadline-v.starts,10000);
  assert.equal(v.admin.config.questions[0].host,'B');
  assert.deepEqual(v.admin.config.questions[0].aliases,[]);
  assert.equal((await read(1,player)).host,undefined);
  assert.equal((await read(0,display)).host,undefined);
  ok(await submit(1,'A'));
  ok(await submit(2,'B'));
  await act('lock');
  await act('labels');
  assert.equal((await read(0,display)).host,undefined);
  await act('host');
  assert.equal((await read(1,player)).host,'B');
  await act('finalize');
  assert.equal(v.roster.find(a=>a.id==='m1').out,undefined);
  assert.equal(v.roster.find(a=>a.id==='m2').out,1);
  await act('results');
  assert.equal(v.phase,'COMPLETE');
  console.log('PASS: live host waits, atomic open, privacy, 10-second timing, elimination');
  await (
    await import('./bet-games-integration.mjs')
  ).exerciseBet({ pg, req, mode, ok, ids, origin, cookies });
  if(count>=14){
    await (await import('./build-bet-integration.mjs')).exerciseBuildBet({pg,req,ok,ids,cookies,availability,switched});
    await (await import('./availability-integration.mjs')).checkAvailability({pg,req,ok,availability,cookies,origin});
  }
} finally {
  clearInterval(monitor);
  app.kill();
  await socket.stop();
  await pg.close();
}
