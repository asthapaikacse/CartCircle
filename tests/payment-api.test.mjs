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
 await move(h,"quote",{prices,bill:5000,discount:0,fees:0,pay:"Example",upi:"test@bank",minutes:4});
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
 await move(a,"sent",{attemptId:attempt.id,reference:"TX-FIRST"});
 await move(h,"received",{who:a.id});
 assert(!JSON.stringify(await b("export")).includes("TX-FIRST"));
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
