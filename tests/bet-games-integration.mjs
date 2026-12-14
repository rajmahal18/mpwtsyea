import assert from 'node:assert/strict';
export async function exerciseBet({ pg, req, mode, ok, ids, origin, cookies }) {
  const admin = 'bet-agent?view=admin',
    player = 'bet-agent',
    screen = 'bet-agent?view=display';
  const captains = ids.slice(0, 7),
    reps = Math.floor(ids.length / captains.length);
  const selected = ids.slice(0, captains.length * reps);
  await pg.query('UPDATE "EventMembership" SET "isCaptain"=true WHERE id=ANY($1::text[])', [
    captains.map((x) => 'm' + x),
  ]);
  const config = {
    title: 'Trial',
    rehearsal: true,
    selected: selected.map((x) => 'm' + x),
    session: { rounds: 1, starting: 100000 },
    rules: { reps, duration: 180 },
    challenges: [
      {
        title: 'Private challenge',
        quiz: [{ text: 'Hidden question', options: ['A', 'B'], correct: 1, points: 1 }],
        test: { method: 'QUIZ' },
      },
    ],
  };
  let v;
  const command = (action, body = {}) => ({
    action,
    id: v?.id ?? '',
    revision: v?.revision ?? 0,
    ...body,
  });
  const read = async (i = 0, path = admin) => ok(await req(i, path)).view;
  const act = async (action, body) => {
    ok(await req(0, admin, command(action, body)));
    v = await read();
  };
  assert.equal((await req(0, admin, command('create', { config }))).status, 409);
  await mode('BET', 3);
  assert.equal((await req(1, admin)).status, 403);
  await act('create', { config });
  await act('start');
  await act('select');
  assert.equal((await read(0, screen)).challenge, undefined);
  assert(!JSON.stringify(await read(1, player)).includes('Private challenge'));
  assert.equal((await req(0, admin, command('reveal'))).status, 409);
  await mode('RACE', 4);
  assert.equal((await req(0, admin, command('lockReps'))).status, 409);
  await mode('BET', 5);
  v = await read();
  assert(v.remaining > 0);
  await act('resume');
  const body = (i, action, extra) => {
    const t = v.teams.find((t) => t.id === 't' + (i % 7));
    return {
      id: v.id,
      attempt: v.attempt,
      stage: v.stage,
      team: t.id,
      teamVersion: t.version,
      action,
      ...extra,
    };
  };
  const nominate = (i) =>
    body(i, 'nominate', { ids: selected.filter((n) => n % 7 === i % 7).map((n) => 'm' + n) });
  if (selected.length > 7) assert.equal((await req(8, player, nominate(1))).status, 403);
  assert.equal((await req(1, player, nominate(2))).status, 403);
  const burst = async (list, fn) => {
    const start = performance.now();
    const result = await Promise.all(list.map((i) => req(i, player, fn(i))));
    result.forEach(ok);
    return Math.round(performance.now() - start);
  };
  await burst(captains, nominate);
  v = await read();
  await act('lockReps');
  assert.equal((await read(1, player)).challenge, undefined);
  await act('reveal');
  await act('open');
  if (process.env.MIND_BROWSER === '1')
    await (await import('./mind-games-browser.mjs')).checkScreens(origin, cookies, null, true);
  const wager = (i) => body(i, 'wager', { value: 30000, confirmed: true });
  assert.equal((await req(1, player, { ...wager(1), value: 9999 })).status, 400);
  v = await read();
  const wagerMs = await burst(captains, wager);
  assert.equal((await req(1, player, wager(1))).status, 409);
  assert((await read(0, screen)).teams.every((t) => t.wager === undefined));
  v = await read();
  await act('lockWagers');
  await act('showWagers');
  await act('begin');
  assert(!JSON.stringify(await read(0, screen)).includes('Hidden question'));
  const quiz = await read(1, player);
  assert(quiz.quiz && !JSON.stringify(quiz.quiz).includes('correct'));
  const answer = (i) => ({
    action: 'submit',
    id: v.id,
    attempt: v.attempt,
    response: [i === 1 ? 0 : 1],
  });
  const assessmentMs = await burst(selected, answer);
  ok(await req(1, player, answer(1)));
  assert.equal((await req(1, player, answer(2))).status, 409);
  const display = await read(0, screen);
  assert.equal(
    display.teams.reduce((n, t) => n + t.done, 0),
    selected.length,
  );
  await act('close');
  await act('finalize');
  const retry = command('settle');
  const results = await Promise.all([req(0, admin, retry), req(0, admin, retry)]);
  assert.deepEqual(results.map((x) => x.status).sort(), [200, 409]);
  assert((await read(0, screen)).teams.every((t) => t.balance === 100000 && t.result === undefined));
  v = await read();
  await act('publish');
  assert.equal(v.teams.at(-1).balance, 70000);
  assert.equal(v.teams.at(-1).rank, captains.length);
  await act('undo', { reason: 'correct' });
  await act('override', { team: 't1', result: 'PASS', reason: 'correct' });
  await act('finalize');
  await act('settle');
  await act('publish');
  assert(v.teams.every((t) => t.rank === 1 && t.balance === 130000 && t.held === 0));
  const totals = await pg.query(
    'SELECT SUM(amount) AS balance,SUM(reserved) AS held FROM "BetLedger" GROUP BY "teamId"',
  );
  assert.equal(totals.rows.length, captains.length);
  assert(totals.rows.every((x) => Number(x.balance) === 130000 && !Number(x.held)));
  assert((await read(1, player)).ledger.length > 0);
  assert(ok(await req(0, admin + '&report=audit&id=' + v.id)).audit.length > 0);
  const old = v.id;
  await act('create', { config: { ...config, rehearsal: false,
    challenges:[{...config.challenges[0], category:'Memory', brackets:'0-3, 4-500'}] } });
  assert(ok(await req(0, admin + '&report=csv&id=' + old)).includes('REVERSAL'));
  assert.equal((await req(1, admin + '&report=csv&id=' + old)).status, 403);
  assert.equal(ok(await req(0, admin + '&report=sessions&id=' + v.id)).sessions.length, 2);
  assert.equal(v.teams.length, 0);
  await act('start');
  await act('select');
  assert.equal((await req(0, admin, command('simulate'))).status, 403);
  assert(v.teams.every((t) => t.balance === 100000));
  await new Promise(resolve=>setTimeout(resolve,10100)); // Separate the prediction run from the earlier operator write window.
  await burst(captains,nominate);
  v=await read();
  await act('lockReps');
  await act('reveal');
  await act('open');
  assert.equal((await read(1,player)).challenge,undefined);
  assert.equal((await read(0,screen)).challenge,undefined);
  assert.equal((await read(1,player)).category,'Memory');
  assert.equal((await req(1,player,wager(1))).status,400);
  await burst(captains,i=>({...wager(i),prediction:'0-3'}));
  v=await read();
  await act('lockWagers');
  assert.equal((await read(0,screen)).challenge,undefined);
  await act('showWagers');
  assert.equal((await read(1,player)).challenge.title,'Private challenge');
  console.log(
    'PASS Bet',
    JSON.stringify({ captains: captains.length, wagerMs, assessments: selected.length, assessmentMs }),
  );
}
