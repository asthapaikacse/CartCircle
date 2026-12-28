import { copyFile } from "node:fs/promises";
await copyFile("node_modules/lucide/dist/umd/lucide.min.js", "public/icons.js");
import {readFile,writeFile} from 'node:fs/promises';
import {revision} from './lib/legal.mjs';
const name=process.env.OPERATOR_NAME?.trim(), email=process.env.PRIVACY_EMAIL?.trim()
if(process.env.VERCEL && (!name||!email)) throw Error('Set OPERATOR_NAME and PRIVACY_EMAIL in Vercel before publishing.')
if(email&&!/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email))throw Error('Check PRIVACY_EMAIL')
const operator=(name||'Local test operator').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const contact=email?'<a href="mailto:'+email+'">'+email+'</a>':'the person running this local demo. Use fictional information only'
await writeFile('public/revision.js','window.ccRevision='+JSON.stringify(revision)+';')
for(const [slug,title] of [['privacy','Privacy policy'],['terms','Terms of use']]){
const body=await readFile('legal/'+slug+'.html','utf8')
await writeFile('public/'+slug+'.html',`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · CartCircle</title><link rel="stylesheet" href="/style.css"></head>
<body><main class="legal"><a href="/">CartCircle home</a> &nbsp; / &nbsp; <a href="/privacy.html">Privacy</a> &nbsp; / &nbsp; <a href="/terms.html">Terms</a>
<h1>${title}</h1><p class="sub">Updated 28 December 2026 · Version ${revision}</p>
<section class="card"><strong>Operator: ${operator}</strong><br>For privacy requests, grievances and other complaints, contact ${contact}.</section>
${body}<hr><p>Questions or concerns? Contact ${contact}.</p></main></body></html>`)
}
