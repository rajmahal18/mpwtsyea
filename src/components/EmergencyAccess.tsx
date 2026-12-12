"use client";
function openTarget(id:string){
 const target=document.getElementById(id);if(!target)return;
 let node:HTMLElement|null=target;
 while(node){if(node instanceof HTMLDetailsElement)node.open=true;node=node.parentElement;}
 target.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
 if(target instanceof HTMLElement){target.setAttribute('tabindex','-1');target.focus({preventScroll:true});}
}
export function EmergencyAccess({eventId,state,archived}:{eventId:string;state:string;archived:boolean}){
 const canOperate=['LIVE','PAUSED'].includes(state),canCorrect=['LIVE','PAUSED','ENDED'].includes(state);
 return <section className="panel emergency-access" aria-labelledby="emergency-access-title">
  <div className="eyebrow">ORGANIZER QUICK ACCESS</div>
  <div className="emergency-access-heading"><div><h2 id="emergency-access-title">Emergency controls</h2><p>Shortcuts to existing reviewed actions. Every change still requires a reason and confirmation.</p></div><span className="tag">{archived?'READ ONLY':'ADMIN ONLY'}</span></div>
  <div className="emergency-access-actions">
   <button type="button" className="secondary" disabled={archived||!canOperate} onClick={()=>openTarget('event-controls')}>{state==='PAUSED'?'Resume operation':'Pause operation'}</button>
   <button type="button" className="secondary" disabled={archived||!canOperate} onClick={()=>openTarget('team-controls')}>Release / override a team</button>
   <button type="button" className="secondary" disabled={archived||!canCorrect} onClick={()=>openTarget('score-corrections')}>Correct a confirmed score</button>
   <a className="secondary button" href={`/events/${eventId}/field`}>Open field station</a>
   <button type="button" className="secondary" onClick={()=>openTarget('audit-history')}>Review audit trail</button>
  </div>
  <p className="fine">Emergency actions are not one-click destructive shortcuts. The existing impact preview, reason capture, permissions and audit history remain mandatory.</p>
 </section>;
}
