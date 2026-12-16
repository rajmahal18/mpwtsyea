import 'server-only';
import { createHash } from 'node:crypto';
import type { Prisma, BetGame } from '@/generated/prisma/client';
import { db } from '@/lib/db';
import { avatarUrl } from '@/lib/avatar';
import { check, fields, presentation } from '@/lib/game-options';
import { clean } from '@/lib/mind-games';
import { score, validateBet, type Movement, type Person } from '@/lib/bet';
import {
  captainAction,
  control,
  init,
  lockPhase,
  pauseBet,
  prepare,
  timed,
  type Body,
  type BetState,
} from '@/lib/bet-game';
import type { BetView, BetSnapshot } from '@/lib/bet-view';
import { createDepot, configureDepot, recordDepot, reverseDepot, advanceDepot, recordBridge, minimumOpening, reopenDepot, submitRequisition, resolveRequisition, procurementView, saveBridgePlacements, automaticBetPlacements, validateBetPlacements, missionScores, equalMissionScores } from '@/lib/build-bet';

import type { OverallConfig } from '@/lib/overall';
type Tx = Prisma.TransactionClient;
type Audience = 'admin' | 'player' | 'display';
const json = (v: unknown) => JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
const state = (g: BetGame) => g.data as unknown as BetState;
const now = async (tx: Tx) =>
  Number(
    (
      await tx.$queryRaw<
        { ms: bigint }[]
      >`SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint AS ms`
    )[0].ms,
  );
async function auth(tx: Tx, eventId: string, userId: string, view: Audience) {
  const m = await tx.eventMembership.findUnique({
    where: { eventId_userId: { eventId, userId } },
    select: {
      id: true,
      active: true,
      role: true,
      isCaptain: true,
      teamId: true,
      user: { select: { active: true } },
      event: { select: { archivedAt: true, participantMode: true, facilitatorMode: true } },
    },
  });
  check(m?.active && m.user.active && !m.event.archivedAt, 'Active membership required.', 403);
  const active = ['BET','BRIDGE'].includes(m.event.participantMode);
  check(
    view === 'player'
      ? active &&
          (m.role === 'PARTICIPANT' && (m.event.participantMode==='BET'||m.isCaptain&&!!m.teamId) || (m.role === 'FACILITATOR' && m.event.facilitatorMode === m.event.participantMode))
      : m.role === 'ORGANIZER',
    'Access denied.',
    403,
  );
  return { ...m, active };
}
async function roster(tx: Tx, eventId: string) {
  const people = await tx.eventMembership.findMany({
    where: {
      eventId,
      active: true,
      user: { active: true },
      role: { in: ['PARTICIPANT', 'FACILITATOR'] },
    },
    select: {
      id: true,
      role: true,
      isCaptain: true,
      gameplayExclusions:true,
      user: { select: { name: true, avatarKey: true } },
      team: { select: { id: true, name: true, color: true, eventId: true } },
    },
    orderBy: { user: { name: 'asc' } },
  });
  return {
    roster: people
      .filter((x) => x.role === 'PARTICIPANT' && x.team?.eventId === eventId && (x.isCaptain||!x.gameplayExclusions.some(v=>v==='ALL'||v==='BET')))
      .map((x) => ({
        id: x.id,
        name: x.user.name,
        captain: x.isCaptain,
        excluded:x.gameplayExclusions.some(v=>v==='ALL'||v==='BET'),
        avatar: avatarUrl(x.user.avatarKey),
        team: x.team!.id,
        squad: x.team!.name,
        color: x.team!.color,
      })),
    judges: people.filter((x) => x.role === 'FACILITATOR').map((x) => ({ id: x.id, name: x.user.name })),
  };
}
const attempts = (tx: Tx, g: BetGame) =>
  tx.betAttempt.findMany({
    where: { gameId: g.id, attempt: state(g).attempt },
    select: { memberId: true, score: true, passed: true },
  });
async function syncMissionScores(tx:Tx,g:BetGame,d:BetState,action:string){
 if(!d.config.session.integrated||d.config.rehearsal||!d.depot)return;
 check(!('officialReconciliation' in d),'This mission has reconciled official results. Native settlement or placement changes require an explicit reconciliation correction.',409);
 const placements=d.depot.placements??{};
 const finished=d.officialComplete===true&&d.stage==='COMPLETE'&&d.settled&&d.round>=d.config.session.rounds;
 if(!finished)delete d.depot.betPlacements;
 const bet=finished?{...automaticBetPlacements(d.teams),...d.depot.betPlacements}:{};
 const record=await tx.overallRanking.findUnique({where:{eventId:g.eventId}});
 if(!record)return;
 const config=record.config as OverallConfig;
 const component=config.events.find(e=>e.source==='BUILD_BET');if(!component)return;
 if(!component.buildBetGameId&&!Object.keys(placements).length&&!finished&&action!=='bridgePlacements')return;
 if(component.buildBetGameId&&component.buildBetGameId!==g.id){
  check(action!=='bridgePlacements'&&action!=='betPlacements'&&!finished,'Another official mission is linked to championship scores. Use the existing mission or a rehearsal.');return;
 }
 const scores=missionScores(placements,bet);
 if(component.buildBetGameId===g.id&&equalMissionScores(component.scores??{},scores))return;
 check(!record.finalized,'Reopen approved championship results before changing Build and Bet placements.',409);
 component.buildBetGameId=g.id;component.scores=scores;
 await tx.overallRanking.update({where:{eventId:g.eventId},data:{config:json(config),revision:{increment:1}}});
 await tx.resultSharing.deleteMany({where:{eventId:g.eventId,key:{in:['overall','overall-breakdown']}}});
}
async function persist(
  tx: Tx,
  g: BetGame,
  d: BetState,
  action: string,
  entries: Movement[],
  actorId?: string,
  reason?: string,
  target?: unknown,
) {
  const revision = g.revision + 1;
  if(['bridgePlacements','betPlacements','publish','finish','undo','void','end','playoff'].includes(action))await syncMissionScores(tx,g,d,action);
  if (entries.length)
    await tx.betLedger.createMany({
      data: entries.map((e, seq) => ({ ...e, seq, gameId: g.id, attempt: d.attempt, revision })),
    });
  if (entries.length) {
    const totals = await tx.betLedger.groupBy({
      by: ['teamId'],
      where: { gameId: g.id },
      _sum: { amount: true, reserved: true },
    });
    check(
      d.teams.every((t) => {
        const total = totals.find((x) => x.teamId === t.id)?._sum;
        return total?.amount === BigInt(t.balance) && total.reserved === BigInt(t.held);
      }),
      'Ledger mismatch.',
      409,
    );
  }
  if (['start', 'select', 'settle', 'void', 'undo', 'end', 'finalize', 'playoff'].includes(action)) {
    await tx.betRecord.create({
      data: {
        gameId: g.id,
        revision,
        attempt: d.attempt,
        action,
        snapshot: json({
          round: d.round,
          rules: d.rules,
          challenge: d.config.challenges[d.round - 1],
          teams: d.teams,
          stage: d.stage,
        }),
      },
    });
  }
  await tx.betGame.update({
    where: { id: g.id, revision: g.revision },
    data: { revision, deadline: d.deadline ? new Date(d.deadline) : null, data: json(d) },
  });
  await tx.auditEntry.create({
    data: {
      eventId: g.eventId,
      actorId,
      action: 'BET_' + action.toUpperCase(),
      targetId: g.id,
      detailsJson: json({ attempt: d.attempt, revision, reason, target, stage: d.stage }),
    },
  });
  return { revision };
}
export async function interruptBet(tx: Tx, eventId: string, away = true) {
  const g = await tx.betGame.findUnique({ where: { currentFor: eventId } });
  if (!g) return;
  const d = state(g);
  if (!timed(d.stage) || d.remaining !== null) return;
  const time = await now(tx),
    entries: Movement[] = [];
  if (d.deadline && time >= d.deadline) {
    if (d.stage === 'SELECTING') {
      const list = await roster(tx, eventId);
      for (const t of d.teams)
        if (!t.reps.every((id) => list.roster.some((p) => p.id === id && p.team === t.id))) {
          t.reps = [];
          t.accepted = [];
          t.version++;
        }
    }
    lockPhase(d, entries, await attempts(tx, g), time);
    if (away && timed(d.stage) && d.remaining === null) pauseBet(d, time);
  } else if (away) pauseBet(d, time);
  else return;
  await persist(tx, g, d, away ? 'mode_pause' : 'expired', entries);
}
const options = { maxWait: 15000, timeout: 10000 };
const expiring = new Map<string, Promise<void>>();
function expire(eventId: string) {
  const old = expiring.get(eventId);
  if (old) return old;
  const task = db()
    .$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${eventId} FOR UPDATE`;
      await interruptBet(tx, eventId, false);
    }, options)
    .finally(() => expiring.delete(eventId));
  if (expiring.size < 128) expiring.set(eventId, task);
  return task;
}
async function assessment(tx: Tx, eventId: string, userId: string, b: Body) {
  const [agent] = await tx.$queryRaw<{ id: string; teamId: string }[]>`
 SELECT m.id,m."teamId" FROM "Event" e JOIN "EventMembership" m ON m."eventId"=e.id JOIN "User" u ON u.id=m."userId"
 WHERE e.id=${eventId} AND e."participantMode"='BET' AND e."archivedAt" IS NULL AND m.role='PARTICIPANT' AND m.active AND u.active AND u.id=${userId} FOR SHARE OF e,m,u`;
  check(agent, 'Agent access required.', 403);
  const g = await tx.betGame.findUnique({ where: { currentFor: eventId } });
  check(g && g.id === b.id, 'Unknown session.', 409);
  const d = state(g),
    c = d.config.challenges[d.round - 1];
  check(
    d.stage === 'RUNNING' && d.remaining === null && d.attempt === b.attempt && c.test.method === 'QUIZ',
    'Assessment closed.',
    409,
  );
  check(
    d.teams.some((t) => !t.skip && t.id === agent.teamId && t.reps.includes(agent.id)),
    'Representative access required.',
    403,
  );
  const result = score(c, b.response),
    response = JSON.stringify(b.response);
  const inserted =
    await tx.$executeRaw`INSERT INTO "BetAttempt" ("gameId",attempt,"memberId",response,score,passed)
 SELECT id,${d.attempt}::int,${agent.id},${response}::jsonb,${result.score}::int,${result.passed} FROM "BetGame"
 WHERE id=${g.id} AND (deadline IS NULL OR clock_timestamp() AT TIME ZONE 'UTC' < deadline)
 ON CONFLICT DO NOTHING`;
  if (!inserted) {
    const prev = await tx.betAttempt.findUnique({
      where: { gameId_attempt_memberId: { gameId: g.id, attempt: d.attempt, memberId: agent.id } },
    });
    check(
      prev && JSON.stringify(prev.response) === response,
      'Time expired or response already locked.',
      409,
    );
  }
  return { accepted: true };
}
export function changeBet(eventId: string, userId: string, view: Audience, b: Body) {
  check(view !== 'display', 'Read-only display.', 403);
  const action = clean(b.action, 30);
  return db().$transaction(async (tx) => {
    if (view === 'player' && action === 'submit') {
      check(
        Object.keys(b).every((k) => ['id', 'attempt', 'response', 'action'].includes(k)),
        'Unexpected assessment fields.',
      );
      return assessment(tx, eventId, userId, b);
    }
    await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${eventId} FOR UPDATE`;
    const m = await auth(tx, eventId, userId, view);
    check(m.active, 'Activate Bridge Building or Bet on Your Agent first.', 409);
    if(m.event.participantMode==='BRIDGE')check(['create','save','bridgePlacements','bridgeResult'].includes(action)||action.startsWith('depot'),'Switch to BET mode before starting or operating the game.',409);
    if(action==='depotRequest')check(m.event.participantMode==='BRIDGE','Activate Bridge Building for requisitions.',409);
    const g = await tx.betGame.findUnique({ where: { currentFor: eventId } });
    check((g?.id ?? '') === b.id, 'Session changed.', 409);
    const admin = view === 'admin';
    if (admin || ['depotPurchase','depotResolve','depotRequest'].includes(action)) check((g?.revision ?? 0) === b.revision, 'State changed. Sync and retry.', 409);
    if (admin && action === 'create') {
      check(!g || state(g).stage === 'COMPLETE', 'End the current session first.');
      const config = validateBet(b.config);
      if(m.event.participantMode==='BRIDGE')check(config.session.integrated,'Create an integrated Bridge and BET draft.');
      if(config.session.integrated&&!config.rehearsal){const existing=await tx.overallRanking.findUnique({where:{eventId}});const linked=(existing?.config as OverallConfig|undefined)?.events.find(e=>e.source==='BUILD_BET')?.buildBetGameId;check(!linked,'An official mission is already linked to championship scores. Use a rehearsal instead.');}
      if (g) await tx.betGame.update({ where: { id: g.id }, data: { currentFor: null } });
      const created = await tx.betGame.create({
        data: { eventId, currentFor: eventId, data: json(init(config)) },
      });
      await tx.auditEntry.create({
        data: { actorId: userId, eventId, action: 'BET_CREATE', targetId: created.id },
      });
      return { revision: 1 };
    }
    check(g, 'Create a session.');
    const d = state(g),
      entries: Movement[] = [],
      time = await now(tx);
    check(!d.deadline || time < d.deadline, 'Phase expired. Sync and retry.', 409);
    let target = b.team;
    if (admin && (action === 'open'||action==='rotationPolicy')) target={minimum:b.minimum,allow:b.allow};
    if (admin && action === 'display') target = { page: b.page, settings: b.presentation };
    const reason = [
      'undo',
      'void',
      'end',
      'override',
      'substitute',
      'skip',
      'resolve',
      'recover',
      'revise',
    ].includes(action)
      ? clean(b.reason, 240)
      : undefined;
    if (admin && action === 'save') {
      check(d.stage === 'DRAFT', 'Configuration locked.', 409);
      const cfg = validateBet(b.config);
      check(cfg.rehearsal === d.config.rehearsal, 'Session type locked.');
      check(!d.depot || cfg.session.integrated,'Integrated procurement cannot be disabled after initialization.');
      if(d.depot)cfg.session.starting=d.depot.capital;
      Object.assign(d, init(cfg), {depot:d.depot,configRevision:(d.configRevision??0)+1});
    } else if(admin && action==='depotInit'){
      check(d.stage==='DRAFT'&&d.config.session.integrated&&!d.depot,'Create an integrated draft first.');
      const squads=await tx.team.findMany({where:{eventId},select:{id:true,name:true},orderBy:{name:'asc'}});
      d.depot=createDepot(squads,d.config.session.starting);
    } else if(action.startsWith('depot')||action==='bridgeResult'||action==='bridgePlacements'||action==='betPlacements'){
      check(d.depot&&d.config.session.integrated,'No integrated depot.');
      const handler=m.role==='FACILITATOR'&&d.depot.handlers.includes(m.id);
      const captain=m.role==='PARTICIPANT'&&m.isCaptain&&!!m.teamId;
      check(admin||(handler&&['depotPurchase','depotResolve'].includes(action))||(captain&&action==='depotRequest'),'Quartermaster or Commander access required.',403);
      if(!admin&&handler)check(m.event.facilitatorMode===m.event.participantMode,'Quartermaster mode unavailable.',403);
      const previousBridge=action==='bridgeResult'&&typeof b.team==='string'?d.depot.bridges[b.team]:undefined;
      if(action==='bridgePlacements'){check(admin,'Organizer only.',403);saveBridgePlacements(d.depot,b.placements);}
      else if(action==='betPlacements'){check(admin&&d.officialComplete&&d.stage==='COMPLETE'&&d.settled&&d.round>=d.config.session.rounds,'Finish official BET before resolving tied ranks.',409);d.depot.betPlacements=validateBetPlacements(d.teams,b.placements);for(const t of d.teams)t.rank=d.depot.betPlacements[t.id]??1+d.teams.filter(x=>x.balance>t.balance).length;}
      else if(action==='bridgeResult'){check(admin,'Organizer only.',403);recordBridge(d.depot,b);}
      else {
        check(d.stage==='DRAFT','Procurement locked after BET starts.',409);
        if(action==='depotConfigure'){const list=await roster(tx,eventId);configureDepot(d.depot,b,list.judges.map(j=>j.id));d.config.session.starting=d.depot.capital;d.configRevision=(d.configRevision??0)+1;}
        else if(action==='depotHandlers'){
          const list=await roster(tx,eventId);
          check(Array.isArray(b.handlers)&&b.handlers.every(x=>typeof x==='string'&&list.judges.some(j=>j.id===x)),'Choose active facilitators.');
          d.depot.handlers=[...new Set(b.handlers as string[])];
        }
        else if(action==='depotPurchase')recordDepot(d.depot,b,time);
        else if(action==='depotRequest'){check(captain&&m.teamId&&b.team===m.teamId,'Commander squad mismatch.',403);submitRequisition(d.depot,m.teamId,b,time);}
        else if(action==='depotResolve')resolveRequisition(d.depot,b,time);
        else if(action==='depotReverse')reverseDepot(d.depot,b,time);
        else if(action==='depotAdvance')advanceDepot(d.depot,b.phase,minimumOpening(d.config.session.rounds,d.config.session.futureReserve));
        else if(action==='depotReopen')reopenDepot(d.depot,b.reason);
        else check(false,'Unknown depot action.');
      }
      target={team:b.team,requestId:b.requestId,transaction:b.transaction,lines:b.lines,phase:b.phase,reason:b.reason,wholeRoll:b.wholeRoll,capital:b.capital,catalog:b.catalog,handlers:b.handlers,cargo:b.cargo,deadWeight:b.deadWeight,excessCm:b.excessCm,delays:b.delays,status:b.status,adjusted:b.adjusted,notes:b.notes,decision:b.decision,placements:b.placements,previousBridge};
    } else if (admin && action === 'start') {
      check(d.stage === 'DRAFT', 'Already started.', 409);
      const list = await roster(tx, eventId);
      d.config = validateBet(d.config, true);
      check(
        d.config.challenges.every((c) => !c.judge || list.judges.some((j) => j.id === c.judge)),
        'Invalid judge.',
      );
      const excluded=await tx.eventMembership.findMany({where:{eventId,isCaptain:false,gameplayExclusions:{hasSome:['ALL','BET']}},select:{id:true}});
      const excludedIds=new Set(excluded.map(a=>a.id));
      d.config.selected=d.config.selected.filter(id=>!excludedIds.has(id));
      prepare(d, list.roster, entries);
    } else if (admin && action === 'display') {
      check(
        Number.isInteger(b.page) &&
          Number(b.page) >= 0 &&
          Number(b.page) < Math.max(1, Math.ceil(d.teams.length / 8)),
        'Invalid page.',
      );
      d.presentation = fields(presentation, b.presentation);
      d.page = Number(b.page);
      d.skip = b.skip === true;
    } else if (admin || m.role === 'FACILITATOR') {
      if(admin&&d.stage==='COMPLETE'&&['undo','playoff'].includes(action)){
        const list=await roster(tx,eventId);
        check(d.teams.every(t=>t.members.every(a=>list.roster.some(p=>p.id===a.id&&p.team===t.id&&!!p.excluded===!!a.excluded))),'Availability changed since this session. Restore its roster or create a new session.',409);
      }
      if (!admin)
        check(
          b.attempt === d.attempt &&
            b.stage === d.stage &&
            b.revision === g.revision &&
            action === 'evaluate' &&
            d.config.challenges[d.round - 1]?.judge === m.id,
          'Assigned judge only.',
          403,
        );
      if (action === 'substitute' || action === 'lockReps') {
        const list = await roster(tx, eventId);
        if (action === 'substitute')
          check(
            Array.isArray(b.ids) &&
              b.ids.every((id) => list.roster.some((a) => a.team === b.team && a.id === id && !a.excluded)),
            'Representative unavailable.',
          );
        else
          check(
            d.teams.every(
              (t) =>
                t.skip || t.reps.every((id) => list.roster.some((a) => a.team === t.id && a.id === id && !a.excluded)),
            ),
            'Agent unavailable. Cancel or skip.',
          );
      }
      const before = ['void', 'end', 'undo'].includes(action) ? structuredClone(d) : null;
      control(d, b, entries, time, await attempts(tx, g));
      if (before)
        target = {
          team: b.team,
          attempt: before.attempt,
          stage: before.stage,
          teams: before.teams.map((t) => ({ id: t.id, reps: t.reps, wager: t.wager, prediction:t.prediction, result: t.result })),
        };
      if (action === 'substitute' || action === 'override' || action === 'evaluate')
        target = { team: b.team, ids: b.ids, result: b.result, value: b.value };
    } else {
      check(
        b.attempt === d.attempt && b.stage === d.stage && b.team === m.teamId,
        'Wrong squad or phase.',
        403,
      );
      const t = d.teams.find((t) => t.id === m.teamId),
        a = t?.members.find((a) => a.id === m.id);
      check(t && a, 'Not on this roster.', 403);
      if (action !== 'accept') check(m.isCaptain, 'Captain access required.', 403);
      if (action === 'nominate') {
        const active = await tx.eventMembership.count({
          where: {
            eventId,
            teamId: t.id,
            active: true,
            role: 'PARTICIPANT',
            user: { active: true },
            NOT:{gameplayExclusions:{hasSome:['ALL','BET']}},
            id: { in: Array.isArray(b.ids) && b.ids.every((x) => typeof x === 'string') ? b.ids : [] },
          },
        });
        check(active === d.rules.reps, 'Invalid selection.');
      }
      captainAction(d, t, a, b, entries);
      check(!d.deadline || (await now(tx)) < d.deadline, 'Phase expired.', 409);
      target = { team: t.id, ids: t.reps, wager: t.wager };
    }
    return persist(tx, g, d, action, entries, userId, reason, target);
  }, options);
}
function shuffle<T>(list: T[], seed: string, random: boolean) {
  if (!random) return list;
  return list
    .map((value, i) => ({
      value,
      key: createHash('sha256')
        .update(seed + ':' + i)
        .digest('hex'),
    }))
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((x) => x.value);
}
export async function readBet(
  eventId: string,
  userId: string,
  audience: Audience,
  known: string | null,
  retry = false,
): Promise<BetSnapshot> {
  const [probe] = await db().$queryRaw<
    {
      revision: number;
      id: string;
      active: boolean;
      mode: string;
      expired: boolean;
      now: bigint;
      mid: string;
      teamId: string;
      captain: boolean;
      role: string;
    }[]
  >`
 SELECT g.id,g.revision,m.id AS mid,m."teamId",m."isCaptain" AS captain,m.role::text AS role,
 e."participantMode" IN ('BET','BRIDGE') AS active,e."participantMode" AS mode,g.deadline<=clock_timestamp() AT TIME ZONE 'UTC' AS expired,
 floor(extract(epoch from clock_timestamp())*1000)::bigint AS now
 FROM "EventMembership" m JOIN "User" u ON u.id=m."userId" JOIN "Event" e ON e.id=m."eventId"
 LEFT JOIN "BetGame" g ON g."currentFor"=e.id WHERE m."eventId"=${eventId} AND u.id=${userId}
 AND m.active AND u.active AND e."archivedAt" IS NULL AND (m.role='ORGANIZER' OR m.role='PARTICIPANT' AND (e."participantMode"='BET' OR m."isCaptain" AND m."teamId" IS NOT NULL) OR m.role='FACILITATOR' AND e."facilitatorMode"=e."participantMode" AND e."participantMode" IN ('BET','BRIDGE'))`;
  const admin = audience === 'admin',
    player = audience === 'player';
  check(
    probe && (player ? probe.role !== 'ORGANIZER' && probe.active : probe.role === 'ORGANIZER'),
    'Access unavailable.',
    403,
  );
  if (probe.expired && !retry) {
    await expire(eventId);
    return readBet(eventId, userId, audience, null, true);
  }
  const key = [probe.id, probe.revision, probe.active, probe.mode, probe.teamId, probe.captain, probe.role, probe.mid].join(':'),
    time = Number(probe.now);
  const base = { key, now: time, active: probe.active, mode:probe.mode };
  if (!probe.id) return admin ? { ...base, ...(await roster(db(), eventId)) } : base;
  if (known === key && player) return base;
  const g = await db().betGame.findUnique({ where: { currentFor: eventId } });
  check(g && g.id === probe.id && g.revision === probe.revision, 'Refreshing state.', 409);
  const d = state(g),
    stage = d.stage,
    c = d.config.challenges[d.round - 1],
    r = d.rules;
  if (known === key && stage !== 'RUNNING') return base;
  const predicting=!!c?.brackets;
  const revealed =
    !(predicting&&['REVEALED','WAGERING','SEALED'].includes(stage)) &&
    !['DRAFT', 'READY', 'SELECTING', 'LOCKED'].includes(stage) &&
    !!c &&
    (stage !== 'COMPLETE' || d.settled);
  const wagers =
    revealed &&
    (['VISIBLE', 'RUNNING', 'REVIEW', 'FINAL', 'SETTLED', 'RESULTS', 'COMPLETE'].includes(stage) ||
      !r.hidden);
  const results = d.settled && ['RESULTS', 'COMPLETE'].includes(stage);
  const judge = player && probe.role === 'FACILITATOR' && revealed && c?.judge === probe.mid;
  const own = d.teams.find(
    (t) =>
      player &&
      probe.role === 'PARTICIPANT' &&
      t.id === probe.teamId &&
      t.members.some((a) => a.id === probe.mid),
  );
  const selected = probe.role === 'PARTICIPANT' && !!own && !own.skip && own.reps.includes(probe.mid);
  const completed = stage === 'RUNNING' || stage === 'REVIEW' || results ? await attempts(db(), g) : [];
  const mine = completed.find((x) => x.memberId === probe.mid);
  const view: BetView = {
    id: g.id,
    revision: g.revision,
    attempt: d.attempt,
    title: d.config.title,
    round: d.round,
    rounds: d.config.session.rounds,
    starting: d.config.session.starting,
    ties: d.config.session.ties,
    stage,
    now: time,
    deadline: d.deadline,
    remaining: d.remaining,
    rehearsal: d.config.rehearsal,
    presentation: d.presentation,
    page: d.page,
    skip: d.skip,
    settled: d.settled,
    me: player ? probe.mid : undefined,
    teamId: own?.id??(probe.mode==='BRIDGE'&&probe.role==='PARTICIPANT'&&probe.captain?probe.teamId:undefined),
    captain: probe.mode==='BRIDGE'&&probe.role==='PARTICIPANT'&&probe.captain||!!own && probe.captain && own.members.some((a) => a.id === probe.mid && a.captain),
    judge,
    teams: d.teams
      .map((t) => {
        const privateTeam = admin || t === own;
        const preview = stage === 'SETTLED' && !admin ? d.before.find((x) => x.id === t.id)! : t;
        const show = stage !== 'READY' && (privateTeam || revealed || r.early || stage === 'LOCKED');
        const agents = show ? t.members.filter((a) => t.reps.includes(a.id)) : [];
        return {
          id: t.id,
          name: t.name,
          color: t.color,
          balance: preview === t ? t.balance : t.funded,
          opening:t.opening,
          rank: preview.rank,
          priorRank: t.priorRank,
          wins: preview.wins,
          losses: preview.losses,
          played: Object.values(preview.appearances).reduce((n, x) => n + x, 0),
          selected:
            stage !== 'READY' &&
            t.reps.length > 0 &&
            (!r.confirmRep || t.reps.every((id) => t.accepted.includes(id))),
          committed: stage !== 'READY' && t.wager !== undefined,
          done: completed.filter((x) => t.reps.includes(x.memberId)).length,
          people: agents,
          skip: t.skip,
          ...(privateTeam
            ? {
                members: t.members,
                version: t.version,
                reps: t.reps,
                accepted: t.accepted,
                appearances: t.appearances,
                exception: t.exception,
              }
            : {}),
          ...(wagers || (privateTeam && stage !== 'READY')
            ? { prediction:t.prediction, wager: t.wager, held: preview === t ? t.held : (t.wager ?? 0) }
            : {}),
          ...((admin && stage !== 'READY') || (judge && stage === 'REVIEW') || results
            ? {
                result: t.result,
                measurement: t.measurement,
                notes: privateTeam ? t.notes : undefined,
                change: t.change,
                previous: t.funded,
              }
            : {}),
        };
      })
      .sort((a, b) => a.rank - b.rank),
  };
  if (own && view.captain && stage !== 'SETTLED') {
    const ledger = await db().betLedger.findMany({
      where: { gameId: g.id, teamId: own.id, revision: { lte: g.revision } },
      orderBy: [{ revision: 'desc' }, { seq: 'desc' }],
    });
    view.ledger = ledger.map((x) => ({
      kind: x.kind,
      amount: Number(x.amount),
      balance: Number(x.balance),
      held: Number(x.held),
      at: x.createdAt.toISOString(),
    }));
  }
  if(admin || (player&&probe.role==='FACILITATOR'&&d.depot?.handlers.includes(probe.mid)&&stage==='DRAFT')) view.depot=d.depot;
  else if(player&&probe.mode==='BRIDGE'&&probe.role==='PARTICIPANT'&&probe.captain&&d.depot?.teams.some(t=>t.id===probe.teamId))view.depot=procurementView(d.depot,probe.teamId);
  if(admin&&d.config.session.integrated&&d.officialComplete&&stage==='COMPLETE'&&d.settled)view.finalPlacements={...automaticBetPlacements(d.teams),...d.depot?.betPlacements};
  if (admin) {
    view.config = d.config;
    view.configRevision=d.configRevision??0;
    Object.assign(view, await roster(db(), eventId));
  }
  if(c&&stage!=='READY'&&stage!=='DRAFT'){
    view.category=c.category;
    view.headcount=r.reps;
    if(c.brackets&&!['SELECTING','LOCKED'].includes(stage))view.brackets=c.brackets.split(',').map(x=>x.trim());
  }
  if (admin || revealed || (own&&stage==='WAGERING')) view.rules = r;
  else if (own) view.rules = { ...fieldsForSelection(r) };
  if (revealed) {
    const { title, description, instructions, criteria, image, category, test } = c;
    view.challenge = { title, description, instructions, criteria, image, category, test };
    const seed = g.id + ':' + d.attempt + ':' + probe.mid;
    if (selected && test.method === 'QUIZ' && stage === 'RUNNING' && !mine) {
      view.quiz = shuffle(
        c.quiz.map((q, index) => ({
          index,
          text: q.text,
          image: q.image,
          points: q.points,
          options: shuffle(
            q.options.map((text, index) => ({ index, text })),
            seed + index,
            test.randomOptions,
          ),
        })),
        seed,
        test.randomQuestions,
      );
    }
    if (mine && selected) view.receipt = results ? { score: mine.score, passed: mine.passed } : {};
    if (results && selected && mine && test.review) {
      const a = await db().betAttempt.findUnique({
        where: { gameId_attempt_memberId: { gameId: g.id, attempt: d.attempt, memberId: probe.mid } },
      });
      view.receipt!.review = c.quiz.map(
        (q, i) => q.text + ' — ' + q.options[(a!.response as number[])[i]],
      );
    }
  }
  if(player&&probe.mode==='BRIDGE'){view.teams=[];delete view.challenge;delete view.quiz;delete view.rules;delete view.brackets;delete view.category;delete view.headcount;}
  return { ...base, view };
}
function fieldsForSelection(r: BetState['rules']) {
  const { reps, self, reuse, appearances, confirmRep, editRep, rotate, rotationCross } = r;
  return { reps, self, reuse, appearances, confirmRep, editRep, rotate, rotationCross } as BetState['rules'];
}
