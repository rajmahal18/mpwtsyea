import 'server-only';
import { db } from '@/lib/db';
import { ensure, standingRows, type GameData } from '@/lib/mind-games';
import { csvDocument } from '@/lib/csv-export';
import {balance,bridgeRanks,missionCredit,automaticBetPlacements} from '@/lib/build-bet';
import type { BetState } from '@/lib/bet-game';
export function gameReport(
  eventId: string,
  userId: string,
  bet: boolean,
  kind: string,
  id: string | null,
) {
  return db().$transaction(
    async (tx) => {
      const m = await tx.eventMembership.findUnique({
        where: { eventId_userId: { eventId, userId } },
        select: {
          role: true,
          active: true,
          user: { select: { active: true } },
          event: { select: { archivedAt: true } },
        },
      });
      ensure(
        m?.active && m.user.active && !m.event.archivedAt && m.role === 'ORGANIZER',
        'Organizer only.',
        403,
      );
      if (kind === 'sessions') {
        const query = {
          where: { eventId },
          select: { id: true, createdAt: true },
          orderBy: { createdAt: 'desc' as const },
        };
        return { sessions: bet ? await tx.betGame.findMany(query) : await tx.mindGame.findMany(query) };
      }
      ensure(id && ['audit', 'csv'].includes(kind), 'Invalid report.');
      const where = { id, eventId };
      const g = bet ? await tx.betGame.findUnique({ where }) : await tx.mindGame.findUnique({ where });
      ensure(g && id === g.id, 'Refresh current session.', 409);
      if (kind === 'audit') {
        const audit = await tx.auditEntry.findMany({
          where: { eventId, targetId: g.id, action: { startsWith: bet ? 'BET_' : 'MIND_' } },
          select: {
            action: true,
            actor: { select: { name: true } },
            createdAt: true,
            detailsJson: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 200,
        });
        return { audit };
      }
      if (bet) {
        const d = g.data as unknown as BetState;
        const ledger = await tx.betLedger.findMany({
          where: { gameId: g.id },
          orderBy: [{ revision: 'asc' }, { seq: 'asc' }],
        });
        const records = await tx.betRecord.findMany({
          where: { gameId: g.id },
          orderBy: { revision: 'asc' },
        });
        const attempts = await tx.betAttempt.findMany({ where: { gameId: g.id } });
        return csvDocument([
          ['Game', d.config.title, d.config.rehearsal ? 'Rehearsal' : 'Official'],
          ['Settings', d.config.session, d.config.rules, d.config.presentation],
          ...d.config.challenges.map((c, i) => ['Challenge', i + 1, c]),
          ...(d.depot?[['Depot',d.depot.phase,d.depot.capital],['Catalog',d.depot.catalog],['Squad','Final depot balance'],...d.depot.teams.map(t=>[t.name,balance(d.depot!,t.id)]),['Depot transaction','Squad','Kind','Lines','Amount','Reverses','Reason','Time'],...d.depot.transactions.map(t=>[t.id,d.depot!.teams.find(x=>x.id===t.teamId)?.name,t.kind,t.lines,t.amount,t.reversed,t.reason,new Date(t.at).toISOString()]),['Requisition','Squad','Status','Requested','Approved','Remarks'],...(d.depot.requests??[]).map(r=>[r.id,d.depot!.teams.find(t=>t.id===r.teamId)?.name,r.status,r.lines,r.approvedLines,r.reason]),['Official bridge place','Squad','Credit'],...d.depot.teams.map(t=>[d.depot!.placements?.[t.id],t.name,d.depot!.placements?.[t.id]?missionCredit(d.depot!.placements![t.id]):undefined]),['Bridge rank','Squad','Cargo (g)','Dead weight (g)','Excess cm','Delays','Status','Adjusted load (g)','Notes'],...bridgeRanks(d.depot).map(t=>[t.rank,t.name,t.cargo,t.deadWeight,t.excessCm,t.delays,t.status,t.adjusted,t.notes])]:[]),
          ...(d.depot&&d.officialComplete&&d.stage==='COMPLETE'?[['Official BET placement','Squad','Credit'],...d.teams.map(t=>{const rank=d.depot!.betPlacements?.[t.id]??automaticBetPlacements(d.teams)[t.id];return [rank,t.name,rank?missionCredit(rank):undefined];})]:[]),
          ['Rank', 'Squad', 'Balance', 'Reserved', 'Net', 'Wins', 'Losses', 'Agent appearances'],
          ...d.teams.map((t) => [
            t.rank,
            t.name,
            t.balance,
            t.held,
            t.balance - (t.opening??d.config.session.starting),
            t.wins,
            t.losses,
            t.members.map((a) => [a.name, t.appearances[a.id] ?? 0]),
          ]),
          [
            'Attempt',
            'Revision',
            'Action',
            'Round',
            'Squad',
            'Representatives',
            'Prediction',
            'Wager',
            'Result',
            'Measured',
            'Notes',
            'Balance',
            'Rank',
            'Rules',
          ],
          ...records.flatMap((x) => {
            const snap = x.snapshot as unknown as Pick<BetState, 'teams' | 'round' | 'rules'>;
            return snap.teams.map((t) => [
              x.attempt,
              x.revision,
              x.action,
              snap.round,
              t.name,
              t.members.filter((a) => t.reps.includes(a.id)).map((a) => a.name),
              t.prediction??'',
              t.wager,
              t.result,
              t.measurement,
              t.notes,
              t.balance,
              t.rank,
              snap.rules,
            ]);
          }),
          ['Attempt', 'Representative', 'Score', 'Passed'],
          ...attempts.map((x) => [
            x.attempt,
            d.teams.flatMap((t) => t.members).find((a) => a.id === x.memberId)?.name,
            x.score,
            x.passed,
          ]),
          [
            'Attempt',
            'Revision',
            'Squad',
            'Entry',
            'Balance delta',
            'Reserved delta',
            'Total',
            'Held',
            'Timestamp',
          ],
          ...ledger.map((x) => [
            x.attempt,
            x.revision,
            d.teams.find((t) => t.id === x.teamId)?.name,
            x.kind,
            x.amount,
            x.reserved,
            x.balance,
            x.held,
            x.createdAt.toISOString(),
          ]),
        ]);
      }
      const d = g.data as unknown as GameData;
      const records = await tx.mindRecord.findMany({
        where: { gameId: g.id },
        orderBy: { revision: 'asc' },
      });
      const answers = await tx.mindAnswer.findMany({
        where: { gameId: g.id },
        orderBy: { createdAt: 'asc' },
      });
      return csvDocument([
        ...standingRows({...d,phase:"phase" in g?String(g.phase):undefined}),
        ['Settings', d.rules, d.seconds, d.rounds, d.presentation],
        ...d.questions.map((q, i) => ['Question', i + 1, q]),
        ['Agent', 'Squad', 'Out in round', 'Reason'],
        ...d.roster.map((a) => [a.name, a.squad, a.out, a.reason]),
        ['Attempt', 'Agent', 'Original', 'Normalized', 'Submitted'],
        ...answers.map((a) => [
          a.attempt,
          d.roster.find((p) => p.id === a.memberId)?.name,
          a.original,
          a.normalized,
          a.createdAt.toISOString(),
        ]),
        ['Attempt', 'Revision', 'Action', 'Round snapshot'],
        ...records.map((r) => [r.attempt, r.revision, r.action, r.snapshot]),
      ]);
    },
    { isolationLevel: 'RepeatableRead' },
  );
}
