export const THEME_KEY='spy-chase.theme.v1';
export const THEME_EVENT='spy-chase:theme';
// Runs before the first paint; no server request, no user-specific data.
export const THEME_BOOTSTRAP=`(()=>{const root=document.documentElement;const apply=()=>{let value;try{value=localStorage.getItem(${JSON.stringify(THEME_KEY)})}catch{}root.dataset.theme=value==='light'?'light':'dark'};apply();window.addEventListener('storage',e=>{if(e.key===${JSON.stringify(THEME_KEY)}||e.key===null)apply()})})()`;
export function squadColor(value:string|null|undefined){return value&&/^#[0-9a-f]{6}$/i.test(value)?value:'#64748b';}
