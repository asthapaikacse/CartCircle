import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const context=vm.createContext({document:{addEventListener(){}}});
vm.runInContext(readFileSync("public/helper.js","utf8"),context);
const answer=context.gateAnswer;
test('local help works without sign in and does not offer private routes',()=>{
 assert.match(answer("google sign-in").text,/Gmail/);
 assert.equal(answer("where is my pickup?").section,undefined);
 assert.match(answer("Where are my old orders?").text,/history/);
 assert.match(answer("black background").text,/Light/);
 assert.match(answer("refund pending").text,/bank/);
 assert.match(answer("how to generate qr").text,/Approve & show QR/);
});
test('signed-in help uses the selected order and offers matching navigation',()=>{
 const ctx={signed:true,pickup:"Main hall",order:{pickup:"Gate 2",store:"Shop",status:"Locked"}};
 assert.match(answer("Pickup",ctx).text,/Gate 2/);
 assert.match(answer("status",ctx).text,/Locked/);
 assert.equal(answer("join circle",ctx).section,"Circles");
 assert.equal(answer("delete my account",ctx).section,"Account");
 assert.match(answer("new topic",ctx).text,/try/i);
});

test('resolve order explains role-specific recovery without modifying the order',()=>{
 const order={host:'h',status:'Placing',people:{h:{},b:{}}};
 const ask=uid=>answer('How to resolve the order?',{signed:true,order,uid}).text;
 assert.match(ask('h'),/Record purchase/);
 assert.match(ask('b'),/Only the organiser/);
 assert.equal(order.status,'Placing');
 order.status='Pickup';
 assert.match(ask('h'),/Close & settle/);
 assert.match(ask('b'),/collection code/);
 order.people.b.issue='Unresolved';
 assert.match(ask('b'),/Resolve my issue/);
 assert.match(answer('Resolve order',{signed:true}).text,/View order/);
});
test('one theme control moves beside the bell after refresh and exposes icon-only help',()=>{
 let init,refresh,bell,position,button,help='',saved;
 const root={querySelector:q=>q.includes('alerts')?bell:null};
 const document={documentElement:{dataset:{}},querySelector:()=>null,getElementById:()=>root,
  createElement:()=>button={setAttribute(k,v){this[k]=v}},
  addEventListener:(k,fn)=>init=fn,
  body:{prepend:b=>position='page',insertAdjacentHTML:(where,s)=>help+=s}};
 vm.runInNewContext(readFileSync('public/theme.js','utf8'),{document,window:{addEventListener(){}},
  localStorage:{getItem:()=> 'dark',setItem:(k,v)=>saved=v},MutationObserver:class {constructor(f){refresh=f}observe(){}}});
 init();assert.equal(position,'page');assert.match(button.title,/Light/);
 assert.match(help,/aria-label="Ask GateBasket"/);assert.doesNotMatch(help,/>Ask GateBasket</);
 for(const name of ['first','redraw']){
  bell={textContent:'',setAttribute(){},before:b=>{assert.equal(b,button);position=name}};
  refresh();assert.equal(position,name);
 }
 button.onclick();assert.equal(saved,'light');assert.match(button.title,/Dark/);
 bell=null;refresh();assert.equal(position,'page');
 assert.equal(help.match(/id="ask-gate"/g).length,1);
});
