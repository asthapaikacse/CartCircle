import {test} from "node:test";
import assert from "node:assert/strict";
import {id} from "../lib/core.mjs";
import {revision} from "../lib/legal.mjs";
import {PGlite} from "@electric-sql/pglite";

test("two concurrent UPI requests, targeted inbox, private records, dispute and settlement",async t=>{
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
 for(const u of [a,b,c])await u("join");
 oid=(await h("newOrder",{target:10000,slot:"evening",limit:6,store:"Shop",until:Date.now()+100000})).oid;
 const move=async (actor,action,data)=>{await actor(action,data);rev++};
 for(const actor of [a,b]){
   await move(actor,"joinOrder");
   await move(actor,"item",{label:"Oats",total:2500,qty:1,max:2600});
 }
 await move(h,"lock");
 const cart=async actor=>(await actor("state")).orders[0];
 const prices=Object.fromEntries((await cart(h)).lines.map(l=>[l.id,l.total]));
 await h("quote",{finalPrice:"50",prices},400);
 await h("quote",{finalPrice:"50",receiver:c.id},400);
 await a("quote",{finalPrice:"50"},403);
 await move(h,"quote",{finalPrice:"50"});
 await global.localDb.query("update carts set d=jsonb_set(d,'{deadline}',to_jsonb($1::bigint)) where id=$2",[Date.now()+240000,oid]);
 assert.equal(await cart(c),undefined);
 for(const actor of [h,a,b])await move(actor,"approve");
 const due=async actor=>(await actor("state")).alerts.filter(x=>x.body.includes("within 5 minutes")).length;
 assert.equal(await due(a),1);assert.equal(await due(a),1);assert.equal(await due(h),0);
 const res=await Promise.all([a("startTransfer",{},0),a("startTransfer",{},0)]);
 assert.deepEqual(res.map(x=>x.status).sort(),[200,409]);rev++;
 const attempt=(await cart(a)).people[a.id].attempt;
 assert.equal(attempt.amount,2500);
 assert(!JSON.stringify(await cart(b)).includes(attempt.id));
 await move(h,"remind");
 const reminded=async who=>(await who("state")).alerts.some(x=>x.body.includes("Payment outstanding"));
 assert.equal(await reminded(a),false);assert.equal(await reminded(b),true);
 await a("sent",{attemptId:attempt.id,reference:"123456"},400);
 await h("sent",{attemptId:attempt.id,reference:"123456789012"},403);
 await a("sent",{who:b.id,attemptId:attempt.id,reference:"123456789012"},403);
 await move(a,"sent",{attemptId:attempt.id,reference:"123456789012"});
 await a("received",{who:a.id},403);
 await move(h,"received",{who:a.id});
 assert(!JSON.stringify(await b("export")).includes("123456789012"));
 const {requestId}=await h("peerCreate",{who:b.id,rupees:"25",reason:"Separate expense"});
 const update=(step,requestRev,extra={},code=200)=>b("peerUpdate",{requestId,requestRev,step,...extra},code);
 await update("accept",1);await update("begin",2);
 await update("submit",3,{reference:"123456789012"},409);
 await update("reset",3,{checked:true});await h("peerUpdate",{requestId,requestRev:4,step:"cancel"});
 await move(a,"issue",{body:"Please check my payment"});
 assert.equal((await a("state")).cases.length,1);assert.equal((await b("state")).cases.length,0);
 await move(a,"resolve");
 await move(h,"cancel");
 await move(h,"refund",{who:a.id});
 await h("close",{},400);
 await move(a,"refundOk");
 await move(h,"close");
 assert.equal(await cart(a),undefined);
 assert.equal((await a("state")).completedOrders[0].outcome,"Cancelled");
 assert.equal((await a("export")).orders[0].people[a.id].payments.at(-1).kind,"Refund confirmed");
});
