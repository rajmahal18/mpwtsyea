import test from 'node:test';
import assert from 'node:assert/strict';
import {createDepot,configureDepot,recordDepot,reverseDepot,advanceDepot,balance,quantities,recordBridge,bridgeRanks,minimumOpening,reopenDepot,submitRequisition,resolveRequisition,procurementView,saveBridgePlacements,missionScores,automaticBetPlacements,validateBetPlacements} from '../src/lib/build-bet';
import {newBet,newChallenge,validateBet,effective,limitsFor,eligibleRep,type Person,type Movement} from '../src/lib/bet';
import {init,prepare,control,captainAction,nominate} from '../src/lib/bet-game';
const squads=[{id:'a',name:'Alpha'},{id:'b',name:'Bravo'}];
function depot(){const d=createDepot(squads);configureDepot(d,{capital:1000000,catalog:d.catalog.map(i=>i.id==='twine'?{...i,limit:100}:i),handlers:[],wholeRoll:true},[]);return d;}
const purchase=(id:string,team:string,itemId:string,quantity:number)=>({requestId:id,team,lines:[{itemId,quantity}]});
test('catalog confirmation, exact unit pricing, cumulative limits, returns and reversals',()=>{
 const fresh=createDepot(squads);assert.throws(()=>recordDepot(fresh,purchase('request-1','a','skewers',1),1));
 const d=depot();
 recordDepot(d,purchase('request-1','a','skewers',80),1);
 assert.equal(balance(d,'a'),840000);assert.equal(balance(d,'b'),1000000);
 assert.throws(()=>recordDepot(d,purchase('request-1','a','skewers',1),2));
 assert.throws(()=>recordDepot(d,purchase('request-2','a','skewers',21),2));
 assert.throws(()=>recordDepot(d,purchase('request-3','a','twine',99),2));
 recordDepot(d,purchase('request-4','a','twine',100),2);
 assert.equal(balance(d,'a'),770000);
 advanceDepot(d,'EMERGENCY');recordDepot(d,purchase('request-5','a','skewers',20),3);
 assert.equal(balance(d,'a'),710000);
 advanceDepot(d,'RETURN');recordDepot(d,purchase('request-6','a','skewers',10),4);
 assert.equal(balance(d,'a'),720000);assert.deepEqual(quantities(d,'a','skewers'),{purchased:100,returned:10});
 assert.throws(()=>recordDepot(d,purchase('request-7','a','skewers',91),4));
 reverseDepot(d,{requestId:'reverse-1',transaction:'request-6',reason:'count correction'},5);
 assert.equal(balance(d,'a'),710000);assert.throws(()=>reverseDepot(d,{requestId:'reverse-2',transaction:'request-6',reason:'duplicate'},6));
 advanceDepot(d,'LOCKED');assert.throws(()=>recordDepot(d,purchase('request-8','a','skewers',1),6));
});
test('insufficient funds and dependent reversal do not mutate',()=>{
 const d=depot();recordDepot(d,purchase('request-1','a','skewers',100),1);
 advanceDepot(d,'EMERGENCY');advanceDepot(d,'RETURN');recordDepot(d,purchase('request-2','a','skewers',50),2);
 assert.throws(()=>reverseDepot(d,{requestId:'reverse-1',transaction:'request-1',reason:'bad'},3));assert.equal(d.transactions.length,2);
 const tiny=createDepot(squads,100);configureDepot(tiny,{capital:100,catalog:tiny.catalog,handlers:[],wholeRoll:true},[]);
 assert.throws(()=>recordDepot(tiny,purchase('request-3','a','skewers',1),1));assert.equal(tiny.transactions.length,0);
});
test('bridge rank uses adjusted cargo, then strength-to-weight ratio',()=>{
 const d=depot();const result={cargo:35000,deadWeight:300,excessCm:2,delays:1,status:'PASS',notes:''};
 recordBridge(d,{...result,team:'a'});recordBridge(d,{...result,team:'b',deadWeight:250});
 assert.equal(d.bridges.a.adjusted,33750);assert.deepEqual(bridgeRanks(d).map(r=>r.id),['b','a']);
 recordBridge(d,{...result,team:'b',status:'DQ'});assert.equal(d.bridges.b.adjusted,0);assert.equal(bridgeRanks(d)[0].id,'a');
 assert.throws(()=>recordBridge(d,{...result,team:'a',cargo:5000}));
});
function game(){
 const c=newBet();c.session={...c.session,integrated:true,starting:1000000,rounds:2,futureReserve:10000};
 const people:Person[]=squads.flatMap(t=>[0,1].map(i=>({id:t.id+i,name:t.id+i,team:t.id,squad:t.name,color:'gray',avatar:null,captain:i===0})));
 c.selected=people.map(p=>p.id);c.challenges=[1,2].map(()=>({...newChallenge(),title:'Task',category:'Skill',brackets:'0-3,4-10'}));
 const d=init(validateBet(c,true));d.depot=depot();recordDepot(d.depot,purchase('request-1','a','skewers',100),1);advanceDepot(d.depot,'EMERGENCY');advanceDepot(d.depot,'RETURN');recordDepot(d.depot,purchase('request-2','a','skewers',50),2);advanceDepot(d.depot,'LOCKED');
 const entries:Movement[]=[];prepare(d,people,entries);return {d,entries,people};
}
test('opening capital replay, dynamic reserves and round-specific minima',()=>{
 const {d,entries,people}=game();const a=d.teams.find(t=>t.id==='a')!;assert.equal(a.balance,850000);assert.equal(entries.filter(e=>e.teamId==='a').reduce((n,e)=>n+e.amount,0),850000);
 const run=(action:string,body={})=>control(d,{action,...body},entries,100,[]);
 run('select');assert.equal(d.rules.reserve,10000);
 for(const t of d.teams)captainAction(d,t,people.find(p=>p.team===t.id&&p.captain)!,{action:'nominate',ids:[t.id+'0'],teamVersion:t.version},entries);
 run('lockReps');run('reveal');assert.throws(()=>run('open',{minimum:850000}));assert.equal(d.stage,'REVEALED');
 run('open',{minimum:20000});assert.equal(d.rules.min,20000);
 assert.throws(()=>captainAction(d,a,people[0],{action:'wager',confirmed:true,prediction:'0-3',value:840001,teamVersion:a.version},entries));
 for(const t of d.teams)captainAction(d,t,people.find(p=>p.team===t.id&&p.captain)!,{action:'wager',confirmed:true,prediction:'0-3',value:t.balance-10000,teamVersion:t.version},entries);
 run('lockWagers');run('showWagers');run('begin');run('close');for(const t of d.teams)run('evaluate',{team:t.id,value:5});run('finalize');run('settle');run('publish');run('next');
 assert.equal(a.balance,10000);run('select');assert.equal(d.rules.reserve,0);assert.equal(eligibleRep(people[0],a,d.rules),false);
 for(const t of d.teams)captainAction(d,t,people.find(p=>p.team===t.id&&p.captain)!,{action:'nominate',ids:[t.id+'1'],teamVersion:t.version},entries);
 run('lockReps');run('reveal');assert.throws(()=>run('open',{minimum:10001}));run('open',{minimum:10000});assert.equal(limitsFor(d.rules,a.balance,a.opening!).max,10000);
});
test('rotation crossing is opt-in and requires all remaining unused agents',()=>{
 const {d,people}=game(),t=d.teams.find(t=>t.id==='a')!;t.appearances={'a0':1};
 const r={...effective(d.config,0),reps:2};assert.equal(eligibleRep(people[0],t,r),false);
 assert.throws(()=>nominate(t,r,['a0','a1']));nominate(t,{...r,rotationCross:true},['a0','a1']);
 t.appearances={'a0':2};assert.equal(eligibleRep(people[0],t,{...r,rotationCross:true}),false);
});

test('eight-round reserve schedule and pre-BET capital gate',()=>{
 const c=newBet();c.session={...c.session,integrated:true,rounds:8,starting:1000000};
 c.challenges=Array.from({length:8},()=>({...newChallenge(),brackets:'0-3,4-10'}));
 assert.deepEqual(c.challenges.map((_,i)=>effective(c,i).reserve),[70000,60000,50000,40000,30000,20000,10000,0]);
 assert.equal(minimumOpening(8,10000),70001);
 const d=depot();advanceDepot(d,'EMERGENCY');advanceDepot(d,'RETURN');
 assert.throws(()=>advanceDepot(d,'LOCKED',1000001));assert.equal(d.phase,'RETURN');
 advanceDepot(d,'LOCKED',70001);assert.throws(()=>reopenDepot(d,''));reopenDepot(d,'correct physical return');assert.equal(d.phase,'RETURN');
});

test('Commander requisition is pending without charging; approval uses actual twine grams and adjusted quantities',()=>{
 const d=createDepot(squads);configureDepot(d,{capital:1000000,catalog:d.catalog,handlers:[],wholeRoll:true},[]);
 const request={requestId:'request-101',lines:[{itemId:'skewers',quantity:20},{itemId:'twine',quantity:1}]};
 submitRequisition(d,'a',request,1);assert.equal(balance(d,'a'),1000000);assert.equal(d.requests?.length,1);
 submitRequisition(d,'a',request,1);assert.equal(d.requests?.length,1);
 submitRequisition(d,'a',{...request,lines:request.lines.map(({itemId,quantity})=>({quantity,itemId}))},1);
 assert.equal(d.requests?.length,1);
 assert.throws(()=>submitRequisition(d,'a',{...request,lines:[{itemId:'glue',quantity:1}]},1));
 assert.deepEqual(procurementView({...d,betPlacements:{a:1,b:2}},'a').betPlacements,{});
 assert.throws(()=>submitRequisition(d,'b',request,1));assert.throws(()=>advanceDepot(d,'EMERGENCY'));
 assert.throws(()=>recordDepot(d,{...request,team:'a'},1));
 assert.equal(procurementView(d,'b').requests?.length,0);assert.equal(procurementView(d,'a').teams.length,1);
 resolveRequisition(d,{requestId:request.requestId,decision:'APPROVE',lines:[{itemId:'skewers',quantity:25},{itemId:'twine',quantity:43}]},2);
 assert.equal(balance(d,'a'),919900);assert.equal(d.requests?.[0].status,'APPROVED');
 assert.throws(()=>resolveRequisition(d,{requestId:request.requestId,decision:'APPROVE',lines:request.lines},3));
 assert.throws(()=>recordDepot(d,purchase('request-102','a','twine',1),3));
 submitRequisition(d,'b',{requestId:'request-103',lines:[{itemId:'glue',quantity:1}]},3);
 assert.throws(()=>reverseDepot(d,{transaction:request.requestId,requestId:'request-103',reason:'Collision'},3));
 assert.equal(balance(d,'a'),919900);
 resolveRequisition(d,{requestId:'request-103',decision:'REJECT'},4);assert.equal(balance(d,'b'),1000000);
 advanceDepot(d,'EMERGENCY');assert.throws(()=>recordDepot(d,purchase('request-104','b','twine',43),5));
 advanceDepot(d,'RETURN');assert.throws(()=>recordDepot(d,purchase('request-105','a','twine',20),6));
 recordDepot(d,purchase('request-106','a','twine',43),6);assert.equal(balance(d,'a'),950000);
 assert.throws(()=>recordDepot(d,purchase('request-107','a','twine',43),7));
});
test('Manual Bridge rank credits and final bankroll ranks with explicit tie resolution',()=>{
 const d=depot();saveBridgePlacements(d,{a:1,b:2});assert.throws(()=>saveBridgePlacements(d,{a:1,b:1}));
 assert.deepEqual(missionScores(d.placements!,{a:2,b:1}),{a:{bridge:100,bet:90},b:{bridge:90,bet:100}});
 const teams=[{id:'a',balance:10},{id:'b',balance:20},{id:'c',balance:20}];
 assert.deepEqual(automaticBetPlacements(teams),{a:3});assert.throws(()=>validateBetPlacements(teams,{a:1,b:2,c:3}));
 assert.deepEqual(validateBetPlacements(teams,{b:2,c:1}),{a:3,b:2,c:1});
 assert.throws(()=>validateBetPlacements(teams,{b:1,c:1}));
});
