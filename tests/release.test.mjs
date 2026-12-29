import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import {revision} from '../lib/legal.mjs';
import {id,project} from '../lib/core.mjs';
import {change,person} from '../lib/order.mjs';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test('excluded buyer retains refund controls but loses private order updates',()=>{
 const o={id:id(),host:'host',status:'Pickup',people:{host:person('Host'),buyer:{...person('B'),removed:true,paid:50,refunding:50,code:'123456'}},lines:[],receipt:'sensitive',pay:'private',history:[],rev:0};
 const v=project(o,'buyer');
 assert.deepEqual(Object.keys(v.people),['buyer']);
 assert(!v.pay && !v.receipt && !v.people.buyer.code);
 assert.throws(()=>change(o,{action:'delegate',rev:0},'buyer','B',Date.now()));
 change(o,{action:'refundOk',rev:0},'buyer','B',Date.now());
 assert.equal(o.people.buyer.paid,0);
});
test('stale balance changes and duplicate credits are rejected',()=>{
 const o={host:'h',people:{h:person('H'),b:{...person('B'),paid:150,due:150}},lines:[],status:'Placed',history:[],rev:2};
 const credit=rev=>change(o,{action:'credit',who:'b',amount:75,rev},'h','H',Date.now());
 assert.throws(()=>credit(1));credit(2);assert.throws(()=>credit(3));
 assert.equal(o.people.b.pending,75);
});
test('client renders configured auth options and escapes pickup text',()=>{
 const root={}; const context={document:{querySelector:()=>root,addEventListener(){}},location:{search:''},localStorage:{},window:{ccRevision:revision},URLSearchParams,lucide:{createIcons(){}}};
 const src=readFileSync('public/app.js','utf8').split('window.addEventListener("online"')[0];
 vm.createContext(context);vm.runInContext(src,context);
 for(const google of [true,false])for(const otp of [true,false]){
   context.window.ccAuth={google,otp};
   vm.runInContext('login()',context);
   assert.equal(root.innerHTML.includes('Continue with Google'),google);
   assert.equal(root.innerHTML.includes('Send sign-in code'),otp);
 }
 const html=vm.runInContext('G={name:"Campus",pickup:"<Gate>"};M={};chat()',context);
 assert.match(html,/Pickup point is:.*&#60;Gate&#62;/);
});
test('mock OAuth roundtrip, invite, replay, two accounts, duplicate request, limits, session revocation',async t=>{
 Object.assign(process.env,{LOCAL:'1',APP_SECRET:id(),GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'fake',APP_ORIGIN:'https://cartcircle-n5cs.vercel.app'});
 delete process.env.VERCEL;
 global.localDb=new PGlite();
 t.after(()=>global.localDb.close());
 const handle=(await import('../api/cart.js')).default;
 const host='cartcircle-n5cs.vercel.app';
 function call(action,data={},cookie='',url='',origin='http://'+host,requestHost=host){
   return new Promise(resolve=>{
    const headers={};handle({method:url?'GET':'POST',url,headers:{host:requestHost,cookie,origin,'x-cartcircle':'1'},body:{action,key:id(),...data}},{
      setHeader(k,v){headers[k]=v},end(body){resolve({status:this.statusCode||200,headers,data:body?JSON.parse(body):null})}
    });
   });
 }
 const invite=id(), terms={terms:revision,privacy:revision,invite};
 let identity;
 t.mock.method(global,'fetch',async url=>({ok:true,json:async()=>url.includes('/token')?{access_token:'test'}:identity}));
 async function sign(n,email=n+'@gmail.com'){
   identity={name:n,sub:n,email,email_verified:true};
   const start=await call('googleStart',terms);
   const state=new URL(start.data.url).searchParams.get('state');
   const cookie=start.headers['Set-Cookie'].split(';')[0];
   const finish=()=>call('',{},cookie,'/api/cart?state='+state+'&code=mock');
   const response=await finish();
   assert.equal((await finish()).headers.Location,'/?google_error=1');
   return response.headers;
 }
 assert.equal((await call('googleStart',terms,'','','https://other.example')).status,403);
 const stale=await call('googleStart',{...terms,privacy:'old'});
 assert.equal(stale.status,400);
 assert.equal(stale.data.legalRevision,revision);
 assert.equal(stale.headers['Set-Cookie'],undefined);
 const alias=await call('googleStart',terms,'','','http://preview.example','preview.example');
 assert.equal(alias.data.url,'https://'+host+'/?invite='+invite);
 assert.equal(alias.headers['Set-Cookie'],undefined);
 process.env.APP_ORIGIN=' https://'+host+'/ ';
 const a=await sign('alice'), b=await sign('bob');
 assert.equal(a.Location,'/?invite='+invite);
 const ca=a['Set-Cookie'][1].split(';')[0],cb=b['Set-Cookie'][1].split(';')[0];
 const state=async cookie=>(await call('state',{},cookie)).data;
 const me=(await state(ca)).me;
 assert(me.id && !me.googleSub);
 assert.notEqual(me.id,(await state(cb)).me.id);
 assert.equal((await sign('alice','changed@gmail.com')).Location,'/?google_error=1');
 assert.equal((await sign('different','alice@gmail.com')).Location,'/?google_error=1');
 const same=await sign('alice');
 assert.equal((await state(same['Set-Cookie'][1].split(';')[0])).me.id,me.id);
 const create={key:id(),name:'Private',currency:'INR',pickup:'Gate',rules:'Respect',policy:'Hidden',tz:'Asia/Kolkata'};
 const first=await call('create',create,ca);
 assert.equal(first.status,200);
 assert.equal((await call('create',create,ca)).status,409);
 assert.equal((await state(cb)).circles.length,0);
 assert.equal((await call('messages',{gid:first.data.gid},cb)).status,403);
 assert.equal((await call('profile',{name:'Bad',language:'English',accountId:me.id},cb)).status,401);
 assert.equal((await call('logout',{},ca)).status,200);
 assert.equal((await call('state',{},ca)).status,401);
 assert.equal((await call('state',{},cb)).status,200);
 for(let i=0;i<3;i++)assert.equal((await call('login',{...terms,email:'otp@example.org'})).status,200);
 assert.equal((await call('login',{...terms,email:'otp@example.org'})).status,429);
});
