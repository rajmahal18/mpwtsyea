import { check } from './game-options';
import type { Body } from './bet-game';

export type Item = { id: string; name: string; unit: string; price: number; limit: number; refundable: boolean };
export const defaultCatalog: Item[] = [
  {id:'skewers',name:'Bamboo skewers',unit:'pc',price:2000,limit:100,refundable:true},
  {id:'twine',name:'Twine string',unit:'g',price:700,limit:0,refundable:true},
  {id:'glue',name:'Glue sticks',unit:'pc',price:20000,limit:5,refundable:true},
  {id:'gun',name:'Glue gun rental',unit:'pc',price:50000,limit:1,refundable:false},
  {id:'tape',name:'Steel tape rental',unit:'pc',price:100000,limit:1,refundable:false},
  {id:'scissors',name:'Scissors rental',unit:'pc',price:80000,limit:1,refundable:false},
  {id:'pliers',name:'Pliers rental',unit:'pc',price:100000,limit:1,refundable:false},
];
export type DepotKind = 'STANDARD'|'EMERGENCY'|'RETURN';
export type DepotLine = { itemId:string; quantity:number; unitPrice:number };
export type DepotTransaction = { id:string; teamId:string; kind:DepotKind; lines:DepotLine[]; amount:number; at:number; reversed?:string; reason?:string };
export type RequisitionLine = { itemId:string; quantity:number };
export type Requisition = { id:string; teamId:string; kind:'STANDARD'; lines:RequisitionLine[]; at:number; status:'PENDING'|'APPROVED'|'REJECTED'; resolvedAt?:number; approvedLines?:RequisitionLine[]; reason?:string };
export const missionCredits = [100,90,80,70,60,50,40] as const;
export function missionCredit(rank:number){return missionCredits[Math.min(rank-1,missionCredits.length-1)];}
export type BridgeResult = { cargo:number; deadWeight:number; excessCm:number; delays:number; status:'PASS'|'FAIL'|'DQ'; adjusted:number; notes:string };
export type Depot = { capital:number; confirmed?:boolean; wholeRoll?:boolean; catalog:Item[]; handlers:string[]; teams:{id:string;name:string}[]; transactions:DepotTransaction[]; phase:'STANDARD'|'EMERGENCY'|'RETURN'|'LOCKED'; bridges:Record<string,BridgeResult>; requests?:Requisition[]; placements?:Record<string,number>; betPlacements?:Record<string,number>; };
const integer = (v:unknown,min:number,max:number):v is number => typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const moneyCap=1_000_000_000;
export function createDepot(teams:Depot['teams'],capital=1_000_000):Depot {
  check(teams.length>0&&new Set(teams.map(t=>t.id)).size===teams.length,'Invalid depot squads.');
  check(integer(capital,1,moneyCap),'Invalid starting capital.');
  return {capital,confirmed:false,wholeRoll:true,catalog:structuredClone(defaultCatalog),handlers:[],teams:structuredClone(teams),transactions:[],phase:'STANDARD',bridges:{},requests:[],placements:{}};
}
export function balance(d:Depot,teamId:string){
  return d.capital+d.transactions.filter(t=>t.teamId===teamId).reduce((n,t)=>n+t.amount,0);
}
export function quantities(d:Depot,teamId:string,itemId:string){
  let purchased=0,returned=0;
  for(const t of d.transactions.filter(t=>t.teamId===teamId)){
    const q=t.lines.filter(l=>l.itemId===itemId).reduce((n,l)=>n+l.quantity,0)*(t.reversed?-1:1);
    if(t.kind==='RETURN')returned+=q;else purchased+=q;
  }
  return {purchased,returned};
}
export function priceFor(item:Item,kind:DepotKind){return Math.round(item.price*(kind==='STANDARD'?1:kind==='EMERGENCY'?1.5:item.id==='twine'?1:.5));}
export function maxQuantity(d:Depot,teamId:string,item:Item,kind:DepotKind){
 const q=quantities(d,teamId,item.id);
 if(kind==='RETURN')return item.refundable?Math.max(0,q.purchased-q.returned):0;
 if(item.id==='twine')return kind==='EMERGENCY'||q.purchased>0?0:item.limit||100000;
 return Math.max(0,item.limit-q.purchased);
}
export function configureDepot(d:Depot,b:Body,allowedHandlers:string[]){
  check(!d.transactions.length&&!(d.requests??[]).some(r=>r.status==='PENDING')&&d.phase==='STANDARD','Catalog and capital lock after first transaction.');
  check(integer(b.capital,1,moneyCap),'Invalid capital.');
  check(Array.isArray(b.catalog)&&b.catalog.length===defaultCatalog.length,'Invalid catalog.');
  const catalog=defaultCatalog.map(base=>{
    const x=(b.catalog as Item[]).find(i=>i&&i.id===base.id);
    check(x&&integer(x.price,0,moneyCap)&&integer(x.limit,0,100000)&&typeof x.refundable==='boolean','Invalid catalog item: '+base.name);
    return {...base,price:x.price,limit:x.limit,refundable:x.refundable};
  });
  check(Array.isArray(b.handlers)&&b.handlers.every(x=>typeof x==='string'&&allowedHandlers.includes(x)),'Choose active facilitators.');
  check(typeof b.wholeRoll==='boolean','Confirm twine purchasing policy.');
  d.capital=b.capital;d.catalog=catalog;d.handlers=[...new Set(b.handlers as string[])];d.wholeRoll=b.wholeRoll;d.confirmed=true;
}
export function recordDepot(d:Depot,b:Body,now:number,approval=false){
  check(d.phase!=='LOCKED'&&d.confirmed,'Confirm depot configuration and keep procurement open.',409);
  check(typeof b.requestId==='string'&&/^[a-zA-Z0-9-]{8,100}$/.test(b.requestId),'Invalid transaction identifier.');
  check(!d.transactions.some(t=>t.id===b.requestId),'Transaction already recorded. Refresh.',409);
  check(approval||!(d.requests??[]).some(r=>r.id===b.requestId),'Resolve the requisition through approval.',409);
  check(typeof b.team==='string'&&d.teams.some(t=>t.id===b.team),'Unknown squad.');
  const teamId=b.team,kind=d.phase;
  check(Array.isArray(b.lines)&&b.lines.length>0&&b.lines.length<=d.catalog.length,'Enter material quantities.');
  const seen=new Set<string>();
  const lines=(b.lines as {itemId:string;quantity:number}[]).map(l=>{
    check(l&&typeof l==='object','Invalid material line.');
    const item=d.catalog.find(i=>i.id===l.itemId);
    check(item&&!seen.has(item.id)&&integer(l.quantity,1,100000),'Invalid material quantity.');seen.add(item.id);
    const q=quantities(d,teamId,item.id);
    if(item.id==='twine'){
      check(kind!=='EMERGENCY','Emergency twine purchases are not allowed.');
      if(kind==='STANDARD'&&d.wholeRoll&&item.limit>0)check(l.quantity===item.limit,'Use the configured roll weight.');
      if(kind==='RETURN'&&d.wholeRoll)check(q.returned===0&&l.quantity===q.purchased,'Return the entire intact roll.');
    }
    check(l.quantity<=maxQuantity(d,teamId,item,kind),kind==='RETURN'?'Return exceeds eligible purchased quantity.':'Purchase exceeds cumulative limit: '+item.name);
    return {itemId:item.id,quantity:l.quantity,unitPrice:priceFor(item,kind)};
  });
  const amount=lines.reduce((n,l)=>n+l.quantity*l.unitPrice,0)*(kind==='RETURN'?1:-1);
  check(Number.isSafeInteger(amount)&&balance(d,teamId)+amount>=0,'Insufficient capital.');
  d.transactions.push({id:b.requestId,teamId,kind,lines,amount,at:now});
}
export function reverseDepot(d:Depot,b:Body,now:number){
  check(d.phase!=='LOCKED','Procurement is locked.',409);
  check(typeof b.reason==='string'&&b.reason.trim().length>0&&b.reason.length<=240,'Record correction reason.');
  check(typeof b.requestId==='string'&&/^[a-zA-Z0-9-]{8,100}$/.test(b.requestId)&&!d.transactions.some(t=>t.id===b.requestId)&&!d.requests?.some(r=>r.id===b.requestId),'Invalid or duplicate correction.');
  const original=d.transactions.find(t=>t.id===b.transaction);
  check(original&&!original.reversed&&!d.transactions.some(t=>t.reversed===original.id),'Transaction already reversed or missing.');
  const correction={...original,id:b.requestId,amount:-original.amount,reversed:original.id,at:now,reason:b.reason};
  const next={...d,transactions:[...d.transactions,correction]};
  check(balance(next,original.teamId)>=0,'Correction would create negative balance.');
  for(const l of original.lines){const q=quantities(next,original.teamId,l.itemId);check(q.purchased>=q.returned&&q.returned>=0&&q.purchased<=(d.catalog.find(i=>i.id===l.itemId)!.limit||(l.itemId==='twine'?100000:0)),'Correct dependent transactions first.');}
  d.transactions.push(correction);
}
export function minimumOpening(rounds:number,reservePerFutureRound:number){return (rounds-1)*reservePerFutureRound+1;}
export function advanceDepot(d:Depot,phase:unknown,requiredOpening=0){
  const phases=['STANDARD','EMERGENCY','RETURN','LOCKED'];
  check(d.confirmed,'Confirm catalog and toolkit policy first.');
  check(phase===phases[phases.indexOf(d.phase)+1]&&d.phase!=='LOCKED','Advance procurement in order.');
  check(!(d.requests??[]).some(r=>r.status==='PENDING'),'Resolve all pending requisitions first.');
  if(phase==='LOCKED'){const blocked=d.teams.filter(t=>balance(d,t.id)<requiredOpening);check(!blocked.length,'Insufficient BET opening capital for '+blocked.map(t=>t.name).join(', ')+'. Resolve before locking.');}
  d.phase=phase as Depot['phase'];
}
export function reopenDepot(d:Depot,reason:unknown){
  check(d.phase==='LOCKED'&&typeof reason==='string'&&reason.trim().length>0&&reason.length<=240,'Record a reason to reopen returns before BET starts.');
  d.phase='RETURN';
}
export function recordBridge(d:Depot,b:Body){
  check(typeof b.team==='string'&&d.teams.some(t=>t.id===b.team),'Unknown squad.');
  check(integer(b.cargo,0,1000000)&&integer(b.deadWeight,0,1000000)&&integer(b.excessCm,0,1000)&&integer(b.delays,0,1000),'Invalid bridge measurements.');
  check(b.status==='PASS'||b.status==='FAIL'||b.status==='DQ','Confirm bridge status.');
  check(b.status!=='PASS'||b.deadWeight>0,'A qualifying bridge must have a measured dead weight.');
  check(typeof b.notes==='string'&&b.notes.length<=400,'Invalid remarks.');
  const calculated=Math.max(0,b.cargo-b.excessCm*500-b.delays*250);
  const adjusted=b.status==='PASS'?(b.adjusted===undefined?calculated:b.adjusted):0;
  check(integer(adjusted,0,b.cargo),'Invalid confirmed adjusted load.');
  check(b.status!=='PASS'||(adjusted===calculated&&b.cargo>=10000&&b.cargo<=50000&&adjusted>=10000)||b.notes.trim(),'Explain qualification or adjusted load override.');
  d.bridges[b.team]={cargo:b.cargo,deadWeight:b.deadWeight,excessCm:b.excessCm,delays:b.delays,status:b.status,adjusted,notes:b.notes};
}
export function bridgeRanks(d:Depot){
  const rows=d.teams.flatMap(t=>d.bridges[t.id]?[{...t,...d.bridges[t.id]}]:[]);
  const compare=(a:typeof rows[number],b:typeof rows[number])=>Number(b.status==='PASS')-Number(a.status==='PASS')||b.adjusted-a.adjusted||(a.status==='PASS'&&b.status==='PASS'?b.adjusted*a.deadWeight-a.adjusted*b.deadWeight:0);
  rows.sort(compare);let rank=1;
  return rows.map((r,i)=>{if(i&&compare(rows[i-1],r))rank=i+1;return {...r,rank};});
}

// A twine cart line represents one roll. Actual grams are supplied at approval.
export function submitRequisition(d:Depot,teamId:string,b:Body,now:number){
 check(d.confirmed&&d.phase==='STANDARD','Standard procurement is not open.',409);
 check(d.teams.some(t=>t.id===teamId),'Unknown squad.',403);
 check(typeof b.requestId==='string'&&/^[a-zA-Z0-9-]{8,100}$/.test(b.requestId),'Invalid requisition identifier.');
 const requests=d.requests??=[];
 const old=requests.find(r=>r.id===b.requestId);
 if(old){check(old.teamId===teamId&&Array.isArray(b.lines)&&b.lines.length===old.lines.length&&b.lines.every((l,i)=>l?.itemId===old.lines[i].itemId&&l.quantity===old.lines[i].quantity),'Duplicate requisition identifier.',409);return;}
 check(!d.transactions.some(t=>t.id===b.requestId),'Duplicate transaction identifier.',409);
 check(!requests.some(r=>r.teamId===teamId&&r.status==='PENDING'),'Resolve the existing requisition before submitting another.',409);
 check(Array.isArray(b.lines)&&b.lines.length>0&&b.lines.length<=d.catalog.length,'Select materials.');
 const seen=new Set<string>();let estimated=0;
 const lines=(b.lines as RequisitionLine[]).map(l=>{
  check(l&&typeof l==='object','Invalid material line.');const item=d.catalog.find(i=>i.id===l.itemId);
  check(item&&!seen.has(item.id)&&integer(l.quantity,1,100000),'Invalid material quantity.');seen.add(item.id);
  check(item.id==='twine'?l.quantity===1&&maxQuantity(d,teamId,item,'STANDARD')>0:l.quantity<=maxQuantity(d,teamId,item,'STANDARD'),'Purchase exceeds limit: '+item.name);
  estimated+=item.id==='twine'?(item.limit||0)*item.price:l.quantity*item.price;
  return {itemId:item.id,quantity:l.quantity};
 });
 check(estimated<=balance(d,teamId),'Insufficient capital.');
 requests.push({id:b.requestId,teamId,kind:'STANDARD',lines,at:now,status:'PENDING'});
}
export function resolveRequisition(d:Depot,b:Body,now:number){
 const r=(d.requests??[]).find(r=>r.id===b.requestId);
 check(r&&r.status==='PENDING','Requisition already resolved or missing.',409);
 check(d.phase==='STANDARD'&&d.confirmed,'Standard procurement is not open.',409);
 check(b.decision==='APPROVE'||b.decision==='REJECT','Choose approve or reject.');
 check(b.reason===undefined||typeof b.reason==='string'&&b.reason.length<=240,'Invalid remarks.');
 if(b.decision==='APPROVE'){
  // Record before marking approved. The event transaction and revision guard prevent double deduction.
  recordDepot(d,{team:r.teamId,requestId:r.id,lines:b.lines},now,true);
  r.approvedLines=d.transactions.at(-1)!.lines.map(({itemId,quantity})=>({itemId,quantity}));
 }
 r.status=b.decision==='APPROVE'?'APPROVED':'REJECTED';r.resolvedAt=now;if(typeof b.reason==='string')r.reason=b.reason;
}
export function saveBridgePlacements(d:Depot,value:unknown){
 check(value&&typeof value==='object'&&!Array.isArray(value),'Provide squad placements.');
 const placements:Record<string,number>={};const seen=new Set<number>();
 for(const [id,rank] of Object.entries(value)){
  check(d.teams.some(t=>t.id===id)&&integer(rank,1,d.teams.length)&&!seen.has(rank),'Use each squad and placement only once.');
  placements[id]=rank;seen.add(rank);
 }
 d.placements=placements;
}
export function procurementView(d:Depot,teamId:string):Depot{
 return {...d,handlers:[],teams:d.teams.filter(t=>t.id===teamId),transactions:d.transactions.filter(t=>t.teamId===teamId),requests:(d.requests??[]).filter(r=>r.teamId===teamId),bridges:{},placements:{},betPlacements:{}};
}

// Rank by final bankroll only. Equal balances need an explicit organizer tie resolution.
export function automaticBetPlacements(teams:{id:string;balance:number}[]){
 const out:Record<string,number>={};
 for(const t of teams)if(teams.filter(x=>x.balance===t.balance).length===1)out[t.id]=1+teams.filter(x=>x.balance>t.balance).length;
 return out;
}
export function validateBetPlacements(teams:{id:string;balance:number}[],value:unknown){
 check(value&&typeof value==='object'&&!Array.isArray(value),'Provide BET placements.');
 const ranks:Record<string,number>={};const seen=new Set<number>();
 for(const [id,rank] of Object.entries(value)){
  const t=teams.find(t=>t.id===id);check(t&&integer(rank,1,teams.length)&&!seen.has(rank),'Use each squad and placement only once.');
  const first=1+teams.filter(x=>x.balance>t.balance).length,last=teams.filter(x=>x.balance>=t.balance).length;
  check(rank>=first&&rank<=last,'BET placements must follow final bankroll. Only tied squads can be reordered.');
  ranks[id]=rank;seen.add(rank);
 }
 return {...automaticBetPlacements(teams),...ranks};
}
export function missionScores(bridge:Record<string,number>,bet:Record<string,number>){
 const scores:Record<string,{bridge?:number;bet?:number}>={};
 for(const id of new Set([...Object.keys(bridge),...Object.keys(bet)]))scores[id]={...(bridge[id]?{bridge:missionCredit(bridge[id])}:{}),...(bet[id]?{bet:missionCredit(bet[id])}:{})};
 return scores;
}

export function equalMissionScores(a:Record<string,{bridge?:number;bet?:number}>,b:Record<string,{bridge?:number;bet?:number}>){
 return new Set([...Object.keys(a),...Object.keys(b)]).size===Object.keys(a).length&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(id=>a[id]?.bridge===b[id]?.bridge&&a[id]?.bet===b[id]?.bet);
}
