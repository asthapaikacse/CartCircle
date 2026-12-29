import {test} from "node:test";
import assert from "node:assert/strict";
import {id} from "../lib/core.mjs";
import {revision} from "../lib/legal.mjs";
import {PGlite} from "@electric-sql/pglite";

test("private member requests, roles, duplicate prevention, recovery and history",async t=>{
 process.env.LOCAL="1";delete process.env.VERCEL;
 global.localDb=new PGlite();t.after(()=>global.localDb.close());
 const handle=(await import("../api/cart.js")).default;
 let gid="",oid="",rev=0;
 async function user(name){
  let cookie="";
  async function call(action,values={},expected=200){
   let status=200,body;
   await handle({method:"POST",headers:{cookie,host:"localhost",origin:"http://localhost","x-cartcircle":"1"},body:{gid,oid,action,key:id(),rev,...values}},{
     setHeader(k,v){if(k==="Set-Cookie")cookie=v.split(";")[0]},
     end(x){status=this.statusCode||200;body=JSON.parse(x)}
   });
   if(expected)assert.equal(status,expected,action+" "+body.error);
   return {...body,status};
  }
  const auth={terms:revision,privacy:revision,email:name+"@example.org",name};
  const {pin}=await call("login",auth);await call("verify",{...auth,pin});
  call.id=(await call("state")).me.id;return call;
 }
 const h=await user("Host"),a=await user("First"),b=await user("Second"),c=await user("Other");
 async function setup(upi){
   const change=!!(await h("state")).me.payout;
   const result=await h("preparePayout",{bankName:"Example",upi,change});
   if(!change){
     assert.equal(result.saved,true);
     const me=(await h("state")).me;
     assert.equal(me.payout.upi,upi);
     assert.equal(me.pendingPayout,undefined);
     await h("preparePayout",{bankName:"Example",upi:"different@bank",change:false},409);
     assert.equal((await h("state")).me.payout.upi,upi);
     return;
   }
   assert.equal(result.reauth,true);
   await h("state",{},401);
   const auth={terms:revision,privacy:revision,name:"Host",email:"Host@example.org"};
   const {pin}=await h("login",auth);await h("verify",{...auth,pin});
   const draft=(await h("state")).me.pendingPayout;
   await h("confirmPayout",{draft:draft.id});
 }
 await setup("test@bank");
 gid=(await h("create",{name:"Example",rules:"Meet in public",pickup:"Gate",policy:"Open",tz:"Asia/Kolkata",currency:"INR"})).gid;
 await a('join');await b('join');
 const base={who:a.id,rupees:"32.75",reason:"Shared snacks"};
 const create=(extra={},status=200)=>h("peerCreate",{...base,...extra},status);
 await create({who:c.id},403);await create({who:h.id},400);
 await create({rupees:"2.321"},400);await create({upi:"bad"},400);
 const {requestId}=await create();
 await create({},409);
 const view=async f=>(await f("state",{payments:true})).payments;
 assert.equal((await view(b)).active.length,0);
 assert.equal((await view(a)).active[0].amount,3275);
 assert.equal((await view(h)).active[0].status,"Requested");
 assert.equal((await a('state')).payments,undefined);
 const step=(f,step,requestRev,extra={},status=200)=>f("peerUpdate",{requestId,requestRev,step,...extra},status);
 await step(h,"accept",1,{},403);await step(b,"accept",1,{},403);
 await step(h,"remind",1,{},400);
 await step(a,"accept",1);
 const starts=await Promise.all([step(a,"begin",2,{},0),step(a,"begin",2,{},0)]);
 assert.deepEqual(starts.map(s=>s.status).sort(),[200,409]);
 await step(h,"cancel",3,{},403);
 await step(a,"submit",3,{reference:"123456789016"});
 await step(a,"received",4,{checked:true},403);
 await step(h,"missing",4);
 await step(a,"begin",5,{},403);
 await step(a,"submit",5,{reference:"123456789017"});
 await step(h,"received",6,{checked:true});
 assert.equal((await view(a)).active.length,0);
 assert.equal((await view(h)).past[0].status,"Received");
 assert.equal((await view(b)).past.length,0);
 assert.equal((await b("export")).paymentRequests.length,0);
 const next=await create();
 const update=(f,s,n,extra={},status=200)=>step(f,s,n,{requestId:next.requestId,checked:true,...extra},status);
 await update(a,'accept',1);await update(a,'begin',2);
 await update(a,'submit',3,{reference:'123456789017'},409);
 await update(a,'submit',3,{reference:'123456789018'});
 await update(h,'missing',4);await update(a,'reversed',5);await update(h,'reopen',6);
 assert.equal((await view(a)).active[0].status,"Accepted");
 await update(h,"cancel",7);
 const mod=await create();
 const edit={requestId:mod.requestId,rupees:"43.90",reason:"Updated snacks"};
 await step(a,"edit",1,edit,403);
 await step(h,"edit",1,edit);
 await step(a,"accept",1,edit,409);
 await step(a,"accept",2,edit);
 await step(h,"edit",3,edit,403);
 await step(h,"cancel",3,edit);
 await setup("new@bank");
 const last=await create();
 await step(a,"accept",1,{requestId:last.requestId});
 await step(a,"begin",2,{requestId:last.requestId},400);
 await step(a,"begin",2,{requestId:last.requestId,payeeChecked:true});
 await step(a,"reset",3,{requestId:last.requestId,checked:true});
 await step(h,"cancel",4,{requestId:last.requestId});
 assert.ok((await global.localDb.query("select * from payment_audit")).rows.length>15);
 await assert.rejects(global.localDb.query("delete from payment_audit"),/Append-only/);
 await assert.rejects(global.localDb.query("update used_payment_refs set ref='0'"),/Append-only/);
 assert.equal((await view(a)).past.length,4);
});
