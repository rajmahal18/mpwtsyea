import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeExclusions,excludedFrom} from '../src/lib/gameplay-availability';
import {eligibleRep,newBet,type Person,type Team} from '../src/lib/bet';
import {nominate} from '../src/lib/bet-game';
test('default, whole-event and activity-specific exclusions',()=>{
 assert.deepEqual(normalizeExclusions([]),[]);
 assert.deepEqual(normalizeExclusions(['RACE','BET']),['BET','RACE']);
 assert.deepEqual(normalizeExclusions(['ALL','RACE']),['ALL']);
 assert.equal(excludedFrom(['RACE'],'BET'),false);
 assert.equal(excludedFrom(['ALL'],'MIND'),true);
 assert.throws(()=>normalizeExclusions(['UNKNOWN']));
 assert.throws(()=>normalizeExclusions(['BET','BET']));
});
test('excluded captain retains identity but does not block eligible repeats',()=>{
 const captain={id:'c',captain:true,excluded:true} as Person;
 const agent={id:'a',captain:false} as Person;
 const t={members:[captain,agent],appearances:{a:1},reps:[],accepted:[]} as unknown as Team;
 const r={...newBet().rules,rotate:true,reuse:true,self:true,appearances:2,reps:1};
 assert.equal(eligibleRep(captain,t,r),false);
 assert.equal(eligibleRep(agent,t,r),true);
 assert.throws(()=>nominate(t,r,['c']));
 nominate(t,r,['a']);assert.deepEqual(t.reps,['a']);
});
