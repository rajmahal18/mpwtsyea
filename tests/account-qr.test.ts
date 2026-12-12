import test from 'node:test';
import assert from 'node:assert/strict';
import {accountQrFilename,accountQrUrl} from '../src/lib/account-qr';

test('account QR uses the configured deployment origin and immutable account path',()=>{
 assert.equal(accountQrUrl('user_123','https://tech-services.example.org/'), 'https://tech-services.example.org/players/user_123');
 assert.equal(accountQrUrl('user_123','https://preview.example.org'), 'https://preview.example.org/players/user_123');
});
test('account QR rejects invalid origins and unsafe IDs',()=>{
 assert.throws(()=>accountQrUrl('user','not a URL'));
 assert.throws(()=>accountQrUrl('../admin','https://example.org'));
 assert.throws(()=>accountQrUrl('user','javascript:alert(1)'));
});
test('account QR filename is safe and keeps its image extension',()=>{
 assert.equal(accountQrFilename('Demo Agent','png'),'Demo-Agent-account-qr.png');
 assert.equal(accountQrFilename('!!!','svg'),'participant-account-qr.svg');
});
