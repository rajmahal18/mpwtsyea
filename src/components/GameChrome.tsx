import type { ReactNode } from 'react';
const betSteps = [
  {label:'Prepare', phases:['DRAFT','READY']},
  {label:'Deploy', phases:['SELECTING','LOCKED']},
  {label:'Wager', phases:['REVEALED','WAGERING','SEALED']},
  {label:'Execute', phases:['VISIBLE','RUNNING']},
  {label:'Review', phases:['REVIEW','FINAL','SETTLED']},
  {label:'Results', phases:['RESULTS','COMPLETE']},
];
const mindSteps = [
  {label:'Prepare', phases:['LOBBY','READY','QUESTION']},
  {label:'Answer', phases:['ANSWERING','PAUSED']},
  {label:'Review', phases:['LOCKED','LABELS','HOST']},
  {label:'Reveal', phases:['REVEAL']},
  {label:'Results', phases:['RESULTS','COMPLETE']},
];
const betCopy: Record<string,string> = {
  DRAFT:'Mission preparation', READY:'Ready for deployment', SELECTING:'Select your agents', LOCKED:'Lineups locked', REVEALED:'Prepare wagering', WAGERING:'Place your wager', SEALED:'Wagers sealed', VISIBLE:'Challenge revealed', RUNNING:'Challenge in progress', REVIEW:'Evaluate performance', FINAL:'Results ready for settlement', SETTLED:'Wagers settled', RESULTS:'Round results', COMPLETE:'Mission complete',
};
const mindCopy: Record<string,string> = {
  LOBBY:'Assemble your squad', READY:'Stand by for the question', QUESTION:'Question briefing', ANSWERING:'Make your choice', PAUSED:'Round paused', LOCKED:'Answers locked', LABELS:'Answer groups revealed', HOST:'Host answer revealed', REVEAL:'Survival reveal', RESULTS:'Round results', COMPLETE:'Set complete',
};
const betHelp: Record<string,string> = {
  SELECTING:'Commanders choose the required agents. Wait for the Game Master to lock selections.',
  WAGERING:'The Commander enters a permitted wager and, when required, a predicted performance range.',
  SEALED:'Wagers are locked. Stand by for the next directive.', RUNNING:'Deployed agents complete the challenge. Follow the Game Master’s instructions.',
};
const mindHelp: Record<string,string> = {
  ANSWERING:'Submit your answer before the round closes.', PAUSED:'Wait for the Game Master to resume.', LOCKED:'Submissions are closed. Wait for the reveal.', REVEAL:'Check whether you survived this round.',
};
export function GameHeader({mode,title,phase,rehearsal,round,rounds,set,sets,audience,paused,timer}: {mode:'bet'|'mind';title:string;phase:string;rehearsal:boolean;round:number;rounds:number;set?:number;sets?:number;audience:'admin'|'display'|'player';paused?:boolean;timer?:number}) {
  const steps=mode==='bet'?betSteps:mindSteps;
  const current=steps.findIndex(x=>x.phases.includes(phase));
  const copy=mode==='bet'?betCopy:mindCopy;
  const help=(mode==='bet'?betHelp:mindHelp)[phase];
  return <header className="gc-header" data-mode={mode}>
    <div className="gc-header-top"><span className="gc-kicker">TS / Operation Classified · {audience==='admin'?'Command console':audience==='display'?'Live display':'Agent terminal'}</span><span className="gc-session">{rehearsal?'Rehearsal':'Official'}</span></div>
    <div className="gc-headline"><div><small>{title}</small><h2>{copy[phase]??phase.replaceAll('_',' ')}</h2></div><div className="gc-round"><small>{set!==undefined?`Set ${set} / ${sets} · `:''}Round</small><strong>{String(round).padStart(2,'0')} <span>/ {String(rounds).padStart(2,'0')}</span></strong></div></div>
    <ol className="gc-steps" aria-label="Current game phase">{steps.map((x,i)=><li key={x.label} data-state={i===current?'current':i<current?'past':'future'} aria-current={i===current?'step':undefined}><span>{String(i+1).padStart(2,'0')}</span>{x.label}</li>)}</ol>
    <div className="gc-phase-row"><span>{phase.replaceAll('_',' ')}{paused?' · Paused':''}</span>{timer!==undefined&&<strong className="gc-countdown" role="timer">{timer}s</strong>}{mode==='bet'&&<small>Virtual coins only</small>}</div>
    {audience==='player'&&help&&<p className="gc-help">{help}</p>}
  </header>;
}
export function GameMetrics({items}:{items: [string,ReactNode][]}) {return <div className="gc-metrics">{items.map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>;}
