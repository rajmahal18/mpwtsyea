import assert from 'node:assert/strict';
import {test} from 'node:test';
import {applyAnswers,assignQuestions,answerTiming,blueprint,leaders,publicQuestion,questionIndex,rankSquads,releaseOrder,validateBank,validateQuestion,QUESTION_MS,GRACE_MS,type Question,type Standing} from '../src/lib/split-decision';
import {modeDestination,effectiveMode} from '../src/lib/event-mode';
const fixture:Question[]=(['en','fil'] as const).flatMap(language=>(['easy','medium','tricky'] as const).flatMap(difficulty=>Array.from({length:12},(_,i)=>({id:`${language}-${difficulty}-${i}`,language,difficulty,category:'Test',prompt:`${i} + 1?`,choices:[String(i+1),String(i+2)] as [string,string],correct:0 as const,archived:false}))));
const rand=()=>0.999;
const start=1_000_000;
const row=(id:string,joined:number,correct:number):Standing=>({id,name:id,color:'#abcdef',joined,ready:joined,correct,answered:correct,late:0});
test('bank validation rejects duplicate IDs, malformed choices and unsafe visual payloads',()=>{
 assert(validateBank(fixture));assert(!validateBank([fixture[0],fixture[0]]));assert(!validateQuestion({...fixture[0],choices:['Yes','yes']}));assert(!validateQuestion({...fixture[0],visual:{kind:'circles',left:500000,right:1}}));assert(!validateBank([null]));
});
test('assignment preserves exact 7/3 language mix, 4/4/2 difficulty mix and archived exclusions',()=>{
 const bank=fixture.map((q,i)=>({...q,archived:i===0}));const q=assignQuestions(bank,[],rand);
 assert.equal(q.length,10);assert.equal(new Set(q.map(x=>x.id)).size,10);assert.equal(q.filter(x=>x.language==='en').length,7);assert.equal(q.filter(x=>x.language==='fil').length,3);assert.deepEqual(q.map(x=>[x.language,x.difficulty]),blueprint);assert(!q.some(x=>x.archived));
 assert(q.every(x=>x.choices[x.correct]===bank.find(b=>b.id===x.id)!.choices[0]));
});
test('assignment prefers fresh questions and minimizes shared squad slots without failing when history exhausted',()=>{
 const slots=Array.from({length:10},()=>new Set<string>());const a=assignQuestions(fixture,[],rand,slots);const b=assignQuestions(fixture,[],rand,slots);assert(a.every((q,i)=>q.id!==b[i].id));
 const c=assignQuestions(fixture,a.map(x=>x.id),rand);assert(c.every(q=>!a.some(p=>p.id===q.id)));assert.equal(assignQuestions(fixture,fixture.map(q=>q.id),rand).length,10);assert.throws(()=>assignQuestions(fixture.filter(q=>q.language==='en'),[],rand),/Not enough/);
});
test('public packet strips keys, provenance and arbitrary visual metadata',()=>{
 const q={...fixture[0],source:'private',visual:{kind:'circle',color:'#2e8b57',correct:0}} as unknown as Question;
 const projected=publicQuestion(q);assert.deepEqual(Object.keys(projected).sort(),['choices','id','prompt','visual']);assert.deepEqual(projected.visual,{kind:'circle',color:'#2e8b57'});
});
test('fixed time slots progress continuously across all ten questions without resetting after refresh',()=>{
 assert.equal(questionIndex(start,start-1),-1);for(let i=0;i<10;i++){assert.equal(questionIndex(start,start+i*QUESTION_MS),i);assert.equal(questionIndex(start,start+(i+1)*QUESTION_MS-1),i);}assert.equal(questionIndex(start,start+100000),10);
});
test('online and queued offline responses use their own window and a bounded synchronization grace',()=>{
 const answer={index:3,choice:0 as const,at:start+31000};assert.equal(answerTiming(start,answer,start+32000),'live');assert.equal(answerTiming(start,answer,start+80000),'offline');assert.equal(answerTiming(start,answer,start+100000+GRACE_MS-1),'offline');assert.equal(answerTiming(start,answer,start+100000+GRACE_MS),'invalid');assert.equal(answerTiming(start,{...answer,at:start+40000},start+41000),'invalid');assert.equal(answerTiming(start,answer,start+29000),'invalid');
});
test('first response wins; repeated batches never duplicate points; wrong/timeout remain zero',()=>{
 const q=assignQuestions(fixture,[],rand);const a={index:0,choice:q[0].correct,at:start+100};const first=applyAnswers(q,{},[a,{...a,choice:1-a.choice}],start,start+200);assert.equal(first.correct,1);assert.equal(first.answered,1);
 const second=applyAnswers(q,first.answers,[a,{index:1,choice:1-q[1].correct,at:start+10100},{index:2,choice:q[2].correct,at:start+20100}],start,start+40000);assert.equal(second.correct,2);assert.equal(second.answered,3);assert.equal(second.addedLate,2);assert.equal(applyAnswers(q,second.answers,[a],start,start+50000).added,0);assert.equal(Object.keys(second.answers).length,3);
});
test('simulated 153 independent packets retain the ten-point maximum and exact squad denominator',()=>{
 const sizes=[22,23,22,21,22,21,22];const rows=sizes.map((n,t)=>{let correct=0;for(let i=0;i<n;i++){const qs=assignQuestions(fixture,[],Math.random);const batch=qs.map((q,j)=>({index:j,choice:q.correct,at:start+j*10000+500}));const result=applyAnswers(qs,{},batch,start,start+100001);assert.equal(result.answered,10);correct+=result.correct;}return row(String(t),n,correct);});assert.equal(sizes.reduce((a,b)=>a+b),153);assert.equal(leaders(rows).length,7);assert(rows.every(r=>r.correct/r.joined===10));
});
test('standings use exact ratios, not rounded values; ties do not release; final squad releases automatically',()=>{
 const rows=[row('A',23,184),row('B',21,168),row('C',22,175)];assert.deepEqual(leaders(rows),['A','B']);assert.deepEqual(rankSquads(rows).map(r=>r.id),['A','B','C']);assert.deepEqual(releaseOrder([],['A','B'],['A','B','C']),{released:[],tied:['A','B']});assert.deepEqual(releaseOrder(['A'],['B'],['A','B','C']),{released:['A','B','C'],tied:[]});assert.deepEqual(leaders([]),[]);
});
test('Split Decision destination remains separate from the existing race and facilitator paths',()=>{
 assert.equal(effectiveMode({participantMode:'SPLIT'},'PARTICIPANT'),'SPLIT');assert.equal(modeDestination('e','PARTICIPANT','SPLIT',false),'/events/e/split-decision');assert.equal(modeDestination('e','FACILITATOR','SPLIT',false),'/events/e');assert.equal(modeDestination('e','PARTICIPANT','RACE',false),'/events/e');
});
