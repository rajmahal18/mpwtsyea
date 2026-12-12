import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {squads}=JSON.parse(readFileSync(new URL('../prisma/tech-services-roster.json',import.meta.url),'utf8'));
assert.equal(squads.length,7);
const ids=new Set(),names=new Set();
const counts=[22,23,22,21,22,21,22];
for(const [i,s] of squads.entries()){
 assert.equal(s.id,`S0${i+1}`);assert.equal(s.participants.length,counts[i]);assert.match(s.color_hex,/^#[0-9a-f]{6}$/i);
 const commanders=s.participants.filter(p=>p.role==='commander');
 assert.equal(commanders.length,s.commander_id===null?0:1);
 assert.equal(commanders[0]?.id??null,s.commander_id);
 if(s.commander_id===null) assert.equal(s.id,'S01');
 for(const p of s.participants){assert.match(p.id,new RegExp(`^${s.id}-P\\d{2}$`));assert.ok(!ids.has(p.id));ids.add(p.id);assert.ok(p.name.trim());const n=p.name.trim().toLowerCase();assert.ok(!names.has(n),`Duplicate name: ${p.name}`);names.add(n);}
 console.log(`${s.id}: ${s.name} — ${s.participants.length} agents`);
}
assert.equal(ids.size,153);console.log('PASS: 153 unique agents, seven squads, six commanders; Squad 1 commander pending.');
