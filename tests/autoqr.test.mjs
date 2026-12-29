import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import vm from "node:vm";
import {change,person} from "../lib/order.mjs";
import {project} from "../lib/core.mjs";
test("automatic QR after approval uses personal net amount and a unique attempt",()=>{
 const o={id:"order",host:"h",currency:"INR",status:"Locked",rev:0,history:[],
 people:{h:person("Organiser"),a:person("Buyer A"),b:person("Buyer B")},
 lines:[{uid:"a",id:"milk",total:2000,qty:2,max:5000},{uid:"b",id:"bread",total:6000,qty:1,max:8000}]};
 const now=Date.now();
 const go=(u,action,extra={})=>change(o,{action,rev:o.rev,...extra},u,u,now);
 o.people.a.paid=500;
 go("h","quote",{prices:{milk:2000,bread:6000},bill:7800,fees:600,discount:800,minutes:15,pay:"Test Name",upi:"example@bank"});
 go("h","approve");
 const canvas={isConnected:false,getContext:()=>({fillRect(){}})};
 const dialog={querySelector:()=>canvas,showModal(){}};
 const ctx={window:{},document:{querySelector:()=>dialog},lucide:{createIcons(){}},localStorage:{},location:{search:""},URLSearchParams};
 vm.createContext(ctx);
 const run=code=>vm.runInContext(code,ctx);
 for(const f of ["qr","app"])run(readFileSync("public/"+f+".js","utf8").split('window.addEventListener("online"')[0]);
 const ids=new Set(),codes=[];
 for(const [u,total] of [["a",1600],["b",5700]]){
   ctx.uid=u;ctx.cart=project(o,u);
   assert.match(run("M={id:uid};O=cart;approvalButtons(O,O.people[uid])"),/data-v="qr".*show QR/);
   go(u,"approve",{autoQR:true});
   ctx.cart=project(o,u);
   const t=o.people[u].attempt;
   ids.add(t.id);
   assert.equal(t.amount,total);
   assert.throws(()=>go(u,"approve",{autoQR:true}));
   assert.throws(()=>go(u,"startTransfer"));
   run("O=cart;showPayment(O)");
   assert.match(dialog.innerHTML,/Your items/);
   assert.ok(canvas.width>300);
   const uri=run("upiQrPayload(O,O.people[uid].attempt)");
   assert.equal(new URL(uri).searchParams.get("am"),(total/100).toFixed(2));
   codes.push({uri,grid:run("window.cartQR(upiQrPayload(O,O.people[uid].attempt))")});
 }
 assert.equal(ids.size,2);
 assert.equal(o.people.h.attempt,undefined);
 assert.equal(project(o,"a").people.b.attempt,undefined);
 assert.equal(run('M={id:"h"};qrEligible(O,O.people[uid])'),false);
 assert.equal(run('M={id:uid};qrEligible({...O,deadline:0},O.people[uid])'),false);
 if(process.env.QR_TEST_PATH)writeFileSync(process.env.QR_TEST_PATH,JSON.stringify(codes));
});
