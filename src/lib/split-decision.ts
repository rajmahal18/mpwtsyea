export const QUESTION_MS=10_000, QUESTION_COUNT=10, GRACE_MS=15_000, COUNTDOWN_MS=8000;
export type Language='en'|'fil';
export type Visual={kind:'swatches';colors:[string,string]}|{kind:'circle';color:string}|{kind:'word';text:string;color:string}|{kind:'arrow';word:string;direction:'left'|'right'}|{kind:'circles';left:number;right:number};
export type Question={id:string;language:Language;category:string;difficulty:'easy'|'medium'|'tricky';prompt:string;choices:[string,string];correct:0|1;visual?:Visual;archived:boolean;source?:string};
export type PublicQuestion=Omit<Question,'correct'|'source'|'archived'|'difficulty'|'category'|'language'>;
export type Packet={setId:string;questions:PublicQuestion[];startsAt:number|null;graceMs:number};
export type Answer={index:number;choice:0|1;at:number};
export function publicQuestion(q:Question):PublicQuestion{
 const v=q.visual;let visual:Visual|undefined;
 if(v?.kind==='swatches')visual={kind:v.kind,colors:[...v.colors]};
 if(v?.kind==='circle')visual={kind:v.kind,color:v.color};
 if(v?.kind==='word')visual={kind:v.kind,text:v.text,color:v.color};
 if(v?.kind==='arrow')visual={kind:v.kind,word:v.word,direction:v.direction};
 if(v?.kind==='circles')visual={kind:v.kind,left:v.left,right:v.right};
 return {id:q.id,prompt:q.prompt,choices:[...q.choices],...(visual?{visual}:{})};
}
export function shuffle<T>(items:readonly T[],random:()=>number){const copy=[...items];for(let i=copy.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}return copy;}
// Keep language and difficulty comparable for each slot, without requiring global uniqueness.
export const blueprint:readonly [Language,Question['difficulty']][]=[['en','easy'],['fil','easy'],['en','medium'],['en','tricky'],['fil','medium'],['en','easy'],['en','medium'],['fil','tricky'],['en','medium'],['en','easy']];
export function assignQuestions(bank:Question[],used:readonly string[],random:()=>number,avoidBySlot?:readonly Set<string>[]):Question[]{
 const active=bank.filter(q=>!q.archived),seen=new Set<string>(),history=new Set(used);
 return blueprint.map(([language,difficulty],slot)=>{
  const pool=active.filter(q=>q.language===language&&q.difficulty===difficulty&&!seen.has(q.id));
  if(!pool.length)throw new Error(`Not enough active ${language}/${difficulty} questions. Restore or add questions.`);
  const fresh=pool.filter(q=>!history.has(q.id));const eligible=fresh.length?fresh:pool;const distinct=eligible.filter(q=>!avoidBySlot?.[slot]?.has(q.id));const q=shuffle(distinct.length?distinct:eligible,random)[0];seen.add(q.id);avoidBySlot?.[slot]?.add(q.id);
  // Shuffle swatch positions while preserving spatial LEFT/RIGHT labels.
  if(random()<0.5)return {...q};
  if(q.visual?.kind==='swatches'&&q.choices[0]==='LEFT'&&q.choices[1]==='RIGHT')return {...q,visual:{kind:'swatches',colors:[q.visual.colors[1],q.visual.colors[0]]},correct:(1-q.correct) as 0|1};
  return {...q,choices:[q.choices[1],q.choices[0]],correct:(1-q.correct) as 0|1};
 });
}
export function questionIndex(start:number,now:number){return Math.max(-1,Math.min(QUESTION_COUNT,Math.floor((now-start)/QUESTION_MS)));}
export function answerTiming(start:number,answer:Answer,received:number,grace=GRACE_MS){
 if(!Number.isInteger(answer.index)||answer.index<0||answer.index>=QUESTION_COUNT||![0,1].includes(answer.choice)||!Number.isSafeInteger(answer.at))return 'invalid';
 const opens=start+answer.index*QUESTION_MS,closes=opens+QUESTION_MS;
 if(answer.at<opens||answer.at>=closes||received<opens||answer.at>received+1000||received>=start+QUESTION_COUNT*QUESTION_MS+grace)return 'invalid';
 return received>=closes?'offline':'live';
}

export function applyAnswers(questions:Question[],existing:Record<string,Answer>,batch:unknown[],start:number,received:number){
 const answers={...existing},rejected:number[]=[];let added=0;
 for(const raw of batch){
  if(!raw||typeof raw!=='object')continue;
  const a=raw as Answer;if(!Number.isInteger(a.index)||a.index<0||a.index>=QUESTION_COUNT)continue;
  if(answers[a.index])continue;
  if(!questions[a.index]||answerTiming(start,a,received)==='invalid'){rejected.push(a.index);continue;}
  // Keep only the three validated fields; do not persist arbitrary client payloads.
  answers[a.index]={index:a.index,choice:a.choice,at:a.at};added++;
 }
 const accepted=Object.values(answers),correct=accepted.filter(a=>questions[a.index]?.correct===a.choice).length;
 const addedLate=Object.values(answers).filter(a=>!existing[a.index]&&answerTiming(start,a,received)==='offline').length;
 return {answers,accepted:Object.keys(answers).map(Number),rejected:[...new Set(rejected)].filter(i=>!answers[i]),correct,answered:accepted.length,added,addedLate};
}
export type Standing={id:string;name:string;color:string;joined:number;ready:number;correct:number;answered:number;late:number};
export function compareScores(a:Standing,b:Standing){return b.correct*a.joined-a.correct*b.joined;}
export function rankSquads(rows:Standing[]){return [...rows].filter(r=>r.joined>0).sort((a,b)=>compareScores(a,b)||a.name.localeCompare(b.name));}
export function leaders(rows:Standing[]){const ranked=rankSquads(rows);return ranked.filter(r=>compareScores(r,ranked[0])===0).map(r=>r.id);}
export function releaseOrder(existing:string[],winners:string[],all:string[]){const released=[...existing];if(winners.length!==1)return {released,tied:winners};if(!released.includes(winners[0]))released.push(winners[0]);const rest=all.filter(id=>!released.includes(id));if(rest.length===1)released.push(rest[0]);return {released,tied:[]};}
function validVisual(v:Visual|undefined){
 if(v===undefined)return true;if(!v||typeof v!=='object')return false;
 const color=(x:unknown)=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
 if(v.kind==='swatches')return Array.isArray(v.colors)&&v.colors.length===2&&v.colors.every(color)&&v.colors[0]!==v.colors[1];
 if(v.kind==='circle')return color(v.color);
 if(v.kind==='word')return color(v.color)&&typeof v.text==='string'&&v.text.length>0&&v.text.length<=24;
 if(v.kind==='arrow')return typeof v.word==='string'&&v.word.length<=24&&['left','right'].includes(v.direction);
 if(v.kind==='circles')return [v.left,v.right].every(n=>Number.isInteger(n)&&n>=1&&n<=12)&&v.left!==v.right;
 return false;
}
export function validateQuestion(q:Question){return !!q&&typeof q==='object'&&typeof q.id==='string'&&q.id.length>0&&q.id.length<=80&&['en','fil'].includes(q.language)&&['easy','medium','tricky'].includes(q.difficulty)&&typeof q.category==='string'&&q.category.length>0&&q.category.length<=60&&typeof q.prompt==='string'&&q.prompt.trim().length>0&&q.prompt.length<=180&&Array.isArray(q.choices)&&q.choices.length===2&&q.choices.every(c=>typeof c==='string'&&c.trim().length>0&&c.length<=80)&&q.choices[0].trim().toLowerCase()!==q.choices[1].trim().toLowerCase()&&[0,1].includes(q.correct)&&typeof q.archived==='boolean'&&validVisual(q.visual)&&(q.source===undefined||typeof q.source==='string'&&q.source.length<=500);}
export function validateBank(value:unknown):value is Question[]{return Array.isArray(value)&&value.length>0&&value.length<=1000&&value.every(q=>validateQuestion(q))&&new Set(value.map(q=>q.id)).size===value.length;}
