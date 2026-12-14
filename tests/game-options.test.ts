import test from 'node:test';
import assert from 'node:assert/strict';
import { fields, imagePath } from '../src/lib/game-options';
import {
  newBet,
  validateBet,
  newChallenge,
  limitsFor,
  payout,
  rankTeams,
  post,
  score,
  numeric,
  validWager,
  type Movement,
  type Person,
  type Team,
} from '../src/lib/bet';
import { init, prepare, control, captainAction, evaluateTeam } from '../src/lib/bet-game';
import {
  answerKey,
  mindRules,
  mindDisplay,
  projectBubbles,
  standings,
  eliminate,
  type GameData,
} from '../src/lib/mind-games';
const r = newBet().rules;
const agent: Person = {
  id: 'a',
  name: 'A',
  avatar: null,
  captain: true,
  team: 't',
  squad: 'T',
  color: 'gray',
};
function fixture() {
  const c = newBet();
  c.session.starting = 100000; // Preserve legacy ledger fixture.
  c.session.rounds = 1;
  c.challenges[0].title = 'Test';
  c.selected = ['a'];
  const d = init(validateBet(c, true)),
    entries: Movement[] = [];
  prepare(d, [agent], entries);
  const run = (action: string, body = {}) => control(d, { action, ...body }, entries, 100, []);
  const captain = (action: string, body = {}) =>
    captainAction(d, d.teams[0], agent, { action, teamVersion: d.teams[0].version, ...body }, entries);
  return { d, entries, run, captain };
}
test('settings validate types, percentages, bounds, precision and inherited round rules', () => {
  const c = newBet();
  assert.equal(c.session.starting, 10000);
  assert.equal(c.session.rounds, 7);
  for (const patch of [
    { min: 101 },
    { max: 4 },
    { increment: 0 },
    { loss: -1 },
    { reps: 0 },
    { loss: 1.111 },
    { automatic: 'yes' },
    { minType: 'BAD' },
    { minType: 'FIXED_AMOUNT', min: 5.5 },
    { min: NaN },
    { low: 'ALL_IN', allIn: false },
  ]) {
    assert.throws(() => validateBet({ ...c, rules: { ...r, ...patch } }));
  }
  c.challenges[0].override = { max: 1 };
  assert.throws(() => validateBet(c));
  assert.throws(() => validateBet(newBet(), true));
  assert.throws(() => imagePath('//example.invalid/a.jpg'));
  assert.equal(imagePath('/images/a.jpg'), '/images/a.jpg');
});
test('minimum rounds up and maximum down to exact increment', () => {
  assert.deepEqual(limitsFor({ ...r, increment: 50, min: 25, max: 75 }, 1001, 1000), {
    min: 300,
    max: 750,
    policy: 'OK',
    enabled: true,
  });
  assert.equal(limitsFor({ ...r, minType: 'PERCENT_OF_STARTING_BALANCE' }, 500, 1000).min, 100);
  assert.equal(limitsFor({ ...r, allIn: false, maxType: 'UNRESTRICTED' }, 500, 500).max, 499);
  const low = { ...r, minType: 'FIXED_AMOUNT' as const, min: 50000 };
  for (const policy of ['SKIP', 'ADMIN', 'ZERO', 'ALL_IN'] as const) {
    const l = limitsFor({ ...low, low: policy }, 501, 100000);
    assert.equal(l.enabled, ['ZERO', 'ALL_IN'].includes(policy));
    assert.equal(l.max, policy === 'ALL_IN' ? 501 : 0);
  }
  assert.equal(limitsFor({ ...r, empty: 'PLAY' }, 0, 100).max, 0);
  assert.equal(limitsFor(r, 0, 100).enabled, false);
  for (const x of [0, -1, 500.2, 501, 49, Infinity, '100'])
    assert.throws(() => validWager(r, { balance: 500 } as Team, 100, x));
});
test('payout separates gross return, failure, void, partial, fixed bonus and safety cap', () => {
  assert.equal(payout(r, 100000, 30000, 'PASS'), 130000);
  assert.equal(payout(r, 100000, 30000, 'FAIL'), 70000);
  assert.equal(payout(r, 100, 50, 'VOID'), 100);
  assert.equal(payout({ ...r, loss: 50, rounding: 'CEIL' }, 100, 5, 'FAIL'), 97);
  assert.equal(payout({ ...r, partial: true, partialMultiplier: 1.5 }, 100, 5, 'PARTIAL'), 102);
  assert.equal(payout({ ...r, bonus: 100, ceiling: 150 }, 100, 5, 'PASS'), 150);
  assert.equal(payout(r, 1e12, 1e12, 'PASS'), 1e12);
  assert.throws(() => payout(r, 10, 12, 'PASS'));
  assert.throws(() => payout(r, 10, 5, 'PENDING'));
});
test('phase barriers, reservations, stale versions, compensating reversal and void reconcile', () => {
  const { d, run, captain, entries } = fixture();
  assert.throws(() => run('reveal'));
  run('select');
  run('pause');
  assert.throws(() => captain('nominate', { ids: ['a'] }));
  run('extend', { seconds: 5 });
  run('resume');
  assert.throws(() => captain('nominate', { ids: ['b'] }));
  captain('nominate', { ids: ['a'] });
  run('lockReps');
  run('reveal');
  run('open');
  captain('wager', { value: 30000, confirmed: true });
  assert.equal(d.teams[0].held, 30000);
  assert.throws(() => captain('wager', { value: 40000, confirmed: true }));
  run('lockWagers');
  run('showWagers');
  run('begin');
  run('close');
  assert.throws(() => run('finalize'));
  run('evaluate', { team: 't', result: 'PASS' });
  run('finalize');
  run('settle');
  assert.throws(() => run('settle'));
  assert.equal(d.teams[0].balance, 130000);
  run('publish');
  run('undo');
  assert.equal(d.teams[0].held, 30000);
  run('override', { team: 't', result: 'FAIL' });
  run('finalize');
  run('settle');
  assert.equal(d.teams[0].balance, 70000);
  run('void');
  assert.equal(d.teams[0].balance, 100000);
  assert.equal(
    entries.reduce((n, x) => n + x.amount, 0),
    100000,
  );
  assert.equal(
    entries.reduce((n, x) => n + x.reserved, 0),
    0,
  );
  assert.throws(() => post(d.teams[0], 'overdraw', 0, 100001, entries));
});
test('representative acceptance, timeout and missing wagers', () => {
  const { d, run, captain } = fixture();
  d.config.rules.confirmRep = true;
  d.config.rules.missingRep = 'ADMIN';
  d.config.rules.missingBet = 'MINIMUM';
  run('select');
  captain('nominate', { ids: ['a'] });
  run('lockReps');
  assert.equal(d.remaining, 0);
  run('extend', { seconds: 5 });
  run('resume');
  captain('accept');
  run('lockReps');
  run('reveal');
  run('open');
  run('lockWagers');
  assert.equal(d.teams[0].held, 10000);
});
test('weighted quiz, numeric thresholds and manual override restrictions', () => {
  const c = newChallenge();
  c.quiz = [1, 4].map((points) => ({ text: 'Q', options: ['a', 'b'], correct: 1, points, image: '' }));
  assert.deepEqual(score(c, [0, 1]), { score: 4, passed: true });
  assert.equal(score(c, [1, 0]).passed, false);
  assert.throws(() => score(c, [0, 2]));
  assert.throws(() => score(c, [1]));
  c.test.comparison = 'RANGE';
  assert(numeric(c, 10));
  assert(!numeric(c, 11));
  c.test.method = 'QUIZ';
  assert.throws(() => evaluateTeam(c, fixture().d.teams[0], { result: 'PASS' }, r));
});
test('coin ranking shares ranks and only uses configured secondary policies', () => {
  const teams = [
    { balance: 2, wins: 1, previous: 4 },
    { balance: 2, wins: 2, previous: 1 },
    { balance: 1, wins: 5, previous: 10 },
  ] as Team[];
  assert.deepEqual(
    rankTeams(teams, 'SHARE').map((x) => x.rank),
    [1, 1, 3],
  );
  assert.equal(rankTeams(teams, 'WINS')[0], teams[1]);
  assert.equal(rankTeams(teams, 'PREVIOUS')[0], teams[0]);
});
test('Mind normalization overrides and bubble disclosure', () => {
  const options = fields(mindRules, { fold: false, spaces: false, unicode: false });
  assert.equal(answerKey('Ａ  B', options), 'Ａ  B');
  assert.equal(answerKey('Ａ  B'), 'a b');
  assert.throws(() => answerKey('hello', { ...options, length: 4 }));
  const answers = [{ id: '1', normalized: 'a', original: 'A' }];
  assert.equal(projectBubbles(answers, [], 'ANSWERING')[0].label, undefined);
  assert.deepEqual(
    projectBubbles(answers, [], 'ANSWERING', fields(mindDisplay, { bubbles: false })),
    [],
  );
  assert.equal(
    projectBubbles(answers, [], 'ANSWERING', fields(mindDisplay, { labels: true, counts: false }))[0]
      .label,
    'A',
  );
});
test('Mind configurable elimination and percentage comparison across history', () => {
  const d = {
    roster: [agent, { ...agent, id: 'b' }, { ...agent, id: 'c', team: 'u' }],
    decisions: [
      { members: ['a'], status: 'MATCH' },
      { members: ['b'], status: 'INVALID' },
    ],
    rules: fields(mindRules, { match: false, missing: false }),
    completed: 0,
    round: 1,
    excused: [],
  } as unknown as GameData;
  eliminate(d);
  assert.deepEqual(
    standings(d).map((t) => t.rank),
    [1, 1],
  );
  d.rules!.ranking = 'PERCENTAGE';
  assert.equal(standings(d)[0].id, 'u');
});
