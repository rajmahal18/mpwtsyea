'use client';
import { Cue } from './GameOptions';
import { useEffect, useRef, useState } from 'react';
import { Avatar } from './Avatar';
import { ProjectorControls } from './ProjectorControls';
import { pack } from '@/lib/mind-layout';
import {
  pageSize,
  standings, cumulative, setResult,
  winningSquads,
  type RankingInput,
  visibleAgents,
  type Agent,
  type View,
} from '@/lib/mind-games';

export function Timer({ v, offset }: { v: View; offset: number }) {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    if (!v.deadline && !v.starts) return;
    const update = () => tick(Date.now());
    update();
    const t = setInterval(update, 200);
    return () => clearInterval(t);
  }, [v.deadline, v.starts]);
  if (v.starts && v.starts > now + offset)
    return <strong>Starts in {Math.ceil((v.starts - now - offset) / 1000)}s</strong>;
  if (v.rules?.automatic === false) return v.phase === 'PAUSED' ? <strong>Paused</strong> : null;
  const seconds = Math.ceil(Math.max(0, v.remaining ?? (v.deadline ?? 0) - now - offset) / 1000);
  return v.deadline || v.remaining !== null ? (
    <strong className="mg-timer" role="timer">
      {seconds}s {v.phase === 'PAUSED' ? 'paused' : ''}
    </strong>
  ) : null;
}
export function Ranking({
  game,
  full = false,
  page = 0,
}: {
  game: RankingInput;
  full?: boolean;
  page?: number;
}) {
  const rows = standings(game);
  return (
    <ol className="mg-ranks">
      {rows.slice(page * pageSize, full ? (page + 1) * pageSize : undefined).map((t) => (
        <li key={t.id} style={{ borderLeftColor: t.color }}>
          <span>{game.completed ? '#' + t.rank : ''}</span>
          <b>{t.name}</b>
          <strong>
            {t.alive} / {t.total}
          </strong>
          {full && <small>{Math.round((t.alive * 100) / t.total)}%</small>}
          <div className="mg-segments" aria-hidden>
            {Array.from({ length: t.total }, (_, i) => (
              <i key={i} style={{ background: i < t.alive ? t.color : undefined }} />
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}
export function SetTable({v}:{v:View}){
 const sets=[...(v.priorSets??[])];
 if(v.phase==='COMPLETE'&&v.finalized)sets.push(setResult(v));
 if((v.sets??1)<2||!sets.length)return null;
 return <section><h3>{sets.length===v.sets?'Final standings':'Completed sets'} · Lowest rank sum wins</h3>
 {cumulative(sets).map(row=><div key={row.id} style={{overflowWrap:'anywhere',paddingBlock:4}}>
 <b>#{row.rank} {row.name}</b> · {row.ranks.map((rank,i)=>'S'+(i+1)+' #'+rank).join(' + ')} = <strong>{row.sum}</strong></div>)}</section>;
}

export function Portraits({ people, show = true }: { people: Agent[]; show?: boolean }) {
  return (
    <div className="mg-portraits">
      {people.map((a) => (
        <div key={a.id} style={{ borderLeftColor: a.color }}>
          {show && <Avatar name={a.name} src={a.avatar} size="portrait" />}
          <div>
            <strong>{a.name}</strong>
            <div>{a.squad}</div>
            <small>{a.reason ?? 'Survived'}</small>
          </div>
        </div>
      ))}
      {!people.length && <p>No agents in this group.</p>}
    </div>
  );
}
function usePage(count: number, settings?: View['presentation']) {
  const [index, set] = useState(0);
  useEffect(() => {
    if (count <= 1 || settings?.autoPages === false) return;
    const t = setInterval(() => set((i) => i + 1), (settings?.pageSeconds ?? 6) * 1000);
    return () => clearInterval(t);
  }, [count, settings?.pageSeconds, settings?.autoPages]);
  return index % Math.max(1, count);
}
function Bubbles({ v }: { v: View }) {
  const pages = Math.ceil(v.bubbles.length / 18);
  const revealed = v.bubbles.some((b) => b.label);
  const index = usePage(revealed ? Math.ceil(v.bubbles.length / 3) : pages, v.presentation);
  const page = revealed ? Math.floor(index / 6) : index;
  const cells = pack(v.bubbles.slice(page * 18, page * 18 + 18));
  const labels = cells.filter((c) => c.label);
  const labelPage = index % 6;
  if (!cells.length)
    return <p>{v.phase === 'ANSWERING' ? 'Waiting for responses' : 'No submissions'}</p>;
  return (
    <div className="mg-cloud">
      <svg viewBox="-4 -4 968 508" role="img" aria-label="Grouped answers by frequency">
        {cells.map((c, i) => {
          const number = page * 18 + i + 1;
          const name = c.label && c.label.length <= Math.min(18, c.r / 9) ? c.label : 'A' + number;
          return (
            <g
              key={c.id}
              style={{ transform: 'translate(' + c.x + 'px,' + c.y + 'px)' }}
              className={c.match ? 'mg-match' : c.invalid ? 'mg-invalid' : ''}
            >
              <title>
                {c.label ?? 'Answer ' + number} · {c.count || ''}
              </title>
              <circle r={c.r} />
              <text
                textAnchor="middle"
                y={-3}
                fontSize={Math.min(32, c.r * 0.48, (c.r * 2.4) / name.length)}
              >
                {name}
              </text>
              <text textAnchor="middle" y={Math.min(48, c.r * 0.6)} fontSize={Math.min(48, c.r * 0.6)}>
                {c.count || ''}
              </text>
            </g>
          );
        })}
      </svg>
      {pages > 1 && (
        <small>
          Group page {page + 1} / {pages} · {v.bubbles.length} groups
        </small>
      )}
      {labels.length > 0 && (
        <div className="mg-legend">
          {labels.slice(labelPage * 3, labelPage * 3 + 3).map((c) => (
            <span key={c.id}>
              A{v.bubbles.findIndex((b) => b.id === c.id) + 1} · {c.label} × {c.count || ''}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
function Counter({ value, from }: { value: number; from: number }) {
  const [n, set] = useState(from);
  useEffect(() => {
    if (from === value || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      set(value);
      return;
    }
    let frame = 0;
    const start = performance.now();
    function step(time: number) {
      const f = Math.min(1, (time - start) / 850);
      set(Math.round(from + (value - from) * f));
      if (f < 1) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [from, value]);
  return <>{n}</>;
}
export function Totals({ v }: { v: View }) {
  const alive = v.roster.filter((a) => !a.out).length,
    out = v.roster.length - alive;
  const lost = v.finalized ? v.roster.filter((a) => a.out === v.round).length : 0;
  const change =
    v.presentation?.motion !== false &&
    !v.presentation?.reduced &&
    v.presentation?.elimination !== false &&
    v.phase === 'REVEAL' &&
    !v.skip
      ? lost
      : 0;
  return (
    <div className="mg-totals">
      {[
        ['Started', v.roster.length, 0],
        ['Surviving', alive, change],
        ['Eliminated', out, -change],
        ['Newly out', lost, -change],
        ['Submitted', v.submitted, 0],
        ['Missing', v.prompt ? alive + lost - v.submitted : 0, 0],
      ].map(([name, n, d]) => (
        <div key={name}>
          <small>{name}</small>
          <b>
            <Counter value={Number(n)} from={Number(n) + Number(d)} />
          </b>
        </div>
      ))}
    </div>
  );
}
export function Winners({ v }: { v: View }) {
  const winners = winningSquads(v);
  return (
    <>
      <h2>
        {winners.length
          ? (winners.length > 1 ? 'Joint winners · ' : 'Winner · ') +
            winners.map((t) => t.name).join(' / ')
          : 'No finalized rounds'}
      </h2>
      <p>
        {v.completed} of {v.rounds} rounds completed
      </p>
      {v.history?.length ? (
        <small>
          {v.history.reduce((n, r) => n + r.submitted, 0)} submissions /{' '}
          {v.history.reduce((n, r) => n + r.matched, 0)} matches /{' '}
          {v.history.reduce((n, r) => n + r.invalid, 0)} invalid /{' '}
          {v.history.reduce((n, r) => n + r.missing, 0)} missing
        </small>
      ) : null}
    </>
  );
}
export function MindDisplay({ v, status, offset }: { v?: View; status: string; offset: number }) {
  const ref = useRef<HTMLElement>(null),
    debrief = v && ['RESULTS', 'COMPLETE'].includes(v.phase);
  const summary = v?.screen === 'Summary';
  const squadPage = usePage(v ? Math.ceil(standings(v).length / pageSize) : 0, v?.presentation);
  return (
    <main
      ref={ref}
      className={
        'mg mg-display game-chrome gc-projector ' +
        (v?.skip ||
        v?.presentation?.reduced ||
        v?.presentation?.motion === false ||
        (v?.phase === 'REVEAL' && !v.presentation?.elimination)
          ? 'mg-skip '
          : '') +
        (v?.phase === 'REVEAL' ? 'mg-reveal' : '')
      }
    >
      <Cue phase={v?.phase ?? ''} settings={v?.presentation} />
      <ProjectorControls target={ref} />
      <header className="gc-projector-top">
        <small>
          {v?.rehearsal ? 'REHEARSAL' : 'OPERATION'} / {v?.title ?? 'Mind Games'} · {status}
        </small>
        {v && (
          <span>
            Set {(v.priorSets?.length??0)+1} / {v.sets??1} · Round {v.round} / {v.rounds} · {v.active ? v.phase : 'INACTIVE'}
          </span>
        )}
      </header>
      {!v ? (
        <h1>Waiting for Game Master</h1>
      ) : (
        <>
          <Totals v={v} />
          <div className="mg-stage">
            <section>
              {v.phase === 'COMPLETE' ? (
                (v.sets??1)>1?<SetTable v={v}/>:<Winners v={v} />
              ) : (
                <h1>{debrief ? 'Mission Debrief' : (v.prompt ?? 'Don’t think like me')}</h1>
              )}
              {v.image && <img className="game-image" alt="Question" src={v.image} />}
              {v.instructions && <small>{v.instructions}</small>}
              {v.phase==='QUESTION'&&v.rules?.liveHost&&!!v.choices?.length&&<div className="gc-choice-grid">{v.choices.map(x=><div className="gc-choice" key={x}><strong>{x}</strong></div>)}</div>}
              <Timer v={v} offset={offset} />
              {v.host && (
                <h2 className="mg-host">
                  Host · {v.host} {!v.bubbles.some((b) => b.match) && ' · No matches'}
                </h2>
              )}
              {!summary && v.screen !== 'Standings' ? (
                <>
                  <small>
                    {v.screen} · Page {v.page + 1}
                  </small>
                  <Portraits
                    show={v.presentation?.portraits}
                    people={visibleAgents(v).slice(v.page * pageSize, (v.page + 1) * pageSize)}
                  />
                </>
              ) : v.screen === 'Standings' ? (
                <Ranking game={v} full page={v.page} />
              ) : debrief ? (
                <Ranking game={v} full page={squadPage} />
              ) : ['LOBBY', 'QUESTION', 'READY'].includes(v.phase) ? (
                <p>{v.phase==='LOBBY'&&v.voluntary?('Join on your phone · '+(v.lobbyCount??0)+' agents joined'):v.phase === 'QUESTION' ? (v.rules?.liveHost?'Waiting for host answer':'Stand by for countdown') : 'Waiting for Game Master'}</p>
              ) : v.presentation?.bubbles === false &&
                ['ANSWERING', 'PAUSED', 'LOCKED'].includes(v.phase) ? (
                <p>Responses hidden</p>
              ) : (
                <Bubbles key={v.attempt} v={v} />
              )}
            </section>
            <aside>
              {debrief && summary ? (
                <Survivors v={v} />
              ) : !debrief && v.presentation?.tracker === false ? (
                <p>{v.choices?.join(' / ')}</p>
              ) : (
                <>
                  <small>Squad survival</small>
                  <Ranking game={v} full page={squadPage} />
                </>
              )}
            </aside>
          </div>
        </>
      )}
    </main>
  );
}
function Survivors({ v }: { v: View }) {
  const agents = v.roster.filter((a) => !a.out),
    page = usePage(Math.ceil(agents.length / 5), v.presentation);
  return (
    <>
      <small>Survivors · {agents.length}</small>
      <Portraits show={v.presentation?.portraits} people={agents.slice(page * 5, page * 5 + 5)} />
    </>
  );
}
