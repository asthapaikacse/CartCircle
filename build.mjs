import {signInOrigin} from './lib/origin.mjs';
import { copyFile } from "node:fs/promises";
await copyFile("node_modules/lucide/dist/umd/lucide.min.js", "public/icons.js");
import {readFile,writeFile} from 'node:fs/promises';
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
await writeFile('public/'+slug+'.html',`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · GateBasket</title><link rel="stylesheet" href="/style.css"></head>
<body><main class="legal"><a href="/">GateBasket home</a> &nbsp; / &nbsp; <a href="/privacy.html">Privacy</a> &nbsp; / &nbsp; <a href="/terms.html">Terms</a>
<h1>${title}</h1><p class="sub">Updated 29 December 2026 · Version ${revision}</p>
<section class="card"><strong>Operator: ${operator}</strong><br>${contact}</section>
${body}<hr><p>Questions or concerns? ${contact}</p></main></body></html>`)
}
