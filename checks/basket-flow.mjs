// Run with TEST_DB=1 node dev.mjs in a separate terminal.
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {revision} from '../lib/legal.mjs';
const origin='http://127.0.0.1:3000',seed=Date.now();
async function member(name){
 let cookie='',copied='';
 const canvas={getContext:()=>({fillRect(){}})};
 const root={},dlg={showModal(){this.open=true},close(){this.open=false},querySelector:()=>canvas};
 const ctx={clearTimeout,setTimeout:()=>0,location:{search:''},navigator:{clipboard:{writeText:s=>copied=s}},localStorage:{},document:{querySelector:s=>s==='#root'?root:s==='dialog'?dlg:s==='#toast'?{}:null},window:{scrollTo(){}},AbortController,AbortSignal,URLSearchParams,crypto,lucide:{createIcons(){}},confirm:()=>true,fetch:async(_,opts)=>{
 const response=await fetch(origin+'/api/cart',{...opts,headers:{...opts.headers,cookie,origin}});
 cookie=response.headers.get('set-cookie')?.split(';')[0]||cookie;
 return response;
 }};
 vm.createContext(ctx);
 const exec=code=>vm.runInContext(code,ctx);
 for(const file of ['qr','app'])exec(readFileSync('public/'+file+'.js','utf8').split('window.addEventListener("online"')[0]);
 const call=(a,d)=>exec('api('+JSON.stringify(a)+','+JSON.stringify(d)+')');
 const auth={terms:revision,privacy:revision,email:name+seed+'@example.org',name};
 const {pin}=await call('login',auth);
 await call('verify',{...auth,pin});
 if(name==='Riya'){
  await call('preparePayout',{bankName:'Riya',upi:'riya@example'});
  assert.equal((await call('state',{})).me.payout.upi,'riya@example');

 }
 await exec('refresh()');
 return {exec,call,root,dlg,canvas,copy:()=>copied,id:exec('M.id'),click:async(a,v='',d=null)=>exec('run('+[a,v,d].map(x=>JSON.stringify(x)).join(',')+')')};
}
const h=await member('Riya'),p=await member('Nila');
const {gid}=await h.call('create',{name:'North campus',rules:'Meet in public',pickup:'Gate',policy:'Open',tz:'Asia/Kolkata',currency:'INR'});
await p.call('join',{gid});
const second=(await h.call("create",{name:"Second",rules:"Meet in public",pickup:"Mess",policy:"Open",tz:"Asia/Kolkata",currency:"INR"})).gid;
await p.call("join",{gid:second});
const base={gid,store:"Blinkit",slot:"Evening",start:seed+3600000,end:seed+5000000,until:seed+1800000};
await p.call("request",{...base,label:"Milk 500ml",max:4993});
const {oid}=await h.call("newOrder",{...base,limit:8,target:20000});
await p.click("choose",second);
assert.doesNotMatch(p.root.innerHTML,/Milk 500ml|Review &amp; join/);
await p.click("choose",gid);
assert.match(p.root.innerHTML,/data-a="joinReview"/);
await h.click("choose",gid);
await h.click("view",oid);
assert.match(h.root.innerHTML,/Matching requests/);
const key=h.root.innerHTML.match(/data-a="offerItem" data-v="([^"]+)"/)[1];
await h.click("offerItem",key);
assert.match(h.dlg.innerHTML,/Send offer/);
await h.click("offerItem",key,{total:"45",note:"Meet at the gate"});
await p.exec("refresh()");
await p.click("alerts");
assert.match(p.dlg.innerHTML,/Review offers/);
await p.click("reviewOffers",gid);
assert.match(p.root.innerHTML,/Meet at the gate/);
const offer=p.root.innerHTML.match(/data-a="acceptItem" data-v="([^"]+)"/)[1];
await p.click("acceptItem",offer);
assert.equal(p.exec("O.lines[0].total"),4500);
await h.exec('refresh()');
assert.match(h.root.innerHTML,/Milk 500ml/);
assert.doesNotMatch(h.root.innerHTML,/Matching requests/);
console.log("PASS two circles, two frontend sessions, notification and acceptance");
