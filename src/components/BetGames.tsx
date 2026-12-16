'use client';
import { useEffect, useState, useRef } from 'react';
import { eligibleRep, limitsFor, payout, newBet, newChallenge, type Team } from '@/lib/bet';
import { stages, timed } from '@/lib/bet-game';
import { presentation } from '@/lib/game-options';
import type { BetView, BetSnapshot } from '@/lib/bet-view';
import { GameHeader, GameMetrics } from './GameChrome';
import {missionCredit} from '@/lib/build-bet';
import { BuildBetDepot } from './BuildBetDepot';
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
    <fieldset className="gc-task">
      <legend>Deploy your agents · {ids.length} / {r.reps}</legend>
      <p className="gc-help">Select the required agents, then confirm your lineup.</p>
      <div className="game-options gc-picks">
        {t.members?.filter(p=>!p.excluded).map((p) => (
          <label className="game-check gc-choice" key={p.id}>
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
    l = limitsFor(r, t.balance, Math.max(1,t.opening??v.starting), t.exception);
  const [prediction,predict]=useState(t.prediction??'');
  const [amount, set] = useState(t.wager ?? l.min);
  if (!l.enabled) return <p>Wager unavailable · {l.policy}</p>;
  const validAmount = Number.isSafeInteger(amount) &&
    amount >= l.min &&
    amount <= l.max &&
    (l.policy === 'ALL_IN' || amount % r.increment === 0);
  const ok = validAmount && (!v.brackets || v.brackets.includes(prediction));
  return (
    <form className="gc-task gc-wager"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok && (!r.confirmBet || confirm('Reserve ' + coins(amount) + ' coins for this challenge?')))
          send('wager', { prediction,value: amount, confirmed: true });
      }}
    >
      <h3>Place your wager</h3>
      <GameMetrics items={[['Protected reserve',coins(r.reserve??0)],['Minimum wager',coins(l.min)],['Maximum wager',coins(l.max)]]}/>
      {v.brackets&&<fieldset className="gc-choice-group"><legend>01 / Predict the performance</legend><p className="gc-help">Pick the range you expect your agents to achieve.</p><div className="gc-choice-grid">{v.brackets.map((x,i)=><label className="gc-choice" key={x}><input type="radio" name="bet-prediction" required checked={prediction===x} value={x} onChange={()=>predict(x)}/><span className="gc-choice-index">{String(i+1).padStart(2,'0')}</span><strong>{x}</strong></label>)}</div></fieldset>}
      <label>
        {v.brackets?'02 / ':''}Wager amount (coins) · increment {r.increment}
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
        value={validAmount ? amount : l.min}
        onChange={(e) => set(Number(e.target.value))}
      />
      <small>Quick amounts · percentages of bankroll, capped at the permitted maximum</small>
      <div className="mg-row gc-quick">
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
      {validAmount ? <>
        <p className="gc-help">{t.balance ? ((amount / t.balance) * 100).toFixed(1) : 0}% of balance wagered · Gross return ×{r.multiplier}</p>
        <div className="gc-outcomes"><div><small>If successful</small><strong>{coins(payout(r,t.balance,amount,'PASS'))}</strong></div><div><small>If unsuccessful</small><strong>{coins(payout(r,t.balance,amount,'FAIL'))}</strong></div></div>
      </> : <p role="status">Enter an amount within the allowed range and increment.</p>}
      {!prediction&&v.brackets&&<p className="gc-help">Choose a performance range before confirming.</p>}
      <button className="gc-submit" disabled={!ok}>Confirm wager{validAmount?' · '+coins(amount):''}</button>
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
      <div className="gc-bank" style={{borderInlineStartColor:t.color}}>
        <small>{t.name} / {v.captain ? 'Commander' : selected ? 'Representative' : 'Squad member'}</small>
        <span className="gc-kicker">Squad bankroll</span><strong>{coins(t.balance)}</strong><small>Virtual coins</small>
        <GameMetrics items={[["Available (before round limits)",coins(t.balance-(t.held??0))],["Wager held",coins(t.held??0)]]}/>
      </div>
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
        <form className="gc-task gc-quiz"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (confirm('Submit final answers?'))
              send('submit', { response: v.quiz!.map((_, i) => Number(f.get(String(i)))) });
          }}
        >
          <h3>Challenge assessment</h3><p className="gc-help">Choose one answer for each question. Submit when complete.</p>
          {v.quiz.map((q) => (
            <fieldset className="gc-question" key={q.index}>
              <legend>
                {q.text} · {q.points} pts
              </legend>
              {q.image && <img alt="Question" src={q.image} />}
              {q.options.map((o) => (
                <label className="game-check gc-choice" key={o.index}>
                  <input type="radio" required name={String(q.index)} value={o.index} />
                  <span className="gc-choice-index">{String.fromCharCode(65+q.options.indexOf(o))}</span><strong>{o.text}</strong>
                </label>
              ))}
            </fieldset>
          ))}
          <button className="gc-submit">Submit assessment</button>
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
  const [minimum,setMinimum]=useState<number|''>('');
  const integrated=v.config?.session.integrated;
  const minAvailable=Math.min(...v.teams.filter(t=>!t.skip).map(t=>Math.max(0,t.balance-(v.rules?.reserve??0))));
  return (
    <>
      {integrated&&v.stage==='READY'&&<fieldset><legend>Round {v.round} agent rotation</legend><p>All unused eligible agents must play before reuse. If there are too few unused agents for this round, explicitly allow crossing the rotation boundary.</p><label><input type="checkbox" checked={!!v.config?.challenges[v.round-1]?.override.rotationCross} onChange={e=>send('rotationPolicy',{allow:e.target.checked})}/> Allow repeats only alongside all remaining unused agents</label></fieldset>}
      {integrated&&v.stage==='REVEALED'&&<fieldset className="gc-task"><legend>Round {v.round} wager rules</legend>
        <label>Minimum wager this round<input type="number" min={1} step={1} value={minimum} onChange={e=>setMinimum(e.target.value===''?'':e.target.valueAsNumber)}/></label>
        <p>Protected reserve: {coins(v.rules?.reserve??0)} coins per squad</p>
        <div className="gc-wallets gc-wager-preview">{v.teams.filter(t=>!t.skip).map(t=>{const max=Math.max(0,t.balance-(v.rules?.reserve??0));return <div key={t.id} data-blocked={Number(minimum)>max}><small>{t.name}</small><strong>{coins(max)}</strong><small>Maximum · {coins(t.balance)} balance</small>{Number(minimum)>max&&<small className="gc-warning">Below round minimum</small>}</div>})}</div>
        {Number(minimum)>minAvailable&&<p role="alert">At least one squad cannot meet this minimum.</p>}
      </fieldset>}
      <div className="gc-command"><span className="gc-kicker">Game Master / available actions</span><div className="mg-row">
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
                (x === 'finalize' && v.teams.some((t) => !t.skip && t.result === 'PENDING')) || (x==='open'&&integrated&&(!Number.isSafeInteger(minimum)||Number(minimum)<1||Number(minimum)>minAvailable))
              }
              className={['revise', 'undo', 'finish'].includes(x) ? 'secondary' : 'gc-primary'}
              onClick={() => send(x,x==='open'&&integrated?{minimum}:undefined)}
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
      </div></div>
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
                {!integrated && v.stage === 'WAGERING' &&
                  limitsFor(v.rules!, t.balance, Math.max(1,t.opening??v.starting)).policy === 'ADMIN' &&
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
  bridgeOnly=false,
  setupOnly=false,
}: {
  eventId: string;
  bridgeOnly?:boolean;
  setupOnly?:boolean;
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
                team: own?.id??v?.teamId,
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
      key={(v?.id ?? 'new') + ':' + (v?.configRevision??0)}
      v={v}
      people={v?.roster ?? snap?.roster ?? []}
      judges={v?.judges ?? snap?.judges}
      send={send}
      separateStart={admin && v?.stage === 'DRAFT'}
    />
  );
  if(bridgeOnly)return <section className="mg bet game-chrome gc-depot-screen">
    {offline&&<p role="alert">Disconnected · Retrying</p>}{error&&<p role="alert">{error}</p>}
    {!snap?<p>Synchronizing…</p>:<>{!snap.active&&<p>Activate Bridge Building or BOYA in Mission Control to make changes.</p>}
    <fieldset disabled={busy||offline||!snap.active}>
    {v&&v.config?.session.integrated===false&&v.stage!=='COMPLETE'?<p>An unrelated BET session is active. Finish it before creating an integrated mission.</p>:v&&!(v.config?.session.integrated===false&&v.stage==='COMPLETE')?<BuildBetDepot v={v} send={send} admin={admin} busy={busy||offline} setupOnly={setupOnly}/>:admin&&setupOnly?<><h2>Prepare the Supply Depot</h2><p>Create a shared official mission with seven squad wallets. BOYA challenges can be configured later.</p><button type="button" onClick={()=>{if(!confirm('Create the official Build and Bet mission?'))return;const config=newBet();send('create',{config:{...config,title:'Mission: Build and Bet',rehearsal:false,selected:(v?.roster??snap.roster??[]).map(p=>p.id),session:{...config.session,integrated:true,starting:1000000,rounds:8},challenges:Array.from({length:8},newChallenge)}});}}>Create official mission</button></>:<p>Waiting for the organizer to initialize the depot.</p>}
    </fieldset>{admin&&<p><a href={`/events/${eventId}/bridge-building${setupOnly?"":"/setup"}`}>{setupOnly?"Open live depot":"Open depot setup"} →</a> · <a href={`/events/${eventId}/bet-agent${setupOnly?"/setup":""}`}>BOYA →</a> · <a href={`/events/${eventId}`}>Mission Control</a></p>}{admin&&!setupOnly&&v&&<Report url={url} id={v.id}/>}</>}
  </section>;
  if(admin&&setupOnly)return <section className="mg bet game-chrome gc-admin">
    {offline&&<p role="alert">Disconnected · Retrying</p>}{error&&<p role="alert">{error}</p>}
    <p><a href={`/events/${eventId}/bet-agent`}>Open BOYA live operations →</a> · Save settings before leaving this page.</p>
    {!snap?<p>Synchronizing…</p>:<>{!snap.active&&<p>Activate Bridge Building or BOYA in Mission Control to make changes.</p>}
    <fieldset disabled={busy||offline||!snap.active}>
    {!v||v.stage==='DRAFT'||v.stage==='COMPLETE'?<>{setup}{v?.stage==='DRAFT'&&snap.mode!=='BRIDGE'&&<button className="secondary" onClick={()=>send('end')}>Discard draft</button>}</>:<p>Configuration locked while the session is running.</p>}
    </fieldset></>}
  </section>;
  return (
    <section
      ref={ref}
      className={
        'mg bet game-chrome ' + (admin ? 'gc-admin ' : display ? 'gc-projector ' : 'gc-player ') +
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
          {(!snap.active||snap.mode==='BRIDGE') && <p>Standby · Activate Bet on Your Agent in event modes.{snap.mode==='BRIDGE'&&admin&&<> <a href={`/events/${eventId}/bridge-building`}>Open Supply Depot</a></>}</p>}
          {admin && (
            <a target="_blank" rel="noreferrer" href={'/events/' + eventId + '/bet-agent/display'}>
              Open projector ↗
            </a>
          )}
          <fieldset disabled={busy || offline || !snap.active || snap.mode==='BRIDGE'}>
            {!v ? (
              admin ? (
                <p>No session configured. <a href={`/events/${eventId}/bet-agent/setup`}>Open BOYA setup →</a></p>
              ) : (
                <p>Waiting for Game Master</p>
              )
            ) : (
              <>
                <GameHeader mode="bet" title={v.title} phase={v.stage} rehearsal={v.rehearsal} round={v.round} rounds={v.rounds} audience={audience} paused={v.remaining!==null} timer={left!==null&&left>=0?Math.ceil(left/1000):undefined}/>
                {admin&&v.stage!=='DRAFT'&&<><GameMetrics items={[["Squads",String(v.teams.length)],["Lineups selected",`${v.teams.filter(t=>t.selected).length}/${v.teams.length}`],["Wagers submitted",`${v.teams.filter(t=>t.committed).length}/${v.teams.length}`],["Total current balances",coins(v.teams.reduce((n,t)=>n+t.balance,0))]]}/>
                {v.stage!=='COMPLETE'&&<details className="gc-readiness" open={v.stage==='SELECTING'||v.stage==='WAGERING'}><summary>Squad readiness · live status</summary><div className="gc-ready-grid">{v.teams.map(t=><div key={t.id} style={{borderInlineStartColor:t.color}}><strong>{t.name}</strong><span>{t.skip?'Sitting out':t.selected?'Lineup selected':'Lineup pending'}</span><span>{t.skip?'Not wagering':t.committed?'Wager submitted':'Wager pending'}</span></div>)}</div></details>}</>}
                {!v.challenge&&v.headcount&&<p>{v.category} · {v.headcount} agents per squad</p>}
                {v.challenge && (!admin||v.stage!=='DRAFT') && (
                  <div className="bet-brief gc-task"><span className="gc-kicker">Challenge directive</span>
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
                {admin&&v.config?.session.integrated&&<p><a href={`/events/${eventId}/bridge-building`}>Supply Depot / Bridge placements →</a> · {v.depot?.phase==='LOCKED'?'Opening balances finalized':'Finalize procurement before starting BOYA'}</p>}
                {admin ? (
                  v.stage === 'DRAFT' ? (
                    <>
                      <p><a href={`/events/${eventId}/bet-agent/setup`}>Edit BOYA configuration →</a></p>
                      <div className="gc-workspace-panel">
                        <div className="gc-command"><span className="gc-kicker">Before starting BOYA</span>
                          <p>{v.config?.session.rounds} rounds configured · {v.config?.selected.length} roster entries</p>
                          {v.config?.session.integrated&&v.depot?.phase!=='LOCKED'&&<p>Finalize procurement balances first.</p>}
                          {v.config?.session.integrated&&v.config.challenges.slice(0,v.config.session.rounds).some(c=>!c.brackets)&&<p>Complete the pending prediction brackets in Event setup.</p>}
                          <button type="button" disabled={(v.config?.session.integrated&&(v.depot?.phase!=='LOCKED'||v.config.challenges.length<v.config.session.rounds||v.config.challenges.slice(0,v.config.session.rounds).some(c=>!c.brackets)))} onClick={()=>confirm('Lock saved settings and start this session? Unsaved edits on other pages are not included.')&&send('start')}>Start session</button>
                        </div>
                        <h3>Round readiness</h3>
                        <div className="gc-ready-grid">{v.config?.challenges.slice(0,v.config.session.rounds).map((c,i)=><div key={i}><strong>{i+1}. {c.category||'Category pending'}</strong><span>{c.title||'Challenge pending'}</span><span>{c.override.reps??v.config?.rules.reps} agents · {c.brackets||'Prediction brackets pending'}</span></div>)}</div>
                      </div>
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
                    <h3 className="gc-section-title">Squad standings</h3><small>
                      Live board · {v.teams.filter((t) => t.selected).length} selected ·{' '}
                      {v.teams.filter((t) => t.committed).length} wagers{' '}
                      {display && pages > 1 && ' · Page ' + (page + 1) + ' / ' + pages}
                    </small>
                    <div key={v.stage + page} className="bet-list">
                      {rows?.map((t) => (
                        <div key={t.id} className="bet-line" style={{ borderLeftColor: t.color }}>
                          <strong className="gc-team-name">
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
                          <strong className="gc-team-balance">
                            {v.settled && t.previous !== undefined && (
                              <small>
                                #{t.priorRank} · {coins(t.previous)} →{' '}
                              </small>
                            )}
                            {coins(t.balance)}
                            {v.stage === 'COMPLETE' && <small>{t.wins}W {t.losses}L · net {coins(t.balance-(t.opening??v.starting))} · {t.played} appearances</small>}
                          </strong>
                        </div>
                      ))}
                    </div>
                  </>
                )}
                {admin&&v.finalPlacements&&<FinalPlacements key={JSON.stringify(v.finalPlacements)} v={v} send={send}/>}
                {admin && v.stage === 'COMPLETE' && (
                  <details>
                    <summary>Prepare another session</summary>
                    <a href={`/events/${eventId}/bet-agent/setup`}>Open BOYA setup →</a>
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

function FinalPlacements({v,send}:{v:BetView;send:Send}){
 const [ranks,setRanks]=useState(v.finalPlacements??{});
 const missing=v.teams.some(t=>!ranks[t.id]);
 const duplicates=new Set(Object.values(ranks)).size!==Object.values(ranks).length;
 return <details open={missing}><summary>Official BOYA placements · {missing?'Resolve tied balances':'Complete'}</summary><p>Placements follow final bankroll. Resolve only equal-balance ties; points flow automatically to the championship.</p>{v.teams.map(t=>{const first=1+v.teams.filter(x=>x.balance>t.balance).length,last=v.teams.filter(x=>x.balance>=t.balance).length;return <div key={t.id} className="gc-rank-entry"><label>{t.name} · {coins(t.balance)}<select value={ranks[t.id]??''} disabled={first===last} onChange={e=>setRanks(old=>{const next={...old};if(e.target.value)next[t.id]=Number(e.target.value);else delete next[t.id];return next;})}><option value="">Pending</option>{Array.from({length:last-first+1},(_,i)=>first+i).map(rank=><option key={rank} value={rank} disabled={Object.entries(ranks).some(([id,r])=>id!==t.id&&r===rank)}>Place {rank} · {missionCredit(rank)} pts</option>)}</select></label><strong>{ranks[t.id]?missionCredit(ranks[t.id])+' pts':'Pending'}</strong></div>;})}<button type="button" disabled={duplicates||missing} onClick={()=>confirm('Save official BOYA placements?')&&send('betPlacements',{placements:ranks})}>Save official placements</button></details>;
}
