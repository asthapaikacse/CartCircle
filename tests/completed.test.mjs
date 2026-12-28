import {test} from 'node:test';
import assert from 'node:assert/strict';
import {completedSummary} from '../lib/completed.mjs';
const order={id:'1',status:'Closed',host:'a',store:'Store',people:{a:{due:200,paid:0},b:{due:100,paid:100,payments:[{kind:'Refund confirmed',amount:50,reference:'secret'}]}},lines:[{uid:'a',label:'Milk',qty:1,total:200},{uid:'b',label:'Bread',qty:1,total:100}],history:[{a:'close',at:123}]};
test('history is participant-only and contains only own items and no payment references',()=>{assert.equal(completedSummary(order,'x',999),null);const b=completedSummary(order,'b',999);assert.equal(b.closedAt,123);assert.equal(b.refunded,50);assert.deepEqual(b.items,[{label:'Bread',qty:1,total:100}]);assert.ok(!JSON.stringify(b).includes('secret'));assert.equal(completedSummary(order,'a',999).role,'Organiser');});
test('active, cancelled and excluded orders are distinguished',()=>{assert.equal(completedSummary({...order,status:'Pickup'},'b',0),null);assert.equal(completedSummary({...order,history:[{a:'cancel'},{a:'close',at:1}]},'b',0).outcome,'Cancelled');assert.equal(completedSummary({...order,people:{b:{removed:true}}},'b',0).outcome,'Excluded');});
