import {test} from "node:test";
import assert from "node:assert/strict";
import {id} from "../lib/core.mjs";
import {revision} from "../lib/legal.mjs";
import {PGlite} from "@electric-sql/pglite";

test("circle visibility, private offers, consent and atomic item addition",async t=>{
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
 await a("join");
 const base={store:"Blinkit",slot:"Evening",limit:6,target:20000,until:Date.now()+600000};
 await b("join");
 oid=(await h("newOrder",base)).oid;
 assert.equal((await a("state",{gid:""})).orders[0].id,oid);
 assert.equal((await c("state")).orders.length,0);
 assert.equal((await a("newOrder",base)).basket.id,oid);
 await a("request",{...base,label:"Milk",max:4993});
 const board=async call=>(await call("state")).circles.find(g=>g.id===gid).requests;
 const rid=(await board(h))[0].id;
 const msg={rid,total:4500,note:"Meet by gate"};
 await b("offerItem",msg,403);
 await h("offerItem",{...msg,total:5000},400);
 await h("offerItem",msg);
 await h("offerItem",msg,409);
 assert.equal((await board(b))[0].offers.length,0);
 const offer=async()=>(await board(a))[0].offers[0];
 const reply={rid,offerId:(await offer()).id};
 assert.ok((await a("state")).alerts.some(x=>x.body.includes(msg.note)));
 assert.equal((await h("state")).orders[0].people[a.id],undefined);
 await b("acceptItem",reply,403);
 await a("declineItem",reply);
 await h("offerItem",msg);
 await a("acceptItem",reply,403);
 reply.offerId=(await offer()).id;
 await a("acceptItem",{...reply,total:1});
 await a("acceptItem",reply,409);
 const state=await h("state");
 assert.ok(state.alerts.some(x=>x.body.includes("accepted")));
 const order=state.orders[0];
 assert.equal(order.lines.length,1);
 assert.equal(order.lines[0].uid,a.id);
 assert.equal(order.lines[0].total,4500);
 assert.equal((await board(a)).length,0);
 await h("lock",{rev:order.rev});
 assert.equal((await b("state")).orders.length,0);
 assert.ok((await b("newOrder",base)).oid);
});
