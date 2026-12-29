import {audit} from "./payments.mjs";
// A checkout may already have happened outside GateBasket. Never guess its outcome.
export function archiveReason(o,now){
 const cancelled=o.status==="Cancelled";
 if(!cancelled && !(["Open","Locked"].includes(o.status) && o.until<=now))return null;
 for(const [uid,p] of Object.entries(o.people)){
  if(p.issue || p.sent || p.pending || p.refunding || p.attempt || p.paid || (uid!==o.host && p.due))return null;
 }
 return cancelled?"Cancelled":"Expired";
}
export async function archiveDue(q,uid,now){
 const rows=await q(`select d from carts where d->'people' ? $1 and
 (d->>'status'='Cancelled' or (d->>'status' in ('Open','Locked') and (d->>'until')::bigint <= $2))
 order by id for update skip locked`,[uid,now]);
 for(const {d:o} of rows){
  const reason=archiveReason(o,now);
  if(!reason)continue;
  const at=reason==="Expired"?o.until:now;
  await audit(q,o.id,null,"archive",now,{from:o.status,to:"Closed",reason});
  o.outcome=reason;
  o.status="Closed";o.rev++;
  o.history.push({a:"close",at,state:"Closed",name:"GateBasket",version:o.version||0,bill:o.bill});
  await q("update carts set d=$1,updated=$2 where id=$3",[o,at,o.id]);
 }
}
export async function duplicate(q,gid,store,now){
 const rows=await q(`select d from carts where g=$1 and d->>'status' not in ('Closed','Cancelled')
 and lower(trim(d->>'store'))=lower($2) order by updated desc`,[gid,store]);
 return rows.find(({d})=>!archiveReason(d,now))?.d.id;
}
