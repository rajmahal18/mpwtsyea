'use client';
import {useEffect,useState} from 'react';
import {usePathname} from 'next/navigation';

export function ReturnTop(){
 const path=usePathname();
 const [visible,setVisible]=useState(false);
 useEffect(()=>{
  const update=()=>{
   const clear=()=>[innerHeight-120,innerHeight-150].every(y=>
    [innerWidth-22,innerWidth-48].every(x=>!document.elementsFromPoint(x,y).some(el=>
     el.closest('button:not(.back-to-top),a,input,select,textarea,[role=button],video'))));
   setVisible(window.scrollY>Math.max(400,innerHeight*.7)&&clear());
  };
  update();
  window.addEventListener('scroll',update,{passive:true});
  return ()=>window.removeEventListener('scroll',update);
 },[path]);
 if(!visible||/\/(mind-games|bet-agent|display|scan|scanner|terminal|final-station|final-challenge|judging|station|stations|field)(\/|$)/.test(path))return null;
 return <button className="secondary back-to-top" aria-label="Return to top" onClick={()=>{
  window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 }}><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 5h14M5 15l7-7 7 7M12 8v13"/></svg></button>;
}
