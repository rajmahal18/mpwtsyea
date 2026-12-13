import assert from 'node:assert/strict';
import test from 'node:test';
import {
  eliminate,
  standings,
  standingRows,
  undo,
  winningSquads,
  type Agent,
  type GameData,
  type RankingInput,
} from '../src/lib/mind-games';

const session: GameData = {
  title: 'Test',
  seconds: 15,
  rounds: 3,
  questions: [],
  selected: [],
  rehearsal: true,
  roster: [],
  completed: 0,
  decisions: [],
  excused: [],
  screen: 'Summary',
  page: 0,
  skip: false,
  finalized: false,
  round: 1,
};

function squad(team: string, ...exits: (number | undefined)[]): Agent[] {
  return exits.map((out, i) => ({
    id: team + i,
    name: 'Agent ' + i,
    avatar: null,
    team,
    squad: team,
    color: '#abcdef',
    out,
  }));
}
const ranks = (game: RankingInput) => standings(game).map((t) => [t.id, t.rank]);

test('latest round beats every earlier advantage, percentage and initial roster size', () => {
  const game = {
    completed: 3,
    roster: [
      ...squad('A', 1, 1, 2, 3, 3, undefined),
      ...squad('B', undefined, undefined),
      ...squad('C', undefined),
    ],
  };
  assert.deepEqual(ranks(game), [
    ['B', 1],
    ['A', 2],
    ['C', 3],
  ]);
  assert.deepEqual(
    standings(game).map((t) => t.counts),
    [
      [2, 2, 2],
      [4, 3, 1],
      [1, 1, 1],
    ],
  );
});

test('the most recent differing round takes precedence over all older rounds', () => {
  const game = {
    completed: 4,
    roster: [
      ...squad('A', 2, 2, 2, 4, undefined),
      ...squad('B', 4, 4, undefined),
      ...squad('C', 3, 4, undefined),
      ...squad('D', 4, undefined),
    ],
  };
  assert.deepEqual(ranks(game), [
    ['B', 1],
    ['C', 2],
    ['A', 3],
    ['D', 4],
  ]);
  assert.deepEqual(ranks({ ...game, roster: [...game.roster].reverse() }), ranks(game));
});

test('identical histories share competition ranks despite different starting sizes', () => {
  const game = {
    completed: 2,
    roster: [
      ...squad('A', 1, 1, 2, undefined),
      ...squad('B', 2, undefined),
      ...squad('C', undefined),
      ...squad('D', 1, undefined),
      ...squad('E', 2),
    ],
  };
  assert.deepEqual(ranks(game), [
    ['A', 1],
    ['B', 1],
    ['C', 3],
    ['D', 3],
    ['E', 5],
  ]);
  assert.deepEqual(
    winningSquads(game).map((t) => t.id),
    ['A', 'B'],
  );
});

test('zero-survivor squads remain ranked by latest survival, including shared first place', () => {
  const game = {
    completed: 3,
    roster: [...squad('A', 1, 1, 1), ...squad('B', 2, 2), ...squad('C', 3), ...squad('D', 3, 1)],
  };
  assert.deepEqual(ranks(game), [
    ['C', 1],
    ['D', 1],
    ['B', 3],
    ['A', 4],
  ]);
  assert.deepEqual(
    winningSquads(game).map((t) => t.id),
    ['C', 'D'],
  );
  assert.deepEqual(
    standings(game).map((t) => t.counts),
    [
      [1, 1, 0],
      [1, 1, 0],
      [2, 0, 0],
      [0, 0, 0],
    ],
  );
});

test('first-round wipeout is a complete tie, and no rounds means no winner', () => {
  const roster = [...squad('B', 1), ...squad('A', 1, 1, 1)];
  assert.deepEqual(ranks({ roster, completed: 1 }), [
    ['A', 1],
    ['B', 1],
  ]);
  assert.deepEqual(winningSquads({ roster, completed: 0 }), []);
  assert.deepEqual(standings({ roster: [], completed: 0 }), []);
});

test('corrections replace the latest snapshot and preserve zeros and earlier counts', () => {
  const d: GameData = {
    ...session,
    roster: [...squad('A', undefined, undefined), ...squad('B', undefined), ...squad('C', undefined)],
    completed: 0,
    round: 1,
    finalized: false,
    decisions: [],
    excused: ['A0', 'A1', 'B0'],
  };
  eliminate(d);
  assert.deepEqual(d.history?.[0].survivors, { A: 2, B: 1, C: 0 });
  d.round = 2;
  d.finalized = false;
  d.excused = [];
  eliminate(d);
  assert.deepEqual(d.history?.[1].survivors, { A: 0, B: 0, C: 0 });
  assert.deepEqual(ranks(d), [
    ['A', 1],
    ['B', 2],
    ['C', 3],
  ]);
  undo(d);
  assert.deepEqual(
    standings(d).map((t) => t.counts),
    [[2], [1], [0]],
  );
  d.excused = ['B0'];
  eliminate(d);
  assert.deepEqual(
    d.history?.map((h) => h.survivors),
    [
      { A: 2, B: 1, C: 0 },
      { A: 0, B: 1, C: 0 },
    ],
  );
  assert.deepEqual(ranks(d), [
    ['B', 1],
    ['A', 2],
    ['C', 3],
  ]);
  assert.deepEqual(
    winningSquads(d).map((t) => t.id),
    ['B'],
  );
});

test('only finalized snapshots count and exported rows use exactly the same order and ranks', () => {
  const summary = { submitted: 0, matched: 0, missing: 0, invalid: 0 };
  const v = {
    title: 'Test',
    rehearsal: true,
    completed: 2,
    roster: [...squad('A', 1), ...squad('B', 2)],
    history: [
      { ...summary, survivors: { A: 0, B: 1 } },
      { ...summary, survivors: { A: 0, B: 0 } },
      { ...summary, survivors: { A: 1, B: 0 } },
    ],
  };
  const [header, ...rows] = standingRows(v);
  assert.deepEqual(header.slice(-2), ['Round 1 survivors', 'Round 2 survivors']);
  assert.deepEqual(
    rows.map((r) => [r[5], r[4], ...r.slice(-2)]),
    [
      ['B', 1, 1, 0],
      ['A', 2, 0, 0],
    ],
  );
  assert.deepEqual(
    rows.map((r) => [r[5], r[4]]),
    ranks(v),
  );
});

test('legacy snapshots without counts are reconstructed and backfilled on finalization', () => {
  const d: GameData = {
    ...session,
    roster: [...squad('A', 1), ...squad('B', undefined)],
    completed: 1,
    round: 2,
    decisions: [],
    excused: [],
    history: [{ submitted: 1, matched: 0, missing: 1, invalid: 0 }],
  };
  assert.deepEqual(ranks(d), [
    ['B', 1],
    ['A', 2],
  ]);
  eliminate(d);
  assert.deepEqual(
    d.history?.map((r) => r.survivors),
    [
      { A: 0, B: 1 },
      { A: 0, B: 0 },
    ],
  );
  assert.deepEqual(ranks(d), [
    ['B', 1],
    ['A', 2],
  ]);
});
