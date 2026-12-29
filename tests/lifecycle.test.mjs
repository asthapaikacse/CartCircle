import {test} from "node:test";
import assert from "node:assert/strict";
import {id} from "../lib/core.mjs";
import {revision} from "../lib/legal.mjs";
import {PGlite} from "@electric-sql/pglite";

test("order expiry, cancellation, duplicate warning, profile filters and pending funds",async t=>{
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
 const first=(await h("newOrder",base)).oid;
 const warning=await a("newOrder",{...base,store:"  BLINKIT "});
 assert.equal(warning.duplicate,first);
 assert.equal((await h("state")).orders.length,1);
 const second=(await a("newOrder",{...base,confirmDuplicate:first})).oid;
 assert.ok(second);
 const db=global.localDb;
 const current=async id=>(await db.query("select d from carts where id=$1",[id])).rows[0].d;
 const save=o=>db.query("update carts set d=$1 where id=$2",[o,o.id]);
 const cart=await current(first);
 cart.until=Date.now()-1000;
 await save(cart);
 const cancelled=await current(second);
 cancelled.status="Cancelled";cancelled.people[h.id]={name:"Host",paid:123,due:0,refunding:123};
 await save(cancelled);
 const state=await h("state",{orderFilter:"Expired"});
 assert.equal(state.orders.length,1);
 assert.equal(state.orders[0].id,second);
 assert.equal(state.completedOrders[0].id,first);
 assert.equal((await current(first)).status,"Closed");
 assert.equal((await c("state")).completedOrders.length,0);
 oid=second;
 await h("refundOk");
 const after=await h("state",{orderFilter:"Cancelled"});
 assert.equal(after.orders.length,0);
 assert.equal(after.completedOrders[0].id,second);
 assert.equal((await h("state",{orderFilter:"Completed"})).completedOrders.length,0);
 assert.equal((await a("state")).completedOrders.length,1);
 assert.ok((await h("newOrder",base)).oid);
});
import {archiveReason} from "../lib/lifecycle.mjs";
test("never infer a purchase or discard an unsettled balance",()=>{
 const o={host:"h",until:5,people:{h:{},u:{}},status:"Locked"};
 assert.equal(archiveReason(o,5),"Expired");
 for(const status of ["Collecting","Placing","Placed","Pickup","Closed"])assert.equal(archiveReason({...o,status},6),null);
 for(const field of ["sent","paid","pending","refunding","attempt","issue","due"]){
  for(const status of ["Open","Locked","Cancelled"])assert.equal(archiveReason({...o,status,people:{u:{[field]:1}}},6),null);
 }
});
