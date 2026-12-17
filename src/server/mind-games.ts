import { fields, imagePath, patchRules } from '@/lib/game-options';
import { roundRules, mindRules, mindDisplay, rulesFor, winningSquads } from '@/lib/mind-games';
import 'server-only';
import { randomUUID } from 'node:crypto';
import type { Prisma, MindGame } from '@/generated/prisma/client';
import { db } from '@/lib/db';
import { avatarUrl } from '@/lib/avatar';
import {
  answerKey,
  clean,
  eliminate,
  ensure,
  groups,
  pageSize,
  projectBubbles,
  screens,
  transitions,
  advanceSet,
  undo,
  visibleAgents,
  type Agent,
  type Config,
  type GameData,
  type Phase,
  type View,
} from '@/lib/mind-games';

type Tx = Prisma.TransactionClient;
type Body = Record<string, unknown>;
const json = (v: unknown) => JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
const read = (game: MindGame) => game.data as unknown as GameData;
const clock = async (tx: Tx) =>
  Number(
    (
      await tx.$queryRaw<
        { ms: bigint }[]
      >`SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint AS ms`
    )[0].ms,
  );
async function member(tx: Tx, eventId: string, userId: string) {
  const m = await tx.eventMembership.findUnique({
    where: { eventId_userId: { eventId, userId } },
    select: {
      id: true,
      role: true,
      teamId: true,
      gameplayExclusions: true,
      active: true,
      user: { select: { active: true } },
      event: { select: { participantMode: true, archivedAt: true } },
    },
  });
  ensure(m?.active && m.user.active && !m.event.archivedAt, 'Active event access required.', 403);
  return m;
}
async function eligible(tx: Tx, eventId: string): Promise<Agent[]> {
  const people = await tx.eventMembership.findMany({
    where: { eventId, role: 'PARTICIPANT', active: true, user: { active: true }, team: { eventId }, NOT:{gameplayExclusions:{hasSome:['ALL','MIND']}} },
    select: {
      id: true,
      user: { select: { name: true, avatarKey: true } },
      team: { select: { id: true, name: true, color: true } },
    },
    orderBy: { user: { name: 'asc' } },
  });
  return people.map((p) => ({
    id: p.id,
    name: p.user.name,
    avatar: avatarUrl(p.user.avatarKey),
    team: p.team!.id,
    squad: p.team!.name,
    color: p.team!.color,
  }));
}
function config(value: unknown): Config {
  const c = value as Config;
  ensure(
    c &&
      typeof c.rehearsal === 'boolean' &&
      Number.isSafeInteger(c.sets??1) && (c.sets??1)>=1 && (c.sets??1)<=50 &&
      Number.isInteger(c.rounds) &&
      c.rounds >= 1 &&
      c.rounds <= 30 &&
      Number.isInteger(c.seconds) &&
      c.seconds >= 5 &&
      c.seconds <= 600,
    'Choose 1–30 rounds and 5–600 seconds.',
  );
  ensure(
    Array.isArray(c.selected) &&
      c.selected.length <= 1000 &&
      c.selected.every((id) => typeof id === 'string' && id.length <= 128),
    'Invalid roster.',
  );
  ensure(c.voluntary===undefined||typeof c.voluntary==='boolean','Invalid lobby type.');
  ensure(Array.isArray(c.questions) && c.questions.length <= 50, 'Up to 50 questions.');
  return {
    rules: fields(mindRules, c.rules),
    presentation: fields(mindDisplay, c.presentation),
    title: clean(c.title, 100),
    sets: c.sets??1,
    rounds: c.rounds,
    seconds: c.seconds,
    rehearsal: c.rehearsal,
    ...(c.voluntary?{voluntary:true}:{}),
    selected: [...new Set(c.selected)],
    questions: c.questions.map((q) => {
      ensure(q && Array.isArray(q.aliases) && q.aliases.length <= 20, 'Up to 20 aliases per question.');
      const override = patchRules(roundRules, q.override),
        r = fields(mindRules, { ...c.rules, ...override });
      [q.host, ...q.aliases].forEach((x) => answerKey(x, r));
      ensure(
        !q.seconds || (Number.isInteger(q.seconds) && q.seconds >= 5 && q.seconds <= 600),
        'Invalid duration.',
      );
      ensure(
        q.choices === undefined || (Array.isArray(q.choices) && q.choices.length <= 20),
        'Invalid choices.',
      );
      const choices = q.choices?.map((x) => clean(x, r.length)) ?? [];
      const keys = new Set(choices.map((x) => answerKey(x, r)));
      ensure(
        !choices.length ||
          (choices.length >= 2 && choices.length === keys.size && keys.has(answerKey(q.host, r))),
        'Use distinct choices and include the host answer.',
      );
      return {
        override,
        choices,
        title: q.title ? clean(q.title, 100) : undefined,
        image: imagePath(q.image),
        instructions: q.instructions ? clean(q.instructions, 400) : undefined,
        seconds: q.seconds || undefined,
        prompt: clean(q.prompt, 240),
        host: clean(q.host),
        aliases: q.aliases.map((a) => clean(a)),
      };
    }),
  };
}
function answersFor(tx: Tx, g: MindGame) {
  return tx.mindAnswer.findMany({
    where: { gameId: g.id, attempt: g.attempt },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, original: true, normalized: true, memberId: true },
  });
}
function freshRound(d: GameData) {
  d.finalized = false;
  d.round = d.completed + 1;
  d.decisions = [];
  d.excused = [];
  d.screen = 'Summary';
  d.page = 0;
  d.skip = false;
}
async function record(tx: Tx, g: MindGame, d: GameData, action: string) {
  await tx.mindRecord.create({
    data: {
      gameId: g.id,
      attempt: g.attempt,
      revision: g.revision + 1,
      action,
      snapshot: json({
        rules: rulesFor(d),
        seconds: d.questions[d.round - 1]?.seconds ?? d.seconds,
        question: action === 'publish' && rulesFor(d).liveHost
          ? { ...d.questions[d.round - 1], host: undefined, aliases: undefined }
          : d.questions[d.round - 1],
        set: (d.priorSets?.length??0)+1,
        round: d.round,
        openedAt: g.openedAt,
        deadline: g.deadline,
        decisions: d.decisions,
        excused: d.excused,
        survivors: d.finalized ? d.history?.at(-1)?.survivors : undefined,
        results: d.roster.filter((p) => p.out === d.round).map((p) => ({ id: p.id, reason: p.reason })),
      }),
    },
  });
}
// All control actions, including mode changes, hold the same event write lock.
// An answer holds a shared lock through insertion, so a lock/finalize sees every accepted answer.
export async function interruptMind(tx: Tx, eventId: string, away: boolean) {
  const g = await tx.mindGame.findUnique({ where: { currentFor: eventId } });
  if (!g || g.phase !== 'ANSWERING') return;
  const clockNow = await clock(tx),
    left = g.deadline!.getTime() - clockNow;
  if (!away && left > 0) return;
  const d = read(g);
  d.lead = Math.max(0, g.openedAt!.getTime() - clockNow);
  await record(tx, g, d, left > 0 ? 'mode-pause' : 'expired');
  if (left <= 0) d.decisions = groups(await answersFor(tx, g), d.questions[d.round - 1], rulesFor(d));
  await tx.mindGame.update({
    where: { id: g.id },
    data: {
      revision: { increment: 1 },
      data: json(d),
      deadline: null,
      remainingMs: left > 0 ? (rulesFor(d).automatic ? left : 1) : null,
      phase: left > 0 ? 'PAUSED' : 'LOCKED',
    },
  });
}
async function reconcileOnce(eventId: string) {
  await db().$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${eventId} FOR UPDATE`;
      await interruptMind(tx, eventId, false);
    },
    { maxWait: 10000 },
  );
}
// Coalesce fan-in on expiry. Other workers still serialize on the database lock.
const reconciling = new Map<string, Promise<void>>();
function reconcile(eventId: string) {
  const current = reconciling.get(eventId);
  if (current) return current;
  const task = reconcileOnce(eventId).finally(() => reconciling.delete(eventId));
  if (reconciling.size < 128) reconciling.set(eventId, task);
  return task;
}

export async function submitMind(eventId: string, userId: string, b: Body) {
  ensure(
    Object.keys(b).every((k) => ['action', 'id', 'attempt', 'answer'].includes(k)),
    'Unexpected submission fields.',
  );
  ensure(
    typeof b.id === 'string' &&
      b.id.length <= 128 &&
      Number.isSafeInteger(b.attempt) &&
      Number(b.attempt) > 0 &&
      Number(b.attempt) < 2147483647,
    'Invalid round.',
  );
  const original = b.answer as string;
  return db().$transaction(
    async (tx) => {
      const [member] = await tx.$queryRaw<{ id: string }[]>`
   SELECT m.id FROM "Event" e
   JOIN "EventMembership" m ON m."eventId"=e.id JOIN "User" u ON m."userId"=u.id
   WHERE e.id=${eventId} AND e."participantMode"='MIND' AND e."archivedAt" IS NULL
    AND m."userId"=${userId} AND m.role='PARTICIPANT' AND m.active AND u.active
   FOR SHARE OF e,m,u`;
      ensure(member, 'Active participant access required.', 403);
      const [cfg] = await tx.$queryRaw<
        { rules: Config['rules']; q: Config['questions'][number] }[]
      >`SELECT data->'rules' AS rules,data->'questions'->((data->>'round')::int-1) AS q FROM "MindGame" WHERE "currentFor"=${eventId} AND phase='ANSWERING'`;
      ensure(cfg?.q, 'Round is not open.', 409);
      const r = fields(mindRules, { ...cfg.rules, ...cfg.q.override }),
        normalized = answerKey(original, r);
      ensure(!cfg.q.choices?.length || cfg.q.choices.includes(original), 'Choose a listed option.');
      // A second statement after obtaining the event lock observes any preceding
      // mode switch or round transition, even when the first statement waited.
      const [result] = await tx.$queryRaw<
        { id: string; attempt: number; eligible: boolean; accepted: boolean }[]
      >`
   WITH current_round AS (
    SELECT g.id,g.attempt,g.deadline,g."openedAt",EXISTS(
     SELECT 1 FROM jsonb_array_elements(g.data->'roster') p
     WHERE p->>'id'=${member.id} AND p->>'out' IS NULL AND (g.data->'playoff' IS NULL OR (g.data->'playoff') ? (p->>'team'))
    ) AS eligible FROM "MindGame" g WHERE g."currentFor"=${eventId} AND g.phase='ANSWERING'
      AND g.id=${b.id as string} AND g.attempt=${b.attempt as number}::integer
   ), accepted AS (
    INSERT INTO "MindAnswer" (id,"gameId",attempt,"memberId",original,normalized)
    SELECT ${randomUUID()},id,attempt,${member.id},${original},${normalized} FROM current_round
    WHERE eligible AND clock_timestamp() AT TIME ZONE 'UTC' >= "openedAt" AND clock_timestamp() AT TIME ZONE 'UTC' < deadline
    ON CONFLICT ("gameId",attempt,"memberId") DO UPDATE SET original=EXCLUDED.original,normalized=EXCLUDED.normalized,"createdAt"=CURRENT_TIMESTAMP WHERE ${r.revise} AND clock_timestamp() AT TIME ZONE 'UTC' < (SELECT deadline FROM current_round) RETURNING id
   ) SELECT id,attempt,eligible,EXISTS(SELECT 1 FROM accepted) AS accepted FROM current_round`;
      ensure(result, 'Round is not open.', 409);
      ensure(result.eligible, 'You are a spectator.', 403);
      if (!result.accepted) {
        const existing = await tx.mindAnswer.findUnique({
          where: {
            gameId_attempt_memberId: { gameId: result.id, attempt: result.attempt, memberId: member.id },
          },
        });
        ensure(
          existing && existing.original === original,
          existing ? 'Answer already locked.' : 'Time expired.',
          409,
        );
      }
      return { accepted: original };
    },
    { maxWait: 10000 },
  );
}
export async function joinMind(eventId:string,userId:string,b:Body){
  return db().$transaction(async tx=>{
    await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${eventId} FOR UPDATE`;
    const m=await member(tx,eventId,userId);
    ensure(m.role==='PARTICIPANT'&&m.event.participantMode==='MIND','Active participant access required.',403);
    ensure(m.teamId&&!m.gameplayExclusions.some(x=>x==='ALL'||x==='MIND'),'You are not eligible for this game.',403);
    const g=await tx.mindGame.findUnique({where:{currentFor:eventId}});
    ensure(g&&b.id===g.id,'Session changed. Refresh and try again.',409);
    const d=read(g);
    ensure(d.voluntary&&g.phase==='LOBBY','The lobby is closed.',409);
    if(d.selected.includes(m.id))return {joined:true};
    d.selected.push(m.id);
    await tx.mindGame.update({where:{id:g.id},data:{data:json(d),revision:{increment:1}}});
    return {joined:true};
  },{maxWait:10000});
}
export async function manageMind(eventId: string, userId: string, b: Body) {
  return db().$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Event" WHERE id=${eventId} FOR UPDATE`;
      const m = await member(tx, eventId, userId);
      ensure(m.role === 'ORGANIZER', 'Organizer access required.', 403);
      const active = m.event.participantMode === 'MIND';
      const g = await tx.mindGame.findUnique({ where: { currentFor: eventId } });
      ensure(
        (g?.id ?? '') === b.id && (g?.revision ?? 0) === b.revision,
        'State changed. Check the current phase.',
        409,
      );
      const action = clean(b.action, 24);
      const draftSetup = (action === 'create' && (b.config as Config | undefined)?.voluntary === true) ||
        (action === 'save' && g?.phase === 'LOBBY' && read(g).voluntary) ||
        (action === 'hostMode' && g?.phase === 'LOBBY');
      ensure(active || draftSetup, 'Activate Mind Games first.', 409);
      const recovery =
        (action === 'save' && g?.phase === 'READY') ||
        ['end', 'cancel', 'undo', 'revise', 'reset', 'excuse'].includes(action);
      const reason = recovery ? clean(b.reason, 240) : undefined;
      const audit = async (id: string, attempt: number, revision: number) =>
        tx.auditEntry.create({
          data: {
            action: 'MIND_' + action.toUpperCase(),
            actorId: userId,
            eventId,
            targetId: id,
            detailsJson: json({
              attempt,
              revision,
              reason,
              member: b.member,
              key: b.key,
              merge: b.merge,
              status: b.status,
              seconds: b.seconds,
              ...(['hostAnswer','hostOpen'].includes(action)?{hostAnswerChanged:true}:{}),
              ...(action==='hostMode'?{liveHost:b.enabled}:{}),
              settings: action === 'display' ? b.presentation : undefined,
            }),
          },
        });
      if (action === 'create') {
        ensure(!g || g.phase === 'COMPLETE', 'End the current game first.', 409);
        const c = config(b.config);
        if(c.voluntary)c.selected=[];
        if (g) await tx.mindGame.update({ where: { id: g.id }, data: { currentFor: null } });
        const game = await tx.mindGame.create({
          data: {
            eventId,
            currentFor: eventId,
            phase: 'LOBBY',
            data: json({
              ...c,
              roster: [],
              completed: 0,
              decisions: [],
              excused: [],
              screen: 'Summary',
              page: 0,
              skip: false,
              finalized: false,
              round: 1,
            } satisfies GameData),
          },
        });
        await audit(game.id, 0, 1);
        return { revision: 1 };
      }
      ensure(g, 'Create a game first.');
      const d = read(g),
        now = await clock(tx);
      let phase = g.phase as Phase,
        deadline = g.deadline,
        remaining = g.remainingMs,
        openedAt = g.openedAt,
        attempt = g.attempt;
      const presenting = action === 'show' && ['REVEAL', 'RESULTS', 'COMPLETE'].includes(phase);
      ensure(
        (action === 'simulate' && d.rehearsal && phase === 'ANSWERING') ||
          action === 'display' ||
          presenting ||
          (action==='nextSet'&&phase==='COMPLETE'&&d.finalized&&(d.priorSets?.length??0)+1<(d.sets??1)) ||
          transitions[phase]?.includes(action) ||
          (action === 'end' && phase !== 'COMPLETE'),
        'Action unavailable in this phase.',
        409,
      );

      if(phase==='COMPLETE'&&['undo','playoff'].includes(action)){
        const activeIds=new Map((await eligible(tx,eventId)).map(a=>[a.id,a.team]));
        ensure(d.roster.every(a=>activeIds.get(a.id)===a.team),'Availability changed since this session. Restore its roster or create a new game.',409);
      }

      if (phase === 'ANSWERING' && deadline!.getTime() <= now)
        ensure(['lock', 'end', 'cancel'].includes(action), 'Time expired. Refresh the round.', 409);
      switch (action) {
        case 'simulate': {
          ensure(openedAt!.getTime() <= now, 'Countdown has not finished.');
          const q = d.questions[d.round - 1],
            rules = rulesFor(d);
          const data = d.roster
            .filter((a) => !a.out && (!d.playoff || d.playoff.includes(a.team)))
            .map((a, i) => {
              const original =
                i % 3 === 0
                  ? q.host
                  : q.choices?.length
                    ? q.choices[i % q.choices.length]
                    : String(i % 9);
              return {
                gameId: g.id,
                attempt: g.attempt,
                memberId: a.id,
                original,
                normalized: answerKey(original, rules),
              };
            });
          await tx.mindAnswer.createMany({ data, skipDuplicates: true });
          ensure((await clock(tx)) < deadline!.getTime(), 'Time expired.', 409);
          break;
        }
        case 'display':
          d.presentation = fields(mindDisplay, b.presentation);
          break;
        case 'playoff': {
          const top = winningSquads(d);
          ensure(
            d.finalized &&
              rulesFor(d).ties === 'PLAYOFF' &&
              top.length > 1 &&
              top.every((t) => t.alive) &&
              d.completed < 30 &&
              d.questions[d.completed],
            'Prepare an extra question for tied survivors.',
          );
          d.playoff = top.map((t) => t.id);
          d.rounds = d.completed + 1;
          freshRound(d);
          phase = 'READY';
          break;
        }
        case 'save': {
          const c = config(b.config);
          ensure(c.rehearsal === d.rehearsal, 'Session type cannot change.');
          ensure(!!c.voluntary===!!d.voluntary,'Lobby type cannot change.');
          if(d.voluntary)c.selected=d.selected;
          if (phase === 'READY') {
            ensure(
              c.rounds > d.completed && c.questions.length >= c.rounds,
              'Prepare all remaining questions.',
            );
            ensure(
              c.seconds === d.seconds &&
                c.rounds === d.rounds && (c.sets??1)===(d.sets??1) &&
                JSON.stringify(c.rules) === JSON.stringify(fields(mindRules, d.rules)),
              'Session rules locked.',
            );
            c.selected = d.selected;
            c.questions.splice(0, d.completed, ...d.questions.slice(0, d.completed));
          }
          Object.assign(d, c);
          break;
        }
        case 'hostMode':
          ensure(typeof b.enabled==='boolean','Choose the host answer mode.');
          d.rules=fields(mindRules,{...d.rules,liveHost:b.enabled});
          break;
        case 'hostAnswer': {
          ensure(!rulesFor(d).liveHost,'Submit the live host answer after publishing.',409);
          ensure(phase==='READY'&&d.round>d.completed,'The host answer is already locked.',409);
          const q=d.questions[d.round-1];
          ensure(q,'Prepare this question first.');
          const r=rulesFor(d),host=clean(b.answer,r.length);
          answerKey(host,r);
          ensure(!q.choices?.length||q.choices.includes(host),'Choose one of the listed options.');
          if(q.host!==host){q.host=host;q.aliases=[];}
          break;
        }
        case 'nextSet': {
          const activeIds=new Map((await eligible(tx,eventId)).map(a=>[a.id,a.team]));
          ensure(d.roster.every(a=>activeIds.get(a.id)===a.team),'Check roster eligibility before continuing.');
          await record(tx,g,d,action);
          advanceSet(d);
          freshRound(d);
          openedAt=deadline=remaining=null;
          phase='READY';
          break;
        }
        case 'start': {
          d.initialRounds=d.rounds;
          ensure(d.questions.length >= d.rounds, 'Prepare a question for each round.');
          const excluded = await tx.eventMembership.findMany({where:{eventId,gameplayExclusions:{hasSome:['ALL','MIND']}},select:{id:true}});
          const excludedIds=new Set(excluded.map(a=>a.id));
          d.selected=d.selected.filter(id=>!excludedIds.has(id));
          if(d.voluntary){const allowed=new Set((await eligible(tx,eventId)).map(a=>a.id));d.selected=d.selected.filter(id=>allowed.has(id));}
          const selected = new Set(d.selected);
          d.roster = (await eligible(tx, eventId)).filter((a) => selected.has(a.id));
          ensure(
            d.roster.length && d.roster.length === selected.size,
            'Select active agents with assigned squads. Refresh if the roster changed.',
          );
          phase = 'READY';
          break;
        }
        case 'publish':
          ensure(d.questions.length>=d.rounds,'Prepare all questions for this set in Setup.');
          await record(tx, { ...g, attempt: attempt + 1 }, d, 'publish');
          attempt++;
          phase = 'QUESTION';
          break;
        case 'hostOpen':
        case 'open': {
          const rules=rulesFor(d), q=d.questions[d.round-1];
          ensure((action==='hostOpen')===rules.liveHost,
            rules.liveHost?'Submit the live host answer first.':'Live host mode is not enabled.',409);
          if(action==='hostOpen'){
            const host=clean(b.answer,rules.length);
            answerKey(host,rules);
            ensure(!q.choices?.length||q.choices.includes(host),'Choose one of the listed options.');
            q.host=host;
            q.aliases=[];
          }
          openedAt = new Date((await clock(tx)) + rules.delay * 1000);
          d.lead = 0;
          deadline = rulesFor(d).automatic
            ? new Date(
                openedAt.getTime() +
                  ((d.questions[d.round - 1].seconds ?? d.seconds) + rulesFor(d).grace) * 1000,
              )
            : new Date('9999-01-01');
          phase = 'ANSWERING';
          if(action==='hostOpen')await record(tx,{...g,openedAt,deadline},d,action);
          break;
        }
        case 'pause':
          await record(tx, g, d, action);
          d.lead = Math.max(0, openedAt!.getTime() - now);
          remaining = rulesFor(d).automatic ? deadline!.getTime() - now : 1;
          deadline = null;
          phase = 'PAUSED';
          break;
        case 'resume':
          openedAt = new Date(now + (d.lead ?? 0));
          d.lead = 0;
          deadline = rulesFor(d).automatic ? new Date(now + remaining!) : new Date('9999-01-01');
          remaining = null;
          phase = 'ANSWERING';
          break;
        case 'extend': {
          ensure(rulesFor(d).automatic, 'Manual lockdown.');
          ensure(
            typeof b.seconds === 'number' && [5, 15, 30, 60].includes(b.seconds),
            'Choose a supported extension.',
          );
          const left = (remaining ?? deadline!.getTime() - now) + b.seconds * 1000;
          ensure(left <= 900000, 'Maximum remaining time is 15 minutes.');
          if (phase === 'PAUSED') remaining = left;
          else deadline = new Date(now + left);
          break;
        }
        case 'lock':
        case 'reset':
          if (action === 'lock') await record(tx, g, d, 'lock');
          d.decisions = groups(await answersFor(tx, g), d.questions[d.round - 1], rulesFor(d));
          d.excused = [];
          phase = 'LOCKED';
          break;
        case 'review': {
          const group = d.decisions.find((x) => x.key === b.key);
          ensure(group, 'Unknown group.');
          if (b.merge) {
            const target = d.decisions.find((x) => x.key === b.merge);
            ensure(target && target !== group, 'Choose another group.');
            target.members.push(...group.members);
            target.status = 'PENDING';
            d.decisions = d.decisions.filter((x) => x !== group);
          } else {
            ensure(
              b.status === 'VALID' || b.status === 'INVALID' || b.status === 'MATCH',
              'Choose a decision.',
            );
            group.status = b.status;
          }
          const q = d.questions[d.round - 1],
            matches = new Set([q.host, ...q.aliases].map((x) => answerKey(x, rulesFor(d))));
          const mustMatch = new Set(
            (await answersFor(tx, g)).filter((a) => matches.has(a.normalized)).map((a) => a.memberId),
          );
          for (const x of d.decisions) if (x.members.some((id) => mustMatch.has(id))) x.status = 'MATCH';
          ensure(b.merge || group.status === b.status, 'Locked host answers and aliases must match.');
          break;
        }
        case 'excuse': {
          ensure(rulesFor(d).excuse, 'Excuses disabled.');
          const a = d.roster.find((a) => a.id === b.member && !a.out);
          ensure(a, 'Unknown survivor.');
          const decision = d.decisions.find((x) => x.members.includes(a.id));
          ensure(
            !decision || decision.status === 'INVALID',
            'Only missing or invalid submissions can be excused.',
          );
          d.excused = d.excused.includes(a.id)
            ? d.excused.filter((id) => id !== a.id)
            : [...d.excused, a.id];
          break;
        }
        case 'labels':
          ensure(
            d.decisions.every((x) => x.status !== 'PENDING'),
            'Resolve all groups.',
          );
          phase = 'LABELS';
          break;
        case 'host':
          phase = 'HOST';
          break;
        case 'revise':
          phase = 'LOCKED';
          break;
        case 'finalize':
          eliminate(d);
          await record(tx, g, d, action);
          phase = d.roster.every((a) => a.out) ? 'COMPLETE' : 'REVEAL';
          break;
        case 'results':
          phase =
            (rulesFor(d).finish === 'LAST_SQUAD' &&
              standingsCount(d.roster.filter((a) => !a.out)) <= 1) ||
            d.completed >= d.rounds ||
            d.roster.every((a) => a.out)
              ? 'COMPLETE'
              : 'RESULTS';
          break;
        case 'next':
          ensure(d.completed < d.rounds && d.roster.some((a) => !a.out), 'No further rounds.');
          freshRound(d);
          openedAt = null;
          phase = 'READY';
          break;
        case 'finish':
          phase = 'COMPLETE';
          break;
        case 'undo':
          ensure(rulesFor(d).corrections, 'Corrections disabled.');
          await record(tx, g, d, action);
          undo(d);
          phase = 'LOCKED';
          d.screen = 'Summary';
          d.page = 0;
          d.skip = false;
          break;
        case 'cancel':
          await record(tx, g, d, action);
          freshRound(d);
          phase = 'READY';
          openedAt = null;
          break;
        case 'end':
          await record(tx, g, d, action);
          if (!d.finalized) {
            d.decisions = [];
            d.excused = [];
          }
          phase = 'COMPLETE';
          break;
        case 'show': {
          const screen = screens.find((s) => s === b.screen);
          ensure(
            screen && typeof b.page === 'number' && Number.isSafeInteger(b.page) && b.page >= 0,
            'Invalid presentation.',
          );
          d.screen = screen;
          d.skip = b.skip === true;
          const count =
            screen === 'Standings'
              ? standingsCount(d.roster)
              : screen === 'Summary'
                ? 0
                : visibleAgents(d).length;
          ensure(b.page < Math.max(1, Math.ceil(count / pageSize)), 'Page unavailable.');
          d.page = b.page;
          break;
        }
      }
      const updated = await tx.mindGame.update({
        where: { id: g.id },
        data: {
          data: json(d),
          phase,
          attempt,
          openedAt,
          deadline: phase === 'ANSWERING' ? deadline : null,
          remainingMs: phase === 'PAUSED' ? remaining : null,
          revision: { increment: 1 },
        },
      });
      await audit(g.id, attempt, updated.revision);
      return { revision: updated.revision };
    },
    { maxWait: 10000 },
  );
}
function standingsCount(roster: Agent[]) {
  return new Set(roster.map((a) => a.team)).size;
}

type Probe = {
  id: string | null;
  revision: number;
  active: boolean;
  expired: boolean;
  own: string | null;
  now: bigint;
  memberId: string;
  lobbyEligible: boolean;
  data: GameData | null;
  phase: Phase;
  attempt: number;
  openedAt: Date | null;
  deadline: Date | null;
  remainingMs: number | null;
};
function playerSnapshot(check: Probe, key: string) {
  const { id, data: d, memberId, phase, revision, attempt, active } = check;
  const now = Number(check.now);
  if (!id || !d) return { now, key, own: check.own ?? undefined };
  const me = d.roster.find((a) => a.id === memberId);
  if (me?.out && !rulesFor(d).spectators) return { now, key, blocked: true };
  const published = !['LOBBY', 'READY'].includes(phase) && (phase !== 'COMPLETE' || d.finalized);
  const revealed = ['HOST', 'REVEAL', 'RESULTS', 'COMPLETE'].includes(phase) && published;
  const q = d.questions[d.round - 1];
  // Construct an allowlisted DTO. Never serialize the game record or raw decisions.
  const view: View = {
    id,
    revision,
    attempt,
    active,
    phase,
    title: d.title,
    rehearsal: d.rehearsal,
    sets:d.sets, priorSets:d.priorSets, rounds: d.rounds,
    round: d.round,
    completed: d.completed,
    history: d.history,
    finalized: d.finalized,
    playoff: d.playoff,
    rules: rulesFor(d),
    starts: phase === 'ANSWERING' ? check.openedAt?.getTime() : undefined,
    deadline: rulesFor(d).automatic ? (check.deadline?.getTime() ?? null) : null,
    remaining: check.remainingMs,
    screen: d.screen,
    page: d.page,
    skip: d.skip,
    ...(d.voluntary?{voluntary:true,lobbyJoined:d.selected.includes(memberId),lobbyEligible:check.lobbyEligible,lobbyCount:d.selected.length}:{}),
    roster: me ? d.roster : [],
    me: me?.id,
    ...(published
      ? {
          choices: q.choices,
          image: q.image,
          questionTitle: q.title,
          instructions: q.instructions,
          prompt: q.prompt,
          own: check.own ?? undefined,
        }
      : {}),
    ...(revealed ? { host: q.host } : {}),
    submitted: d.decisions.reduce((n, x) => n + x.members.length, 0),
    bubbles: published ? projectBubbles([], d.decisions, phase) : [],
  };
  return { now, key, view };
}

export async function readMind(
  eventId: string,
  userId: string,
  role: 'player' | 'admin' | 'display',
  known: string | null,
  reconciled = false,
): Promise<{
  now: number;
  key: string;
  view?: View;
  active?: boolean;
  available?: Agent[];
  own?: string;
  submitted?: number;
  bubbles?: View['bubbles'];
}> {
  // One indexed query for unchanged player polls. No roster, secret or question JSON is loaded.
  const player = role === 'player';
  const [check] = await db().$queryRaw<Probe[]>`
  SELECT m.id AS "memberId",(m."teamId" IS NOT NULL AND NOT (m."gameplayExclusions" && ARRAY['ALL','MIND']::text[])) AS "lobbyEligible",g.attempt,g.phase,g.deadline,g."openedAt",g."remainingMs",
   CASE WHEN ${player} AND e."participantMode"='MIND' AND
    (g.id||':'||g.revision::text||':true') IS DISTINCT FROM ${known} THEN g.data END AS data,
   g.id,g.revision,(e."participantMode"='MIND') AS active,
   g.deadline <= clock_timestamp() AT TIME ZONE 'UTC' AS expired,
   CASE WHEN g.phase NOT IN ('READY','LOBBY') THEN a.original END AS own,
   floor(extract(epoch from clock_timestamp())*1000)::bigint AS now
  FROM "EventMembership" m JOIN "Event" e ON m."eventId"=e.id JOIN "User" u ON m."userId"=u.id
  LEFT JOIN "MindGame" g ON g."currentFor"=e.id
  LEFT JOIN "MindAnswer" a ON a."gameId"=g.id AND a.attempt=g.attempt AND a."memberId"=m.id
  WHERE m."eventId"=${eventId} AND m."userId"=${userId} AND m.active AND u.active
   AND e."archivedAt" IS NULL AND m.role::text=${player ? 'PARTICIPANT' : 'ORGANIZER'}`;
  ensure(check && (!player || check.active), 'Game access unavailable.', 403);
  const stamp = [check.id, check.revision, check.active].join(':');
  if (check.expired && !reconciled) {
    await reconcile(eventId);
    return readMind(eventId, userId, role, known, true);
  }
  if (player) return playerSnapshot(check, stamp);

  return db().$transaction(
    async (tx) => {
      const m = await member(tx, eventId, userId);
      const active = m.event.participantMode === 'MIND',
        admin = role === 'admin';
      ensure(m.role === 'ORGANIZER', 'Game access unavailable.', 403);
      const head = await tx.mindGame.findUnique({
        where: { currentFor: eventId },
        select: { id: true, revision: true, phase: true, attempt: true },
      });
      const now = await clock(tx);
      const key = [head?.id, head?.revision, active].join(':');
      if (!head) {
        return { now, key, active, available: admin ? await eligible(tx, eventId) : undefined };
      }
      if (known === key) {
        if (head.phase !== 'ANSWERING') return { now, key };
        const where = { gameId: head.id, attempt: head.attempt };
        const answers = await tx.mindAnswer.findMany({
          where,
          select: { id: true, normalized: true, original: true },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        });
        return {
          now,
          key,
          submitted: answers.length,
          bubbles: projectBubbles(
            answers,
            [],
            'ANSWERING',
            read(await tx.mindGame.findUniqueOrThrow({ where: { id: head.id } })).presentation,
          ),
        };
      }
      const g = await tx.mindGame.findUniqueOrThrow({ where: { id: head.id } });
      const d = read(g),
        phase = g.phase as Phase;
      const published = !['LOBBY', 'READY'].includes(phase) && (phase !== 'COMPLETE' || d.finalized);
      const revealed = ['HOST', 'REVEAL', 'RESULTS', 'COMPLETE'].includes(phase) && published;
      const answers = published ? await answersFor(tx, g) : [];

      const q = d.questions[d.round - 1];
      const view: View = {
        id: g.id,
        revision: g.revision,
        phase,
        attempt: g.attempt,
        active,
        title: d.title,
        rehearsal: d.rehearsal,
        sets:d.sets, priorSets:d.priorSets, rounds: d.rounds,
        round: d.round,
        completed: d.completed,
        history: d.history,
        finalized: d.finalized,
        rules: rulesFor(d),
        presentation: fields(mindDisplay, d.presentation),
        starts: phase === 'ANSWERING' ? g.openedAt?.getTime() : undefined,
        deadline: rulesFor(d).automatic ? (g.deadline?.getTime() ?? null) : null,
        remaining: g.remainingMs,
        screen: d.screen,
        page: d.page,
        skip: d.skip,
        ...(published
          ? {
              choices: q.choices,
              image: q.image,
              questionTitle: q.title,
              instructions: q.instructions,
              prompt: q.prompt,
            }
          : {}),
        ...(revealed ? { host: q.host } : {}),
        ...(d.voluntary?{voluntary:true,lobbyCount:d.selected.length}:{}),
        roster: d.roster,
        submitted: answers.length,
        bubbles: published ? projectBubbles(answers, d.decisions, phase, d.presentation) : [],
      };
      if (admin) {
        const { title, seconds, rounds, questions, selected, rehearsal } = d;
        view.admin = {
          config: {
            rules: fields(mindRules, d.rules),
            presentation: fields(mindDisplay, d.presentation),
            title,
            seconds,
            sets:d.sets, rounds,
            questions,
            selected,
            rehearsal,
            ...(d.voluntary?{voluntary:true}:{}),
          },
          answers: phase === 'ANSWERING' ? [] : answers,
          decisions: d.decisions,
          excused: d.excused,
          available: phase === 'LOBBY' || phase === 'COMPLETE' ? await eligible(tx, eventId) : [],
        };
      }
      return { now, key, view };
    },
    { isolationLevel: 'RepeatableRead', maxWait: 10000 },
  );
}
