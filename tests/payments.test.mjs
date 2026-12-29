import test from 'node:test';
import assert from 'node:assert/strict';
import {person,change} from '../lib/order.mjs';
import {project} from '../lib/core.mjs';
import {notificationRecipients} from '../lib/settlement.mjs';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
function sample(){
  const o={id:'test',currency:'INR',host:'h',status:'Locked',people:{h:person('Host'),a:person('A'),b:person('B')},lines:[{uid:'a',id:'x',max:5000,total:2050},{uid:'b',id:'y',max:5000,total:1000}],rev:0,history:[]};
  const go=(action,u='a',data={},time=100)=>change(o,{action,rev:o.rev,...data},u,u,time);
  const quote={prices:{x:2050,y:1000},fees:0,bill:3050,discount:0,pay:'Test & Co',upi:'demo@bank',minutes:1};
  go('quote','h',quote);go('approve');go('approve','b');
  return {o,go,quote};
}
test('one active attempt blocks duplicate debits, quote changes and checkout',()=>{
 const {o,go,quote}=sample();go('startTransfer');
 const p=o.people.a;
 assert.equal(p.attempt.amount,2050);
 for(const action of ['startTransfer','withdraw','sent','resetTransfer'])assert.throws(()=>go(action));
 for(const action of ['cancel','claim','quote'])assert.throws(()=>go(action,'h',quote));
 assert.throws(()=>go('exclude','h',{who:'a'},70000));
 go('sent','a',{reference:'sample-1',attemptId:p.attempt.id},70000);
 assert.throws(()=>go('sent','a',{reference:'sample-1'}));
 assert.throws(()=>go('received','b',{who:'a'}));
 go('received','h',{who:'a'});
 assert.equal(p.paid,2050);assert.throws(()=>go('exclude','h',{who:'a'},70000));
 assert.equal(p.payments.at(-1).kind,'Payment confirmed');
 assert(!JSON.stringify(project(o,'b')).includes('sample-1'));
 assert(!JSON.stringify(project(o,'visitor')).includes('demo@bank'));
 assert(JSON.stringify(project(o,'h')).includes('sample-1'));
});
test('outstanding reminders, dispute, reset, cooldown and deadline',()=>{
 const {o,go}=sample();go('startTransfer');
 assert.deepEqual(notificationRecipients(o,'remind','','h'),['b']);
 go('remind','h');assert.throws(()=>go('remind','h'));
 go('resetTransfer','a',{attemptId:o.people.a.attempt.id,checked:true});
 go('issue','a',{body:'Amount wrong'});
 assert.throws(()=>go('startTransfer'));
 assert.deepEqual(notificationRecipients(o,'remind','','h'),['b']);
 go('resolve');assert.throws(()=>go('exclude','h',{who:'a'}));
 assert.throws(()=>go('startTransfer','a',{},60100));
 go('exclude','h',{who:'a'},60100);
 assert(!project(o,'a').upi);assert(!project(o,'a').people.b);
});
test('refund states require declaration and separate buyer acknowledgement',()=>{
 const {o,go}=sample();go('startTransfer');go('sent','a',{attemptId:o.people.a.attempt.id,reference:'sample-2'});
 go('received','h',{who:'a'});go('cancel','h');
 assert.throws(()=>go('refundOk'));go('refund','h',{who:'a'});assert.throws(()=>go('close','h'));
 assert.throws(()=>go('refundOk','b'));go('refundOk');go('close','h');
 assert.equal(o.people.a.paid,0);assert.equal(o.people.a.payments.at(-1).amount,2050);
});
test('UPI QR contains exact paise, valid escaped recipient, distinct attempts and dashboard text',()=>{
 const {o,go,quote}=sample();
 assert.throws(()=>sample().go('quote','h',{...quote,upi:'x@y&am=5'}));
 const usd=sample();usd.o.currency='USD';assert.throws(()=>usd.go('quote','h',quote));
 go('startTransfer');const t=o.people.a.attempt;
 const root={};const ctx={document:{querySelector:()=>root,addEventListener(){}},location:{search:''},localStorage:{},window:{},URLSearchParams,o:project(o,'a'),t};
 vm.createContext(ctx);
 for(const file of ['qr','app'])vm.runInContext(readFileSync('public/'+file+'.js','utf8').split('window.addEventListener("online"')[0],ctx);
 const uri=vm.runInContext('upiQrPayload(o,t)',ctx);
 const detail=vm.runInContext('M={id:"a"};O=o;detail()',ctx);
 assert.match(detail,/Transfer in progress/);
 assert.doesNotMatch(detail,/data-a="startTransfer"/);

 const u=new URL(uri);
 assert.equal(u.searchParams.get('pn'),'Test & Co');assert.equal(u.searchParams.get('am'),'20.50');
 assert.equal(u.searchParams.get('tr'),t.id);
 const matrix=ctx.window.cartQR(uri);
 assert(matrix.length>=21 && matrix.every(r=>r.length===matrix.length));
 const html=vm.runInContext('M={id:"a"};O=o;paymentDashboard([o])+paymentLog(o)+paymentActions(o,o.people.a)',ctx);
 assert.match(html,/In progress/);assert.match(html,/Transfer in progress/);assert.doesNotMatch(html,/data-a="startTransfer"/);
 go('resetTransfer','a',{checked:true,attemptId:t.id});go('startTransfer');
 assert.notEqual(t.id,o.people.a.attempt.id);
});

test('both payment dialogs offer QR and ID copy only',()=>{
 const source=readFileSync('public/app.js','utf8');
 assert.doesNotMatch(source,/open\s*upi|location.assign\(uri\)|href=["']upi:/i);
 for(const name of ['showPayment','peerQR']){
   const dialog=source.split('function '+name+'(')[1].split('\nfunction ')[0];
   assert.match(dialog,/Copy UPI ID/);
   assert.match(dialog,/drawQR\(.*upiQrPayload\(/);
   assert.doesNotMatch(dialog,/location\b|window.open|href=/);
 }
 assert.equal(source.split('upiQrPayload(').length-1,3);
});
