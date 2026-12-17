'use client';
import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {ownScorePreview,judgingNumber,judgingInputState,judgingInputError,validateJudgingScores} from "@/lib/judging";
import type {JudgingCandidate,JudgingContestData,JudgingData,JudgingSheet,OwnScorePreview} from '@/lib/judging';
import type {JudgingAction} from './JudgingEditor';
export function JudgingDialog({title,children,onClose}:{title:string;children:ReactNode;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{dialog.current?.showModal();},[]);
 return <dialog ref={dialog} className="judging-dialog" aria-label={title} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)onClose();}}}><div className="judging-dialog-heading"><h2>{title}</h2><button type="button" className="secondary" aria-label="Close details" onClick={onClose}>×</button></div>{children}</dialog>;
}
export function JudgingScoreSheet({data,contest,candidate,sheet,run,busy,onPreview}:{data:JudgingData;contest:JudgingContestData;candidate:JudgingCandidate;sheet?:JudgingSheet;run:JudgingAction;busy:boolean;onPreview?:(id:string,key:string,preview:OwnScorePreview)=>void}){
 const touch=useRef<{x:number;y:number;vertical?:boolean}|null>(null);
 const [values,setValues]=useState<Record<string,string>>(()=>Object.fromEntries(Object.entries(sheet?.scores??{}).map(([id,v])=>[id,String(v)]))),[review,setReview]=useState(false),[editing,setEditing]=useState(false);
 const inputId=useId();const [touched,setTouched]=useState<Record<string,boolean>>({}),[badInputs,setBadInputs]=useState<Record<string,boolean>>({}),[formError,setFormError]=useState('');
 const submitted=!!sheet?.submittedAt,open=contest.state==='OPEN'&&data.eventState!=='PAUSED'&&!data.archived&&candidate.active;
 const key=`spy-judging:${data.eventId}:${data.runRevision}:${data.actorMembershipId}:${contest.id}:${contest.revision}:${candidate.id}:${sheet?.version??0}`;
 const storageReady=useRef(false);
 useEffect(()=>{storageReady.current=false;try{const raw=sessionStorage.getItem(key);if(raw&&open){const parsed=JSON.parse(raw);if(parsed&&typeof parsed==='object')setValues(Object.fromEntries(contest.config.criteria.filter(c=>typeof parsed[c.id]==='string').map(c=>[c.id,parsed[c.id]])));}}catch{}storageReady.current=true;},[key,open,contest.config.criteria]);
 function change(id:string,value:string){setFormError('');setBadInputs(current=>({...current,[id]:false}));const next={...values,[id]:value};setValues(next);if(storageReady.current)try{sessionStorage.setItem(key,JSON.stringify(next));}catch{}}
 const state=judgingInputState(values,contest.config.criteria),{scores,total}=state,maximum=contest.config.criteria.reduce((n,c)=>n+c.maximum,0);
 const dirty=contest.config.criteria.some(c=>(values[c.id]??'')!==String(sheet?.scores[c.id]??''));
 const displayedTotal=submitted&&!open?Object.values(sheet?.scores??{}).reduce((sum,n)=>sum+n,0):total;
 const invalid=state.invalid||Object.values(badInputs).some(Boolean),complete=state.complete&&!invalid;
 const preview=ownScorePreview(contest.config.criteria,sheet,open&&(dirty||invalid)?{values,invalid}:undefined);
 useEffect(()=>{onPreview?.(candidate.id,key,preview);},[onPreview,candidate.id,key,preview.total,preview.count,preview.status,preview.invalid]);
 async function save(submit:boolean){if(invalid||submit&&!complete)return;try{validateJudgingScores(scores,contest.config.criteria,submit);}catch(e){setFormError((e as Error).message);return;}const ok=await run({operation:submit?'submitScore':'saveDraft',contestId:contest.id,revision:contest.revision,candidateId:candidate.id,version:sheet?.version??0,scores});if(ok){try{sessionStorage.removeItem(key);}catch{}setReview(false);if(submit)setEditing(false);}}
 if(submitted&&(!editing||!open))return <section className="judging-score-sheet judging-submission-summary" aria-label={`Submitted score for ${candidate.name}`}><div className="judging-heading"><div><div className="eyebrow">YOUR SUBMITTED SCORE</div><h3>{candidate.name}</h3>{candidate.teamName&&<p>{candidate.teamName}</p>}</div><span className="tag judging-submitted">Submitted</span></div><dl className="judging-review">{contest.config.criteria.map(c=><div key={c.id}><dt>{c.name}</dt><dd>{judgingNumber(sheet!.scores[c.id]??0)} / {judgingNumber(c.maximum)}</dd></div>)}</dl><div className="judging-score-total"><span>Submitted total</span><strong>{judgingNumber(Object.values(sheet!.scores).reduce((sum,n)=>sum+n,0))} <small>/ {judgingNumber(maximum)}</small></strong></div><p className="judging-submitted-note" role="status">{data.archived?'Submitted score. This event is archived.':data.eventState==='PAUSED'?'Submitted score. Editing is paused.':!open?'Submitted score. Editing is unavailable.':'Your score has been submitted.'}</p>{dirty&&<p className="judging-unsubmitted-note">You have unsubmitted changes on this device. The scores above are your last submission.</p>}{open&&<div className="judging-toolbar"><button type="button" className="secondary" disabled={busy} onClick={()=>setEditing(true)}>Edit scores</button></div>}</section>;
 return <section className="judging-score-sheet"><div className="judging-heading"><div><div className="eyebrow">YOUR SCORE SHEET</div><h3>{candidate.name}</h3>{candidate.teamName&&<p>{candidate.teamName}</p>}</div><span className="tag">{submitted?'Editing scores':sheet?'Draft saved':'Not submitted'}</span></div>
  {submitted&&<p className="judging-unsubmitted-note" role="status">Editing scores. Your previous submission counts until you review and submit these changes.</p>}
  {!open&&!submitted&&<p className="notice">{data.archived?'This event is archived.':data.eventState==='PAUSED'?'The event is paused. Your draft is kept.':'Scoring is not open. Your input is kept until the organizer opens this contest.'}</p>}
  <form noValidate onSubmit={e=>{e.preventDefault();if(!complete){setTouched(Object.fromEntries(contest.config.criteria.map(c=>[c.id,true])));return;}setReview(true);}}><fieldset disabled={busy||!open}>{contest.config.criteria.map(c=>{
   const raw=values[c.id]??'',error=badInputs[c.id]?'Enter a valid number.':state.errors[c.id]??judgingInputError(raw,c.maximum,!!touched[c.id]);
   const numberId=`${inputId}-${c.id}`,helpId=`${numberId}-help`,sliderValue=Number.isFinite(Number(raw))?Math.min(c.maximum,Math.max(0,Number(raw))):0;
   return <div className={`judging-score-row${error?' has-error':''}`} key={c.id}><div className="judging-score-description"><strong>{c.name}</strong>{c.description&&<small>{c.description}</small>}</div><label className="judging-score-input" htmlFor={numberId}><input id={numberId} aria-label={`${c.name} score out of ${c.maximum}`} aria-describedby={helpId} aria-invalid={!!error} onWheel={e=>e.currentTarget.blur()} type="number" inputMode="numeric" min={0} max={c.maximum} step="1" required value={raw} onBlur={()=>setTouched(v=>({...v,[c.id]:true}))} onChange={e=>{const bad=e.currentTarget.validity.badInput;change(c.id,e.target.value);if(bad)setBadInputs(v=>({...v,[c.id]:true}));}}/><span>/ {c.maximum}</span></label><div className="judging-score-slider"><input type="range" min={0} max={Math.floor(c.maximum)} step="1" value={sliderValue} aria-label={`${c.name} slider out of ${c.maximum}`} aria-describedby={helpId} aria-valuetext={!raw.trim()?'No score entered':error?'Correct the invalid score':`${raw} out of ${c.maximum}`} onWheel={e=>e.currentTarget.blur()}
 onPointerDown={e=>{
  touch.current=e.pointerType==='touch'?{x:e.clientX,y:e.clientY}:null;
  if(!touch.current&&!raw.trim())change(c.id,'0');
 }}
 onPointerMove={e=>{
  const start=touch.current;
  if(!start||start.vertical||e.pointerType!=='touch')return;
  const dx=Math.abs(e.clientX-start.x),dy=Math.abs(e.clientY-start.y);
  if(Math.max(dx,dy)<8)return;
  start.vertical??=dy>=dx;
  if(!start.vertical){
   const rect=e.currentTarget.getBoundingClientRect();
   change(c.id,String(Math.round(Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width))*c.maximum)));
  }
 }}
 onPointerCancel={()=>{touch.current=null;}}
 onPointerUp={()=>{touch.current=null;}} onKeyDown={e=>{if(!raw.trim()&&['Home','ArrowLeft','ArrowDown'].includes(e.key))change(c.id,'0');}} onChange={e=>{if(!touch.current)change(c.id,e.target.value);}}/><div className="judging-slider-limits" aria-hidden="true"><span>0</span><span>{c.maximum}</span></div><p id={helpId} className={error?'judging-input-error':'judging-input-help'} aria-live="polite">{error??(!raw.trim()?`Not scored yet. Type a number or use the slider (0 to ${c.maximum}).`:`Allowed: 0 to ${c.maximum}, whole numbers only.`)}</p></div></div>;
  })}</fieldset>
   <div className="judging-score-total"><span>{submitted&&!dirty?'Submitted total':'Your current total'}</span><strong>{judgingNumber(displayedTotal)} <small>/ {maximum}</small></strong></div>{!submitted&&<p className="judging-completion" role="status">{state.count} of {contest.config.criteria.length} criteria scored.{invalid?' Correct the highlighted score before saving or reviewing. Invalid values are excluded from the total.':!complete?' Complete every criterion to review; zero is a valid score.':''}</p>}{formError&&<p role="alert" className="judging-input-error">{formError}</p>}
   {submitted&&<p className="judging-submitted-note">{open?'You can update this score until the organizer closes scoring. Changes count after resubmitting.':'Scoring is closed. This score is locked.'}</p>}{(!submitted||open)&&<div className="judging-toolbar">{submitted?<button type="button" className="secondary" disabled={busy} onClick={()=>setEditing(false)}>Back to summary</button>:<button type="button" className="secondary" disabled={busy||!open||invalid} onClick={()=>void save(false)}>Save draft</button>}<button type="submit" disabled={busy||!open||!complete||submitted&&!dirty}>{submitted?'Review changes':'Review score'}</button></div>}
  </form>
  {review&&<JudgingDialog title={`Review score · ${candidate.name}`} onClose={()=>{if(!busy)setReview(false);}}><p>Check every criterion before submitting. Other judges cannot see your scores.</p><dl className="judging-review">{contest.config.criteria.map(c=><div key={c.id}><dt>{c.name}</dt><dd>{values[c.id]} / {c.maximum}</dd></div>)}</dl><div className="judging-score-total"><span>{candidate.name}</span><strong>{judgingNumber(displayedTotal)} / {maximum}</strong></div><p className="fine">You can resubmit changes while scoring is open. Closing scoring locks the sheet.</p><div className="judging-toolbar"><button type="button" className="secondary" disabled={busy} onClick={()=>setReview(false)}>Back to score</button><button type="button" disabled={busy||!open||!complete} onClick={()=>void save(true)}>{busy?'Submitting...':submitted?'Confirm & update score':'Confirm & submit score'}</button></div></JudgingDialog>}
 </section>;
}
