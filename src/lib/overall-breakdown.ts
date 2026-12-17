export type BreakdownActivity={id:string;name:string;weight:number;source:'BUILD_BET'|'MANUAL'|'SPY'|'JUDGING';maximum:number|null;bridgeWeight?:number;judges:{id:string;name:string}[]};
export type BreakdownValue={id:string;judgeScores:(number|null)[];judgeSum:number|null;average:number|null;rank:number|null;credit:number|null;contribution:number|null;raceScore:number|null;mission?:{bridge:number|null;bet:number|null;total:number|null};submitted:number;expected:number};
export type BreakdownRow={id:string;name:string;color:string;values:BreakdownValue[];total:number;rank:number|null};
export type OverallBreakdown={visible:boolean;organizer:boolean;eventId:string;checkedAt:string;approved?:boolean;complete?:boolean;stale?:boolean;revision?:number;activities?:BreakdownActivity[];rows?:BreakdownRow[]};

export type MissionResult={id:string;name:string;weight:number;bridgeWeight:number;complete:boolean;rows:{id:string;name:string;color:string;bridge:number|null;bet:number|null;total:number|null;rank:number|null;credit:number|null;contribution:number|null}[]};
export function missionResults(breakdown:OverallBreakdown):MissionResult[]{
 return (breakdown.activities??[]).filter(a=>a.source==='BUILD_BET').map(a=>{
  const rows=(breakdown.rows??[]).map(r=>{
   const v=r.values.find(v=>v.id===a.id);
   return {id:r.id,name:r.name,color:r.color,bridge:v?.mission?.bridge??null,bet:v?.mission?.bet??null,total:v?.mission?.total??null,rank:v?.rank??null,credit:v?.credit??null,contribution:v?.contribution??null};
  }).sort((a,b)=>(b.total??-1)-(a.total??-1)||a.name.localeCompare(b.name));
  return {id:a.id,name:a.name,weight:a.weight,bridgeWeight:a.bridgeWeight??70,complete:rows.length>=2&&rows.every(r=>r.total!==null&&r.rank!==null&&r.credit!==null&&r.contribution!==null),rows};
 });
}
