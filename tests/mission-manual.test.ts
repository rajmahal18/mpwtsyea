import test from 'node:test';
import assert from 'node:assert/strict';
import {validateOverall,overallStandings,defaultOverall,type ComponentEvent} from '../src/lib/overall';
import {advanceSet,cumulative,type GameData} from '../src/lib/mind-games';
import {newBet,newChallenge,validateBet,effective,limitsFor,ranges,eligibleRep,type Movement,type Person} from '../src/lib/bet';
import {init,prepare,control,captainAction} from '../src/lib/bet-game';
import {rankStationRace} from '../src/lib/station-ranking';

test('one normalized composite, pending and zero are distinct',()=>{
 const e:ComponentEvent={id:'build',name:'Build and Bet',source:'BUILD_BET',weight:30,credits:[100,90],ranks:{},scores:{a:{bridge:90,bet:80},b:{bridge:0}}};
 const rows=()=>overallStandings(validateOverall({events:[e]},['a','b']),['a','b'].map(id=>({id,name:id,color:'gray',points:0})));
 assert.equal(rows()[0].value,0);
 assert.equal(rows()[0].contributions[0].credit,null);
 assert.equal(rows()[1].contributions[0].rank,null);
 e.scores!.b.bet=0;
 assert.equal(rows()[0].contributions[0].credit,100);
 assert.equal(rows()[1].contributions[0].credit,90);
 e.bridgeWeight=50;
 assert.equal(rows()[0].value,30);
 e.scores!.a.bet=101;
 assert.throws(rows);
});

test('set reset preserves ranks, clears eliminations, retains shared cumulative ties',()=>{
 const d:GameData={title:'test',rehearsal:true,seconds:10,selected:['a','b'],rounds:1,round:1,sets:4,completed:1,
  roster:['a','b'].map((id,i)=>({id,name:id,avatar:null,team:id,squad:id,color:'gray',out:i||undefined})),
  decisions:[],excused:[],screen:'Summary',page:0,skip:false,questions:[],finalized:true};
 advanceSet(d);
 assert.equal(d.completed,0);
 assert.ok(d.roster.every(a=>!a.out));
 const first=d.priorSets![0];
 assert.deepEqual(first.map(t=>t.rank),[1,2]);
 const second=first.map(t=>({...t,rank:3-t.rank}));
 assert.deepEqual(cumulative([first,second]).map(t=>[t.sum,t.rank]),[[3,1],[3,1]]);
 assert.deepEqual(cumulative([first,second,first]).map(t=>t.sum),[4,5]);
});

test('two-agent prediction locks, reserve, correction and final all-in',()=>{
 const c=newBet();
 c.session.rounds=2;
 c.selected=['a','b'];
 c.rules.reps=2;
 c.rules.reserve=2000;
 c.rules.substitute=true;
 c.challenges=[1,2].map(()=>({...newChallenge(),category:'Skill',title:'Task',brackets:'0-3, 4-6, 7-10'}));
 assert.throws(()=>ranges('1-3,3-5'));
 const roster:Person[]=c.selected.map(id=>({id,name:id,team:'t',squad:'Squad',color:'gray',avatar:null,captain:id==='a'}));
 const d=init(validateBet(c,true)), entries:Movement[]=[];
 prepare(d,roster,entries);
 const run=(action:string,body={})=>control(d,{action,...body},entries,100,[]);
 const captain=(action:string,body={})=>captainAction(d,d.teams[0],roster[0],{action,...body,teamVersion:d.teams[0].version},entries);
 run('select');
 assert.throws(()=>captain('nominate',{ids:['a']}));
 captain('nominate',{ids:c.selected});
 run('lockReps');
 assert.throws(()=>run('substitute',{team:'t',ids:c.selected}));
 run('reveal');run('open');
 const wager={confirmed:true,value:2000,prediction:'4-6'};
 assert.throws(()=>captain('wager',{...wager,value:9000}));
 assert.throws(()=>captain('wager',{...wager,prediction:'other'}));
 captain('wager',wager);
 run('lockWagers');run('showWagers');run('begin');run('close');
 run('evaluate',{team:'t',value:5});
 run('finalize');run('settle');
 assert.equal(d.teams[0].balance,12000);
 assert.throws(()=>run('settle'));
 run('undo');run('evaluate',{team:'t',value:10});run('finalize');run('settle');
 assert.equal(d.teams[0].balance,8000);
 const final=effective(c,1);
 assert.equal(limitsFor(final,8000,10000).max,8000);
 assert.equal(eligibleRep(roster[0],{...d.teams[0],appearances:{a:2}},final),false);
});

test('seven regular station placements use 80/20 and success/failure scores',()=>{
 const teams=Array.from({length:7},(_,i)=>({id:String(i),name:String(i),color:'gray',stationIds:['s']}));
 const result=rankStationRace(teams,teams.map(({id},i)=>({teamId:id,stationId:'s',durationSeconds:i+1,timePenaltySeconds:0})),teams.map(({id},i)=>({teamId:id,successful:i!==6})));
 assert.deepEqual(result.map(r=>r.breakdown.regularPoints),[100,90,80,70,60,50,40]);
 assert.equal(result[0].value,100);
 assert.equal(result[6].value,42);
 assert.equal(defaultOverall(7).events[0].weight,30);
});
