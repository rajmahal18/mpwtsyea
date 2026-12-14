import { InputError } from './validation';
export type Setting = readonly [
  label: string,
  initial: boolean | number | string,
  options?: readonly string[] | number,
  max?: number,
  step?: number,
];
export type Settings = Record<string, Setting>;
export type Options<S extends Settings> = {
  -readonly [K in keyof S]: S[K][1] extends boolean
    ? boolean
    : S[K][1] extends number
      ? number
      : S[K][2] extends readonly string[]
        ? S[K][2][number]
        : string;
};
export function check(ok: unknown, message: string, status = 400): asserts ok {
  if (!ok) throw new InputError(message, status);
}
export function fields<S extends Settings>(schema: S, source: unknown = {}): Options<S> {
  check(
    source !== null && typeof source === 'object' && !Array.isArray(source),
    'Invalid rule settings.',
  );
  const input = source as Record<string, unknown>,
    out: Record<string, unknown> = {};
  for (const [key, [label, initial, choices, max, step]] of Object.entries(schema)) {
    const value = Object.hasOwn(input, key) ? input[key] : initial;
    check(typeof value === typeof initial, 'Invalid ' + label);
    if (typeof value === 'number') {
      const scaled = value * (step === 0.01 ? 100 : 1);
      check(
        Number.isFinite(value) &&
          value >= (choices as number) &&
          value <= max! &&
          (step === 0.01 ? Math.round(scaled) / 100 === value : Number.isSafeInteger(value)),
        label +
          ' must be ' +
          choices +
          '–' +
          max +
          (step ? ' (up to 2 decimals).' : ' (whole numbers).'),
      );
    } else if (typeof value === 'string')
      check(Array.isArray(choices) && choices.includes(value), 'Invalid ' + label);
    out[key] = value;
  }
  return out as Options<S>;
}
export function patchRules<S extends Settings>(schema: S, source: unknown): Partial<Options<S>> {
  const full = fields(schema, source);
  return Object.fromEntries(
    Object.entries(full).filter(([key]) => Object.hasOwn((source ?? {}) as object, key)),
  ) as Partial<Options<S>>;
}
export function imagePath(s: unknown) {
  if (!s) return '';
  check(
    typeof s === 'string' &&
      /^\/(?!\/)[a-zA-Z0-9_./%-]+\.(png|jpe?g|webp|gif)$/i.test(s) &&
      !s.includes('..'),
    'Use a site-relative image path.',
  );
  return s;
}
export const presentation = {
  portraits: ['Show portraits', true],
  motion: ['Animate reveals', true],
  reduced: ['Reduced motion', false],
  sound: ['Sound cues', false],
  volume: ['Volume %', 40, 0, 100],
  autoPages: ['Rotate presentation pages', true],
  pageSeconds: ['Display seconds per page', 6, 2, 120],
} as const;
export type Presentation = Options<typeof presentation>;
