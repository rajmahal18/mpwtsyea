'use client';
import { useEffect, useState } from 'react';
import {
  betRules,
  betSession,
  evaluation,
  newBet,
  newChallenge,
  limitsFor,
  payout,
  effective,
  type BetConfig,
  type Person,
  type Challenge,
} from '@/lib/bet';
import { presentation } from '@/lib/game-options';
import { OptionsForm } from './GameOptions';
import type { BetView } from '@/lib/bet-view';
export type Send = (action: string, body?: Record<string, unknown>) => void;
export function BetSetup({
  v,
  people,
  judges,
  send,
  onDirty,
  separateStart = false,
}: {
  v?: BetView;
  people: Person[];
  judges: BetView['judges'];
  send: Send;
  onDirty?: (dirty: boolean) => void;
  separateStart?: boolean;
}) {
  const draft = v?.stage === 'DRAFT';
  const [c, set] = useState<BetConfig>(
    () => v?.config ?? { ...newBet(), selected: people.map((x) => x.id) },
  );
  const update = (x: Partial<BetConfig>) => set({ ...c, ...x });
  const challenges = c.challenges;
  const changed = draft && JSON.stringify(v.config) !== JSON.stringify(c);
  useEffect(() => { onDirty?.(!!changed); }, [changed, onDirty]);
  return (
    <form
      className="mg-setup"
      onSubmit={(e) => {
        e.preventDefault();
        send(draft ? 'save' : 'create', { config: c });
      }}
    >
      <label>
        Session title
        <input required value={c.title} onChange={(e) => update({ title: e.target.value })} />
      </label>
      <label className="game-check">
        <input
          type="checkbox"
          disabled={draft}
          checked={c.rehearsal}
          onChange={(e) => update({ rehearsal: e.target.checked })}
        />
        Rehearsal
      </label>
      <OptionsForm schema={betSession} value={c.session} change={(session) => {
        const next=session.integrated&&!c.session.integrated?{...session,starting:1000000,rounds:8}:session;
        update({session:next,...(next.integrated&&challenges.length<next.rounds?{challenges:[...challenges,...Array.from({length:next.rounds-challenges.length},newChallenge)]}:{}),...(next.integrated&&!c.session.integrated&&c.title==='Bet on Your Agent'?{title:'Mission: Build and Bet'}:{})});
      }} />
      {c.session.integrated&&<p>Integrated mission: confirm the depot catalog, record purchases and returns, then lock balances before starting BET. Reserve is calculated per future round; the organizer sets each round’s minimum during play. Fixed wager and payout overrides do not apply. Include all eligible agents. Tied final balances are resolved by the organizer in the official placements editor.</p>}
      <details>
        <summary>Eligible agents · {people.filter(p=>!p.excluded&&c.selected.includes(p.id)).length}</summary>
        {Array.from(new Set(people.map((p) => p.team))).map((team) => {
          const list = people.filter((p) => p.team === team);
          const toggle = (ids: string[], on: boolean) =>
            update({ selected: [...c.selected.filter((id) => !ids.includes(id)), ...(on ? ids : [])] });
          const active = list.filter((p) => c.selected.includes(p.id));
          return (
            <details key={team}>
              <summary>
                {list[0].squad} · {active.length} selected{' '}
                {active.length && !active.some((p) => p.captain) ? '· Captain required' : ''}
              </summary>
              <label className="game-check">
                <input
                  type="checkbox"
                  checked={active.length === list.length}
                  onChange={(e) =>
                    toggle(
                      list.map((p) => p.id),
                      e.target.checked,
                    )
                  }
                />
                Entire squad
              </label>
              <div className="game-options">
                {list.map((p) => (
                  <label className="game-check" key={p.id}>
                    <input
                      type="checkbox"
                      checked={c.selected.includes(p.id)}
                      onChange={(e) => toggle([p.id], e.target.checked)}
                    />
                    {p.name}
                    {p.excluded ? ' · Commander (management only)' : p.captain ? ' · Captain' : ''}
                  </label>
                ))}
              </div>
            </details>
          );
        })}
      </details>
      <details>
        <summary>Timing, selection, wagers and settlement</summary>
        <OptionsForm schema={betRules} value={c.rules} change={(rules) => update({ rules })} />
      </details>
      <details>
        <summary>Projector defaults</summary>
        <OptionsForm
          schema={presentation}
          value={c.presentation}
          change={(presentation) => update({ presentation })}
        />
      </details>
      <strong>
        Challenges · {challenges.length} / {c.session.rounds} required
      </strong>
      {challenges.map((a, i) => {
        const patch = (x: Partial<Challenge>) =>
          update({ challenges: challenges.map((b, j) => (i === j ? { ...a, ...x } : b)) });
        const move = (j: number) => {
          const l = [...challenges];
          l.splice(i, 1);
          l.splice(j, 0, a);
          update({ challenges: l });
        };
        let preview;
        try {
          const r = effective(c, i),
            s = c.session.starting,
            l = limitsFor(r, s, s);
          preview =
            'At ' +
            s +
            ' coins · ' +
            (l.enabled
              ? 'wager ' +
                l.min +
                ' – ' +
                l.max +
                ' · minimum bet ends at ' +
                payout(r, s, l.min, 'PASS') +
                ' on pass / ' +
                payout(r, s, l.min, 'FAIL') +
                ' on failure'
              : l.policy);
        } catch (e) {
          preview = (e as Error).message;
        }
        return (
          <details key={i}>
            <summary>
              {i + 1}. {a.title || 'Untitled'} · {a.test.method}
            </summary>
            <div className="mg-row">
              <button type="button" disabled={!i} onClick={() => move(i - 1)}>
                Move up
              </button>
              <button type="button" disabled={i === challenges.length - 1} onClick={() => move(i + 1)}>
                Move down
              </button>
              <button
                type="button"
                onClick={() => update({ challenges: challenges.filter((x) => x !== a) })}
              >
                Remove
              </button>
            </div>
            <div className="game-options">
              <label>Performance brackets (optional)
                <input value={a.brackets??''} placeholder="0-3, 4-6, 7-8, 9-10" onChange={e=>patch({brackets:e.target.value})}/>
                <small>Use inclusive ranges for measured performance or total quiz points across agents. Predictions lock before task reveal. The last prediction round allows all-in when it is the final round.</small>
              </label>
              {(['title', 'category', 'description', 'instructions', 'criteria', 'image'] as const).map(
                (k) => (
                  <label key={k}>
                    {k === 'image' ? 'Image path (/image.png)' : k}
                    <input value={a[k]} onChange={(e) => patch({ [k]: e.target.value })} />
                  </label>
                ),
              )}
              <label>
                Assigned evaluator
                <select value={a.judge} onChange={(e) => patch({ judge: e.target.value })}>
                  <option value="">Game Master</option>
                  {judges?.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <OptionsForm schema={evaluation} value={a.test} change={(test) => patch({ test })} />
            {a.test.method === 'QUIZ' && (
              <>
                {a.quiz.map((q, j) => {
                  const edit = (x: Partial<typeof q>) =>
                    patch({ quiz: a.quiz.map((p, n) => (j === n ? { ...q, ...x } : p)) });
                  return (
                    <fieldset key={j}>
                      <legend>Question {j + 1}</legend>
                      <label>
                        Prompt
                        <input value={q.text} onChange={(e) => edit({ text: e.target.value })} />
                      </label>
                      <label>
                        Image path
                        <input value={q.image} onChange={(e) => edit({ image: e.target.value })} />
                      </label>
                      <label>
                        Choices separated by |
                        <input
                          value={q.options.join('|')}
                          onChange={(e) => edit({ options: e.target.value.split('|') })}
                        />
                      </label>
                      <label>
                        Correct choice
                        <select
                          value={q.correct}
                          onChange={(e) => edit({ correct: Number(e.target.value) })}
                        >
                          {q.options.map((o, k) => (
                            <option key={k} value={k}>
                              {k + 1}. {o}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Points
                        <input
                          type="number"
                          min="1"
                          value={q.points}
                          onChange={(e) => edit({ points: Number(e.target.value) })}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => patch({ quiz: a.quiz.filter((x) => x !== q) })}
                      >
                        Remove question
                      </button>
                    </fieldset>
                  );
                })}
                <button
                  type="button"
                  onClick={() =>
                    patch({
                      quiz: [
                        ...a.quiz,
                        { text: '', image: '', points: 1, options: ['', ''], correct: 0 },
                      ],
                    })
                  }
                >
                  Add question
                </button>
              </>
            )}
            <details>
              <summary>Effective rules and overrides</summary>
              <OptionsForm
                schema={betRules}
                inherit={c.rules}
                value={a.override}
                change={(override) => patch({ override })}
              />
              <OptionsForm
                schema={presentation}
                inherit={c.presentation}
                value={a.presentation ?? {}}
                change={(presentation) => patch({ presentation })}
              />
            </details>
            <p>{preview}</p>
          </details>
        );
      })}
      <div className="mg-row">
        <button type="button" onClick={() => update({ challenges: [...challenges, newChallenge()] })}>
          Add challenge
        </button>
        <button
          type="button"
          onClick={() =>
            set({
              ...newBet(),
              rehearsal: draft ? c.rehearsal : true,
              selected: people.map((x) => x.id),
            })
          }
        >
          Reset form
        </button>
        <p>
          {people.filter(p=>!p.excluded&&c.selected.includes(p.id)).length} eligible agents / {c.session.rounds} rounds /{' '}
          {c.session.starting.toLocaleString('en-US')} coins per squad. Defaults:{' '}
          {c.rules.minType.replaceAll('_', ' ').toLowerCase()} {c.rules.min} to{' '}
          {c.rules.maxType.replaceAll('_', ' ').toLowerCase()} {c.rules.max}. Gross return{' '}
          {c.rules.multiplier}x.{' '}
          {c.rules.reuse ? 'Repeat representatives allowed.' : 'New representatives required.'} Lock
          representatives before reveal.
        </p>
        <button type="submit">{draft ? 'Save settings' : 'Create draft'}</button>
        {draft && !separateStart && (
          <button
            type="button"
            disabled={changed||(c.session.integrated&&v?.depot?.phase!=='LOCKED')}
            onClick={() => confirm('Lock saved settings and start this session?') && send('start')}
          >
            Start session
          </button>
        )}
      </div>
      {changed && 'Unsaved changes. Save before starting.'}
    </form>
  );
}
