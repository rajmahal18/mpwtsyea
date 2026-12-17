import type {MissionResult} from '@/lib/overall-breakdown';
import {formatScore} from '@/lib/score-format';
const num=(n:number|null)=>n===null?'Pending':formatScore(n);
export function MissionResultTable({mission}:{mission:MissionResult}){
 return <section className="recap-activity"><h3>{mission.name}</h3><p className="fine">Bridge Building {mission.bridgeWeight}% + Bet on Your Agent {100-mission.bridgeWeight}% = mission score out of 100. The mission placement determines placement credit, which contributes {mission.weight}% to the overall championship.</p>
 {!mission.complete&&<p className="notice">Pending scores — placements appear once every squad has both component scores.</p>}
 {mission.rows.map(r=><details className="recap-detail" key={r.id}><summary><span className="recap-rank">{r.rank===null?'—':`#${r.rank}`}</span><strong>{r.name}</strong><b>{num(r.total)}<small> / 100</small></b></summary><div className="recap-detail-body"><dl className="recap-metrics"><div><dt>Bridge Building</dt><dd>{num(r.bridge)} / {mission.bridgeWeight}</dd></div><div><dt>Bet on Your Agent</dt><dd>{num(r.bet)} / {100-mission.bridgeWeight}</dd></div><div><dt>Mission score</dt><dd>{num(r.total)} / 100</dd></div><div><dt>Placement credit</dt><dd>{num(r.credit)} / 100</dd></div><div><dt>Overall contribution</dt><dd>{num(r.contribution)} / {mission.weight}</dd></div></dl></div></details>)}</section>;
}
