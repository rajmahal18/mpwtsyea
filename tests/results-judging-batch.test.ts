import test from 'node:test';
import assert from 'node:assert/strict';
import {eligibleJudgingRole,ownScorePreview,sortOwnScores} from '../src/lib/judging';
import {missionResults,type OverallBreakdown} from '../src/lib/overall-breakdown';
import {overallStandings,missionBreakdown,type OverallConfig} from '../src/lib/overall';

test('only staff roles are eligible, drafts remain clearly differentiated and zero counts',()=>{
 assert(eligibleJudgingRole('ORGANIZER'));assert(eligibleJudgingRole('FACILITATOR'));assert(!eligibleJudgingRole('PARTICIPANT'));
 const criteria=[{id:'a',name:'A',description:'',maximum:60},{id:'b',name:'B',description:'',maximum:40}];
 assert.deepEqual(ownScorePreview(criteria),{total:null,count:0,status:'Not scored',invalid:false});
 const submitted={candidateId:'a',scores:{a:45,b:35},version:1,submittedAt:'now'};
 assert.equal(ownScorePreview(criteria,submitted).total,80);
 assert.equal(ownScorePreview(criteria,submitted).status,'Submitted');
 assert.deepEqual(ownScorePreview(criteria,submitted,{values:{a:'0',b:'41'},invalid:false}),{total:0,count:1,status:'Draft',invalid:true});
 assert.equal(ownScorePreview(criteria,{...submitted,submittedAt:null}).status,'Draft');
 assert.deepEqual(sortOwnScores([{name:'Empty',total:null},{name:'Zero',total:0},{name:'High',total:80}]).map(r=>r.name),['High','Zero','Empty']);
});
test('standalone mission uses canonical weighted totals and placement credit including ties',()=>{
 const config:OverallConfig={raceRule:'POINTS',events:[{id:'mission',name:'Mission',source:'BUILD_BET',weight:30,bridgeWeight:70,credits:[100,90,80],ranks:{},scores:{a:{bridge:100,bet:40},b:{bridge:70,bet:100},c:{bridge:70,bet:100}}}]};
 const teams=['a','b','c'].map(id=>({id,name:id,points:0,color:'blue'}));
 const rows=overallStandings(config,teams).map(r=>({id:r.id,name:r.name,color:'blue',total:r.value,rank:r.rank,values:r.contributions.map(c=>({id:c.eventId,judgeScores:[],judgeSum:null,average:null,rank:c.rank,credit:c.credit,contribution:c.contribution,raceScore:null,mission:missionBreakdown(config.events[0],r.id),submitted:0,expected:0}))}));
 const breakdown:OverallBreakdown={visible:true,organizer:true,eventId:'event',checkedAt:'now',activities:[{id:'mission',name:'Mission',source:'BUILD_BET',weight:30,bridgeWeight:70,maximum:null,judges:[]}],rows};
 const [mission]=missionResults(breakdown);
 assert(mission.complete);assert.deepEqual(mission.rows.map(r=>[r.id,r.bridge,r.bet,r.total,r.rank,r.credit,r.contribution]),[['a',70,12,82,1,100,30],['b',49,30,79,2,85,25.5],['c',49,30,79,2,85,25.5]]);
 rows[0].values[0].mission.total=null;
 assert(!missionResults(breakdown)[0].complete);
});
