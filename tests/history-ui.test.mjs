import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test('profile filters, overdue checkout recovery and no history on Orders',async()=>{
 const box={};
 const ctx=vm.createContext({document:{querySelector:()=>box},localStorage:{},location:{search:""},URLSearchParams});
 const run=src=>vm.runInContext(src,ctx);
 run(readFileSync('public/app.js','utf8').split('window.addEventListener("online"')[0]);
 run('M={id:"h"};S={orders:[],cases:[],reviews:[],completedOrders:[]};');
 const html=run("account()");
 for(const name of ["Completed","Cancelled","Expired","Excluded"])assert.ok(html.includes('data-v="'+name+'"'));
 run('api=async(a,data)=>({me:M,...data,completedMore:true,completedOrders:[{store:"Old shop",outcome:"Expired",items:[],closedAt:5}]})');
 await run('run("historyFilter","Expired")');
 assert.match(box.innerHTML,/Old shop/);
 assert.match(box.innerHTML,/Older/);
 assert.doesNotMatch(run("orders()"),/Old shop/);
 assert.match(run('orderCard({joined:true,status:"Placing",host:"h",placeBy:1})'),/Checkout overdue/);
});
