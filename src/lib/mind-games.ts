import { fields, presentation, type Options } from './game-options';
export const roundRules = {
  length: ['Answer length', 80, 1, 80],
  revise: ['Allow revisions', false],
  fold: ['Ignore case', true],
  unicode: ['Normalize Unicode', true],
  spaces: ['Collapse whitespace', true],
  match: ['Eliminate host matches', true],
  invalid: ['Eliminate invalid answers', true],
  missing: ['Eliminate missed answers', true],
  excuse: ['Allow excuses', true],
  delay: ['Countdown seconds', 0, 0, 60],
  grace: ['Grace seconds', 0, 0, 60],
  automatic: ['Automatic lockdown', true],
} as const;
export const mindRules = {
  ...roundRules,
  liveHost: ['Live host answer before countdown', false],
  spectators: ['Spectators', true],
  corrections: ['Allow rollback', true],
  ranking: ['Rank by', 'ABSOLUTE', ['ABSOLUTE', 'PERCENTAGE']],
  ties: ['First-place ties', 'SHARE', ['SHARE', 'PLAYOFF']],
  finish: ['Finish at', 'ROUNDS', ['ROUNDS', 'LAST_SQUAD']],
} as const;
export const mindDisplay = {
  ...presentation,
  bubbles: ['Live bubbles', true],
  counts: ['Live counts', true],
  labels: ['Live answer labels', false],
  tracker: ['Live squad tracker', true],
  elimination: ['Elimination animation', true],
} as const;
export type MindRules = Options<typeof mindRules>;
export type MindDisplayOptions = Options<typeof mindDisplay>;
export function rulesFor(d: Pick<Config, 'questions' | 'rules'> & { round: number }) {
  return fields(mindRules, { ...d.rules, ...d.questions?.[d.round - 1]?.override });
}
import { InputError } from './validation';

export const phases = [
  'LOBBY',
  'READY',
  'QUESTION',
  'ANSWERING',
  'PAUSED',
  'LOCKED',
  'LABELS',
  'HOST',
  'REVEAL',
  'RESULTS',
  'COMPLETE',
] as const;
export type Phase = (typeof phases)[number];
export type Agent = {
  id: string;
  name: string;
  avatar: string | null;
  team: string;
  squad: string;
  color: string;
  out?: number;
  reason?: string;
};
export type Question = {
  title?: string;
  image?: string;
  instructions?: string;
  choices?: string[];
  seconds?: number;
  override?: Partial<Options<typeof roundRules>>;
  prompt: string;
  host: string;
  aliases: string[];
};
export type Config = {
  voluntary?: boolean;
  sets?: number;
  rules?: MindRules;
  presentation?: MindDisplayOptions;
  title: string;
  seconds: number;
  rounds: number;
  questions: Question[];
  selected: string[];
  rehearsal: boolean;
};
export type Answer = { id: string; memberId: string; original: string; normalized: string };
export type Decision = {
  key: string;
  label: string;
  status: 'VALID' | 'INVALID' | 'MATCH' | 'PENDING';
  members: string[];
};
export type Bubble = { id: string; count: number; label?: string; match?: boolean; invalid?: boolean };
export const screens = [
  'Summary',
  'Newly eliminated',
  'All eliminated',
  'Survivors',
  'Standings',
] as const;
export type Screen = (typeof screens)[number];
export type Summary = {
  survivors?: Record<string, number>;
  submitted: number;
  missing: number;
  invalid: number;
  matched: number;
};
export type SetResult = {id:string;name:string;rank:number;alive:number}[];
export type GameData = Config & {
  priorSets?: SetResult[];
  initialRounds?: number;
  lead?: number;
  playoff?: string[];
  history?: Summary[];
  roster: Agent[];
  completed: number;
  decisions: Decision[];
  excused: string[];
  screen: Screen;
  page: number;
  skip: boolean;
  finalized: boolean;
  round: number;
};
export type View = {
  voluntary?: boolean;
  lobbyJoined?: boolean;
  lobbyEligible?: boolean;
  lobbyCount?: number;
  sets?: number;
  priorSets?: SetResult[];
  rules?: MindRules;
  presentation?: MindDisplayOptions;
  starts?: number;
  choices?: string[];
  image?: string;
  instructions?: string;
  questionTitle?: string;
  playoff?: string[];
  history?: Summary[];
  id: string;
  revision: number;
  phase: Phase;
  attempt: number;
  active: boolean;
  title: string;
  rehearsal: boolean;
  round: number;
  rounds: number;
  completed: number;
  deadline: number | null;
  remaining: number | null;
  prompt?: string;
  host?: string;
  roster: Agent[];
  me?: string;
  own?: string;
  submitted: number;
  bubbles: Bubble[];
  screen: Screen;
  page: number;
  skip: boolean;
  finalized: boolean;
  admin?: {
    config: Config;
    answers: Answer[];
    decisions: Decision[];
    excused: string[];
    available: Agent[];
  };
};
export function ensure(ok: unknown, message: string, status = 400): asserts ok {
  if (!ok) throw new InputError(message, status);
}
export function clean(value: unknown, max = 80) {
  ensure(
    typeof value === 'string' &&
      value.trim() &&
      value.length <= max &&
      !/[\p{Cc}\p{Cs}\p{Cf}<>]/u.test(value),
    'Use plain text, up to ' + max + ' characters.',
  );
  return value.trim();
}
export function normalize(value: string, r = fields(mindRules)) {
  if (r.unicode) value = value.normalize('NFKC');
  if (r.fold) value = value.toLowerCase();
  if (r.spaces) value = value.replace(/\s+/gu, ' ');
  return value.replace(/[‘’]/gu, "'").replace(/^[\s"'“”.,!?]+|[\s"'“”.,!?]+$/gu, '');
}
export function answerKey(value: unknown, r = fields(mindRules)) {
  const key = normalize(clean(value, r.length), r);
  ensure(key && key.length <= 160, 'Enter an answer, not just punctuation.');
  return key;
}
export type RankingInput = Pick<View, 'roster' | 'completed' | 'history' | 'rules'>;

// The frozen roster keeps eliminated squads in every subsequent round.
// An agent eliminated in round N survived rounds 1 through N-1.
function countsAt(roster: Agent[], round: number): Record<string, number> {
  const counts = new Map<string, number>();
  for (const a of roster) {
    const survived = !a.out || a.out > round;
    counts.set(a.team, (counts.get(a.team) ?? 0) + Number(survived));
  }
  return Object.fromEntries(counts);
}

function finalizedCounts({ roster, completed, history }: RankingInput) {
  // Earlier sessions stored elimination rounds but no per-squad snapshots.
  return Array.from({ length: completed }, (_, i) => history?.[i]?.survivors ?? countsAt(roster, i + 1));
}

type Standing = {
  id: string;
  name: string;
  color: string;
  total: number;
  alive: number;
  counts: number[];
  rank: number;
};

function compareSurvival(a: Standing, b: Standing, percent = false) {
  for (let i = a.counts.length - 1; i >= 0; i--) {
    const diff = percent ? b.counts[i] * a.total - a.counts[i] * b.total : b.counts[i] - a.counts[i];
    if (diff) return diff;
  }
  return 0;
}

export function standings(input: RankingInput): Standing[] {
  const rounds = finalizedCounts(input),
    percent = input.rules?.ranking === 'PERCENTAGE';
  const teams = new Map<string, Standing>();
  for (const a of input.roster) {
    const team = teams.get(a.team);
    if (team) {
      team.total++;
      if (!rounds.length) team.alive++;
      continue;
    }
    const counts = rounds.map((round) => round[a.team]);
    teams.set(a.team, {
      id: a.team,
      name: a.squad,
      color: a.color,
      total: 1,
      alive: counts.at(-1) ?? 1,
      counts,
      rank: 1,
    });
  }
  // ID stabilizes display order only. Rank equality uses the full survival vector.
  const sorted = [...teams.values()].sort(
    (a, b) => compareSurvival(a, b, percent) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    sorted[i].rank = compareSurvival(prev, sorted[i], percent) === 0 ? prev.rank : i + 1;
  }
  return sorted;
}

export function setResult(input: RankingInput):SetResult {
  return standings(input).map(({id,name,rank,alive})=>({id,name,rank,alive}));
}

export function cumulative(sets:SetResult[]){
  const rows=(sets[0]??[]).map(({id,name})=>{
    const ranks=sets.map(set=>set.find(t=>t.id===id)!.rank);
    return {id,name,ranks,sum:ranks.reduce((a,b)=>a+b,0),rank:1};
  }).sort((a,b)=>a.sum-b.sum);
  rows.forEach((row,i)=>{if(i)row.rank=row.sum===rows[i-1].sum?rows[i-1].rank:i+1;});
  return rows;
}

export function advanceSet(d:GameData){
  if(!d.finalized||!d.completed||(d.priorSets?.length??0)+1>=(d.sets??1))throw Error('Set unavailable');
  (d.priorSets??=[]).push(setResult({...d,rules:rulesFor(d)}));
  d.questions.splice(0,d.completed);
  d.rounds=d.initialRounds??d.rounds;
  d.completed=0;
  d.history=[];
  d.playoff=undefined;
  d.roster.forEach(a=>{delete a.out;delete a.reason;});
}

export function winningSquads(input: RankingInput) {
  return input.completed ? standings(input).filter((t) => t.rank === 1) : [];
}

function setRows(v:RankingInput & {priorSets?:SetResult[];finalized?:boolean;phase?:string}){
 const sets=[...(v.priorSets??[])];
 if(v.finalized&&v.phase==='COMPLETE')sets.push(setResult(v));
 return [
   ['Cumulative rank','Squad','Rank sum',...sets.map((_,i)=>'Set '+(i+1)+' rank')],
   ...cumulative(sets).map(t=>[t.rank,t.name,t.sum,...t.ranks])
 ];
}

export function standingRows(v: RankingInput & Pick<View, 'title' | 'rehearsal'> & {priorSets?:SetResult[];sets?:number;finalized?:boolean;phase?:string}) {
  const rows = standings(v);
  return [
    [
      'Session',
      'Game',
      'Completed rounds',
      'Total submissions',
      'Rank',
      'Squad',
      'Survivors',
      'Started',
      'Survival %',
      'Survivor names',
      ...Array.from({ length: v.completed }, (_, i) => 'Round ' + (i + 1) + ' survivors'),
    ],
    ...rows.map((t) => [
      v.rehearsal ? 'Rehearsal' : 'Official',
      v.title,
      v.completed,
      v.history?.reduce((sum, r) => sum + r.submitted, 0) ?? 0,
      v.completed ? t.rank : '',
      t.name,
      t.alive,
      t.total,
      Math.round((t.alive * 100) / t.total),
      v.roster
        .filter((a) => a.team === t.id && !a.out)
        .map((a) => a.name)
        .join('; '),
      ...t.counts,
    ]),
    ...((v.sets??1)>1?setRows(v):[]),
  ];
}

export function groups(answers: Answer[], q: Question, r = fields(mindRules, q.override)): Decision[] {
  const matches = new Set([q.host, ...q.aliases].map((x) => answerKey(x, r)));
  const map = new Map<string, Decision>();
  for (const a of answers) {
    const d = map.get(a.normalized) ?? {
      key: a.id,
      label: a.original,
      status: matches.has(a.normalized) ? 'MATCH' : r.liveHost && q.choices?.includes(a.original) ? 'VALID' : 'PENDING',
      members: [] as string[],
    };
    d.members.push(a.memberId);
    map.set(a.normalized, d);
  }
  return [...map.values()];
}
export function eliminate(data: GameData) {
  ensure(
    !data.finalized && data.decisions.every((d) => d.status !== 'PENDING'),
    'Resolve every group before finalizing.',
    409,
  );
  const status = new Map(data.decisions.flatMap((d) => d.members.map((id) => [id, d.status] as const)));
  const r = rulesFor(data);
  const live = data.roster.filter(
    (a) => !a.out && (!data.playoff || data.playoff.includes(a.team)),
  ).length;
  data.roster = data.roster.map((a) => {
    if (a.out || (data.playoff && !data.playoff.includes(a.team))) return a;
    const s = status.get(a.id);
    if ((s === 'MATCH' && !r.match) || (s === 'INVALID' && !r.invalid) || (!s && !r.missing)) return a;
    if (s === 'VALID' || (s !== 'MATCH' && data.excused.includes(a.id))) return a;
    return {
      ...a,
      out: data.round,
      reason: s === 'MATCH' ? 'Matched host' : s === 'INVALID' ? 'Invalid answer' : 'No submission',
    };
  });
  data.history?.forEach((entry, i) => {
    entry.survivors ??= countsAt(data.roster, i + 1);
  });
  (data.history ??= []).push({
    survivors: countsAt(data.roster, data.round),
    submitted: status.size,
    missing: live - status.size,
    invalid: [...status.values()].filter((x) => x === 'INVALID').length,
    matched: [...status.values()].filter((x) => x === 'MATCH').length,
  });
  data.completed++;
  data.finalized = true;
}
export function undo(data: GameData) {
  ensure(
    data.finalized && data.completed === data.round,
    'Only the latest finalized round can be undone.',
    409,
  );
  data.roster = data.roster.map((a) => {
    if (a.out !== data.round) return a;
    const { out, reason, ...rest } = a;
    return rest;
  });
  data.history?.pop();
  data.completed--;
  data.finalized = false;
}
export function visibleAgents(v: Pick<View, 'screen' | 'roster' | 'round' | 'finalized'>) {
  return v.roster.filter((a) =>
    v.screen === 'Survivors'
      ? !a.out
      : v.screen === 'Newly eliminated'
        ? v.finalized && a.out === v.round
        : !!a.out,
  );
}
export const pageSize = 12;
export function projectBubbles(
  answers: (Pick<Answer, 'id' | 'normalized'> & { original?: string })[],
  decisions: Decision[],
  phase: Phase,
  settings?: MindDisplayOptions,
): Bubble[] {
  const labels = ['LABELS', 'HOST', 'REVEAL', 'RESULTS', 'COMPLETE'].includes(phase);
  if (!labels) {
    if (settings && !settings.bubbles) return [];
    const counts = new Map<string, Bubble>();
    for (const a of answers) {
      const b = counts.get(a.normalized) ?? { id: a.id, count: 0 };
      if (settings?.labels) b.label = a.original;
      if (settings?.counts !== false) b.count++;
      counts.set(a.normalized, b);
    }
    return [...counts.values()];
  }
  return decisions.map((d) => ({
    id: d.key,
    count: d.members.length,
    label: d.label,
    invalid: d.status === 'INVALID',
    ...(phase === 'LABELS' ? {} : { match: d.status === 'MATCH' }),
  }));
}
export const transitions: Partial<Record<Phase, string[]>> = {
  LOBBY: ['save', 'start', 'hostMode'],
  READY: ['publish', 'save', 'hostAnswer'],
  QUESTION: ['open', 'hostOpen', 'cancel'],
  ANSWERING: ['pause', 'extend', 'lock', 'cancel'],
  PAUSED: ['resume', 'extend', 'lock', 'cancel'],
  LOCKED: ['review', 'reset', 'excuse', 'labels', 'cancel'],
  LABELS: ['host', 'revise', 'cancel'],
  HOST: ['finalize', 'revise', 'cancel'],
  REVEAL: ['results', 'undo'],
  RESULTS: ['next', 'finish', 'undo'],
  COMPLETE: ['undo', 'playoff'],
};
