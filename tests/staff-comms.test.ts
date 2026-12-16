import {test} from 'node:test';
import assert from 'node:assert/strict';
import {staffRole,staffChannel,staffMessageVisible} from '../src/lib/staff-comms';
test('only organizer and facilitator are staff',()=>{for(const role of ['ORGANIZER','FACILITATOR'])assert.equal(staffRole(role),true);for(const role of ['PARTICIPANT','AGENT','ADMIN',''])assert.equal(staffRole(role),false);});
test('DM key is reciprocal and distinct across pairs',()=>{assert.equal(staffChannel('a','b'),staffChannel('b','a'));assert.notEqual(staffChannel('a','b'),staffChannel('a','c'));assert.notEqual(staffChannel('a','b:c'),staffChannel('a:b','c'));assert.equal(staffChannel('a','group'),'group');});
test('only sender and recipient can read a private message',()=>{const m={channel:staffChannel('a','b'),senderId:'a',recipientId:'b'};assert(staffMessageVisible(m,'a'));assert(staffMessageVisible(m,'b'));assert(!staffMessageVisible(m,'c'));});
test('group message has no individual recipient',()=>{assert(staffMessageVisible({channel:'group',senderId:'a',recipientId:null},'c'));assert(!staffMessageVisible({channel:'group',senderId:'a',recipientId:'b'},'c'));});
