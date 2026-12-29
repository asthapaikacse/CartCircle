import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const context=vm.createContext({document:{addEventListener(){}}});
vm.runInContext(readFileSync("public/helper.js","utf8"),context);
const answer=context.gateAnswer;
test('local help works without sign in and does not offer private routes',()=>{
 assert.match(answer("google sign-in").text,/Gmail/);
 assert.equal(answer("where is my pickup?").section,undefined);
 assert.match(answer("Where are my old orders?").text,/history/);
 assert.match(answer("black background").text,/Light/);
 assert.match(answer("refund pending").text,/bank/);
 assert.match(answer("how to generate qr").text,/Approve & show QR/);
});
test('signed-in help uses the selected order and offers matching navigation',()=>{
 const ctx={signed:true,pickup:"Main hall",order:{pickup:"Gate 2",store:"Shop",status:"Locked"}};
 assert.match(answer("Pickup",ctx).text,/Gate 2/);
 assert.match(answer("status",ctx).text,/Locked/);
 assert.equal(answer("join circle",ctx).section,"Circles");
 assert.equal(answer("delete my account",ctx).section,"Account");
 assert.match(answer("new topic",ctx).text,/try/i);
});
