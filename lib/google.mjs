import {randomBytes, createHash, createHmac, timingSafeEqual} from 'node:crypto';
import {ok} from './core.mjs';
const random=()=>randomBytes(32).toString('base64url');
const sign=(s,key)=>createHmac('sha256',key).update(s).digest('base64url');
export function beginGoogle(config, revision, now=Date.now(), invite=null){
  const state=random(), verifier=random();
  const payload=Buffer.from(JSON.stringify({state,verifier,revision,invite,exp:now+600000})).toString('base64url');
  const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search=new URLSearchParams({client_id:config.clientId,redirect_uri:config.redirectUri,response_type:'code',scope:'openid email profile',state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',prompt:'select_account'});
  return {url:url.href,cookie:payload+'.'+sign(payload,config.secret)};
}
export function readGoogle(cookie,state,config,revision,now=Date.now()){
  const [payload,sig,...rest]=(cookie||'').split('.');
  const expected=sign(payload,config.secret);
  ok(!rest.length && sig && Buffer.byteLength(sig)===Buffer.byteLength(expected) && timingSafeEqual(Buffer.from(sig),Buffer.from(expected)), 'Invalid login state',400);
  const data=JSON.parse(Buffer.from(payload,'base64url').toString());
  ok(data.state===state && data.exp>now && data.revision===revision,'Expired or invalid login state');
  return data;
}
export async function googleIdentity(code,verifier,config,request=fetch){
  ok(typeof code==='string' && code.length>0 && code.length<4096,'Invalid authorization code');
  const r=await request('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({code,code_verifier:verifier,client_id:config.clientId,client_secret:config.clientSecret,redirect_uri:config.redirectUri,grant_type:'authorization_code'}),redirect:'error',signal:AbortSignal.timeout(8000)});
  ok(r.ok,'Google token exchange failed',502);
  const token=await r.json();
  ok(typeof token.access_token==='string' && token.access_token.length>0,'Google token missing',502);
  const u=await request('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+token.access_token},redirect:'error',signal:AbortSignal.timeout(8000)});
  ok(u.ok,'Google profile unavailable',502);
  const p=await u.json();
  // Gmail is authoritative for the address; other Google accounts may have stale third-party email verification.
  ok(p.email_verified===true && typeof p.email==='string' && /^[^\s@]+@gmail\.com$/i.test(p.email) && p.email.length<=200 && typeof p.sub==='string' && p.sub.length>0 && p.sub.length<=255,'Use a verified Gmail account',403);
  return {email:p.email.toLowerCase(),sub:p.sub,name:(typeof p.name==='string'?p.name.trim().slice(0,35):'')||'GateBasket member'};
}
