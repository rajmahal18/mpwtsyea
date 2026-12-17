'use client';
import { GameHeader } from './GameChrome';
import {SetTable} from './MindDisplay';
import { mindRules, mindDisplay, roundRules } from '@/lib/mind-games';
import { fields } from '@/lib/game-options';
import { OptionsForm } from './GameOptions';
import { useState } from 'react';
import { csvDocument, safeExportFilename } from '@/lib/csv-export';
import {
  pageSize,
  screens,
  standings,
  standingRows,
  transitions,
  visibleAgents,
  type Agent,
  type Config,
  type View,
} from '@/lib/mind-games';
import { Portraits, Ranking, Timer, Totals, Winners } from './MindDisplay';
import { Avatar } from './Avatar';

export type Command = (action: string, fields?: Record<string, unknown>) => Promise<boolean>;
type Props = { v?: View; available: Agent[]; send: Command };
const blank = () => ({ prompt: '', host: '', aliases: [] as string[] });
function Setup({ v, available, send }: Props) {
  const create = !v || v.phase === 'COMPLETE',
    frozen = v?.phase === 'READY';
  const [c, set] = useState<Config>(() =>
    !create && v.admin
      ? v.admin.config
      : {
          title: 'Operation: Mind Games',
          seconds: 10,
          voluntary: true,
          rounds: 5,
          questions: [],
          selected: [],
          rehearsal: true,
        },
  );
  const [preview, show] = useState(false);
  const selected=c.voluntary&&!create?v?.admin?.config.selected??[]:c.selected;
  const roster = frozen ? v!.roster : available.filter((a) => selected.includes(a.id));
  const previewGame = frozen ? v! : { roster, completed: 0 };
  const patch = (value: Partial<Config>) => set({ ...c, ...value });
  function move(i: number, j: number) {
    const questions = [...c.questions];
    [questions[i], questions[j]] = [questions[j], questions[i]];
    patch({ questions });
  }
  const locked = frozen ? v!.completed : 0;
  return (
    <form
      className="mg-setup"
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          create &&
          !confirm(
            'Create ' +
              (c.rehearsal ? 'a rehearsal' : 'an OFFICIAL game') +
              '? The previous session will be archived.',
          )
        )
          return;
        const reason = frozen
          ? prompt('Confirm changes to unused questions. Enter a reason.')
          : undefined;
        if (frozen && !reason) return;
        await send(create ? 'create' : 'save', { config: c, reason });
      }}
    >
      <h2>{create ? 'New session' : 'Session settings'}</h2>
      <div className="mg-row">
        <label>
          Session type
          <select
            disabled={!create}
            value={c.rehearsal ? 'test' : 'official'}
            onChange={(e) => patch({ rehearsal: e.target.value === 'test' })}
          >
            <option value="test">Rehearsal</option>
            <option value="official">Official</option>
          </select>
        </label>
        <label>
          Title
          <input
            required
            maxLength={100}
            value={c.title}
            onChange={(e) => patch({ title: e.target.value })}
          />
        </label>
        <label>
          Sets
          <input type="number" min={1} max={50} disabled={frozen} value={c.sets??1} onChange={e=>patch({sets:+e.target.value})}/>
        </label>
        <label>
          Rounds per set
          <input
            type="number"
            min={locked + 1}
            max={30}
            disabled={frozen}
            value={c.rounds}
            onChange={(e) => patch({ rounds: +e.target.value })}
          />
        </label>
        <label>
          Seconds
          <input
            type="number"
            min={5}
            max={600}
            disabled={frozen}
            value={c.seconds}
            onChange={(e) => patch({ seconds: +e.target.value })}
          />
        </label>
      </div>
      {create&&<label className="game-check"><input type="checkbox" checked={!!c.voluntary} onChange={e=>patch({voluntary:e.target.checked,selected:e.target.checked?[]:available.map(a=>a.id)})}/> Voluntary lobby (players tap Join game)</label>}
      {c.voluntary&&!frozen&&<p>{create?'Create the lobby, then participants can join on their phones.':'Players join themselves. The roster locks when you start.'} · {selected.length} joined</p>}
      <details>
        <summary>
          {roster.length} agents · {standings(previewGame).length} squads{' '}
          {frozen ? '· roster locked' : ''}
        </summary>
        <Ranking game={previewGame} />
        {!frozen && !c.voluntary && (
          <>
            <div className="mg-row">
              <button
                type="button"
                className="secondary"
                onClick={() => patch({ selected: available.map((a) => a.id) })}
              >
                Select all
              </button>
              <button type="button" className="ghost" onClick={() => patch({ selected: [] })}>
                Clear
              </button>
            </div>
            <div className="mg-choices">
              {Array.from(new Set(available.map((x) => x.team))).map((id) => {
                const list = available.filter((a) => a.team === id).map((a) => a.id);
                return (
                  <label className="game-check" key={id}>
                    <input
                      type="checkbox"
                      checked={list.every((x) => c.selected.includes(x))}
                      onChange={(e) =>
                        patch({
                          selected: [
                            ...c.selected.filter((x) => !list.includes(x)),
                            ...(e.target.checked ? list : []),
                          ],
                        })
                      }
                    />
                    All {available.find((x) => x.team === id)?.squad}
                  </label>
                );
              })}
              {available.map((a) => (
                <label key={a.id}>
                  <input
                    type="checkbox"
                    checked={c.selected.includes(a.id)}
                    onChange={(e) =>
                      patch({
                        selected: e.target.checked
                          ? [...c.selected, a.id]
                          : c.selected.filter((x) => x !== a.id),
                      })
                    }
                  />
                  {a.name} · {a.squad}
                </label>
              ))}
            </div>
          </>
        )}
        {!available.length && !frozen && <p>No active participants with squad assignments.</p>}
      </details>
      <div className="mg-row">
        <h3>
          Questions · {c.questions.length} / {c.rounds} {(c.sets??1)>1?' · Used in order across sets. Add more before publishing.':''}
        </h3>
        <button type="button" className="secondary" onClick={() => show(!preview)}>
          {preview ? 'Edit questions' : 'Preview questions'}
        </button>
      </div>

      {create && v?.admin && (
        <button type="button" onClick={() => set({ ...v.admin!.config, rehearsal: true })}>
          Duplicate previous settings
        </button>
      )}
      {!frozen && (
        <button
          type="button"
          onClick={() =>
            patch({
              seconds: 15,
              rounds: 5,
              rules: fields(mindRules),
              presentation: fields(mindDisplay),
            })
          }
        >
          Reset defaults
        </button>
      )}
      <details>
        <summary>Answer, timing, elimination and ranking</summary>
        <fieldset disabled={frozen}>
          <OptionsForm
            schema={mindRules}
            value={c.rules ?? fields(mindRules)}
            change={(rules) => patch({ rules })}
          />
        </fieldset>
      </details>
      <details>
        <summary>Projector settings</summary>
        <OptionsForm
          schema={mindDisplay}
          value={c.presentation ?? fields(mindDisplay)}
          change={(presentation) => patch({ presentation })}
        />
      </details>
      {c.questions.map((q, i) => {
        const change = (field: Partial<typeof q>) =>
          patch({ questions: c.questions.map((x, j) => (i === j ? { ...x, ...field } : x)) });
        return preview || i < locked ? (
          <p key={i}>
            {i + 1}. {q.prompt}
          </p>
        ) : (
          <fieldset key={i}>
            <legend>Question {i + 1}</legend>
            <div className="game-options">
              {(['title', 'instructions', 'image'] as const).map((k) => (
                <label key={k}>
                  {k === 'image' ? 'Image path' : k}
                  <input value={q[k] ?? ''} onChange={(e) => change({ [k]: e.target.value })} />
                </label>
              ))}
              <label>
                Seconds (default {c.seconds})
                <input
                  type="number"
                  min="5"
                  max="600"
                  value={q.seconds ?? ''}
                  onChange={(e) => change({ seconds: Number(e.target.value) || undefined })}
                />
              </label>
              <label>
                Single choice (separate with |, leave blank for text)
                <input
                  value={q.choices?.join('|') ?? ''}
                  onChange={(e) => change({ choices: e.target.value ? e.target.value.split('|') : [] })}
                />
              </label>
            </div>
            <details>
              <summary>Effective rules and overrides</summary>
              <OptionsForm
                schema={roundRules}
                inherit={c.rules ?? fields(mindRules)}
                value={q.override ?? {}}
                change={(override) => change({ override })}
              />
            </details>
            <label>
              Prompt
              <input
                required
                maxLength={240}
                value={q.prompt}
                onChange={(e) => change({ prompt: e.target.value })}
              />
            </label>
            <div className="mg-row">
              <label>
                Secret host answer
                <input
                  required
                  autoComplete="off"
                  maxLength={80}
                  value={q.host}
                  onChange={(e) => change({ host: e.target.value })}
                />
              </label>
              <label>
                Aliases, comma separated
                <input
                  autoComplete="off"
                  value={q.aliases.join(',')}
                  onChange={(e) => change({ aliases: e.target.value ? e.target.value.split(',') : [] })}
                />
              </label>
              <button
                type="button"
                className="secondary"
                disabled={i <= locked}
                onClick={() => move(i, i - 1)}
              >
                Up
              </button>
              <button
                type="button"
                className="secondary"
                disabled={i === c.questions.length - 1}
                onClick={() => move(i, i + 1)}
              >
                Down
              </button>
              <button
                type="button"
                className="ghost"
                onClick={() => {
                  if (confirm('Remove question ' + (i + 1) + '?'))
                    patch({ questions: c.questions.filter((_, j) => j !== i) });
                }}
              >
                Remove
              </button>
            </div>
          </fieldset>
        );
      })}
      <div className="mg-row">
        <button
          type="button"
          className="secondary"
          disabled={c.questions.length >= 50}
          onClick={() => {
            show(false);
            patch({ questions: [...c.questions, blank()] });
          }}
        >
          Add question
        </button>
        <button>{create ? 'Create session' : 'Save configuration'}</button>
      </div>
    </form>
  );
}
const actionNames: Record<string, string> = {
  playoff: 'Start tie-break round',
  start: 'Start game',
  publish: 'Publish question',
  open: 'Start countdown',
  pause: 'Pause',
  resume: 'Resume',
  extend: 'Add 15 seconds',
  lock: 'Lock submissions',
  labels: 'Reveal answer groups',
  host: 'Reveal host answer',
  finalize: 'Execute elimination',
  results: 'Mission Debrief',
  next: 'Prepare next round',
  finish: 'End game',
  cancel: 'Cancel round for replay',
  undo: 'Undo last elimination',
  reset: 'Reset validation',
  revise: 'Return to validation',
  excuse: 'Change individual override',
  end: 'End game early',
};
function recover(send: Command, action: string, fields?: Record<string, unknown>) {
  const reason = prompt(actionNames[action] + '? Enter the reason to confirm.');
  if (reason?.trim()) void send(action, { ...fields, reason });
}
function Validation({ v, send }: { v: View; send: Command }) {
  const { decisions, answers, excused, config } = v.admin!;
  const review = v.phase === 'LOCKED';
  const absent = v.roster.filter((a) => !a.out && !answers.some((x) => x.memberId === a.id));
  const override = (a: Agent) => (
    <button
      disabled={v.rules?.excuse === false}
      className="secondary"
      onClick={() => recover(send, 'excuse', { member: a.id })}
    >
      {excused.includes(a.id) ? 'Remove exception' : 'Excuse agent'}
    </button>
  );
  return (
    <section>
      <h2>Answer validation</h2>
      <p>
        Host · {config.questions[v.round - 1].host} ·{' '}
        {decisions.filter((d) => d.status === 'PENDING').length} unresolved
      </p>
      {!decisions.length && <p>No submissions to validate.</p>}
      {decisions.map((d) => (
        <div className="mg-group" key={d.key}>
          <div className="mg-row">
            <strong>
              {d.label} × {d.members.length}
            </strong>
            <small>{d.status}</small>
            {review && (
              <>
                {['VALID', 'INVALID', 'MATCH'].map((status) => (
                  <button
                    key={status}
                    className="secondary"
                    disabled={d.status === status}
                    onClick={() => send('review', { key: d.key, status })}
                  >
                    {status === 'MATCH' ? 'Matches host' : status === 'VALID' ? 'Valid' : 'Invalid'}
                  </button>
                ))}
                <select
                  aria-label={'Merge ' + d.label}
                  value=""
                  onChange={(e) => {
                    if (e.target.value && confirm('Merge these groups? Review the combined decision.'))
                      void send('review', { key: d.key, merge: e.target.value });
                  }}
                >
                  <option value="">Merge into…</option>
                  {decisions
                    .filter((x) => x !== d)
                    .map((x) => (
                      <option key={x.key} value={x.key}>
                        {x.label}
                      </option>
                    ))}
                </select>
              </>
            )}
          </div>
          <details>
            <summary>Original submissions</summary>
            {d.members.map((id) => {
              const a = v.roster.find((p) => p.id === id)!;
              return (
                <div key={id} className="mg-row">
                  <Avatar name={a.name} src={a.avatar} />
                  {a.name} · {a.squad} <q>{answers.find((x) => x.memberId === id)?.original}</q>
                  {review && d.status === 'INVALID' && override(a)}
                </div>
              );
            })}
          </details>
        </div>
      ))}
      {review && (
        <details>
          <summary>No submission · {absent.length}</summary>
          {absent.map((a) => (
            <div key={a.id} className="mg-row">
              {a.name} · {a.squad}
              {override(a)}
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
function Projection({ v, send }: { v: View; send: Command }) {
  const select = (screen: string, page = 0, skip = v.skip) => send('show', { screen, page, skip });
  const pages = Math.max(
    1,
    Math.ceil(
      (v.screen === 'Standings'
        ? standings(v).length
        : v.screen === 'Summary'
          ? 0
          : visibleAgents(v).length) / pageSize,
    ),
  );
  return (
    <section>
      <h2>Projector view</h2>
      <div className="mg-row">
        {screens.map((s) => (
          <button key={s} className="secondary" disabled={v.screen === s} onClick={() => select(s)}>
            {s}
          </button>
        ))}
      </div>
      <div className="mg-row">
        <button className="secondary" disabled={!v.page} onClick={() => select(v.screen, v.page - 1)}>
          Previous
        </button>
        {v.page + 1} / {pages}
        <button
          className="secondary"
          disabled={v.page + 1 >= pages}
          onClick={() => select(v.screen, v.page + 1)}
        >
          Next page
        </button>
        <button className="ghost" disabled={v.skip} onClick={() => select(v.screen, v.page, true)}>
          Skip animations
        </button>
      </div>
      {!['Summary', 'Standings'].includes(v.screen) && (
        <Portraits people={visibleAgents(v).slice(v.page * pageSize, (v.page + 1) * pageSize)} />
      )}
    </section>
  );
}
function download(v: View) {
  const csv = csvDocument(standingRows(v));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = safeExportFilename(v.title) + (v.rehearsal ? '-rehearsal' : '-official') + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function MindConsole({ v, send, available, offset, setupOnly=false }: Props & { offset: number; setupOnly?: boolean }) {
  const [tab, choose] = useState('Live');
  if(setupOnly){
    if(!v||['LOBBY','READY','COMPLETE'].includes(v.phase))return <>{!v?.active&&<p>Prepare a voluntary lobby now. Activate Mind Games in Mission Control when ready to accept joins.</p>}<p>Save configuration before leaving this page.</p><Setup key={v?.phase==='LOBBY'&&v.admin?.config.voluntary?v.id:v?.revision??'new'} v={v} available={available} send={send}/></>;
    return <p>Configuration is locked during this phase. Return to live operations.</p>;
  }
  if (!v) return <p>No session configured. Open Mind Games setup to create a session.</p>;
  const actions = transitions[v.phase] ?? [],
    d = v.admin!,
    complete = v.phase === 'COMPLETE';
  const tabs = [
    'Live',
    ...(['LOCKED', 'LABELS', 'HOST', 'REVEAL', 'RESULTS'].includes(v.phase) ? ['Validation'] : []),
    'Projection',
    'Recovery',
  ];
  const active = tabs.includes(tab) ? tab : 'Live';
  const invalid = d.decisions.filter((x) => x.status === 'INVALID').flatMap((x) => x.members).length;
  const controls = actions.filter((a) =>
    [
      'start',
      'publish',
      'open',
      'pause',
      'resume',
      'extend',
      'lock',
      'labels',
      'host',
      'finalize',
      'results',
      'next',
      'finish',
    ].includes(a) && !(v.rules?.liveHost && a==='open'),
  );
  return (
    <>
      <GameHeader mode="mind" title={v.title} phase={v.phase} rehearsal={v.rehearsal} round={v.round} rounds={v.rounds} set={(v.priorSets?.length??0)+1} sets={v.sets??1} audience="admin"/>
      <div className="mg-row gc-toolbar"><Timer v={v} offset={offset}/></div>
      {!v.active && (
        <p>Inactive. Select Operation: Mind Games in Mission Control before publishing or resuming.</p>
      )}
      <nav className="mg-tabs gc-workspace-tabs" aria-label="Mind Games workspace">
        {tabs.map((t) => (
          <button key={t} className="ghost" aria-pressed={active === t} onClick={() => choose(t)}>
            {t==='Live'?'Game controls':t}
          </button>
        ))}
      </nav>
      {(active === 'Live' || active === 'Validation') && (
        <>
          {complete ? (
            (v.sets??1)>1?<h3>Set {(v.priorSets?.length??0)+1} complete</h3>:<Winners v={v} />
          ) : (
            <h3>
              {v.prompt ?? d.config.questions[v.round - 1]?.prompt ?? 'Prepare questions in Setup'}
            </h3>
          )}
          {['LOBBY', 'READY'].includes(v.phase) && (
            <p>
              {v.rounds} rounds / {d.config.questions[v.round - 1]?.seconds ?? d.config.seconds}s /{' '}
              {v.rules?.ranking} ranking with history. Eliminate host matches{' '}
              {v.rules?.match ? 'yes' : 'no'}, missing answers {v.rules?.missing ? 'yes' : 'no'}, invalid
              answers {v.rules?.invalid ? 'yes' : 'no'}.
            </p>
          )}
          {v.phase==='LOBBY'&&d.config.voluntary&&<section className="gc-task"><h2>{d.config.selected.length} agents joined</h2><p>Ask players to tap Join game on their phones. Start closes the lobby.</p><Ranking game={{roster:d.available.filter(a=>d.config.selected.includes(a.id)),completed:0}}/></section>}
          {v.phase==='LOBBY'&&<section className="gc-task"><label className="game-check"><input type="checkbox" checked={!!v.rules?.liveHost} onChange={e=>void send('hostMode',{enabled:e.target.checked})}/> Live host answer</label><p className="gc-help">{v.rules?.liveHost?'The host chooses privately after each question is published. Submitting starts the timer.':'Use the saved host answer and start the timer manually.'}</p></section>}
          {v.phase==='READY'&&v.rules?.liveHost&&<p>Publish the question first. The host chooses privately before the timer starts.</p>}
          {v.phase==='QUESTION'&&v.rules?.liveHost&&d.config.questions[v.round-1]&&<LiveHostAnswer key={v.id+':'+v.attempt} q={d.config.questions[v.round-1]} send={send} active={v.active}/>}
          {v.phase==='READY'&&!v.rules?.liveHost&&d.config.questions[v.round-1]&&<HostAnswer key={v.id+':'+v.round+':'+(v.priorSets?.length??0)+':'+d.config.questions[v.round-1].host} q={d.config.questions[v.round-1]} send={send}/>}
          {v.host && <p>Host · {v.host}</p>}
          {(controls.length>0||complete)&&<div className="gc-command"><span className="gc-kicker">Game Master / available actions</span><div className="mg-row">
            {complete &&
              v.rules?.ties === 'PLAYOFF' &&
              standings(v).filter((t) => t.rank === 1 && t.alive).length > 1 && (
                <button onClick={() => send('playoff')}>Start tie-break round</button>
              )}
            {v.phase === 'ANSWERING' && v.rehearsal && (
              <button
                onClick={() =>
                  confirm('Fill unanswered rehearsal entries with simulated answers?') &&
                  send('simulate')
                }
              >
                Simulate answers
              </button>
            )}
            {controls
              .filter((a) => a !== 'extend' || v.rules?.automatic !== false)
              .map((a, i) => (
                <button
                  key={a}
                  className={i ? 'secondary' : ''}
                  disabled={
                    !v.active ||
                    (a === 'labels' && d.decisions.some((x) => x.status === 'PENDING')) ||
                    (a === 'start' &&
                      (!d.config.selected.length || d.config.questions.length < v.rounds))
                  }
                  onClick={async () => {
                    if (
                      ['start', 'finalize', 'finish', 'lock', 'publish'].includes(a) &&
                      !confirm(
                        actionNames[a] +
                          '? ' +
                          (a === 'publish' ? (v.rules?.liveHost?'The timer waits for the host.':'The host answer will be locked.') : ''),
                      )
                    )
                      return;
                    if (await send(a, a === 'extend' ? { seconds: 15 } : {}))
                      choose(a === 'lock' ? 'Validation' : 'Live');
                  }}
                >
                  {a==='start'&&d.config.voluntary?'Lock lobby & start':actionNames[a]}
                </button>
              ))}
            {complete && v.finalized && (v.priorSets?.length??0)+1<(v.sets??1) &&
              <button onClick={()=>confirm('Save these ranks and restore all agents? This closes corrections for this set.')&&send('nextSet')}>Start next set</button>}
            {complete && <button onClick={() => download(v)}>Export results</button>}
          </div></div>}
          <Totals v={v} />
          <SetTable v={v}/>
          <p>
            {v.phase === 'LOBBY'
              ? d.config.selected.length +
                (d.config.voluntary?' joined · ':' selected · ') +
                d.config.questions.length +
                ' questions saved'
              : invalid + ' invalid · ' + d.excused.length + ' exceptions'}
          </p>
          {active === 'Validation' ? (
            <Validation v={v} send={send} />
          ) : (
            <>
              {v.phase === 'LOCKED' && (
                <button className="secondary" onClick={() => choose('Validation')}>
                  Review answers
                </button>
              )}
              <Ranking game={v} />
              {v.bubbles.length > 0 && (
                <div className="mg-row">
                  {v.bubbles.map((b, i) => (
                    <small key={b.id}>
                      {b.label ?? 'A' + (i + 1)} × {b.count}
                    </small>
                  ))}
                </div>
              )}
              {complete && <Portraits people={v.roster.filter((a) => !a.out)} />}
            </>
          )}
        </>
      )}
      {active === 'Projection' && <><DisplaySettings key={v.revision} v={v} send={send}/>{['REVEAL','RESULTS','COMPLETE'].includes(v.phase)&&<Projection v={v} send={send}/>}</>}
      {active === 'Recovery' && (
        <>
          <h3>Emergency controls</h3>
          <p>
            For widespread disconnects, pause immediately. Extend time and resume after agents reconnect.
            Cancel to replay with a fresh attempt. Undo is only available before the next round is
            prepared.
          </p>
          <div className="mg-row">
            {[
              ...actions.filter((a) => ['cancel', 'reset', 'undo', 'revise'].includes(a)),
              ...(!complete ? ['end'] : []),
            ].map((a) => (
              <button
                key={a}
                className="danger"
                disabled={
                  (a === 'undo' && (!v.finalized || !v.rules?.corrections)) ||
                  (!v.active && ['reset', 'revise'].includes(a))
                }
                onClick={() => recover(send, a)}
              >
                {actionNames[a]}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function LiveHostAnswer({q,send,active}:{q:Config['questions'][number];send:Command;active:boolean}){
  const [value,set]=useState('');
  return <section className="gc-task">
    <h3>Host answer</h3>
    <p className="gc-help">Choose privately. The timer starts only when you submit.</p>
    <fieldset className="gc-choice-group">
      <legend>Your answer</legend>
      {q.choices?.length?<div className="gc-choice-grid">{q.choices.map(x=><label key={x} className="gc-choice"><input type="radio" name="live-host-answer" checked={value===x} onChange={()=>set(x)}/><strong>{x}</strong></label>)}</div>:<input aria-label="Host answer" value={value} maxLength={80} autoComplete="off" onChange={e=>set(e.target.value)}/>}
    </fieldset>
    <button type="button" className="lg gc-submit" disabled={!active||!value.trim()} onClick={()=>void send('hostOpen',{answer:value})}>Lock answer &amp; start countdown</button>
  </section>;
}
function HostAnswer({q,send}:{q:Config['questions'][number];send:Command}){
  const [value,set]=useState(q.host);
  return <section className="gc-task"><label>Private host answer {q.choices?.length?<select value={value} onChange={e=>set(e.target.value)}>{q.choices.map(x=><option key={x}>{x}</option>)}</select>:<input value={value} maxLength={80} onChange={e=>set(e.target.value)}/>}</label><button type="button" className="secondary" disabled={!value.trim()||value===q.host} onClick={async()=>{if(await send('hostAnswer',{answer:value}))set(value);}}>Save host answer</button><p className="gc-help">Saved answer: {q.host}. Publishing locks this answer. Changing it clears old aliases.</p></section>;
}
function DisplaySettings({ v, send }: { v: View; send: Command }) {
  const [value, set] = useState(v.presentation ?? fields(mindDisplay));
  return (
    <details>
      <summary>Presentation</summary>
      <OptionsForm schema={mindDisplay} value={value} change={set} />
      <button onClick={() => send('display', { presentation: value })}>Apply to projector</button>
    </details>
  );
}
