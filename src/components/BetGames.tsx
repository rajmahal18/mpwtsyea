'use client';
import { useEffect, useState, useRef } from 'react';
import { eligibleRep, limitsFor, payout, type Team } from '@/lib/bet';
import { stages, timed } from '@/lib/bet-game';
import { presentation } from '@/lib/game-options';
import type { BetView, BetSnapshot } from '@/lib/bet-view';
import { BetSetup, type Send } from './BetSetup';
import { Avatar } from './Avatar';
import { Report, OptionsForm, Cue } from './GameOptions';
import { ProjectorControls } from './ProjectorControls';
type Row = BetView['teams'][number];
const coins = (x: number) => x.toLocaleString('en-US');
const labels: Record<string, string> = {
  select: 'Open selection',
  lockReps: 'Lock representatives',
  reveal: 'Reveal challenge',
  open: 'Open wagers',
  lockWagers: 'Lock wagers',
  showWagers: 'Reveal wagers',
  begin: 'Start challenge',
  close: 'Close challenge',
  finalize: 'Finalize results',
  settle: 'Settle wagers',
  publish: 'Publish results',
  revise: 'Reopen review',
  undo: 'Reverse settlement',
  next: 'Next round',
  finish: 'Finish session',
  playoff: 'Tie-break challenge',
};
function Nominate({ v, t, send, sub = false }: { v: BetView; t: Row; send: Send; sub?: boolean }) {
  const [ids, set] = useState(t.reps ?? []),
    r = v.rules!;
  return (
    <fieldset>
      <legend>
        Choose {r.reps} · {ids.length} selected
      </legend>
      <div className="game-options">
        {t.members?.map((p) => (
          <label className="game-check" key={p.id}>
            <Avatar name={p.name} src={p.avatar} />
            <input
              type="checkbox"
              checked={ids.includes(p.id)}
              disabled={!ids.includes(p.id) && (!eligibleRep(p, t as Team, r) || ids.length >= r.reps)}
              onChange={(e) => set(e.target.checked ? [...ids, p.id] : ids.filter((id) => id !== p.id))}
            />
            {p.name} · {t.appearances?.[p.id] ?? 0} played
          </label>
        ))}
      </div>
      <button
        disabled={ids.length !== r.reps}
        onClick={() => send(sub ? 'substitute' : 'nominate', { team: t.id, ids })}
      >
        {sub ? 'Replace selection' : 'Confirm selection'}
      </button>
    </fieldset>
  );
}
function Wager({ v, t, send }: { v: BetView; t: Row; send: Send }) {
  const r = v.rules!,
    l = limitsFor(r, t.balance, v.starting, t.exception);
  const [prediction,predict]=useState(t.prediction??'');
  const [amount, set] = useState(t.wager ?? l.min);
  if (!l.enabled) return <p>Wager unavailable · {l.policy}</p>;
  const ok =
    (!v.brackets||v.brackets.includes(prediction)) && Number.isSafeInteger(amount) &&
    amount >= l.min &&
    amount <= l.max &&
    (l.policy === 'ALL_IN' || amount % r.increment === 0);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (ok && (!r.confirmBet || confirm('Reserve ' + coins(amount) + ' coins for this challenge?')))
          send('wager', { prediction,value: amount, confirmed: true });
      }}
    >
      {v.brackets&&<label>Predicted performance<select required value={prediction} onChange={e=>predict(e.target.value)}><option value="">Select range</option>{v.brackets.map(x=><option key={x}>{x}</option>)}</select></label>}
      <label>
        Virtual coins · {coins(l.min)} to {coins(l.max)} · step {r.increment}
        <input
          type="number"
          min={l.min}
          max={l.max}
          step={r.increment}
          value={Number.isNaN(amount) ? '' : amount}
          required
          onChange={(e) => set(e.target.valueAsNumber)}
        />
      </label>
      <input
        aria-label="Wager"
        type="range"
        min={l.min}
        max={l.max}
        step={r.increment}
        value={ok ? amount : l.min}
        onChange={(e) => set(Number(e.target.value))}
      />
      <div className="mg-row">
        {[0, 25, 50, 75, 100].map((x) => (
          <button
            key={x}
            type="button"
            onClick={() =>
              set(
                Math.min(
                  l.max,
                  Math.max(l.min, Math.floor((t.balance * x) / 100 / r.increment) * r.increment),
                ),
              )
            }
          >
            {x === 0 ? 'Min' : x === 100 ? 'Max' : x + '%'}
          </button>
        ))}
      </div>
      {ok ? (
        <p>
          {t.balance ? ((amount / t.balance) * 100).toFixed(1) : 0}% reserved · Gross return ×
          {r.multiplier} · Projected balance on pass {coins(payout(r, t.balance, amount, 'PASS'))} / fail{' '}
          {coins(payout(r, t.balance, amount, 'FAIL'))}
        </p>
      ) : (
        <p>Check the limits and increment.</p>
      )}
      <button disabled={!ok}>Confirm wager</button>
    </form>
  );
}
function Review({ v, t, send }: { v: BetView; t: Row; send: Send }) {
  const method = v.challenge?.test.method;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        send(data.has('override') ? 'override' : 'evaluate', {
          team: t.id,
          result: data.get('result'),
          value: data.get('value') ? Number(data.get('value')) : undefined,
          notes: data.get('notes'),
        });
      }}
    >
      <div className="mg-row">
        <strong>
          {t.name} {t.prediction} · {t.result} {t.measurement}
        </strong>
        <label>
          Decision
          <select name="result" defaultValue={method === 'NUMERIC' ? 'PASS' : t.result}>
            {['PENDING', 'PASS', 'FAIL', 'VOID', ...(v.rules?.partial ? ['PARTIAL'] : [])].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {method !== 'QUIZ' && (
          <label>
            Measurement {v.brackets?'(determines bracket)':method === 'NUMERIC' ? '(determines pass or fail)' : '(optional)'}
            <input type="number" step="any" name="value" defaultValue={t.measurement} />
          </label>
        )}
        <label>
          Notes
          <input name="notes" defaultValue={t.notes} />
        </label>
        {v.config && (
          <label className="game-check">
            <input type="checkbox" name="override" />
            Manual override
          </label>
        )}
        <button>Record</button>
      </div>
    </form>
  );
}
function Player({ v, send }: { v: BetView; send: Send }) {
  const t = v.teams.find((x) => x.id === v.teamId),
    r = v.rules;
  if (v.judge)
    return v.stage === 'REVIEW' ? (
      v.teams.filter((x) => !x.skip).map((x) => <Review key={x.id} v={v} t={x} send={send} />)
    ) : (
      <p>Assigned evaluator · Waiting for review</p>
    );
  if (!t || !r) return <p>Standing by</p>;
  const selected = t.reps?.includes(v.me!);
  return (
    <>
      <strong>
        {t.name} · {v.captain ? 'Captain' : selected ? 'Representative' : 'Squad member'} ·{' '}
        {coins(t.balance)} coins
      </strong>
      <p>
        Available {coins(t.balance - (t.held ?? 0))} · Reserved {coins(t.held ?? 0)} ·{' '}
        {t.skip
          ? 'Sitting out'
          : t.people.map((p) => p.name + (t.accepted?.includes(p.id) ? ' ✓' : '')).join(', ')}
      </p>
      {!t.skip && v.stage === 'SELECTING' && (
        <>
          {selected && r.confirmRep && !t.accepted?.includes(v.me!) && (
            <button onClick={() => send('accept')}>Accept nomination</button>
          )}
          {v.captain && (!t.reps?.length || r.editRep) && <Nominate v={v} t={t} send={send} />}
        </>
      )}
      {!t.skip && v.captain && v.stage === 'WAGERING' && (!t.committed || r.editBet) && (
        <Wager v={v} t={t} send={send} />
      )}
      {v.quiz && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (confirm('Submit final answers?'))
              send('submit', { response: v.quiz!.map((_, i) => Number(f.get(String(i)))) });
          }}
        >
          {v.quiz.map((q) => (
            <fieldset key={q.index}>
              <legend>
                {q.text} · {q.points} pts
              </legend>
              {q.image && <img alt="Question" src={q.image} />}
              {q.options.map((o) => (
                <label className="game-check" key={o.index}>
                  <input type="radio" required name={String(q.index)} value={o.index} />
                  {o.text}
                </label>
              ))}
            </fieldset>
          ))}
          <button>Submit assessment</button>
        </form>
      )}
      {v.ledger && (
        <details>
          <summary>Transaction history</summary>
          {v.ledger.map((x, i) => (
            <p key={i}>
              {new Date(x.at).toLocaleString()} {x.kind} · {coins(x.amount)} · {coins(x.balance)} (
              {coins(x.held)} reserved)
            </p>
          ))}
        </details>
      )}
      {v.receipt && (
        <p>
          Submitted · {v.receipt.score !== undefined && String(v.receipt.score) + ' pts'}{' '}
          {v.receipt.review?.join(' / ')}
        </p>
      )}
    </>
  );
}
function Controls({ v, send }: { v: BetView; send: Send }) {
  const [settings, set] = useState(v.presentation);
  return (
    <>
      <div className="mg-row">
        {v.rehearsal &&
          v.remaining === null &&
          ['SELECTING', 'WAGERING', 'REVIEW'].includes(v.stage) && (
            <button className="secondary" onClick={() => send('simulate')}>
              Simulate{' '}
              {v.stage === 'REVIEW' ? 'results' : v.stage === 'WAGERING' ? 'wagers' : 'selections'}
            </button>
          )}
        {stages[v.stage]
          .filter(
            (x) =>
              x !== 'playoff' ||
              (v.ties === 'PLAYOFF' &&
                v.settled &&
                v.teams.filter((t) => t.rank === 1).length > 1 &&
                !!v.config?.challenges[v.round]),
          )
          .filter((x) => x !== 'undo' || (v.settled && v.config?.session.undo))
          .map((x) => (
            <button
              key={x}
              disabled={
                !!v.remaining ||
                (x === 'finalize' && v.teams.some((t) => !t.skip && t.result === 'PENDING'))
              }
              className={['revise', 'undo', 'finish'].includes(x) ? 'secondary' : ''}
              onClick={() => send(x)}
            >
              {x==='reveal'?'Prepare wagers':x==='showWagers'?'Reveal task and wagers':labels[x]}
            </button>
          ))}
        {timed(v.stage) && (
          <>
            <button
              disabled={v.remaining === 0}
              className="secondary"
              onClick={() => send(v.remaining === null ? 'pause' : 'resume')}
            >
              {v.remaining === null ? 'Pause' : 'Resume'}
            </button>
            {(v.rules?.automatic || v.remaining === 0) && (
              <button
                onClick={() => send('extend', { seconds: Number(prompt('Seconds to add', '15')) })}
              >
                Extend
              </button>
            )}
          </>
        )}
      </div>
      {v.remaining === 0 && <p>Resolve missing entries or skip the affected squads, then lock again.</p>}
      {v.stage === 'REVIEW' &&
        v.teams.filter((t) => !t.skip).map((t) => <Review key={t.id} v={v} t={t} send={send} />)}
      <details>
        <summary>Projector controls</summary>
        <OptionsForm schema={presentation} value={settings} change={set} />
        <div className="mg-row">
          {Array.from({ length: Math.ceil(v.teams.length / 8) }, (_, page) => (
            <button
              key={page}
              onClick={() =>
                send('display', { presentation: { ...settings, autoPages: false }, page, skip: true })
              }
            >
              Show page {page + 1}
            </button>
          ))}
          <button onClick={() => send('display', { presentation: settings, page: v.page, skip: false })}>
            Apply
          </button>
          <button onClick={() => send('display', { presentation: settings, page: v.page, skip: true })}>
            Skip animation
          </button>
        </div>
      </details>
      {v.stage !== 'COMPLETE' && (
        <details>
          <summary>Recovery</summary>
          <div className="mg-row">
            {v.stage !== 'READY' && <button onClick={() => send('void')}>Void round</button>}
            <button onClick={() => send('end')}>End session</button>
          </div>
          {v.teams
            .filter((t) => !t.skip)
            .map((t) => (
              <div className="mg-row" key={t.id}>
                {t.name}
                {['SELECTING', 'WAGERING'].includes(v.stage) && !t.committed && (
                  <button onClick={() => send('skip', { team: t.id })}>Skip squad</button>
                )}
                {!t.balance && v.rules?.empty === 'ADMIN' && v.stage === 'SELECTING' && (
                  <button onClick={() => send('recover', { team: t.id })}>Grant recovery</button>
                )}
                {v.stage === 'WAGERING' &&
                  limitsFor(v.rules!, t.balance, v.starting).policy === 'ADMIN' &&
                  ['ZERO', 'ALL_IN'].map((policy) => (
                    <button key={policy} onClick={() => send('resolve', { team: t.id, policy })}>
                      {policy}
                    </button>
                  ))}
                {v.rules?.substitute &&
                  ['LOCKED', 'REVEALED', 'WAGERING', 'SEALED', 'VISIBLE'].includes(v.stage) && (
                    <Nominate sub v={v} t={t} send={send} />
                  )}
              </div>
            ))}
        </details>
      )}
    </>
  );
}
export function BetGames({
  eventId,
  audience,
}: {
  eventId: string;
  audience: 'admin' | 'display' | 'player';
}) {
  const url = '/api/events/' + eventId + '/bet-agent?view=' + audience,
    admin = audience === 'admin',
    display = audience === 'display';
  const [snap, set] = useState<BetSnapshot>(),
    [error, fail] = useState(''),
    [offline, disconnect] = useState(false),
    [busy, wait] = useState(false),
    [tick, time] = useState(0);
  const refresh = useRef(() => {}),
    ref = useRef<HTMLElement>(null),
    offset = useRef(0);
  useEffect(() => {
    let stop = false,
      key = '',
      timer: ReturnType<typeof setTimeout>,
      pending = false,
      again = false,
      delay = 1500;
    async function read(force = false) {
      if (pending) {
        again = true;
        return;
      }
      pending = true;
      clearTimeout(timer);
      try {
        const res = await fetch(url + '&known=' + encodeURIComponent(force ? '' : key), {
          cache: 'no-store',
          signal: AbortSignal.timeout(10000),
        });
        if (stop) return;
        if (!res.ok) {
          if (res.status === 403) {
            key = '';
            set(undefined);
          }
          throw Error();
        }
        const s: BetSnapshot = await res.json();
        if (stop) return;
        if (s.key !== key || s.view || force) set(s);
        key = s.key;
        offset.current = s.now - Date.now();
        time(s.now);
        disconnect(false);
        delay = display || admin ? 1200 : 2500;
      } catch {
        if (!stop) {
          disconnect(true);
          delay = Math.min(15000, delay * 2);
        }
      } finally {
        pending = false;
        if (!stop) {
          const fast = again;
          again = false;
          timer = setTimeout(() => read(fast), fast ? 0 : delay + Math.random() * 350);
        }
      }
    }
    refresh.current = () => void read(true);
    void read();
    const clock = setInterval(() => time(Date.now() + offset.current), 500);
    const sync = () => refresh.current();
    window.addEventListener('online', sync);
    return () => {
      stop = true;
      clearInterval(clock);
      clearTimeout(timer);
      window.removeEventListener('online', sync);
    };
  }, [url, display, admin]);
  const v = snap?.view,
    own = v?.teams.find((t) => t.id === v.teamId);
  const send: Send = async (action, body = {}) => {
    if (
      ['settle', 'finalize', 'finish', 'simulate', 'playoff'].includes(action) &&
      !confirm((labels[action] ?? 'Use simulated rehearsal data') + '?')
    )
      return;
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
      ? prompt('Record reason for ' + action)
      : undefined;
    if (reason !== undefined && !reason?.trim()) return;
    wait(true);
    fail('');
    try {
      const data = {
        action,
        id: v?.id ?? '',
        ...(admin
          ? { revision: v?.revision ?? 0, reason }
          : action === 'submit'
            ? { attempt: v?.attempt }
            : {
                attempt: v?.attempt,
                stage: v?.stage,
                team: own?.id,
                teamVersion: own?.version,
                revision: v?.revision,
              }),
        ...body,
      };
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) fail((await res.json()).error);
    } catch {
      fail('Connection lost. Verify the latest state before retrying.');
    } finally {
      refresh.current();
      wait(false);
    }
  };
  const p = v?.presentation,
    pages = Math.ceil((v?.teams.length ?? 0) / 8),
    page =
      display && p?.autoPages && pages
        ? Math.floor(tick / 1000 / p.pageSeconds) % pages
        : (v?.page ?? 0);
  const rows = display ? v?.teams.slice(page * 8, page * 8 + 8) : v?.teams;
  const left = v?.remaining ?? (v?.deadline ? Math.max(0, v.deadline - tick) : null);
  const setup = (
    <BetSetup
      key={(v?.id ?? 'new') + v?.revision}
      v={v}
      people={v?.roster ?? snap?.roster ?? []}
      judges={v?.judges ?? snap?.judges}
      send={send}
    />
  );
  return (
    <section
      ref={ref}
      className={
        'mg bet ' +
        (display ? 'bet-display ' : '') +
        (p?.motion && !p.reduced && !v?.skip ? 'bet-motion' : '')
      }
    >
      {display && (
        <>
          <ProjectorControls target={ref} />
          <Cue settings={p} phase={v?.stage ?? ''} />
        </>
      )}
      {offline && <p role="alert">Disconnected · Retrying</p>}
      {error && <p role="alert">{error}</p>}
      {!snap ? (
        <p>Synchronizing…</p>
      ) : (
        <>
          {!snap.active && <p>Standby · Activate Bet on Your Agent in event modes.</p>}
          {admin && (
            <a target="_blank" rel="noreferrer" href={'/events/' + eventId + '/bet-agent/display'}>
              Open projector ↗
            </a>
          )}
          <fieldset disabled={busy || offline || !snap.active}>
            {!v ? (
              admin ? (
                setup
              ) : (
                <p>Waiting for Game Master</p>
              )
            ) : (
              <>
                <small>
                  {v.rehearsal ? 'Rehearsal' : 'Official'} · {v.title} · Round {v.round} / {v.rounds} ·
                  Virtual coins only
                </small>
                <h2>
                  {v.stage} {v.remaining !== null ? '· Paused ' : ''}
                  {left !== null && left >= 0 && Math.ceil(left / 1000) + 's'}
                </h2>
                {!v.challenge&&v.headcount&&<p>{v.category} · {v.headcount} agents per squad</p>}
                {v.challenge && (
                  <div className="bet-brief">
                    {v.challenge.image && <img src={v.challenge.image} alt="Challenge" />}
                    <strong>
                      {v.challenge.category && v.challenge.category + ' / '}
                      {v.challenge.title}
                    </strong>
                    <p>
                      {v.challenge.description} {v.challenge.instructions}
                    </p>
                    <p>
                      {v.challenge.criteria} · {v.challenge.test.method} · {v.rules?.duration}s · Return
                      ×{v.rules?.multiplier} / failure costs {v.rules?.loss}% of wager
                      {v.brackets&&' · Match predicted range'}
                      {!v.brackets&&v.challenge.test.method === 'NUMERIC' &&
                        ' / ' +
                          v.challenge.test.comparison +
                          ' ' +
                          v.challenge.test.target +
                          (v.challenge.test.comparison === 'RANGE'
                            ? ' to ' + v.challenge.test.upper
                            : '')}
                      {!v.brackets&&v.challenge.test.method === 'QUIZ' &&
                        ' / Each representative needs ' +
                          v.challenge.test.pass +
                          (v.challenge.test.metric === 'POINTS' ? ' points' : '%')}
                    </p>
                  </div>
                )}
                {admin ? (
                  v.stage === 'DRAFT' ? (
                    <>
                      {setup}
                      <button className="secondary" onClick={() => send('end')}>
                        Discard draft
                      </button>
                    </>
                  ) : (
                    <Controls key={v.attempt} v={v} send={send} />
                  )
                ) : (
                  !display && (
                    <fieldset disabled={v.remaining !== null || left === 0}>
                      <Player key={v.attempt + v.stage + own?.version} v={v} send={send} />
                    </fieldset>
                  )
                )}
                {v.teams.length > 0 && (
                  <>
                    {v.stage === 'COMPLETE' && (
                      <h3>
                        First place ·{' '}
                        {v.teams
                          .filter((t) => t.rank === 1)
                          .map((t) => t.name)
                          .join(' / ')}
                      </h3>
                    )}
                    {v.teams.some((t) => t.wager !== undefined) && (
                      <p>
                        Visible wagers · {coins(v.teams.reduce((n, t) => n + (t.wager ?? 0), 0))} coins
                      </p>
                    )}
                    <small>
                      Squad standings · {v.teams.filter((t) => t.selected).length} selected ·{' '}
                      {v.teams.filter((t) => t.committed).length} wagers{' '}
                      {display && pages > 1 && ' · Page ' + (page + 1) + ' / ' + pages}
                    </small>
                    <div key={v.stage + page} className="bet-list">
                      {rows?.map((t) => (
                        <div key={t.id} className="bet-line" style={{ borderLeftColor: t.color }}>
                          <strong>
                            #{t.rank} {t.name}
                          </strong>
                          <span>
                            {t.skip
                              ? 'Skipped'
                              : t.people.length
                                ? t.people.map((a) => (
                                    <span key={a.id}>
                                      {p?.portraits && <Avatar name={a.name} src={a.avatar} />}
                                      {a.name}
                                      {v.stage === 'SELECTING' &&
                                      v.rules?.confirmRep &&
                                      t.accepted &&
                                      !t.accepted.includes(a.id)
                                        ? ' (pending) '
                                        : ' '}
                                    </span>
                                  ))
                                : t.selected
                                  ? 'Selected'
                                  : 'Waiting'}
                          </span>
                          <span>
                            {t.wager !== undefined
                              ? 'Wager ' +
                                (t.prediction?t.prediction+' · ':'')+coins(t.wager) +
                                ' (' +
                                ((t.previous ?? t.balance)
                                  ? (100 * t.wager) / (t.previous ?? t.balance)
                                  : 0
                                ).toFixed(1) +
                                '%)'
                              : t.committed
                                ? 'Sealed'
                                : ''}{' '}
                            {v.stage === 'RUNNING' &&
                              v.challenge?.test.method === 'QUIZ' &&
                              t.done + ' submitted'}
                          </span>
                          <span>
                            {t.held !== undefined &&
                              t.held > 0 &&
                              'Free ' + coins(t.balance - t.held) + ' '}
                            {t.result}{' '}
                            {t.change !== undefined &&
                              t.change !== 0 &&
                              (t.change > 0 ? '+' : '') + coins(t.change)}
                          </span>
                          <strong>
                            {v.settled && t.previous !== undefined && (
                              <small>
                                #{t.priorRank} · {coins(t.previous)} →{' '}
                              </small>
                            )}
                            {coins(t.balance)}{' '}
                            {v.stage === 'COMPLETE' &&
                              ' · ' +
                                t.wins +
                                'W ' +
                                t.losses +
                                'L · net ' +
                                coins(t.balance - v.starting) +
                                ' · ' +
                                t.played +
                                ' appearances'}
                          </strong>
                        </div>
                      ))}
                    </div>
                  </>
                )}
                {admin && v.stage === 'COMPLETE' && (
                  <details>
                    <summary>Duplicate into a new session</summary>
                    {setup}
                  </details>
                )}
              </>
            )}
          </fieldset>
          {admin && v && <Report url={url} id={v.id} />}
        </>
      )}
    </section>
  );
}
