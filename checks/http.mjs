// Loopback only. Use an isolated database and the local demo server.
import assert from 'node:assert/strict';
import {revision} from '../lib/legal.mjs';
const origin='http://127.0.0.1:3430';
async function call(action,values={},cookie=''){
 const res=await fetch(origin+'/api/cart',{method:'POST',headers:{origin,cookie,'x-cartcircle':'1','content-type':'application/json'},body:JSON.stringify({action,key:crypto.randomUUID(),terms:revision,privacy:revision,...values})});
 const data=await res.json();
 assert(res.ok,JSON.stringify(data));
 return {data,cookie:res.headers.get('set-cookie')?.split(';')[0]};
}
async function account(name){
 const email=name+'@example.org';
 const {data:{pin}}=await call('login',{email});
 assert(pin);
 return (await call('verify',{email,name,pin})).cookie;
}
const a=await account('Host'), b=await account('Guest');
assert(a && b && a!==b);
const {data:{gid}}=await call('create',{name:'Campus',pickup:'East Gate',rules:'Respect',policy:'Open',currency:'INR',tz:'Asia/Kolkata'},a);
await call('join',{gid},b);
await call('send',{gid,body:'Hello team'},b);
assert.equal((await call('messages',{gid},a)).data.messages.at(-1).body,'Hello team');
assert.equal((await call('state',{gid},b)).data.circles.find(c=>c.id===gid).pickup,'East Gate');
console.log('HTTP checks passed');
