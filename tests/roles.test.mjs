import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const ctx=vm.createContext({document:{querySelector:()=>({})},localStorage:{},location:{search:''},window:{},URLSearchParams});
const run=code=>vm.runInContext(code,ctx);
run(readFileSync("public/app.js","utf8").split('window.addEventListener("online"')[0]);
test("organiser cost is separate from buyer balances",()=>{
 run('M={id:"h"};O={host:"h",hostName:"A",joined:true,version:1,status:"Pickup",store:"Shop",pickup:"Mess",slot:"Noon",history:[],people:{h:{name:"A",approved:true,paid:0,due:1100,base:1100,collected:true}},lines:[],total:1100,bill:1100}');
 const html=run("detail()");
 assert.match(html,/No transfer needed/);
 assert.doesNotMatch(html,/Due ₹11|Pending|data-a="issue"|You owe|To collect/);
 run('O.people.b={name:"Buyer",due:2000,paid:500}');
 assert.match(run('detail()'),/To collect ₹15/);
 run('M={id:"b"}');
 assert.match(run('detail()'),/You owe ₹15/);
});
test("reviewer sees personal tickets and replies separately",()=>{
 const html=run('M={id:"a"};S={admin:true,reviews:[],cases:[{uid:"a",id:"mine",body:"Test",stamp:1},{uid:"b",id:"other",body:"Example",stamp:2}]};supportPanel()');
 assert.match(html,/My support requests.*Reviewer inbox/s);
 assert.match(html,/data-v="other"/);
 assert.doesNotMatch(html,/data-v="mine"/);
});
test("reviewer sees escaped names instead of references, including answered reports",()=>{
 const html=run('M={id:"a"};S={admin:true,cases:[{uid:"b",id:"ticket",ref:"private-reference",sender_name:"Maya <test>",body:"Hi",answer:"Hello",stamp:1},{uid:"c",id:"other",ref:"Technical bug report",sender_name:null,body:"Help",stamp:2}]};supportPanel()');
 assert.match(html,/Maya .*test.*Answered/s);
 assert.match(html,/Name unavailable.*Technical bug report/s);
 assert.doesNotMatch(html,/private-reference|<test>/);
});
