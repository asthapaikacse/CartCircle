import {test} from 'node:test';
import assert from 'node:assert/strict';
import {id} from '../lib/core.mjs';
import {person} from '../lib/order.mjs';
import {revision} from '../lib/legal.mjs';
import {PGlite} from '@electric-sql/pglite';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
test('demo replies, incremental messages, deduplication and retained scroll anchor',async()=>{
 const root={focus(){},value:'draft'};
 const ctx={document:{querySelector:()=>root,addEventListener(){}},location:{search:''},localStorage:{},window:{},URLSearchParams};
 vm.createContext(ctx);
 vm.runInContext(readFileSync('public/app.js','utf8').split('window.addEventListener("online"')[0],ctx);
 await vm.runInContext('msgs=[{id:12,name:"Ada",body:"Milk"}];run("reply","12")',ctx);
 assert.equal(root.textContent,'Ada · Milk');
 const ids=vm.runInContext('mergeMessages([{id:2},{id:11},{id:"12"}],[{id:"11"},{id:"9007199254740993"},{id:"9007199254740992"}],[12]).map(x=>x.id).join(",")',ctx);
 assert.equal(ids,'2,11,9007199254740992,9007199254740993');
 const list={scrollHeight:800,clientHeight:200,scrollTop:100,children:[],getBoundingClientRect(){return {top:0}},
 insertBefore(el,next){this.children.splice(next?this.children.indexOf(next):this.children.length,0,el);this.scrollHeight+=100;}};
 function node(mid){return {dataset:{mid},isConnected:true,getBoundingClientRect(){const top=list.children.indexOf(this)*100-list.scrollTop;return {top,bottom:top+100}}}}
 list.children=Array.from({length:8},(_,i)=>node(String(i+2)));
 ctx.document.querySelector=s=>s==='.chat'?list:root;
 ctx.document.createElement=()=>({set innerHTML(v){this.content={firstElementChild:node(v.match(/data-mid="(\d+)"/)[1])}}});
 vm.runInContext('M={id:"me"};msgs=Array.from({length:8},(_,i)=>({id:String(i+2)}));patchThread({messages:[{id:1,stamp:0}]},"earlier");patchThread({messages:[{id:10,stamp:0}]})',ctx);
 assert.equal(list.scrollTop,200);
 assert.equal(list.children.map(x=>x.dataset.mid).join(','),'1,2,3,4,5,6,7,8,9,10');
 assert.equal(root.value,'draft');
});
test('independent review, exclusion deadline, durable history, chat location and own circles first',async t=>{
 process.env.LOCAL='1';delete process.env.VERCEL;
 process.env.REVIEWER_EMAIL='review@example.org';
 process.env.BACKUP_REVIEWER_EMAIL='host@example.org';
 global.localDb=new PGlite();t.after(()=>global.localDb.close());
 const handle=(await import('../api/cart.js')).default;
 const db=global.localDb;
 let gid='';
 async function login(name){
  let cookie='';
  async function call(action,data={},expected=200){
   let body,status;
   await handle({method:'POST',headers:{host:'localhost',origin:'http://localhost','x-cartcircle':'1',cookie},body:{action,gid,key:id(),...data}},{
    setHeader(k,v){if(k==='Set-Cookie')cookie=v.split(';')[0]},
    end(x){body=JSON.parse(x);status=this.statusCode||200}
   });
   assert.equal(status,expected,action+' '+body.error);return body;
  }
  const auth={name,email:name+'@example.org',terms:revision,privacy:revision};
  const {pin}=await call('login',auth);await call('verify',{...auth,pin});
  call.uid=(await call('state')).me.id;return call;
 }
 const host=await login('host'),buyer=await login('buyer'),former=await login('former'),review=await login('review');
 const base={name:'Zulu',rules:'Respect',pickup:'Gate',policy:'Open',tz:'Asia/Kolkata',currency:'INR'};
 gid=(await host('create',base)).gid;
 await buyer('join',{mid:gid});await former('join');
 const post=(await former('send',{body:'Old post'})).message;
 assert.equal(typeof post.id,'string');
 await former('leave');await former('messages',{},403);
 assert.equal((await buyer('messages')).messages[0].body,'Old post');
 await buyer('block',{who:former.uid});assert.equal((await buyer('messages')).messages.length,0);
 await buyer('block',{who:former.uid});
 await db.query("insert into messages(room,uid,name,body,stamp) select $1,$2,'Host','post '||n,1 from generate_series(1,70) n",[gid,host.uid]);
 const page=(await buyer('messages')).messages;assert.equal(page.length,30);
 const early=(await buyer('messages',{before:Number(page[0].id)})).messages;
 assert.equal(early.length,30);
 const after=await buyer('messages',{after:post.id});
 assert.equal(after.messages.length,70);
 await host('removePost',{mid:post.id});
 assert.deepEqual((await buyer('messages',{after:page.at(-1).id,loaded:[post.id]})).removed,[post.id]);
 await db.query("insert into circles(id,d) select 'other'||n,jsonb_set(jsonb_set(d,'{members}','{}'),'{id}',to_jsonb('other'||n)) from circles,generate_series(1,170) n where id=$1",[gid]);
 assert.equal((await buyer('state')).circles[0].id,gid);
 const point={lat:30,lng:75,radius:300,err:5};
 await host('loc',{point});
 const zone=(await host('create',{...base,anchor:true})).gid;
 await buyer('join',{gid:zone,discovery:'manual'});
 await buyer('messages',{gid:zone},403);
 await buyer('send',{gid:zone,body:'too far'},403);
 await buyer('loc',{point});
 await buyer('send',{gid:zone,body:'On site'});
 await buyer('loc',{point:{...point,lat:31}});
 await buyer('messages',{gid:zone},403);
 const circle=(await host('state')).circles.find(c=>c.id===zone);
 await buyer('loc',{zone,pin:circle.pin,radius:300});
 assert.equal((await buyer('messages',{gid:zone})).messages[0].body,'On site');
 await buyer('clearLocation');
 const oid=id(), who=buyer.uid;
 const order={id:oid,gid,host:host.uid,store:'Test',people:{[host.uid]:person('host'),[who]:{...person('buyer'),due:2000}},lines:[{uid:who,total:2000}],history:[],rev:0,version:1,status:'Collecting',deadline:Date.now()+60000};
 await db.query('insert into carts values($1,$2,$3,$4)',[oid,gid,order,Date.now()]);
 await buyer('issue',{oid,rev:0,body:'Need help'});
 const [c]=(await review('state')).reviews;
 assert.equal(c.who,who);assert.equal((await host('state')).reviews.length,0);
 const decision={oid,rev:1,who,answer:'Evidence reviewed'};
 await host('reviewDispute',decision,403);await buyer('reviewDispute',decision,403);
 await review('reviewDispute',{...decision,rev:0},409);
 await review('reviewDispute',decision);
 assert.match((await buyer('state')).cases[0].answer,/Evidence reviewed/);
 await buyer('issue',{oid,rev:2,body:'reopen'},400);
 await host('exclude',{oid,rev:2,who},400);
 await db.query("update carts set d=jsonb_set(d,'{deadline}','1') where id=$1",[oid]);
 await buyer('exclude',{oid,rev:2,who},403);
 await host('exclude',{oid,rev:2,who});
 const updated=(await host('state')).orders[0];
 assert.equal(updated.status,'Locked');assert.equal(updated.people[who].removed,true);
 assert(!updated.reviews);
 const own=await review("report",{ref:"General",body:"Test message"});
 const other=await buyer("report",{ref:"General",body:"Please help"});
 const findReport=async()=> (await review("state")).cases.find(c=>c.id===other.ticketId);
 assert.equal((await findReport()).sender_name,"buyer");
 assert.ok(!(await host("state")).cases.some(c=>c.id===other.ticketId));
 await review("answer",{case:own.ticketId,answer:"My own reply"},409);
 await buyer("answer",{case:other.ticketId,answer:"Wrong role"},403);
 await review("answer",{case:other.ticketId,answer:"Resolved"});
 await review("answer",{case:other.ticketId,answer:"Overwrite"},409);
 assert.equal((await findReport()).sender_name,"buyer");
 assert.ok((await buyer("state")).cases.some(c=>c.answer==="Resolved"));
 assert.ok((await buyer("state")).alerts.some(x=>x.body.includes("Support replied")));
});
