import {test} from 'node:test';
import assert from 'node:assert/strict';
import {commsScope,canReadChannel,parseCommsMessage,commsByteRange} from '../src/lib/comms';
import {maxAudioBytes} from '../src/lib/comms-limits';
const member={role:'PARTICIPANT',active:true,userActive:true,isCaptain:true,teamId:'yellow',finalAssigned:false,archived:false};
const base={teamId:'yellow',id:'cc9e3e57-31fe-45a1-889d-a4e2c2b025aa'};
test('commander can only read own squad',()=>{const scope=commsScope(member);assert.equal(scope,'yellow');assert(canReadChannel(scope,'yellow'));assert(!canReadChannel(scope,'red'));});
test('ordinary participant and captain without team denied',()=>{assert.equal(commsScope({...member,isCaptain:false}),null);assert.equal(commsScope({...member,teamId:null}),null);assert(!canReadChannel(null,'yellow'));});
test('HQ and explicitly authorized facilitators can reach all squads',()=>{assert.equal(commsScope({...member,role:'ORGANIZER'}),'ALL');assert.equal(commsScope({...member,role:'FACILITATOR',finalAssigned:true}),'ALL');assert.equal(commsScope({...member,role:'FACILITATOR'}),null);assert(canReadChannel('ALL','red'));});
test('inactive, archived and unknown roles denied',()=>{for(const changes of [{active:false},{userActive:false},{archived:true},{role:'UNKNOWN'}])assert.equal(commsScope({...member,...changes}),null);});
test('text normalized, no audio fields',()=>{assert.deepEqual(parseCommsMessage({...base,text:'  Copy HQ  '}),{...base,text:'Copy HQ',audio:null,mime:null});});
test('empty, oversized, non-string and invalid IDs rejected',()=>{for(const raw of [{...base,text:' '},{...base,text:'x'.repeat(1001)},{...base,text:3},{...base,id:'bad',text:'ok'},{...base,teamId:'',text:'ok'}])assert.throws(()=>parseCommsMessage(raw));});
test('supported voice container headers accepted',()=>{for(const [mime,bytes] of [['audio/webm',Buffer.from([26,69,223,163,1])],['audio/mp4',Buffer.from('0000ftyp1234')],['audio/ogg',Buffer.from('OggS1234')]] as const){const result=parseCommsMessage({...base,audio:bytes.toString('base64'),mime});assert.equal(result.mime,mime);assert.deepEqual(Buffer.from(result.audio!),bytes);assert.equal(result.text,null);}});
test('mismatched MIME, unsupported format and invalid encoding denied',()=>{for(const audio of ['@@@@',Buffer.from('<html>').toString('base64')])assert.throws(()=>parseCommsMessage({...base,audio,mime:'audio/webm'}));assert.throws(()=>parseCommsMessage({...base,audio:'T2dnUw==',mime:'text/html'}));});
test('mixed payload and oversized audio denied',()=>{const audio=Buffer.alloc(maxAudioBytes+1);audio.set([26,69,223,163]);assert.throws(()=>parseCommsMessage({...base,audio:audio.toString('base64'),mime:'audio/webm'}));assert.throws(()=>parseCommsMessage({...base,text:'hello',audio:'T2dnUw==',mime:'audio/ogg'}));});

test('audio ranges support Safari-style initial probe and seeking',()=>{assert.equal(commsByteRange(null,10),null);assert.deepEqual(commsByteRange('bytes=0-1',10),{start:0,end:1});assert.deepEqual(commsByteRange('bytes=5-',10),{start:5,end:9});assert.deepEqual(commsByteRange('bytes=-3',10),{start:7,end:9});assert.deepEqual(commsByteRange('bytes=2-999',10),{start:2,end:9});});
test('invalid and unsatisfiable audio ranges denied',()=>{for(const value of ['bytes=10-11','bytes=5-1','bytes=-0','bytes=','bytes=0-1,3-4','items=0-1','bytes=999999999999999999999-'])assert.equal(commsByteRange(value,10),false);});
