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
 const ctx={clearTimeout,setTimeout:()=>0,location:{search:''},navigator:{clipboard:{writeText:s=>copied=s}},localStorage:{},document:{querySelector:s=>s==='#root'?root:s==='dialog'?dlg:s==='#toast'?{}:null},window:{scrollTo(){}},AbortSignal,URLSearchParams,crypto,lucide:{createIcons(){}},confirm:()=>true,fetch:async(_,opts)=>{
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
  const login=await call('login',auth);
  await call('verify',{...auth,pin:login.pin});
  await call('confirmPayout',{draft:(await call('state',{})).me.pendingPayout.id});
 }
 await exec('refresh()');
 return {exec,call,root,dlg,canvas,copy:()=>copied,id:exec('M.id'),click:async(a,v='',d=null)=>exec('run('+[a,v,d].map(x=>JSON.stringify(x)).join(',')+')')};
}
const h=await member('Riya'),p=await member('Nila');
const {gid}=await h.call('create',{name:'North campus',rules:'Meet in public',pickup:'Gate',policy:'Open',tz:'Asia/Kolkata',currency:'INR'});
await p.call('join',{gid});
await h.click('peerOpen');await h.click('peerNew');
assert.match(h.dlg.innerHTML,/Nila/);
await h.click('peerCreate','',{recipient:gid+':'+p.id,rupees:'32.75',reason:'Snacks <test>'});
await p.click('peerOpen');
assert.match(p.root.innerHTML,/Snacks &#60;test&#62;/);
const key=p.exec('S.payments.active[0].id');
async function act(person,step,d=null){
 await person.exec('refresh()');
 assert.ok(person.root.innerHTML.includes(key+':'+step),step);
 await person.click('peerStep',key+':'+step,d);
}
await act(p,'accept');await act(p,'begin');
assert.ok(p.canvas.width>300);
await p.click('peerCopy',key);assert.equal(p.copy(),'riya@example');
await act(p,'submit',{reference:'123456789016'});
await act(h,'missing');await act(p,'submit',{reference:'123456789017'});
await act(h,'received');
await p.click('peerFilter','History');
for(const person of [h,p])assert.match(person.root.innerHTML,/Received/);
console.log('PASS two frontend sessions, real local API, QR, copy, bank check, correction and history');
