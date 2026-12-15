export const exclusionOptions=['ALL','BET','MIND','RACE'] as const;
export type GameplayExclusion=typeof exclusionOptions[number];
export function normalizeExclusions(value:unknown):GameplayExclusion[]{
 if(!Array.isArray(value)||value.some(v=>!exclusionOptions.includes(v))||new Set(value).size!==value.length)throw new Error('Invalid activity exclusions.');
 return value.includes('ALL')?['ALL']:exclusionOptions.filter(v=>value.includes(v));
}
export function excludedFrom(exclusions:readonly string[],activity:Exclude<GameplayExclusion,'ALL'>){return exclusions.includes('ALL')||exclusions.includes(activity);}
