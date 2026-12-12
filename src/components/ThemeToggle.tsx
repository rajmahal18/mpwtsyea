'use client';
import {useSyncExternalStore} from 'react';
import {THEME_KEY,THEME_EVENT} from '@/lib/theme';
const subscribe=(notify:()=>void)=>{window.addEventListener(THEME_EVENT,notify);window.addEventListener('storage',notify);return()=>{window.removeEventListener(THEME_EVENT,notify);window.removeEventListener('storage',notify);};};
const snapshot=()=>document.documentElement.dataset.theme==='dark';
export function ThemeToggle(){
 const dark=useSyncExternalStore(subscribe,snapshot,()=>false);
 function toggle(){const theme=dark?'light':'dark';document.documentElement.dataset.theme=theme;try{localStorage.setItem(THEME_KEY,theme);}catch{}window.dispatchEvent(new Event(THEME_EVENT));}
 return <button type="button" className="theme-toggle" onClick={toggle} aria-label={`Switch to ${dark?'light':'dark'} mode`} title={`Switch to ${dark?'light':'dark'} mode`}><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{dark?<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>:<path d="M20.7 15.1A9 9 0 0 1 8.9 3.3 9 9 0 1 0 20.7 15.1Z"/>}</svg><span>{dark?'Light':'Dark'}</span></button>;
}
