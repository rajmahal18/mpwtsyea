import { check, type Presentation } from './game-options';
import {
  effective,
  eligibleRep,
  limitsFor,
  numeric,
  payout,
  post,
  rankTeams,
  validWager,
  type BetConfig,
  type BetRules,
  type Challenge,
  type Movement,
  type Person,
  type Result,
  type Team, ranges, predictionResult,
} from './bet';
import { clean } from './mind-games';
import { balance as depotBalance, minimumOpening, type Depot } from './build-bet';

export const stages = {
  DRAFT: ['save', 'start'],
  READY: ['select'],
  SELECTING: ['lockReps'],
  LOCKED: ['reveal'],
  REVEALED: ['open'],
  WAGERING: ['lockWagers'],
  SEALED: ['showWagers'],
  VISIBLE: ['begin'],
  RUNNING: ['close'],
  REVIEW: ['finalize'],
  FINAL: ['settle', 'revise'],
  SETTLED: ['publish', 'undo'],
  RESULTS: ['next', 'finish', 'undo'],
  COMPLETE: ['undo', 'playoff'],
};
export type Stage = keyof typeof stages;
export type BetState = {
  config: BetConfig;
  stage: Stage;
  round: number;
  attempt: number;
  teams: Team[];
  rules: BetRules;
  before: Team[];
  deadline: number | null;
  remaining: number | null;
  started: number | null;
  page: number;
  skip: boolean;
  settled: boolean;
  presentation: Presentation;
  playoff?: string[];
  depot?: Depot;
  roundMinimum?: number;
  configRevision?: number;
  officialComplete?: boolean;
};
export type Body = Record<string, unknown>;
export type Evaluation = { memberId: string; passed: boolean; score: number };
export const timed = (stage: Stage) => ['SELECTING', 'WAGERING', 'RUNNING'].includes(stage);
export function init(config: BetConfig): BetState {
  return {
    config,
    configRevision: 1,
    stage: 'DRAFT',
    round: 1,
    attempt: 0,
    teams: [],
    rules: config.rules,
    before: [],
    deadline: null,
    remaining: null,
    started: null,
    page: 0,
    skip: false,
    settled: false,
    presentation: config.presentation,
  };
}
export function prepare(d: BetState, roster: Person[], entries: Movement[]) {
  const c = d.config;
  const selected = roster.filter((a) => c.selected.includes(a.id));
  check(
    selected.length && selected.length === c.selected.length,
    'Refresh the roster and select active agents.',
  );
  if(c.session.integrated) check(d.depot?.phase==='LOCKED','Finalize procurement first.');
  const rules = c.challenges.slice(0, c.session.rounds).map((_, i) => effective(c, i));
  d.teams = [...new Set(selected.map((a) => a.team))].map((id) => {
    const members = selected.filter((a) => a.team === id);
    const first = members[0];
    check(
      members.filter((m) => m.captain).length === 1,
      'Include exactly one active captain for ' + first.squad,
    );
    const pool = members.filter((a) => !a.captain&&!a.excluded).length;
    const captainEligible=members.some(a=>a.captain&&!a.excluded);
    let required = 0,
      withoutCaptain = 0;
    for (const r of rules) {
      required += r.reps;
      if (!r.self) withoutCaptain += r.reps;
      check(
        r.reps <= pool + Number(r.self&&captainEligible) &&
          required <= (pool + Number(captainEligible)) * Math.max(...rules.map((x) => (x.reuse ? x.appearances : 1))) &&
          withoutCaptain <= pool * Math.max(...rules.map((x) => (x.reuse ? x.appearances : 1))),
        'Insufficient eligible representatives for ' + first.squad,
      );
    }
    const opening=c.session.integrated?depotBalance(d.depot!,id):c.session.starting;
    if(c.session.integrated) check(d.depot!.teams.some(t=>t.id===id)&&opening>=minimumOpening(c.session.rounds,c.session.futureReserve),'Insufficient opening bankroll for '+first.squad);
    const t: Team = {
      id,
      members,
      name: first.squad,
      color: first.color,
      balance: 0,
      held: 0,
      version: 0,
      reps: [],
      accepted: [],
      skip: false,
      result: 'PENDING',
      wins: 0,
      losses: 0,
      opening,
      funded: opening,
      previous: opening,
      change: 0,
      rank: 1,
      priorRank: 1,
      appearances: {},
    };
    if(c.session.integrated){
      post(t,'INITIAL_ALLOCATION',d.depot!.capital,0,entries);
      for(const x of d.depot!.transactions.filter(x=>x.teamId===id)) post(t,'DEPOT_'+(x.reversed?'REVERSAL':x.kind),x.amount,0,entries);
    }else post(t, 'INITIAL_ALLOCATION', opening, 0, entries);
    return t;
  });
  if(c.session.integrated) check(d.teams.length===d.depot!.teams.length,'Include every depot squad.');
  if(c.session.integrated) rankTeams(d.teams,c.session.ties);
  d.stage = 'READY';
}
export function openSelection(d: BetState, entries: Movement[], now: number) {
  d.attempt++;
  delete d.roundMinimum;
  d.rules = effective(d.config, d.round - 1);
  d.presentation = { ...d.config.presentation, ...d.config.challenges[d.round - 1].presentation };
  d.before = structuredClone(d.teams);
  d.settled = false;
  d.skip = false;
  d.page = 0;
  const r = d.rules;
  for (const t of d.teams) {
    check(t.balance <= r.ceiling, 'Round ceiling below a current balance. Cancel or end this session.');
    t.priorRank = t.rank;
    t.previous = t.balance;
    t.change = 0;
    t.result = 'PENDING';
    t.version = 0;
    t.skip = !!d.playoff && !d.playoff.includes(t.id);
    t.reps = [];
    t.accepted = [];
    delete t.wager;
    delete t.prediction;
    delete t.notes;
    delete t.measurement;
    delete t.exception;
    if (!t.skip && !t.balance) {
      if (r.empty === 'RECOVER') post(t, 'RECOVERY_ALLOCATION', r.allocation, 0, entries);
      if (r.empty === 'SPECTATE') t.skip = true;
    }
    t.funded = t.balance;
  }
  begin(d, 'SELECTING', r.selection, now);
}
function begin(d: BetState, stage: Stage, seconds: number, now: number) {
  d.stage = stage;
  d.started = now;
  d.deadline = d.rules.automatic ? now + seconds * 1000 : null;
  d.remaining = null;
}
export function pauseBet(d: BetState, now: number) {
  check(timed(d.stage) && d.remaining === null, 'No active timer.', 409);
  d.remaining = d.deadline === null ? -1 : Math.max(0, d.deadline - now);
  d.deadline = null;
}
export function nominate(t: Team, r: BetRules, ids: unknown, override = false) {
  check(
    Array.isArray(ids) && ids.length === r.reps && new Set(ids).size === ids.length,
    'Select the required number of different representatives.',
  );
  check(override || !t.reps.length || r.editRep, 'Selection already confirmed.', 409);
  check(
    ids.every((id) => t.members.some((a) => a.id === id && eligibleRep(a, t, r))),
    'Ineligible representative.',
    403,
  );
  if(r.rotate&&r.rotationCross){
    const unused=t.members.filter(m=>!m.excluded&&(r.self||!m.captain)&&!(t.appearances[m.id]??0));
    if(unused.length<r.reps)check(unused.every(m=>ids.includes(m.id)),'Deploy all remaining unused agents before repeats.');
  }
  t.reps = [...ids];
  t.accepted = override ? [...ids] : [];
}
export function captainAction(d: BetState, t: Team, agent: Person, b: Body, entries: Movement[]) {
  const r = d.rules;
  check(
    !t.skip && d.remaining === null && b.teamVersion === t.version,
    'Selection changed or unavailable. Sync and retry.',
    409,
  );
  if (b.action === 'accept') {
    check(
      d.stage === 'SELECTING' && r.confirmRep && t.reps.includes(agent.id),
      'No pending nomination.',
      403,
    );
    if (!t.accepted.includes(agent.id)) t.accepted.push(agent.id);
  } else {
    check(
      agent.captain && t.members.some((m) => m.id === agent.id && m.captain),
      'Only your captain may do this.',
      403,
    );
    if (b.action === 'nominate') {
      check(d.stage === 'SELECTING', 'Selection closed.', 409);
      nominate(t, r, b.ids);
    } else {
      check(
        b.action === 'wager' && d.stage === 'WAGERING' && (t.wager === undefined || r.editBet),
        'Wager unavailable.',
        409,
      );
      check(!r.confirmBet || b.confirmed === true, 'Confirm wager.');
      const options=ranges(d.config.challenges[d.round-1].brackets);
      const prediction=options.find(x=>x.label===b.prediction);
      check(!options.length||prediction,'Choose a performance bracket.');
      reserve(d, t, b.value, entries);
      t.prediction=prediction?.label;
    }
  }
  t.version++;
}
function reserve(d: BetState, t: Team, value: unknown, entries: Movement[]) {
  validWager(d.rules, t, Math.max(1,t.opening??d.config.session.starting), value);
  if (t.held) post(t, 'WAGER_RELEASE', 0, -t.held, entries);
  post(t, 'WAGER_RESERVATION', 0, value, entries);
  t.wager = value;
}
export function evaluateTeam(c: Challenge, t: Team, b: Body, r: BetRules, override = false) {
  check(!t.skip, 'Squad skipped.');
  if(c.brackets&&!override){
    check(c.test.method!=='QUIZ'&&typeof b.value==='number','Enter measured performance.');
    t.result=predictionResult(c,t,b.value);
    t.measurement=b.value;
    t.notes=b.notes?clean(b.notes,400):'';
    return;
  }
  if (c.test.method === 'MANUAL' && !override) {
    if (b.value !== undefined) {
      check(typeof b.value === 'number' && Number.isFinite(b.value), 'Invalid measurement.');
      t.measurement = b.value;
    } else delete t.measurement;
  }
  if (b.result === 'VOID' || b.result === 'PENDING') t.result = b.result;
  else if (c.test.method === 'NUMERIC' && !override) {
    check(typeof b.value === 'number', 'Enter measurement.');
    t.measurement = b.value;
    t.result = numeric(c, b.value) ? 'PASS' : 'FAIL';
  } else {
    check(c.test.method === 'MANUAL' || override, 'Override requires administrator approval.', 403);
    check(
      b.result === 'PASS' || b.result === 'FAIL' || (b.result === 'PARTIAL' && r.partial),
      'Invalid evaluation.',
    );
    t.result = b.result;
  }
  t.notes = b.notes ? clean(b.notes, 400) : '';
}
function complete(t: Team, r: BetRules) {
  return t.reps.length === r.reps && (!r.confirmRep || t.reps.every((id) => t.accepted.includes(id)));
}
export function lockPhase(d: BetState, entries: Movement[], attempts: Evaluation[], now: number) {
  const r = d.rules,
    c = d.config.challenges[d.round - 1];
  check(timed(d.stage), 'No open phase.', 409);
  d.remaining = null;
  d.deadline = null;
  let blocked = false;
  for (const t of d.teams) {
    if (t.skip) continue;
    if (d.stage === 'SELECTING' && !complete(t, r)) {
      if (r.missingRep === 'ADMIN') blocked = true;
      else t.skip = true;
    }
    if (d.stage === 'WAGERING' && t.wager === undefined) {
      const lim = limitsFor(r, t.balance, Math.max(1,t.opening??d.config.session.starting), t.exception);
      if ((!lim.enabled && lim.policy === 'ADMIN') || (lim.enabled && r.missingBet === 'ADMIN'))
        blocked = true;
      else if (!c.brackets && lim.enabled && r.missingBet === 'MINIMUM') reserve(d, t, lim.min, entries);
      else t.skip = true;
    }
    if (d.stage === 'RUNNING' && c.test.method === 'QUIZ') {
      const scores = attempts.filter((a) => t.reps.includes(a.memberId));
      t.result = scores.length === t.reps.length && scores.every((s) => s.passed) ? 'PASS' : 'FAIL';
      t.measurement = scores.reduce((n, a) => n + a.score, 0);
      if(c.brackets)t.result=scores.length===t.reps.length?predictionResult(c,t,t.measurement):'FAIL';
    }
  }
  if (blocked) {
    d.remaining = 0;
    return;
  }
  if (d.stage === 'SELECTING') {
    d.stage = 'LOCKED';
    if (r.progress) {
      d.stage = 'REVEALED';
      begin(d, 'WAGERING', r.wagerTime, now);
    }
  } else if (d.stage === 'WAGERING') {
    d.stage = 'SEALED';
    if (r.progress) {
      d.stage = 'VISIBLE';
      begin(d, 'RUNNING', r.duration, now);
    }
  } else d.stage = 'REVIEW';
}
function settle(d: BetState, entries: Movement[]) {
  check(!d.settled, 'Already settled.', 409);
  for (const t of d.teams) {
    if (t.skip) {
      t.result = 'VOID';
      continue;
    }
    check(t.wager === t.held, 'Reservation mismatch.', 409);
    const final = payout(d.rules, t.balance, t.held, t.result);
    const refund = t.result === 'VOID' && d.rules.refund === 'REFUND';
    const stake = t.held;
    post(t, refund ? 'REFUND' : 'WAGER_SETTLEMENT', refund ? 0 : -stake, -stake, entries);
    if (!refund) post(t, 'REWARD', final - t.balance, 0, entries);
    t.change = t.balance - t.funded;
    if (t.result === 'PASS') t.wins++;
    if (t.result === 'FAIL' || (t.result === 'VOID' && !refund)) t.losses++;
    for (const id of t.reps) t.appearances[id] = (t.appearances[id] ?? 0) + 1;
  }
  d.teams = rankTeams(d.teams, d.config.session.ties);
  d.settled = true;
  d.stage = 'SETTLED';
}
function restore(d: BetState, entries: Movement[], retry: boolean) {
  check(d.before.length > 0, 'No active round.', 409);
  for (const t of d.teams) {
    const old = d.before.find((a) => a.id === t.id)!;
    if (retry) {
      const settledBase = t.funded;
      post(t, 'REVERSAL', settledBase - t.balance, t.skip ? 0 : t.wager!, entries);
      t.rank = old.rank;
      t.wins = old.wins;
      t.losses = old.losses;
      t.appearances = { ...old.appearances };
      t.change = 0;
    } else post(t, d.settled ? 'REVERSAL' : 'REFUND', old.balance - t.balance, -t.held, entries);
  }
  if (!retry) d.teams = structuredClone(d.before);
  d.settled = false;
  d.officialComplete=false;
  if(d.depot)delete d.depot.betPlacements;
  d.stage = retry ? 'REVIEW' : 'READY';
  d.deadline = null;
  d.remaining = null;
}
export function control(d: BetState, b: Body, entries: Movement[], now: number, attempts: Evaluation[]) {
  const action = clean(b.action, 30),
    r = d.rules;
  const team = d.teams.find((t) => t.id === b.team);
  const c = d.config.challenges[d.round - 1];
  if(action==='rotationPolicy'){
    check(d.config.session.integrated&&d.stage==='READY'&&typeof b.allow==='boolean','Set rotation exception before selection.');
    c.override={...c.override,rotationCross:b.allow};
    return;
  }
  if (action === 'simulate') {
    check(
      d.config.rehearsal &&
        d.remaining === null &&
        ['SELECTING', 'WAGERING', 'REVIEW'].includes(d.stage),
      'Rehearsal simulation unavailable.',
      403,
    );
    for (const [i, t] of d.teams.entries()) {
      if (t.skip) continue;
      if (d.stage === 'SELECTING') {
        const ids = t.members
          .filter((a) => eligibleRep(a, t, r))
          .sort((a,b)=>r.rotate?(t.appearances[a.id]??0)-(t.appearances[b.id]??0):0)
          .slice(0, r.reps)
          .map((a) => a.id);
        if (ids.length < r.reps) continue;
        if (!t.reps.length) nominate(t, r, ids);
        t.accepted = [...t.reps];
      } else if (d.stage === 'WAGERING' && t.wager === undefined) {
        const l = limitsFor(r, t.balance, Math.max(1,t.opening??d.config.session.starting), t.exception);
        if (l.enabled) {
          reserve(d,t,l.min,entries);
          t.prediction=ranges(c.brackets)[0]?.label;
        }
      } else if (d.stage === 'REVIEW')
        evaluateTeam(c, t, { result: i % 2 ? 'FAIL' : 'PASS', notes: 'Simulated result' }, r, true);
      t.version++;
    }
    return;
  }
  if (action === 'pause') return pauseBet(d, now);
  if (action === 'resume' || action === 'extend') {
    check(timed(d.stage), 'No timed phase.', 409);
    if (action === 'resume') {
      check(
        d.remaining !== null && d.remaining !== 0,
        'Extend the expired phase or resolve missing selections first.',
      );
      d.deadline = d.remaining < 0 ? null : now + d.remaining;
      d.remaining = null;
    } else {
      check(
        Number.isInteger(b.seconds) && Number(b.seconds) > 0 && Number(b.seconds) <= 3600,
        'Invalid extension.',
      );
      if (d.remaining !== null) {
        check(d.remaining >= 0, 'Manual phase.');
        d.remaining += Number(b.seconds) * 1000;
      } else {
        check(d.deadline, 'Manual phase.');
        d.deadline += Number(b.seconds) * 1000;
      }
    }
    return;
  }
  if (action === 'void' || action === 'end') {
    if (action === 'void')
      check(
        d.before.length && d.stage !== 'READY' && (!d.settled || d.config.session.undo),
        'Cannot void this round.',
      );
    check(d.stage !== 'COMPLETE', 'Already finished.', 409);
    if (d.before.length && d.stage !== 'READY' && (!d.settled || action === 'void'))
      restore(d, entries, false);
    if (action === 'end') {d.stage = 'COMPLETE';d.officialComplete=false;}
    return;
  }
  if (action === 'substitute') {
    check(
      team &&
        !c.brackets && r.substitute &&
        ['LOCKED', 'REVEALED', 'WAGERING', 'SEALED', 'VISIBLE'].includes(d.stage) &&
        !team.skip,
      'Substitution disabled or too late.',
    );
    nominate(team, r, b.ids, true);
    team.version++;
    return;
  }
  if (action === 'skip') {
    check(
      team && ['WAGERING', 'SELECTING'].includes(d.stage) && team.wager === undefined,
      'Cannot skip this squad.',
    );
    team.skip = true;
    team.version++;
    return;
  }
  if (action === 'resolve') {
    check(!d.config.session.integrated,'Integrated reserve rules cannot be overridden.');
    check(
      team &&
        d.stage === 'WAGERING' &&
        limitsFor(r, team.balance, Math.max(1,team.opening??d.config.session.starting)).policy === 'ADMIN',
      'No decision required.',
    );
    check(
      b.policy === 'ZERO' || (b.policy === 'ALL_IN' && r.allIn && team.balance > 0),
      'Invalid override.',
    );
    team.exception = b.policy;
    team.version++;
    return;
  }
  if (action === 'recover') {
    check(
      team && !team.skip && d.stage === 'SELECTING' && !team.balance && r.empty === 'ADMIN',
      'Recovery unavailable.',
    );
    post(team, 'RECOVERY_ALLOCATION', r.allocation, 0, entries);
    team.funded = team.balance;
    return;
  }
  if (action === 'evaluate' || action === 'override') {
    check(team && d.stage === 'REVIEW', 'Review unavailable.', 409);
    evaluateTeam(c, team, b, r, action === 'override');
    return;
  }
  check((stages[d.stage] as string[]).includes(action), 'Invalid phase transition.', 409);
  switch (action) {
    case 'select':
      if(d.config.session.integrated){
        const next=effective(d.config,d.round-1);
        const blocked=d.teams.filter(t=>t.members.filter(a=>eligibleRep(a,t,next)).length<next.reps);
        check(!blocked.length,'Insufficient eligible agents for '+blocked.map(t=>t.name).join(', ')+'. Resolve rotation policy before opening selection.');
      }
      return openSelection(d, entries, now);
    case 'lockReps':
    case 'lockWagers':
    case 'close':
      return lockPhase(d, entries, attempts, now);
    case 'reveal':
      d.stage = 'REVEALED';
      break;
    case 'open':
      if(d.config.session.integrated){
        check(typeof b.minimum==='number'&&Number.isSafeInteger(b.minimum)&&b.minimum>=1,'Set this round’s minimum wager.');
        const minimum=b.minimum;
        const next={...r,minType:'FIXED_AMOUNT' as const,min:minimum};
        const blocked=d.teams.filter(t=>!t.skip&&!limitsFor(next,t.balance,Math.max(1,t.opening??d.config.session.starting)).enabled);
        check(!blocked.length,'Minimum exceeds available capital for '+blocked.map(t=>t.name).join(', '));
        d.rules=next;d.roundMinimum=minimum;
      }
      begin(d, 'WAGERING', r.wagerTime, now);
      break;
    case 'showWagers':
      d.stage = 'VISIBLE';
      break;
    case 'begin':
      begin(d, 'RUNNING', r.duration, now);
      break;
    case 'finalize':
      check(
        d.teams.every((t) => t.skip || t.result !== 'PENDING'),
        'Resolve all pending results.',
      );
      d.stage = 'FINAL';
      break;
    case 'revise':
      d.stage = 'REVIEW';
      break;
    case 'settle':
      return settle(d, entries);
    case 'publish':
      d.stage = d.round >= d.config.session.rounds ? 'COMPLETE' : 'RESULTS';
      d.officialComplete=d.stage==='COMPLETE'&&d.settled;
      break;
    case 'undo':
      check(d.settled && d.config.session.undo, 'No reversible settlement.');
      return restore(d, entries, true);
    case 'finish':
      d.stage = 'COMPLETE';
      d.officialComplete=d.settled&&d.round>=d.config.session.rounds;
      break;
    case 'playoff': {
      check(
        d.config.session.ties === 'PLAYOFF' &&
          d.settled &&
          d.teams.filter((t) => t.rank === 1).length > 1 &&
          d.config.challenges[d.round],
        'Prepare an extra challenge before the game.',
      );
      d.officialComplete=false;
      if(d.depot)delete d.depot.betPlacements;
      d.playoff = d.teams.filter((t) => t.rank === 1).map((t) => t.id);
      d.config.session.rounds = d.round + 1;
    }
    case 'next':
      d.round++;
      d.before = [];
      d.settled = false;
      d.stage = 'READY';
      break;
    default:
      check(false, 'Unsupported control.');
  }
}
