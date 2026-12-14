'use client';
import { useState, useEffect, useRef } from 'react';
import type { Settings, Options, Presentation } from '@/lib/game-options';
export function OptionsForm<S extends Settings>({
  schema,
  value,
  change,
  inherit,
}: {
  schema: S;
  value: Partial<Options<S>>;
  change: (x: Options<S>) => void;
  inherit?: Options<S>;
}) {
  return (
    <div className="game-options">
      {Object.entries(schema).map(([key, [label, initial, choices, max, step]]) => {
        const current =
          (value as Record<string, unknown>)[key] ??
          (inherit as Record<string, unknown>)?.[key] ??
          initial;
        const set = (x: unknown) => {
          const next = { ...value } as Record<string, unknown>;
          if (x === undefined) delete next[key];
          else next[key] = x;
          change(next as Options<S>);
        };
        const disabled = !!inherit && !Object.hasOwn(value, key);
        return (
          <div key={key}>
            {inherit && (
              <label className="game-check">
                <input
                  type="checkbox"
                  checked={!disabled}
                  onChange={() => set(disabled ? current : undefined)}
                />{' '}
                Override
              </label>
            )}
            <label className={typeof initial === 'boolean' ? 'game-check' : ''}>
              {label}
              {typeof initial === 'boolean' ? (
                <input
                  disabled={disabled}
                  type="checkbox"
                  checked={!!current}
                  onChange={(e) => set(e.target.checked)}
                />
              ) : typeof initial === 'number' ? (
                <input
                  disabled={disabled}
                  type="number"
                  value={Number.isNaN(current) ? '' : Number(current)}
                  min={Number(choices)}
                  max={max}
                  step={step ?? 1}
                  required
                  onChange={(e) => set(e.target.valueAsNumber)}
                />
              ) : (
                <select
                  disabled={disabled}
                  value={String(current)}
                  onChange={(e) => set(e.target.value)}
                >
                  {(choices as readonly string[]).map((x) => (
                    <option key={x} value={x}>
                      {x.toLowerCase().replaceAll('_', ' ')}
                    </option>
                  ))}
                </select>
              )}
            </label>
          </div>
        );
      })}
    </div>
  );
}
export function Report({ url, id }: { url: string; id: string }) {
  const [items, set] =
      useState<
        { createdAt: string; action: string; actor?: { name: string }; detailsJson: unknown }[]
      >(),
    [error, fail] = useState(false);
  const [sessions, list] = useState<{ id: string; createdAt: string }[]>([]);
  const path = url + '&id=' + encodeURIComponent(id) + '&report=';
  return (
    <details>
      <summary>Results and audit</summary>
      <div className="mg-row">
        <a href={path + 'csv'} download>
          Download private CSV
        </a>
        <button
          type="button"
          onClick={async () => {
            try {
              const res = await fetch(path + 'audit');
              if (!res.ok) throw Error();
              set((await res.json()).audit);
              fail(false);
            } catch {
              fail(true);
            }
          }}
        >
          Load latest 200 actions
        </button>
        <button
          type="button"
          onClick={async () => {
            try {
              const r = await fetch(path + 'sessions');
              if (!r.ok) throw Error();
              list((await r.json()).sessions);
              fail(false);
            } catch {
              fail(true);
            }
          }}
        >
          Past sessions
        </button>
      </div>
      {sessions
        .filter((x) => x.id !== id)
        .map((x) => (
          <p key={x.id}>
            <a download href={url + '&id=' + encodeURIComponent(x.id) + '&report=csv'}>
              Private CSV / {new Date(x.createdAt).toLocaleString()}
            </a>
          </p>
        ))}
      {error && <p role="alert">Audit unavailable</p>}
      {items?.length === 0 && 'No activity'}
      {items?.map((x, i) => (
        <details key={i}>
          <summary>
            {new Date(x.createdAt).toLocaleString()} · {x.actor?.name ?? 'Timer'} · {x.action}
          </summary>
          {JSON.stringify(x.detailsJson)}
        </details>
      ))}
    </details>
  );
}
export function Cue({ settings, phase }: { settings?: Presentation; phase: string }) {
  const audio = useRef<AudioContext | null>(null),
    [on, set] = useState(false);
  useEffect(
    () => () => {
      void audio.current?.close();
    },
    [],
  );
  useEffect(() => {
    const ctx = audio.current;
    if (!ctx || !settings?.sound || !on) return;
    const tone = ctx.createOscillator(),
      gain = ctx.createGain();
    gain.gain.value = settings.volume / 500;
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.18);
    tone.connect(gain).connect(ctx.destination);
    tone.start();
    tone.stop(ctx.currentTime + 0.18);
  }, [phase, settings?.sound, settings?.volume, on]);
  return settings?.sound ? (
    <button
      type="button"
      onClick={() => {
        audio.current ??= new AudioContext();
        void audio.current.resume();
        set(!on);
      }}
    >
      {on ? 'Mute' : 'Enable audio'}
    </button>
  ) : null;
}
