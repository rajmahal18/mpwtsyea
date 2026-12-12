import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validDefusalPin,finalSubmissionTeam,finalTerminalModeOpen} from '../src/lib/final-challenge';
test('defusal PINs preserve leading zeros and accept exactly six ASCII digits',()=>{
 for(const pin of ['000001','123456','000000'])assert(validDefusalPin(pin));
 for(const pin of [123456,'12345','1234567','123 45','12345a','１２３４５６','123456\n',null])assert(!validDefusalPin(pin));
});

test('universal terminals require explicit squad selection and an approved session',()=>{
 assert.equal(finalSubmissionTeam(true,'squad-a','squad-b',true),'squad-b');
 assert.equal(finalSubmissionTeam(true,'squad-a','squad-b',false),null);
 for(const invalid of [undefined,null,'',123,{},'x'.repeat(129)])assert.equal(finalSubmissionTeam(true,'squad-a',invalid,true),null);
});
test('legacy captain mode remains tied to own squad',()=>{
 assert.equal(finalSubmissionTeam(false,'squad-a',undefined,false),'squad-a');
 assert.equal(finalSubmissionTeam(false,'squad-a','squad-a',false),'squad-a');
 assert.equal(finalSubmissionTeam(false,'squad-a','squad-b',true),null);
 assert.equal(finalSubmissionTeam(false,null,undefined,true),null);
});
test('universal submissions are only open in Automatic and Final Mission modes',()=>{
 for(const mode of ['AUTO','FINAL'])assert(finalTerminalModeOpen(mode));
 for(const mode of ['RACE','JUDGING','VOTING','RESULTS','STANDBY',''])assert(!finalTerminalModeOpen(mode));
});
