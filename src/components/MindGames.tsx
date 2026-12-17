'use client';
import { GameHeader } from './GameChrome';
import { Report } from './GameOptions';
import { useEffect, useRef, useState } from 'react';
import type { Agent, Bubble, View } from '@/lib/mind-games';
import { Avatar } from './Avatar';
import { MindConsole, type Command } from './MindConsole';
import { MindDisplay, Portraits, Ranking, Timer, Winners, SetTable } from './MindDisplay';

type Audience = 'admin' | 'player' | 'display';
type Snapshot = {
  blocked?: boolean;
  key: string;
  now: number;
  view?: View;
  available?: Agent[];
  submitted?: number;
  bubbles?: Bubble[];
  own?: string;
};
function Player({ v, send, offset }: { v: View; send: Command; offset: number }) {
  const [text, set] = useState('');
  const me = v.roster.find((a) => a.id === v.me),
    complete = v.phase === 'COMPLETE';
  const [clock, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const canAnswer =
    me &&
    !me.out &&
    (!v.playoff || v.playoff.includes(me.team)) &&
    v.phase === 'ANSWERING' &&
    (!v.own || v.rules?.revise) &&
    (!v.starts || clock + offset >= v.starts);
  if(v.phase==='LOBBY'&&v.voluntary)return <div className="gc-task" style={{textAlign:'center',padding:'1.5rem',display:'grid',gap:'1rem'}}>
    <h2>Don't Think Like Me</h2>
    <p>{v.lobbyCount??0} agents joined</p>
    {v.lobbyJoined?<><h3 role="status">✓ You're in!</h3><p>Wait for the Game Master to start. Keep this screen open.</p></>:v.lobbyEligible?<><p>Pick an answer different from the Game Master's. Don't get eliminated!</p><button type="button" className="lg gc-submit" onClick={()=>send('join')}>Join game</button></>:<p>You are not eligible to join this session.</p>}
  </div>;
  if(v.voluntary&&!me)return <div className="gc-task"><h2>Lobby closed</h2><p>The game has started. You can join the next new session.</p></div>;
  return (
    <>
      <GameHeader mode="mind" title={v.title} phase={v.phase} rehearsal={v.rehearsal} round={v.round} rounds={v.rounds} set={(v.priorSets?.length??0)+1} sets={v.sets??1} audience="player"/>
      {me ? (
        <div className="mg-row gc-identity" style={{borderInlineStartColor:me.color}}>
          <Avatar name={me.name} src={me.avatar} />
          <strong>{me.name}</strong>
          <span>{me.squad}</span>
        </div>
      ) : (
        <p>
          {v.phase === 'LOBBY'
            ? 'Waiting for roster confirmation.'
            : 'You are not on this session roster.'}
        </p>
      )}
      {me?.out && (
        <p className="mg-out">
          Spectator · {me.reason} in round {me.out}
        </p>
      )}
      {complete ? (
        (v.sets??1)>1?<SetTable v={v}/>:<Winners v={v} />
      ) : null}
      <div className="gc-task gc-mind-question"><span className="gc-kicker">Current directive</span>
      {v.questionTitle && <strong>{v.questionTitle}</strong>}
      {v.instructions && <p>{v.instructions}</p>}
      {v.image && <img className="game-image" alt="Question" src={v.image} />}
      {v.prompt ? <h2>{v.prompt}</h2> : !complete && <h2>Waiting for Game Master</h2>}
      <Timer v={v} offset={offset} /></div>
      {canAnswer && (
        <form className="gc-task"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) void send('submit', { answer: text });
          }}
        >
          {v.voluntary&&v.choices?.length ? (
            <fieldset className="gc-choice-group"><legend>Tap an answer to submit</legend><div className="gc-choice-grid">{v.choices.map(x=><button type="button" key={x} className="lg secondary" style={{minHeight:'3.25rem',whiteSpace:'normal'}} onClick={()=>{set(x);void send('submit',{answer:x});}}>{x}</button>)}</div></fieldset>
          ) : v.choices?.length ? (
              <fieldset className="gc-choice-group"><legend>Choose your answer</legend><p className="gc-help">Pick one option, then submit before the round closes.</p><div className="gc-choice-grid">{v.choices.map((x,i)=>(<label className="gc-choice" key={x}><input type="radio" required name="mind-answer" value={x} checked={text===x} onChange={()=>set(x)}/><span className="gc-choice-index">{String(i+1).padStart(2,'0')}</span><strong>{x}</strong></label>))}</div></fieldset>
            ) : (
              <label>Your answer<input
                required
                maxLength={v.rules?.length ?? 80}
                autoComplete="off"
                enterKeyHint="send"
                value={text}
                onChange={(e) => set(e.target.value)}
              /></label>
            )}
          {!(v.voluntary&&v.choices?.length)&&<button className="lg gc-submit" disabled={!text.trim()}>
            {v.own ? 'Revise answer' : 'Submit answer'}
          </button>}
        </form>
      )}
      {v.own && (
        <p role="status" className="gc-receipt">
          Answer accepted · <strong>{v.own}</strong>
        </p>
      )}
      {v.phase === 'QUESTION' && (v.rules?.liveHost ? <>
        <p role="status">Waiting for the host to lock their answer…</p>
        {me&&!me.out&&!!v.choices?.length&&<div className="gc-choice-grid">{v.choices.map(x=><button type="button" className="lg secondary" key={x} disabled style={{minHeight:'3.25rem',whiteSpace:'normal'}}>{x}</button>)}</div>}
      </> : <p>Wait for the countdown.</p>)}
      {['LOCKED', 'LABELS', 'HOST'].includes(v.phase) && <p>Submissions closed. Waiting for results.</p>}
      {v.host && <h3>Host answer · {v.host}</h3>}
      {v.finalized && me && !me.out && (
        <p role="status">{complete ? 'Final survivor' : 'Survived · Cleared for the next mission'}</p>
      )}
      <div className="mg-row">
        {v.bubbles
          .filter((b) => b.label)
          .map((b) => (
            <small className={b.match ? 'mg-out' : ''} key={b.id}>
              {b.label} × {b.count}
            </small>
          ))}
      </div>
      <Ranking game={v} />
      {me && (
        <details>
          <summary>Surviving teammates</summary>
          <Portraits people={v.roster.filter((a) => a.team === me.team && !a.out)} />
        </details>
      )}
      {complete && <Portraits people={v.roster.filter((a) => !a.out)} />}
    </>
  );
}
export function MindGames({ eventId, audience, setupOnly=false }: { eventId: string; audience: Audience; setupOnly?: boolean }) {
  const url = '/api/events/' + eventId + '/mind-games?view=' + audience;
  const [blocked, block] = useState(false);
  const [v, set] = useState<View>(),
    [available, people] = useState<Agent[]>([]);
  const [status, sync] = useState('Connecting'),
    [error, fail] = useState(''),
    [offset, time] = useState(0),
    [busy, wait] = useState(false);
  const refresh = useRef<() => void>(() => {}),
    pending = useRef(false);
  useEffect(() => {
    let stopped = false,
      known = '',
      failures = 0,
      timer: ReturnType<typeof setTimeout>,
      request: AbortController | undefined;
    async function read(full = false) {
      clearTimeout(timer);
      if (stopped || document.hidden) return;
      request?.abort();
      const controller = new AbortController();
      request = controller;
      const start = Date.now();
      try {
        const res = await fetch(url + (!full && known ? '&known=' + encodeURIComponent(known) : ''), {
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9000)]),
        });
        if (stopped || controller.signal.aborted) return;
        if (res.status === 403) {
          set(undefined);
          people([]);
          known = '';
          sync('Access unavailable');
          return;
        }
        if (!res.ok) throw Error();
        const data: Snapshot = await res.json();
        if (stopped || controller.signal.aborted) return;
        time(data.now - Math.round((start + Date.now()) / 2));
        if (data.view || !known || known !== data.key || full) {
          block(!!data.blocked);
          set(data.view);
          people(data.view?.admin?.available ?? data.available ?? []);
        } else if (data.bubbles || data.own) {
          set((prev) =>
            prev
              ? {
                  ...prev,
                  submitted: data.submitted ?? prev.submitted,
                  bubbles: data.bubbles ?? prev.bubbles,
                  own: data.own ?? prev.own,
                }
              : prev,
          );
        }
        known = data.key;
        failures = 0;
        sync('Live');
      } catch {
        if (!controller.signal.aborted && !stopped) {
          failures++;
          sync('Reconnecting · last known state');
        }
      } finally {
        if (!stopped && !controller.signal.aborted)
          timer = setTimeout(
            () => void read(),
            Math.min(15000, (audience === 'player' ? 2500 : 1400) * 2 ** failures) + Math.random() * 350,
          );
      }
    }
    const reconnect = () => void read(true);
    refresh.current = reconnect;
    void read();
    window.addEventListener('online', reconnect);
    document.addEventListener('visibilitychange', reconnect);
    return () => {
      stopped = true;
      request?.abort();
      clearTimeout(timer);
      window.removeEventListener('online', reconnect);
      document.removeEventListener('visibilitychange', reconnect);
    };
  }, [url, audience]);
  const send: Command = async (action, fields = {}) => {
    if (pending.current || audience === 'display') return false;
    pending.current = true;
    wait(true);
    fail('');
    try {
      const body =
        action === 'submit'
          ? { action, id: v?.id, attempt: v?.attempt, ...fields }
          : { action, id: v?.id ?? '', revision: v?.revision ?? 0, ...fields };
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      });
      const result = await res.json();
      if (!res.ok) {
        fail(result.error || 'Request refused. Check current state.');
        if (res.status === 409) refresh.current();
        return false;
      }
      if(result.joined)set(old=>old&&old.id===v?.id?{...old,lobbyJoined:true}:old);
      if (result.accepted)
        set((old) =>
          old && old.id === v?.id && old.attempt === v?.attempt ? { ...old, own: result.accepted } : old,
        );
      refresh.current();
      return true;
    } catch {
      fail('No confirmation received. Check connection and retry.');
      refresh.current();
      return false;
    } finally {
      pending.current = false;
      wait(false);
    }
  };
  if (audience === 'display') return <MindDisplay v={v} status={status} offset={offset} />;
  return (
    <section className={`mg game-chrome ${audience==='admin'?'gc-admin':'gc-player'}`}>
      <div className="mg-row">
        <small role="status">{status}</small>
        {audience === 'admin' && !setupOnly && (
          <a
            className="button secondary"
            href={'/events/' + eventId + '/mind-games/display'}
            target="_blank"
            rel="noopener"
          >
            Open projector
          </a>
        )}
        <button className="ghost" onClick={() => refresh.current()}>
          Sync
        </button>
      </div>
      {error && (
        <p role="alert" className="mg-out">
          {error}
        </p>
      )}
      <fieldset disabled={busy} aria-busy={busy}>
        {!v && status !== 'Live' ? (
          <p>Waiting for game access…</p>
        ) : audience === 'admin' ? (
          <>
            <p><a href={`/events/${eventId}/mind-games${setupOnly?'':'/setup'}`}>{setupOnly?'Open Mind Games live operations':'Open Mind Games setup'} →</a></p>
            <MindConsole key={v?.id ?? 'new'} v={v} available={available} offset={offset} send={send} setupOnly={setupOnly} />
            {v && !setupOnly && <Report url={url} id={v.id} />}
          </>
        ) : v ? (
          <Player key={v.id + v.attempt} v={v} send={send} offset={offset} />
        ) : (
          <p>{blocked ? 'Eliminated. Spectating is disabled.' : 'Waiting for Game Master'}</p>
        )}
      </fieldset>
    </section>
  );
}
