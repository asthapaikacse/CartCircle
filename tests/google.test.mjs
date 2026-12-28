import {test} from 'node:test';
import assert from 'node:assert/strict';
import {beginGoogle,readGoogle,googleIdentity} from '../lib/google.mjs';
const config={clientId:'test',clientSecret:'secret',secret:'x'.repeat(32),redirectUri:'https://cartcircle-n5cs.vercel.app/api/cart'};
test('state, expiry, revision, PKCE and tampering',()=>{
 const g=beginGoogle(config,'v3',1000), u=new URL(g.url), state=u.searchParams.get('state');
 assert.equal(u.searchParams.get('code_challenge_method'),'S256');
 assert.ok(readGoogle(g.cookie,state,config,'v3',1001).verifier);
 for(const args of [[g.cookie,'wrong',config,'v3',1001],[g.cookie,state,config,'v2',1001],[g.cookie,state,config,'v3',601001],[g.cookie+'x',state,config,'v3',1001]])assert.throws(()=>readGoogle(...args));
});
test('verified Gmail only; tokens not returned',async()=>{
 const mock=p=>async url=>({ok:true,json:async()=>url.includes('/token')?{access_token:'private'}:p});
 const p={email:'A@gmail.com',email_verified:true,sub:'123',name:'A'};
 assert.deepEqual(await googleIdentity('code','verifier',config,mock(p)),{email:'a@gmail.com',sub:'123',name:'A'});
 await assert.rejects(googleIdentity('code','verifier',config,mock({...p,email_verified:false})));
 await assert.rejects(googleIdentity('code','verifier',config,mock({...p,email:'a@example.com'})));
});
