import {
  check,
  fields,
  imagePath,
  patchRules,
  presentation,
  type Options,
  type Presentation,
} from './game-options';
import { clean, type Agent } from './mind-games';
export const cap = 1_000_000_000_000;
const limits = [
  'FIXED_AMOUNT',
  'PERCENT_OF_CURRENT_BALANCE',
  'PERCENT_OF_STARTING_BALANCE',
  'UNRESTRICTED',
] as const;
export const betRules = {
  selection: ['Selection seconds', 60, 5, 3600],
  wagerTime: ['Wager seconds', 45, 5, 3600],
  duration: ['Challenge seconds', 60, 5, 7200],
  automatic: ['Lock at deadline', true],
  progress: ['Auto-advance timed phases', false],
  reserve: ['Minimum reserve (coins)', 0, 0, cap],
  rotate: ['Use all eligible agents before reuse', false],
  rotationCross: ['Allow rotation boundary crossing (all unused agents required)', false],
  reps: ['Representatives per squad', 1, 1, 200],
  reuse: ['Allow repeat representatives', true],
  appearances: ['Maximum appearances', 2, 1, 30],
  self: ['Captain may represent', true],
  confirmRep: ['Representative must accept', false],
  editRep: ['Allow selection revisions', true],
  early: ['Show representatives during selection', false],
  substitute: ['Allow emergency substitution', false],
  missingRep: ['Missing representative', 'SKIP', ['SKIP', 'ADMIN']],
  minType: ['Minimum basis', 'PERCENT_OF_CURRENT_BALANCE', limits],
  min: ['Minimum value', 10, 0, cap, 0.01],
  maxType: ['Maximum basis', 'PERCENT_OF_CURRENT_BALANCE', limits],
  max: ['Maximum value', 100, 0, cap, 0.01],
  increment: ['Coin increment', 1, 1, cap],
  zero: ['Allow zero wagers', false],
  allIn: ['Allow all-in', true],
  editBet: ['Allow wager revisions', false],
  hidden: ['Hide wagers until reveal', true],
  confirmBet: ['Require wager confirmation', true],
  missingBet: ['Missing wager', 'SKIP', ['SKIP', 'MINIMUM', 'ADMIN']],
  low: ['Insufficient balance', 'SKIP', ['ALL_IN', 'ZERO', 'SKIP', 'ADMIN']],
  empty: ['Zero balance', 'SPECTATE', ['SPECTATE', 'PLAY', 'RECOVER', 'ADMIN']],
  allocation: ['Recovery coins', 1000, 1, cap],
  multiplier: ['Gross return ×', 2, 0, 100, 0.01],
  loss: ['Failure loss %', 100, 0, 100, 0.01],
  bonus: ['Fixed success bonus', 0, 0, cap],
  partial: ['Allow partial success', false],
  partialMultiplier: ['Partial gross return ×', 1, 0, 100, 0.01],
  refund: ['Void challenge', 'REFUND', ['REFUND', 'FAILURE']],
  rounding: ['Coin rounding', 'FLOOR', ['FLOOR', 'NEAREST', 'CEIL']],
  ceiling: ['Maximum balance', cap, 1, cap],
} as const;
export type BetRules = Options<typeof betRules>;
export const betSession = {
  starting: ['Starting coins', 10000, 1, cap],
  integrated: ['Integrated Bridge procurement', false],
  futureReserve: ['Reserve per future round', 10000, 0, 1000000000],
  rounds: ['Rounds', 7, 1, 30],
  ties: ['Equal balances', 'SHARE', ['SHARE', 'WINS', 'PREVIOUS', 'PLAYOFF']],
  undo: ['Allow latest round reversal', true],
} as const;
export type Session = Options<typeof betSession>;
export const evaluation = {
  method: ['Evaluation', 'MANUAL', ['MANUAL', 'NUMERIC', 'QUIZ']],
  comparison: ['Comparator', 'GTE', ['GT', 'GTE', 'LT', 'LTE', 'EQ', 'RANGE']],
  target: ['Target / minimum', 1, -10000000, 10000000, 0.01],
  upper: ['Range maximum', 10, -10000000, 10000000, 0.01],
  randomQuestions: ['Shuffle questions', false],
  randomOptions: ['Shuffle choices', false],
  metric: ['Passing score basis', 'PERCENT', ['POINTS', 'PERCENT']],
  pass: ['Passing score', 80, 0, 1000000, 0.01],
  review: ['Review own responses after results', false],
} as const;
export type Quiz = { text: string; options: string[]; correct: number; points: number; image: string };
export type Challenge = {
  title: string;
  category: string;
  brackets?: string;
  description: string;
  instructions: string;
  criteria: string;
  image: string;
  judge: string;
  test: Options<typeof evaluation>;
  quiz: Quiz[];
  override: Partial<BetRules>;
  presentation?: Partial<Presentation>;
};
export type BetConfig = {
  title: string;
  rehearsal: boolean;
  selected: string[];
  session: Session;
  rules: BetRules;
  presentation: Presentation;
  challenges: Challenge[];
};
export const newChallenge = (): Challenge => ({
  title: '',
  category: '',
  description: '',
  instructions: '',
  criteria: '',
  image: '',
  judge: '',
  test: fields(evaluation),
  quiz: [],
  override: {},
});
export const newBet = (): BetConfig => ({
  title: 'Bet on Your Agent',
  rehearsal: true,
  selected: [],
  session: fields(betSession),
  rules: fields(betRules),
  presentation: fields(presentation),
  challenges: [newChallenge()],
});
export type Person = Agent & { captain: boolean; excluded?:boolean };
export type Result = 'PASS' | 'FAIL' | 'PARTIAL' | 'VOID' | 'PENDING';
export type Team = {
  id: string;
  name: string;
  color: string;
  balance: number;
  held: number;
  version: number;
  members: Person[];
  reps: string[];
  accepted: string[];
  skip: boolean;
  wager?: number;
  prediction?: string;
  result: Result;
  notes?: string;
  measurement?: number;
  wins: number;
  losses: number;
  previous: number;
  funded: number;
  opening?: number;
  change: number;
  rank: number;
  priorRank: number;
  appearances: Record<string, number>;
  exception?: 'ZERO' | 'ALL_IN';
};
export type Movement = {
  teamId: string;
  kind: string;
  amount: number;
  reserved: number;
  balance: number;
  held: number;
};
export function limitsFor(r: BetRules, balance: number, starting: number, decision?: Team['exception']) {
  check(
    Number.isSafeInteger(balance) &&
      balance >= 0 &&
      balance <= cap &&
      Number.isSafeInteger(starting) &&
      starting > 0,
    'Invalid balance.',
  );
  const step = BigInt(r.increment);
  function bound(lower: boolean) {
    const type = lower ? r.minType : r.maxType,
      value = lower ? r.min : r.max;
    const base = type === 'PERCENT_OF_STARTING_BALANCE' ? starting : balance;
    const scaled =
      type === 'UNRESTRICTED'
        ? BigInt(lower ? 0 : balance) * 10000n
        : type === 'FIXED_AMOUNT'
          ? BigInt(value) * 10000n
          : BigInt(base) * BigInt(Math.round(value * 100));
    const divisor = step * 10000n;
    return Number(((scaled + (lower ? divisor - 1n : 0n)) / divisor) * step);
  }
  let min = Math.max(bound(true), r.zero ? 0 : r.increment),
    max = Math.min(bound(false), Math.floor((balance - Math.max(r.reserve??0,r.allIn ? 0 : 1)) / r.increment) * r.increment);
  const policy = !balance
    ? r.empty === 'PLAY'
      ? 'ZERO'
      : r.empty === 'ADMIN'
        ? 'ADMIN'
        : 'SKIP'
    : min > max
      ? r.low
      : 'OK';
  const chosen = policy === 'ADMIN' && decision ? decision : policy;
  if (chosen === 'ALL_IN' && balance && r.allIn && !r.reserve) min = max = balance;
  else if (chosen === 'ZERO') min = max = 0;
  else if (chosen !== 'OK') return { min: 0, max: 0, policy: chosen, enabled: false };
  return { min, max, policy: chosen, enabled: true };
}
export function validWager(
  r: BetRules,
  t: Team,
  starting: number,
  value: unknown,
): asserts value is number {
  const lim = limitsFor(r, t.balance, starting, t.exception);
  check(
    lim.enabled &&
      typeof value === 'number' &&
      Number.isSafeInteger(value) &&
      value >= lim.min &&
      value <= lim.max &&
      value <= t.balance &&
      (lim.policy === 'ALL_IN' || value % r.increment === 0),
    'Wager outside permitted limits.',
  );
}
export function payout(r: BetRules, balance: number, wager: number, result: Result) {
  check(
    Number.isSafeInteger(wager) && wager >= 0 && wager <= balance && result !== 'PENDING',
    'Invalid settlement.',
  );
  if (result === 'VOID' && r.refund === 'REFUND') return balance;
  check(result !== 'PARTIAL' || r.partial, 'Partial success disabled.');
  const fail = result === 'FAIL' || result === 'VOID';
  const factor = fail
    ? Math.round(r.loss * 100)
    : Math.round((result === 'PARTIAL' ? r.partialMultiplier : r.multiplier) * 100) * 100;
  const portion = Number(
    (BigInt(wager) * BigInt(factor) +
      (r.rounding === 'CEIL' ? 9999n : r.rounding === 'NEAREST' ? 5000n : 0n)) /
      10000n,
  );
  return Math.min(
    r.ceiling,
    fail ? balance - portion : balance - wager + portion + (result === 'PASS' ? r.bonus : 0),
  );
}
export function post(t: Team, kind: string, amount: number, reserved: number, entries: Movement[]) {
  const balance = t.balance + amount,
    held = t.held + reserved;
  check(
    Number.isSafeInteger(balance) &&
      Number.isSafeInteger(held) &&
      balance >= held &&
      held >= 0 &&
      balance <= cap,
    'Unbalanced coin operation.',
    409,
  );
  t.balance = balance;
  t.held = held;
  entries.push({ teamId: t.id, kind, amount, reserved, balance, held });
}
export function rankTeams(teams: Team[], policy: Session['ties']) {
  const compare = (a: Team, b: Team) =>
    b.balance - a.balance ||
    (policy === 'WINS' ? b.wins - a.wins : policy === 'PREVIOUS' ? b.previous - a.previous : 0);
  const sorted = [...teams].sort(compare);
  let rank = 1;
  sorted.forEach((t, i) => {
    if (i && compare(sorted[i - 1], t)) rank = i + 1;
    t.rank = rank;
  });
  return sorted;
}
export function eligibleRep(a: Person, t: Team, r: BetRules) {
  const times = t.appearances[a.id] ?? 0;
  if(a.excluded||!(r.self||!a.captain)||times>=(r.reuse?r.appearances:1))return false;
  if(!r.rotate||times===0)return true;
  const unused=t.members.filter(m=>!m.excluded&&(r.self||!m.captain)&&!(t.appearances[m.id]??0)).length;
  return unused===0||!!(r.rotationCross&&unused<r.reps);
}
export function numeric(c: Challenge, x: number) {
  check(Number.isFinite(x), 'Enter a numeric result.');
  const { target: y, comparison, upper } = c.test;
  return { GT: x > y, GTE: x >= y, LT: x < y, LTE: x <= y, EQ: x === y, RANGE: x >= y && x <= upper }[
    comparison
  ];
}
export function score(c: Challenge, response: unknown) {
  check(
    Array.isArray(response) &&
      response.length === c.quiz.length &&
      response.every((v, i) => Number.isInteger(v) && v >= 0 && v < c.quiz[i].options.length),
    'Answer every question.',
  );
  const total = c.quiz.reduce((s, q) => s + q.points, 0),
    points = c.quiz.reduce((s, q, i) => s + (q.correct === response[i] ? q.points : 0), 0);
  return {
    score: points,
    passed:
      c.test.metric === 'POINTS'
        ? points >= c.test.pass
        : points * 10000 >= Math.round(c.test.pass * 100) * total,
  };
}
// Each inclusive interval is stored as the exact label confirmed by the captain.
export function ranges(raw?:string){
  if(!raw?.trim())return [];
  const labels=raw.split(',').map(x=>x.trim());
  check(labels.length>=2&&labels.length<=30,'Enter 2 to 30 ranges, separated by commas.');
  let last=-Infinity;
  return labels.map(label=>{
    const match=/^(-?\d+(?:\.\d+)?)\s*[-–]\s*(-?\d+(?:\.\d+)?)$/.exec(label);
    check(match,'Use ranges like 0-3, 4-6, 7-10.');
    const min=Number(match[1]),max=Number(match[2]);
    check(Number.isFinite(max)&&min>last&&max>=min,'Use ascending, non-overlapping brackets.');
    last=max;
    return {min,max,label};
  });
}
export function predictionResult(c:Challenge,t:Team,value:number){
  const chosen=ranges(c.brackets).find(b=>b.label===t.prediction);
  check(chosen&&Number.isFinite(value),'Missing prediction or performance.');
  return value>=chosen.min&&value<=chosen.max?'PASS':'FAIL';
}

export function effective(c: BetConfig, i: number) {
  const r = fields(betRules, { ...c.rules, ...c.challenges[i]?.override });
  if(c.challenges.some(x=>x.brackets))r.appearances=Math.min(2,r.appearances);
  if(c.challenges[i]?.brackets){
    Object.assign(r,{substitute:false,partial:false,bonus:0,multiplier:2,loss:100,appearances:Math.min(2,r.appearances)});
    if(i===c.session.rounds-1)Object.assign(r,{reserve:0,minType:'UNRESTRICTED',maxType:'UNRESTRICTED',increment:1,allIn:true});
  }
  if(c.session.integrated){
    Object.assign(r,{reserve:Math.max(0,c.session.rounds-i-1)*c.session.futureReserve,rotate:true,reuse:true,appearances:2,substitute:false,editRep:false,editBet:false,progress:false,minType:'FIXED_AMOUNT',min:0,maxType:'UNRESTRICTED',increment:1,allIn:true,ceiling:cap,low:'ADMIN',empty:'SPECTATE',zero:false,partial:false,multiplier:2,loss:100,bonus:0,missingRep:'ADMIN',missingBet:'ADMIN'});
  }
  for (const [type, val] of [
    [r.minType, r.min],
    [r.maxType, r.max],
  ] as const) {
    if (type.startsWith('PERCENT')) check(val <= 100, 'Wager percentage must be 0–100.');
    if (type === 'FIXED_AMOUNT') check(Number.isInteger(val), 'Fixed amounts require whole coins.');
  }
  check(
    r.minType !== r.maxType || r.minType === 'UNRESTRICTED' || r.min <= r.max,
    'Minimum exceeds maximum.',
  );
  check(
    (c.session.integrated || r.ceiling >= c.session.starting) &&
      (!(r.empty === 'RECOVER' || r.empty === 'ADMIN') || r.allocation <= r.ceiling),
    'Balance ceiling too low.',
  );
  check(r.low !== 'ALL_IN' || r.allIn, 'Enable all-in or change the low-balance rule.');
  const ordinary = limitsFor({ ...r, low: 'SKIP' }, c.session.starting, c.session.starting);
  check(
    c.session.integrated || ordinary.enabled ||
      (r.minType === 'FIXED_AMOUNT' && r.min > c.session.starting && r.low !== 'SKIP') ||
      (r.increment > c.session.starting && r.low !== 'SKIP'),
    'No legal starting wager. Check limits and increment.',
  );
  return r;
}
const optional = (s: unknown, max = 500) => (s ? clean(s, max) : '');
export function validateBet(value: unknown, starting = false): BetConfig {
  const c = value as BetConfig;
  check(
    c &&
      typeof c.rehearsal === 'boolean' &&
      Array.isArray(c.selected) &&
      c.selected.length <= 1000 &&
      Array.isArray(c.challenges) &&
      c.challenges.length <= 35,
    'Invalid game configuration.',
  );
  const out: BetConfig = {
    title: clean(c.title, 100),
    rehearsal: c.rehearsal,
    selected: [...new Set(c.selected.map((x) => clean(x, 128)))],
    session: fields(betSession, c.session),
    rules: fields(betRules, c.rules),
    presentation: fields(presentation, c.presentation),
    challenges: c.challenges.map((a, i) => {
      check(a && Array.isArray(a.quiz) && a.quiz.length <= 100, 'Invalid assessment.');
      const brackets=optional(a.brackets,500);
      if(ranges(brackets).length&&starting)check(a.category?.trim(),'Enter a skill category for predictions.');
      const test = fields(evaluation, a.test);
      const quiz = a.quiz.map((q) => {
        check(
          q &&
            Array.isArray(q.options) &&
            q.options.length >= 2 &&
            q.options.length <= 10 &&
            Number.isInteger(q.correct) &&
            q.correct >= 0 &&
            q.correct < q.options.length &&
            Number.isInteger(q.points) &&
            q.points > 0 &&
            q.points <= 10000,
          'Check question choices, key and points.',
        );
        const options = q.options.map((x) => clean(x, 160));
        check(new Set(options).size === options.length, 'Duplicate choices.');
        return {
          text: clean(q.text, 400),
          image: imagePath(q.image),
          options,
          correct: q.correct,
          points: q.points,
        };
      });
      if (test.method === 'QUIZ')
        check(
          quiz.length &&
            test.pass <= (test.metric === 'PERCENT' ? 100 : quiz.reduce((n, q) => n + q.points, 0)),
          'Invalid quiz or passing score.',
        );
      if (test.comparison === 'RANGE') check(test.upper >= test.target, 'Invalid numeric range.');
      return {
        title: starting && i < c.session.rounds ? clean(a.title, 100) : optional(a.title, 100),
        brackets,
        category: optional(a.category, 80),
        description: optional(a.description),
        instructions: optional(a.instructions, 900),
        criteria: optional(a.criteria),
        image: imagePath(a.image),
        judge: optional(a.judge, 128),
        test,
        quiz,
        override: patchRules(betRules, a.override),
        presentation: patchRules(presentation, a.presentation),
      };
    }),
  };
  // Integrated missions resolve equal ending balances explicitly in the official placement editor.
  if(out.session.integrated)out.session.ties='SHARE';
  effective({ ...out, challenges: [] }, 0);
  out.challenges.forEach((_, i) => effective(out, i));
  if(starting && out.session.integrated) check(out.challenges.slice(0,out.session.rounds).every(c=>!!c.brackets),'Integrated BET requires prediction brackets for every round.');
  if (starting)
    check(
      out.challenges.length >= out.session.rounds && out.selected.length,
      'Select agents and prepare every round.',
    );
  return out;
}
