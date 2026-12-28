import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {signInOrigin} from '../lib/origin.mjs';

test('GateBasket login on production and alternate links',()=>{
 const home=signInOrigin(' https://shop.example/ ');
 assert.throws(()=>signInOrigin('https://shop.example/bad'));
 const root={},location={origin:'https://preview.example',search:'?invite=12345678-1234-1234-1234-123456789abc&next=evil'};
 const code=readFileSync('public/app.js','utf8').split('function applySelection')[0];
 const show=()=>vm.runInNewContext(code+'\nlogin()',{
   document:{querySelector:()=>root},lucide:{createIcons(){}},localStorage:{},location,URL,URLSearchParams,window:{ccAuth:{google:true,home}}
 });
 show();
 assert.match(root.innerHTML,/Open GateBasket/);
 assert.ok(root.innerHTML.includes(home+'/?invite=12345678-1234-1234-1234-123456789abc"'));
 assert.doesNotMatch(root.innerHTML,/evil|CartCircle|googleStart/);
 location.origin=home;
 show();
 assert.match(root.innerHTML,/Continue with Google/);
 assert.match(root.innerHTML,/GateBasket/);
});
