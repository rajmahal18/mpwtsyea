import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseVotingInput,eligibleVoter,eligibleCandidate,validateBallot,votingStatus,completeCandidatePool,votingStandings,votingTurnout,profileVotingCategory,type VotingConfig,type VotingPerson} from '../src/lib/voting';
const config:VotingConfig={voterMode:'PARTICIPANTS',voterRoles:[],voterTeamIds:[],voterMembershipIds:[],candidateIds:['one','two','faci'],maxChoices:1,allowSelf:false,allowSameTeam:true};
const one:VotingPerson={id:'one',name:'One',role:'PARTICIPANT',teamId:'red',teamName:'Red',active:true};
const two:VotingPerson={...one,id:'two',name:'Two',teamId:'blue'};
const faci:VotingPerson={...one,id:'faci',role:'FACILITATOR',teamId:null};

test('assigned squad handlers can be candidates or explicit voters without becoming participants',()=>{
 const handler={...faci,squadHandlerTeamId:'red',squadHandlerTeamName:'Red'};
 assert(eligibleCandidate(config,one,handler));
 assert(!eligibleCandidate({...config,allowSameTeam:false},one,handler));
 assert(eligibleCandidate({...config,allowSameTeam:false},two,handler));
 assert(!eligibleVoter(config,handler));
 assert(eligibleVoter({...config,voterMode:'SQUAD_HANDLERS'},handler));
 assert(!eligibleVoter({...config,voterMode:'SQUAD_HANDLERS'},faci));
 assert(!eligibleVoter({...config,voterMode:'SQUAD_HANDLERS'},{...handler,active:false}));
 assert(!eligibleVoter({...config,voterMode:'TEAMS',voterTeamIds:['red']},handler));
});
test('Male/Female ballot requires one choice from each category in one submission',()=>{
 const c:VotingConfig={...config,candidateIds:['m1','m2','f1','f2'],maxChoices:2,categories:[{id:'MALE',name:'Male',candidateIds:['m1','m2']},{id:'FEMALE',name:'Female',candidateIds:['f1','f2']}]};
 const people=c.candidateIds.map(id=>({...two,id}));
 assert.deepEqual(validateBallot(['m1','f1'],c,one,people),['f1','m1']);
 for(const choices of [[],['m1'],['f1'],['m1','m2'],['f1','f2'],['m1','f1','f2'],['m1','m1']])assert.throws(()=>validateBallot(choices,c,one,people));
 assert(completeCandidatePool(c,one,people));assert(!completeCandidatePool(c,one,people.filter(p=>p.id.startsWith('m'))));
 const input={name:'Agents of the Night',instructions:'',opensAt:'2026-10-20T10:00:00Z',closesAt:'2026-10-20T11:00:00Z',config:c};assert.equal(parseVotingInput(input).config.categories?.length,2);
 for(const categories of [[c.categories![0]],[c.categories![0],{...c.categories![1],candidateIds:[]}],[c.categories![0],{...c.categories![1],candidateIds:['m1','f1','f2']}],[{...c.categories![0],candidateIds:['m1']},c.categories![1]]])assert.throws(()=>parseVotingInput({...input,config:{...c,categories}}));
});
test('category results rank independently with shared ties, zero-vote rows and frozen category assignments',()=>{
 const c:VotingConfig={...config,candidateIds:['m1','m2','m3','f1','f2'],maxChoices:2,categories:[{id:'MALE',name:'Male',candidateIds:['m1','m2','m3']},{id:'FEMALE',name:'Female',candidateIds:['f1','f2']}]};
 const rows=votingStandings(c,c.candidateIds.map(id=>({...two,id,sex:'F'})),['m1','m2','f1','f1'].map(candidateMembershipId=>({candidateMembershipId})));
 assert.deepEqual(rows.map(r=>[r.id,r.category,r.rank]),[['m1','MALE',1],['m2','MALE',1],['m3','MALE',null],['f1','FEMALE',1],['f2','FEMALE',null]]);
 assert.equal(profileVotingCategory('M'),'MALE');assert.equal(profileVotingCategory('female'),'FEMALE');assert.equal(profileVotingCategory(null),null);assert.equal(profileVotingCategory('unknown'),null);
});
test('voter scopes support participants, roles, teams and explicit individuals',()=>{
 assert(eligibleVoter(config,one));assert(!eligibleVoter(config,faci));
 assert(eligibleVoter({...config,voterMode:'ROLES',voterRoles:['FACILITATOR']},faci));
 assert(!eligibleVoter({...config,voterMode:'TEAMS',voterTeamIds:['red']},two));
 assert(eligibleVoter({...config,voterMode:'PEOPLE',voterMembershipIds:['faci']},faci));
 assert(!eligibleVoter(config,{...one,active:false}));
});
test('candidate rules reject self, same team and inactive people without blocking unassigned candidates',()=>{
 assert(!eligibleCandidate(config,one,one));assert(eligibleCandidate(config,one,two));
 assert(!eligibleCandidate({...config,allowSameTeam:false},one,{...two,teamId:'red'}));
 assert(eligibleCandidate({...config,allowSameTeam:false},one,faci));
 assert(!eligibleCandidate(config,one,{...two,active:false}));
});
test('ballots require distinct eligible choices within the configured limit',()=>{
 assert.deepEqual(validateBallot(['two'],config,one,[one,two,faci]),['two']);
 for(const choices of [[],['one'],['two','two'],['two','faci'],['foreign']])assert.throws(()=>validateBallot(choices,config,one,[one,two,faci]));
 assert.throws(()=>validateBallot(['two'],config,faci,[one,two,faci]));
});
test('voting schedule uses inclusive opening and exclusive closing, independent of the race stage',()=>{
 const p={enabled:true,publishedAt:null,opensAt:'2026-10-20T10:00:00Z',closesAt:'2026-10-20T11:00:00Z'},event={archivedAt:null,state:'FINALIZED'};
 assert.equal(votingStatus(p,event,new Date(p.opensAt)),'Open');assert.equal(votingStatus(p,event,new Date(p.closesAt)),'Ended');
 assert.equal(votingStatus(p,{...event,state:'PAUSED'},new Date(p.opensAt)),'Paused');
 assert.equal(votingStatus(p,{...event,archivedAt:new Date()},new Date(p.opensAt)),'Archived');
 assert.equal(votingStatus({...p,enabled:false},event,new Date(p.opensAt)),'Closed');
});
test('voting configuration rejects impossible schedules and incomplete eligibility',()=>{
 const input={name:'Showstealer',instructions:'',opensAt:'2026-10-20T10:00:00Z',closesAt:'2026-10-20T11:00:00Z',config};assert.equal(parseVotingInput(input).name,'Showstealer');
 assert.throws(()=>parseVotingInput({...input,opensAt:'2026-02-31T10:00:00Z'}));
 assert.throws(()=>parseVotingInput({...input,closesAt:input.opensAt}));
 assert.throws(()=>parseVotingInput({...input,config:{...config,maxChoices:4}}));
 assert.throws(()=>parseVotingInput({...input,config:{...config,voterMode:'PEOPLE'}}));
 assert.throws(()=>parseVotingInput({...input,config:{...config,candidateIds:['one']}}));
});


test('squad awards enforce own squad, assigned handlers, no self-vote and separate shared winners',()=>{
 const red2={...one,id:'red2',name:'Red two'},blue2={...two,id:'blue2',name:'Blue two'},handler={...faci,squadHandlerTeamId:'red'};
 const people=[one,red2,two,blue2,handler,faci];
 const c:VotingConfig={...config,squadAward:true,candidateIds:['one','red2','two','blue2'],squadGroups:[{id:'red',name:'Red',candidateIds:['one','red2']},{id:'blue',name:'Blue',candidateIds:['two','blue2']}]};
 assert(eligibleVoter(c,one));assert(eligibleVoter(c,handler));assert(!eligibleVoter(c,faci));assert(!eligibleVoter(c,{...one,teamId:null}));
 assert.deepEqual(validateBallot(['red2'],c,one,people),['red2']);assert.deepEqual(validateBallot(['one'],c,handler,people),['one']);
 for(const [voter,id] of [[one,'one'],[one,'two'],[handler,'two'],[one,'faci']] as const)assert.throws(()=>validateBallot([id],c,voter,people));
 assert(!eligibleCandidate(c,one,{...red2,teamId:'blue'}));
 const results=votingStandings(c,people,['one','red2','two','two'].map(candidateMembershipId=>({candidateMembershipId})));
 assert.deepEqual(results.map(r=>[r.id,r.squadId,r.rank]),[['one','red',1],['red2','red',1],['two','blue',1],['blue2','blue',null]]);
 const input={name:'Cornerstone',instructions:'',opensAt:'2026-10-20T10:00:00Z',closesAt:'2026-10-20T11:00:00Z',config:c};
 assert.equal(parseVotingInput(input).config.squadAward,true);
 for(const patch of [{allowSelf:true},{maxChoices:2},{allowSameTeam:false},{voterMode:'SQUAD_HANDLERS'},{squadAward:'yes'}])assert.throws(()=>parseVotingInput({...input,config:{...c,...patch}}));
});


test('met-agent ballots require a mutual accepted meeting for each Male/Female choice',()=>{
 const people=['m1','m2','f1','f2'].map(id=>({...two,id,role:'PARTICIPANT' as const}));
 const c:VotingConfig={...config,metAgentsOnly:true,maxChoices:2,candidateIds:people.map(p=>p.id),categories:[{id:'MALE',name:'Male',candidateIds:['m1','m2']},{id:'FEMALE',name:'Female',candidateIds:['f1','f2']}]};
 const voter={...one,metAgentIds:['m1','f1']};
 assert.deepEqual(validateBallot(['m1','f1'],c,voter,people),['f1','m1']);
 for(const choices of [['m2','f1'],['m1','f2'],['m1'],['f1','f2']])assert.throws(()=>validateBallot(choices,c,voter,people));
 assert(!completeCandidatePool(c,{...voter,metAgentIds:['m1']},people));
 assert(!eligibleCandidate(c,one,people[0]));assert(!eligibleCandidate(c,voter,{...people[0],role:'FACILITATOR'}));
 const input={name:'Most Congenial',instructions:'',opensAt:'2026-10-20T10:00:00Z',closesAt:'2026-10-20T11:00:00Z',config:c};
 assert.equal(parseVotingInput(input).config.metAgentsOnly,true);
 for(const patch of [{metAgentsOnly:'yes'},{allowSelf:true},{allowSameTeam:false},{squadAward:true},{categories:undefined}])assert.throws(()=>parseVotingInput({...input,config:{...c,...patch}}));
});


test('five congeniality choices are distinct met agents, without gender quotas, with separate result winners',()=>{
 const candidates=['m1','m2','m3','f1','f2','f3'],people=candidates.map(id=>({...two,id}));
 const c:VotingConfig={...config,metAgentsOnly:true,candidateIds:candidates,maxChoices:5,resultCategories:[{id:'MALE',name:'Male',candidateIds:['m1','m2','m3']},{id:'FEMALE',name:'Female',candidateIds:['f1','f2','f3']}]};
 const voter={...one,metAgentIds:candidates};
 assert.deepEqual(validateBallot(['m1','m2','m3','f1','f2'],c,voter,people),['f1','f2','m1','m2','m3']);
 assert.deepEqual(validateBallot(['m1'],c,voter,people),['m1']);
 for(const choices of [[],candidates,['m1','m1']])assert.throws(()=>validateBallot(choices,c,voter,people));
 assert.throws(()=>validateBallot(['f3'],c,{...voter,metAgentIds:['m1']},people));
 const input={name:'Most Congenial',instructions:'',opensAt:'2026-10-20T10:00:00Z',closesAt:'2026-10-20T11:00:00Z',config:c};
 const parsed=parseVotingInput(input).config;assert.equal(parsed.maxChoices,5);assert.equal(parsed.categories,undefined);assert.equal(parsed.resultCategories?.length,2);
 for(const patch of [{maxChoices:4},{allowSelf:true},{categories:c.resultCategories},{resultCategories:undefined}])assert.throws(()=>parseVotingInput({...input,config:{...c,...patch}}));
 const rows=votingStandings(c,people,['m1','m1','f1','f2','f2'].map(candidateMembershipId=>({candidateMembershipId})));
 assert.equal(rows.find(r=>r.id==='m1')?.rank,1);assert.equal(rows.find(r=>r.id==='f2')?.rank,1);assert.equal(rows.find(r=>r.id==='f1')?.rank,2);
});


test('direct Congeniality does not require meetings and keeps five distinct choices with Male/Female winners',()=>{
 const candidates=['m1','m2','m3','f1','f2','f3'],people=candidates.map(id=>({...two,id}));
 const c:VotingConfig={...config,congeniality:true,maxChoices:5,candidateIds:candidates,resultCategories:[{id:'MALE',name:'Male',candidateIds:['m1','m2','m3']},{id:'FEMALE',name:'Female',candidateIds:['f1','f2','f3']}]};
 assert.deepEqual(validateBallot(candidates.slice(0,5),c,one,people),['f1','f2','m1','m2','m3']);assert(completeCandidatePool(c,one,people));
 assert(!eligibleCandidate(c,one,{...people[0],role:'FACILITATOR'}));assert.throws(()=>validateBallot(candidates,c,one,people));assert.throws(()=>validateBallot(['m1','m1'],c,one,people));
 const input={name:'Most Congenial',instructions:'',opensAt:'2026-10-20T10:00:00Z',closesAt:'2026-10-20T11:00:00Z',config:c};
 assert.equal(parseVotingInput(input).config.congeniality,true);assert.equal(parseVotingInput(input).config.metAgentsOnly,undefined);
 for(const patch of [{metAgentsOnly:true},{allowSelf:true},{congeniality:'yes'},{resultCategories:undefined}])assert.throws(()=>parseVotingInput({...input,config:{...c,...patch}}));
});

test('turnout counts only distinct ballots from eligible voters and stays within 100 percent',()=>{
 assert.deepEqual(votingTurnout(['a','b','c'],['a','a','foreign']),{eligibleVoterCount:3,turnoutCount:1,turnoutPercent:33,remainingCount:2});
 assert.deepEqual(votingTurnout([],['a']),{eligibleVoterCount:0,turnoutCount:0,turnoutPercent:0,remainingCount:0});
 assert.deepEqual(votingTurnout(['a','b'],['a','b','foreign']),{eligibleVoterCount:2,turnoutCount:2,turnoutPercent:100,remainingCount:0});
});


test('weighted Cornerstone counts distinct participant ballots, not handler, and retains fractional power',()=>{
 const red=[one,...['a','b','c','d'].map(id=>({...one,id,name:id}))];
 const handler={...faci,squadHandlerTeamId:'red'},people=[...red,handler,two];
 const c:VotingConfig={...config,squadAward:true,weightedHandler:true,singleWinner:true,candidateIds:red.map(p=>p.id),squadGroups:[{id:'red',name:'Red',candidateIds:red.map(p=>p.id)}]};
 const choices=[{voterMembershipId:'one',candidateMembershipId:'a'},{voterMembershipId:'b',candidateMembershipId:'a'},{voterMembershipId:'c',candidateMembershipId:'b'},{voterMembershipId:handler.id,candidateMembershipId:'b'},{voterMembershipId:two.id,candidateMembershipId:'b'}];
 const ranks=votingStandings(c,people,choices);
 assert.equal(ranks.find(r=>r.id==='a')?.votes,2);
 assert.equal(ranks.find(r=>r.id==='b')?.votes,2.5);
 assert.equal(ranks.find(r=>r.id==='b')?.rank,1);
 assert.equal(votingStandings(c,people,[choices[3]]).find(r=>r.id==='b')?.votes,0);
 assert.throws(()=>votingStandings(c,people,[{candidateMembershipId:'b'}]));
 assert.deepEqual(validateBallot(['a'],c,handler,people),['a']);
 assert.throws(()=>validateBallot(['a'],c,two,people));
});
test('direct mixed Congeniality supports all event roles without scan or quotas',()=>{
 const candidates=['m1','m2','m3','f1','f2','f3'],people=candidates.map(id=>({...two,id}));
 const c:VotingConfig={...config,congeniality:true,singleWinner:true,voterMode:'ROLES',voterRoles:['PARTICIPANT','FACILITATOR','ORGANIZER'],maxChoices:5,candidateIds:candidates,resultCategories:[{id:'MALE',name:'Male',candidateIds:candidates.slice(0,3)},{id:'FEMALE',name:'Female',candidateIds:candidates.slice(3)}]};
 const parsed=parseVotingInput({name:'Congeniality',instructions:'',opensAt:'2026-10-20T10:00:00Z',closesAt:'2026-10-20T11:00:00Z',config:c}).config;
 assert.equal(parsed.singleWinner,true);
 for(const voter of [one,faci,{...faci,role:'ORGANIZER' as const}])assert.equal(validateBallot(candidates.slice(0,5),parsed,voter,people).length,5);
 assert.throws(()=>validateBallot(['m1','m1'],parsed,faci,people));
});
