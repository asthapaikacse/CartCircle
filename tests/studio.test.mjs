import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {change,person} from '../lib/order.mjs';
import {project} from '../lib/core.mjs';
function ui(){
 const ctx=vm.createContext({document:{querySelector:()=>({})},window:{},location:{search:''},localStorage:{},URLSearchParams});
 vm.runInContext(readFileSync('public/app.js','utf8').split('window.addEventListener("online"')[0],ctx);
 return s=>vm.runInContext(s,ctx);
}
test("date controls map 12 AM to midnight and 12 PM to noon and reject past dates",()=>{
 const exec=ui();
 const html=exec('clockFields("etaAt","Arrival",now(),true)');
 for(const token of ['type="date"','etaAtHour','etaAtMinute','AM','PM','data-after="45"'])assert.ok(html.includes(token));
 for(const [period,h] of [['AM',0],['PM',12]]){
  assert.equal(exec('(()=>{const d={etaAtDate:dayKey(now()+172800000),etaAtHour:"12",etaAtMinute:"03",etaAtPeriod:"'+period+'"}; readClocks(d);return new Date(d.etaAt).getHours()})()'),h);
 }
 assert.throws(()=>exec('readClocks({etaAtDate:"2020-01-01",etaAtHour:"10",etaAtPeriod:"PM",etaAtMinute:"0"})'));
});
test("pickup requests stay between the buyer and organiser, reject stale or duplicate responses",()=>{
 const o={host:'x',status:"Pickup",rev:0,history:[],lines:[],people:{x:person('Host'),a:person('A'),b:person('B')}};
 const go=(who,action,opts)=>change(o,{action,rev:o.rev,...opts},who,who,1000000);
 go("a","pickupSignal",{signal:"late"});
 assert.equal(project(o,"b").people.a.signal,undefined);
 assert.equal(project(o,"x").people.a.signal,"late");
 assert.throws(()=>go("a","pickupSignal",{signal:"coming"}));
 assert.throws(()=>go("b","pickupReply",{who:"a",signal:"accept"}));
 go("x","pickupReply",{who:"a",signal:"accept"});
 assert.throws(()=>go("x","pickupReply",{who:"a",signal:"decline"}));
});
test("organiser cannot post a past, free-text or more than seven day ETA",()=>{
 const o={host:'x',status:"Placing",rev:0,history:[],lines:[],people:{x:person('Host')}};
 const go=etaAt=>change(o,{action:'placed',rev:0,reference:'ref',etaAt},'x','X',1000000);
 for(const v of ["10 PM",1,1000001+7*86400000])assert.throws(()=>go(v));
 go(1000100);assert.equal(o.status,"Placed");
});
