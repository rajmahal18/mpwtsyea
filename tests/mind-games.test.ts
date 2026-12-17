import test from 'node:test';
import assert from 'node:assert/strict';
import {
  answerKey,
  eliminate,
  groups,
  projectBubbles,
  standings,
  undo,
  type GameData,
} from '../src/lib/mind-games';
import { fields } from '../src/lib/game-options';
import { mindRules } from '../src/lib/mind-games';
import { pack } from '../src/lib/mind-layout';
import { modeDestination } from '../src/lib/event-mode';

test('Mind Games uses participant routing and staff standby', () => {
  assert.equal(modeDestination('abc', 'PARTICIPANT', 'MIND', false), '/events/abc/mind-games');
  assert.equal(modeDestination('abc', 'FACILITATOR', 'MIND', false), '/events/abc');
  assert.equal(modeDestination('abc', 'ORGANIZER', 'MIND', false), null);
});
test('normalized text preserves semantic distinctions and rejects hostile input', () => {
  for (const value of [' RED ', '“Red!”', 'ＲＥＤ', 'red.']) assert.equal(answerKey(value), 'red');
  assert.equal(answerKey('Café   au lait'), answerKey('Cafe\u0301 au lait'));
  assert.notEqual(answerKey('red'), answerKey('pula'));
  for (const bad of ['..', '<img onerror=x>', '123\u0000', null, 'x'.repeat(81)])
    assert.throws(() => answerKey(bad));
});
test('alias matching, redaction, missing and invalid answers, shared ranks and bounded undo', () => {
  const answers = ['Red', 'pula', 'Blue', ' blue ', 'n/a'].map((original, i) => ({
    original,
    normalized: answerKey(original),
    memberId: String(i),
    id: 'answer' + i,
  }));
  const decisions = groups(answers, { host: 'red', prompt: 'Color?', aliases: ['PULA'] });
  assert.deepEqual(
    decisions.map((x) => x.status),
    ['MATCH', 'MATCH', 'PENDING', 'PENDING'],
  );
  assert.deepEqual(
    projectBubbles(answers, decisions, 'ANSWERING').map((x) => Object.keys(x)),
    Array(4).fill(['id', 'count']),
  );
  assert(projectBubbles(answers, decisions, 'LABELS').every((b) => b.match === undefined));
  const roster = Array.from({ length: 7 }, (_, i) => ({
    id: String(i),
    name: 'Agent',
    team: String(i % 2),
    squad: 'Unit',
    color: '#abcdef',
    avatar: null,
  }));
  const d = { roster, decisions, completed: 0, round: 1, excused: ['6'], finalized: false } as GameData;
  assert.throws(() => eliminate(d));
  decisions[2].status = 'VALID';
  decisions[3].status = 'INVALID';
  eliminate(d);
  assert.deepEqual(
    d.roster.map((a) => a.reason),
    ['Matched host', 'Matched host', undefined, undefined, 'Invalid answer', 'No submission', undefined],
  );
  assert.throws(() => eliminate(d));
  assert.deepEqual(
    standings(d).map((t) => t.alive),
    [2, 1],
  );
  assert.deepEqual(
    standings({ roster: d.roster.slice(0, 4), completed: 1 }).map((t) => t.rank),
    [1, 1],
  );
  undo(d);
  assert(d.roster.every((a) => !a.out));
  assert.throws(() => undo(d));
  d.decisions = [];
  d.excused = [];
  eliminate(d);
  assert(d.roster.every((a) => a.out));
});
test('projector circle bounds, area ratios and separation with unequal frequencies', () => {
  const items = Array.from({ length: 18 }, (_, i) => ({
    id: String(i),
    count: i === 0 ? 153 : (i % 3) + 1,
  }));
  const cells = pack(items);
  assert.equal(cells.length, 18);
  for (const a of cells) {
    assert(a.x >= a.r && a.x + a.r <= 960.001 && a.y >= a.r && a.y + a.r <= 500.001);
    for (const b of cells)
      if (a !== b) {
        assert(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r);
        assert(Math.abs((a.r / b.r) ** 2 - a.count / b.count) < 1e-6);
      }
  }
});

test('live host auto-validates accepted listed options; free text still needs review', () => {
  const answers=['A','B','Other'].map((original,i)=>({original,normalized:answerKey(original),memberId:String(i),id:String(i)}));
  const question={prompt:'Pick?',host:'B',aliases:[],choices:['A','B']};
  assert.deepEqual(groups(answers,question,fields(mindRules,{liveHost:true})).map(d=>d.status),['VALID','MATCH','PENDING']);
  assert.deepEqual(groups(answers,question).map(d=>d.status),['PENDING','MATCH','PENDING']);
  assert.equal(groups(answers,{...question,choices:[]},fields(mindRules,{liveHost:true}))[0].status,'PENDING');
});
