import {test} from "node:test";
import assert from "node:assert/strict";
import {quoteInput,minorUnits,paymentText} from "../lib/payments.mjs";
import {quote} from "../lib/core.mjs";
test("one final price, no organiser item, exact paise across discounts, fees and zero",()=>{
 const o={host:"h",currency:"INR",people:{h:{},a:{},b:{}},lines:[{uid:"a",total:2000},{uid:"b",total:6000}]};
 const user={id:"h",name:"Host",profile:{}};
 for(const [finalPrice,a,b] of [["0",0,0],["60",1500,4500],["80",2000,6000],["80.01",2001,6000],["81",2050,6050]]){
  quote(o,quoteInput(o,{finalPrice},user));
  assert.deepEqual([o.people.a.due,o.people.b.due,o.people.h.due],[a,b,0]);
  assert.equal(o.bill,a+b);
 }
 for(const k of ["discount","fees","prices","upi","pay","bill"])assert.throws(()=>quoteInput(o,{finalPrice:"50",[k]:1},user));
});
test("money parsing and obvious secrets in payment descriptions",()=>{
 for(const v of [1,null,"1e3","-1","0.001","1,000","Infinity",""])assert.throws(()=>minorUnits(v,"INR"));
 assert.equal(minorUnits("100","JPY"),100);
 for(const s of ["OTP 123456","1234 1234 1234 1234","PIN 1111","123456"])assert.throws(()=>paymentText(s,140));
});

import {paymentSetup,reserve,payoutAction} from "../lib/payments.mjs";
import {PGlite} from "@electric-sql/pglite";
test("migration reserves historical references and tolerates a second startup",async t=>{
 const db=new PGlite();t.after(()=>db.close());
 const q=async(sql,params)=>(await db.query(sql,params)).rows;
 await q("create table peer_refs(ref text,request_id text)");
 await q("insert into peer_refs values('1234-5678-9000','r')");
 await q("create table carts(id text, d jsonb)");
 await q("insert into carts values('c',$1)",[{people:{a:{reference:"123456789001",payments:[{reference:"123456789002"}]}}}]);
 await paymentSetup(q);await paymentSetup(q);
 for(const ref of ["123456789000","123456789001","123456789002"])await assert.rejects(reserve(q,"d",ref),{status:409});
 await reserve(q,"d","123456789003");
});
test("expired or stale payout confirmation and active collections are rejected",async()=>{
 const u={id:"h",epoch:2,profile:{pendingPayout:{epoch:2,id:"draft",expires:600}}};
 const b={action:"confirmPayout",draft:"draft"};
 await assert.rejects(payoutAction(null,b,u,600),{status:403});
 await assert.rejects(payoutAction(null,{...b,draft:"old"},u,500),{status:409});
 await assert.rejects(payoutAction(async()=>[{}],b,u,500),/outstanding/);
 assert.equal(u.profile.payout,undefined);
});
