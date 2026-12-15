import {test} from 'node:test';
import assert from 'node:assert/strict';
import {effectiveMode,modeDestination,eventModes,isEventMode} from '../src/lib/event-mode';
const base='/events/event-1';
test('all declared modes validate and arbitrary strings do not',()=>{for(const m of eventModes)assert(isEventMode(m));assert(!isEventMode('ADMIN'));assert(!isEventMode(null));});
test('role overrides are independent and archived events retain legacy behavior',()=>{const e={participantMode:'VOTING',facilitatorMode:'JUDGING'};assert.equal(effectiveMode(e,'PARTICIPANT'),'VOTING');assert.equal(effectiveMode(e,'FACILITATOR'),'JUDGING');assert.equal(effectiveMode(e,'ORGANIZER'),'AUTO');assert.equal(effectiveMode({...e,archivedAt:new Date()},'PARTICIPANT'),'AUTO');});
test('judging never routes unassigned users into scoring',()=>{assert.equal(modeDestination('event-1','FACILITATOR','JUDGING',true),base+'/judging');assert.equal(modeDestination('event-1','FACILITATOR','JUDGING',false),base);assert.equal(modeDestination('event-1','PARTICIPANT','JUDGING',true),base);});
test('mode paths use existing permission-protected pages',()=>{for(const role of ['FACILITATOR','PARTICIPANT']){assert.equal(modeDestination('event-1',role,'VOTING',false),base+'/voting');assert.equal(modeDestination('event-1',role,'RESULTS',false),base+'/results');assert.equal(modeDestination('event-1',role,'RACE',false),base);assert.equal(modeDestination('event-1',role,'FINAL',false),base);assert.equal(modeDestination('event-1',role,'STANDBY',false),role==='PARTICIPANT'?base+'/standby':base);assert.equal(modeDestination('event-1',role,'AUTO',false),null);}for(const m of eventModes)assert.equal(modeDestination('event-1','ORGANIZER',m,true),null);});

test('Bridge and BOYA route only assigned roles to the game',()=>{
 assert.equal(modeDestination('event-1','PARTICIPANT','BRIDGE',false,{captain:true}),base+'/bridge-building');
 assert.equal(modeDestination('event-1','PARTICIPANT','BRIDGE',false),base);
 assert.equal(modeDestination('event-1','FACILITATOR','BRIDGE',false,{quartermaster:true}),base+'/bridge-building');
 assert.equal(modeDestination('event-1','FACILITATOR','BRIDGE',false),base);
 assert.equal(modeDestination('event-1','PARTICIPANT','BET',false,{captain:true}),base+'/bet-agent');
 assert.equal(modeDestination('event-1','PARTICIPANT','BET',false,{selected:true}),base+'/bet-agent');
 assert.equal(modeDestination('event-1','PARTICIPANT','BET',false),base);
 assert.equal(modeDestination('event-1','FACILITATOR','BET',false),base);
 assert.equal(modeDestination('event-1','FACILITATOR','BET',false,{betJudge:true}),base+'/bet-agent');
});
