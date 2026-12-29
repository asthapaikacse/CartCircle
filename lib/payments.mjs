import {id,ok,str,num} from "./core.mjs";
import {configureUpi} from "./settlement.mjs";

export function minorUnits(value,currency){
 const digits=new Intl.NumberFormat("en",{style:"currency",currency}).resolvedOptions().maximumFractionDigits;
 ok(typeof value==="string" && /^\d{1,9}(?:\.\d{1,4})?$/.test(value),"Enter the final amount as shown by the store.");
 const [whole,part=""]=value.split(".");
 ok(part.length<=digits,"Too many decimal places for this currency.");
 return num(Number(whole+part.padEnd(digits,"0")));
}
export async function paymentSetup(q){
 await q("create table if not exists payment_audit(seq bigserial primary key,record_id text, actor text, action text, stamp bigint, detail jsonb)");
 await q("create table if not exists used_payment_refs(ref text primary key, record_id text not null)");
 await q("create table if not exists payment_migrations(name text primary key)");
 if((await q("insert into payment_migrations values('refs1') on conflict do nothing returning name")).length){
  await q(`insert into used_payment_refs
   select regexp_replace(ref,'[^0-9]','','g'),record_id from (
    select ref,request_id as record_id from peer_refs
    union all select x.value->>'reference',c.id from carts c cross join lateral jsonb_each(c.d->'people') x
    union all select e->>'reference',c.id from carts c cross join lateral jsonb_each(c.d->'people') x
      cross join lateral jsonb_array_elements(x.value->'payments') e
   ) src where length(regexp_replace(ref,'[^0-9]','','g'))=12 on conflict do nothing`);
  await q(`create function gb_guard_log() returns trigger language plpgsql as $$
    begin raise exception 'Append-only payment records'; end $$`);
  for(const table of ['payment_audit','used_payment_refs'])
    await q("create trigger protect_records before update or delete or truncate on "+table+" for each statement execute function gb_guard_log()");
 }
}
export const audit=(q,record,actor,action,stamp,detail)=>q("insert into payment_audit(record_id,actor,action,stamp,detail) values($1,$2,$3,$4,$5)",[record,actor,action,stamp,detail]);
export async function reserve(q,record,ref){
 ok(typeof ref==="string" && /^\d{12}$/.test(ref),"Enter only the 12-digit bank reference.");
 ok((await q("insert into used_payment_refs values($1,$2) on conflict do nothing returning ref",[ref,record])).length,"Bank reference already recorded. Review your history.",409);
}
async function checkCollections(q,u){
  ok(!(await q(`select 1 from peer_requests where receiver=$1 and not closed
    union all select 1 from carts where d->>'host'=$1 and d->>'status'='Collecting' and d ? 'upi' limit 1`,[u])).length,
    "Finish or cancel outstanding requests and UPI collections before saving a new ID.");
}
export async function payoutAction(q,b,user,now){
 const f=user.profile,u=user.id;
 if(b.action==="preparePayout"){
  const target={currency:"INR"};
  configureUpi(target,{upi:str(b.upi,100).toLowerCase()});
  const name=str(b.bankName,70);
  ok(/^[\p{L} .&'-]+$/u.test(name),"Use the name shown by your bank.");
  ok(!f.pendingPayout,"Review or discard the existing change first.",409);
  if(!f.payout){
   await checkCollections(q,u);
   f.payout={upi:target.upi,name,version:1};
   await q("update users set profile=$1 where id=$2",[f,u]);
   await audit(q,u,u,"confirmPayout",now,{version:1});
   return {saved:true};
  }
  ok(b.change===true,"Refresh your account before changing an existing ID.",409);
  ok(f.payout.upi!==target.upi || f.payout.name!==name,"These details are already saved.");
  await checkCollections(q,u);
  f.pendingPayout={id:id(),upi:target.upi,name,expires:now+900000,epoch:user.epoch+1};
  await q("update users set profile=$1,epoch=epoch+1 where id=$2",[f,u]);
  await audit(q,u,u,b.action,now,{pending:f.pendingPayout.id});
  return {reauth:true};
 }
 const draft=f.pendingPayout;
 ok(draft && draft.id===b.draft,"Refresh your account to review the latest change.",409);
 if(b.action==="confirmPayout"){
  ok(draft.epoch===user.epoch && draft.expires>now,"Request the change again and sign back in.",403);
  // Never redirect a pending transfer. Existing payments must be resolved first.
  await checkCollections(q,u);
  f.payout={upi:draft.upi,name:draft.name,version:(f.payout?.version||0)+1};
 }
 delete f.pendingPayout;
 await q("update users set profile=$1 where id=$2",[f,u]);
 await audit(q,u,u,b.action,now,{version:f.payout?.version||0});
 return {};
}
export function quoteInput(o,b,user){
 ok(user.id===o.host,"Organiser only",403);
 ok(["prices","pay","fees","discount","upi","minutes","bill"].every(k=>!(k in b)),"Refresh and enter only the final bill.");
 const bill=minorUnits(b.finalPrice,o.currency);
 const sum=num(o.lines.reduce((s,l)=>s+num(l.total),0));
 ok(sum>0,"Add priced items first.");
 const payout=o.currency==="INR"?user.profile.payout:null;
 return {bill,fees:Math.max(0,bill-sum),discount:Math.max(0,sum-bill),
  pay:payout?.name||user.name,upi:payout?.upi,minutes:10,payoutVersion:payout?.version||0};
}

// Reject obvious credentials in payment descriptions as well as structured fields.
export function paymentText(value,max){
 const s=str(value,max);
 ok(!/\b(?:pin|otp|cvv|password|passcode|one[- ]time password)\b|(?:\d[ -]?){13,19}|^\d{4,8}$/i.test(s),"Remove sensitive details from your description.");
 return s;
}
