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
export type Question = { prompt: string; host: string; aliases: string[] };
export type Config = {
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
export type GameData = Config & {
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
export function normalize(value: string) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‘’]/gu, "'")
    .replace(/^[\s"'“”.,!?]+|[\s"'“”.,!?]+$/gu, '')
    .replace(/\s+/gu, ' ');
}
export function answerKey(value: unknown) {
  const key = normalize(clean(value));
  ensure(key && key.length <= 160, 'Enter an answer, not just punctuation.');
  return key;
}
export type RankingInput = Pick<View, 'roster' | 'completed' | 'history'>;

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

function compareSurvival(a: Standing, b: Standing) {
  for (let i = a.counts.length - 1; i >= 0; i--) {
    const diff = b.counts[i] - a.counts[i];
    if (diff) return diff;
  }
  return 0;
}

export function standings(input: RankingInput): Standing[] {
  const rounds = finalizedCounts(input);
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
    (a, b) => compareSurvival(a, b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    sorted[i].rank = compareSurvival(prev, sorted[i]) === 0 ? prev.rank : i + 1;
  }
  return sorted;
}

export function winningSquads(input: RankingInput) {
  return input.completed ? standings(input).filter((t) => t.rank === 1) : [];
}

export function standingRows(v: RankingInput & Pick<View, 'title' | 'rehearsal'>) {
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
  ];
}

export function groups(answers: Answer[], q: Question): Decision[] {
  const matches = new Set([q.host, ...q.aliases].map(answerKey));
  const map = new Map<string, Decision>();
  for (const a of answers) {
    const d = map.get(a.normalized) ?? {
      key: a.id,
      label: a.original,
      status: matches.has(a.normalized) ? 'MATCH' : 'PENDING',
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
  const live = data.roster.filter((a) => !a.out).length;
  data.roster = data.roster.map((a) => {
    if (a.out) return a;
    const s = status.get(a.id);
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
  answers: Pick<Answer, 'id' | 'normalized'>[],
  decisions: Decision[],
  phase: Phase,
): Bubble[] {
  const labels = ['LABELS', 'HOST', 'REVEAL', 'RESULTS', 'COMPLETE'].includes(phase);
  if (!labels) {
    const counts = new Map<string, Bubble>();
    for (const a of answers) {
      const b = counts.get(a.normalized) ?? { id: a.id, count: 0 };
      b.count++;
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
  LOBBY: ['save', 'start'],
  READY: ['publish', 'save'],
  QUESTION: ['open', 'cancel'],
  ANSWERING: ['pause', 'extend', 'lock', 'cancel'],
  PAUSED: ['resume', 'extend', 'lock', 'cancel'],
  LOCKED: ['review', 'reset', 'excuse', 'labels', 'cancel'],
  LABELS: ['host', 'revise', 'cancel'],
  HOST: ['finalize', 'revise', 'cancel'],
  REVEAL: ['results', 'undo'],
  RESULTS: ['next', 'finish', 'undo'],
  COMPLETE: ['undo'],
};
