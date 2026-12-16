import test from 'node:test';
import assert from 'node:assert/strict';
import {syncDual,validDualCodes,normalizeFinalCode,validFinalCode} from '../src/lib/final-challenge';
test('shared numeric PINs, distinct squad-specific alphanumeric keys and bounded window',()=>{
 const x={unlockPin:'123456',boxPin:'0007',keys:{a:{code1:'TEST-301',code2:'ALPHA-BETA'},b:{code1:'TEST-302',code2:'DELTA-FOX'}},windowMs:3000};
 assert(validDualCodes(x));assert(!validDualCodes({...x,boxPin:'007'}));assert(!validDualCodes({...x,keys:{a:x.keys.a,b:{...x.keys.b,code2:'alpha-beta'}}}));assert(!validDualCodes({...x,windowMs:2000}));assert.equal(normalizeFinalCode(' test - 301 '),'TEST-301');assert(!validFinalCode('test/301'));
});
test('dual key synchronization accepts only opposite roles inside window',()=>{
 const a=syncDual(undefined,'captain',10000,3000);assert(!a.success);
 const repeat=syncDual(a.pending,'captain',11000,3000);assert(!repeat.success);assert.deepEqual(repeat.pending,a.pending);
 assert(syncDual(a.pending,'partner',13000,3000).success);
 const late=syncDual(a.pending,'partner',13001,3000);assert(!late.success);assert.match(late.message,/Synchronization failed/);
 assert(syncDual(late.pending,'captain',14000,3000).success);
 assert(syncDual({role:'partner',at:10000},'captain',10001,3000).success);
});
