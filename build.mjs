import {signInOrigin} from './lib/origin.mjs';
import {icons as collection} from "lucide";
import {readFile,writeFile} from 'node:fs/promises';
// Collect the icon names present in the client at build time. Never evaluate client code.
const source=await readFile("public/app.js","utf8");
const subset=Object.create(null);
for(const [,key] of source.matchAll(/["']([a-z][a-z0-9-]*)["']/g)){
  const pascal=key.replace(/(^|-)([a-z0-9])/g,(_,dash,c)=>c.toUpperCase());
  if(Object.hasOwn(collection,pascal))subset[key]=collection[pascal];
}
const licence=await readFile("node_modules/lucide/LICENSE","utf8");
await writeFile("public/icons.js",`/* ${licence} */
(()=>{
const shapes=${JSON.stringify(subset)};
const make=(tag,attrs)=>{
 const el=document.createElementNS("http://www.w3.org/2000/svg",tag);
 for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
 return el;
};
window.lucide={createIcons(){
 for(const slot of document.querySelectorAll("i[data-lucide]")){
   const key=slot.dataset.lucide;
   if(!Object.hasOwn(shapes,key))continue;
   const svg=make("svg",{viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":2,"stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true"});
   for(const [type,attrs] of shapes[key])svg.append(make(type,attrs));
   slot.replaceWith(svg);
 }
}};
})();`);
import {revision} from './lib/legal.mjs';
const name=process.env.OPERATOR_NAME?.trim()
if(process.env.VERCEL && !name) throw Error('Set OPERATOR_NAME in Vercel before publishing.')
const operator=(name||'Local test operator').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const form=process.env.PUBLIC_SUPPORT_URL?.trim()
let contact='Sign in and choose <strong>Account → New report</strong> to send a private request to the reviewer.'
if(form){
  const url=new URL(form)
  if(url.protocol!=='https:' || url.username || url.password)throw Error('Use a public HTTPS support form URL')
  const href=url.href.replaceAll('&','&amp;').replaceAll('"','&quot;')
  contact+=' For help without signing in, <a rel="noreferrer" href="'+href+'">open the support form</a>.'
}
const google=!!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
const testSender=/@resend\.dev/i.test(process.env.MAIL_FROM||'');
const otp=!process.env.VERCEL || !!(process.env.ENABLE_EMAIL_OTP!=='false' && process.env.RESEND_API_KEY && process.env.MAIL_FROM && (!testSender || process.env.RESEND_TEST_EMAIL));
if(process.env.VERCEL_ENV==='production'){
 if(!google && !otp)throw Error('Configure Google sign-in or a working OTP sender before deploying.');
 if(!process.env.DATABASE_URL || !(process.env.APP_SECRET?.length>=32))throw Error('Check DATABASE_URL and APP_SECRET.');
}
await writeFile('public/revision.js','window.ccRevision='+JSON.stringify(revision)+';window.ccAuth='+JSON.stringify({google,otp,testSender,home:process.env.VERCEL && google ? signInOrigin(process.env.APP_ORIGIN) : null})+';')
for(const [slug,title] of [['privacy','Privacy policy'],['terms','Terms of use']]){
const body=await readFile('legal/'+slug+'.html','utf8')
await writeFile('public/'+slug+'.html',`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · GateBasket</title><script src="/theme.js?v=studio4"></script><link rel="stylesheet" href="/style.css?v=studio4"></head>
<body><main class="legal"><a href="/">GateBasket home</a> &nbsp; / &nbsp; <a href="/privacy.html">Privacy</a> &nbsp; / &nbsp; <a href="/terms.html">Terms</a>
<h1>${title}</h1><p class="sub">Updated 29 December 2026 · Version ${revision}</p>
<section class="card"><strong>Operator: ${operator}</strong><br>${contact}</section>
${body}<hr><p>Questions or concerns? ${contact}</p></main></body></html>`)
}

// Publish only public Play signing certificate fingerprints.
const fingerprints=(process.env.PLAY_SHA256||'').split(',').map(x=>x.trim().toUpperCase()).filter(Boolean);
if(fingerprints.some(x=>!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(x)))throw Error('PLAY_SHA256 must contain colon-separated SHA-256 certificate fingerprints');
const {mkdir}=await import('node:fs/promises');
await mkdir('public/.well-known',{recursive:true});
await writeFile('public/.well-known/assetlinks.json',JSON.stringify(fingerprints.length?[{
 relation:['delegate_permission/common.handle_all_urls'],
 target:{namespace:'android_app',package_name:'com.asthapaika.gatebasket',sha256_cert_fingerprints:fingerprints}
}]:[]));
await writeFile('public/delete-account.html',`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>Delete your GateBasket account</title><script src="/theme.js?v=studio4"></script><link rel="stylesheet" href="/style.css?v=studio4"><main class="legal"><h1>Delete your GateBasket account</h1>
<p>You can do this from any browser. <a href="/">Sign in to GateBasket</a> with your account, then open Account and choose Delete account. Confirm to remove your login, authored chat messages and in-app inbox.</p>
<p>First resolve open payment requests, close or withdraw from orders and leave your circles. Transfer ownership where needed. If you cannot complete these steps, request deletion through support.</p>
<p>Shared orders, participant names, transaction references, reports, appeals and quoted messages may remain indefinitely under our current retention practices. Ask support for review of these records.</p>
<h2>Request help with deletion</h2><p>${contact}</p><p>Include the account identifier and ask for account deletion. Never share passwords, bank credentials or sign-in codes.</p>
<a href="/privacy.html">Privacy policy</a></main></html>`);
