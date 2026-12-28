import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sendSupportMail} from '../lib/support-mail.mjs';
const ticket={id:'abc',category:'Technical bug report',name:'User',email:'user@example.org',body:'Broken button',stamp:0};
const env={ADMIN_EMAIL:'admin@example.org',REVIEWER_EMAIL:'review@example.org',RESEND_API_KEY:'test',MAIL_FROM:'onboarding@resend.dev'};
test('private recipient and correct report payload',async()=>{
 for(const category of ['General query or doubt','Technical bug report']) assert.equal(await sendSupportMail({...ticket,category},env,async(url,opts)=>{const b=JSON.parse(opts.body);assert.equal(url,'https://api.resend.com/emails');assert.deepEqual(b.to,['admin@example.org']);assert.match(b.subject,new RegExp(category));assert.match(b.text,/Broken button/);assert.equal(opts.headers['Idempotency-Key'],'support/abc');return {ok:true};}),'accepted');
});
test('missing configuration, provider failure, timeout and reviewer fallback',async()=>{
 assert.equal(await sendSupportMail(ticket,{},()=>{throw Error('unexpected');}),'not_configured');
 assert.equal(await sendSupportMail(ticket,env,async()=>({ok:false})),'failed');
 assert.equal(await sendSupportMail(ticket,env,async()=>{throw Error('timeout');}),'failed');
 assert.equal(await sendSupportMail(ticket,{...env,ADMIN_EMAIL:''},async(u,o)=>{assert.deepEqual(JSON.parse(o.body).to,['review@example.org']);return {ok:true};}),'accepted');
});
