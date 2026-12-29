// Only the requesting participant's own financial and item details.
export function completedSummary(o,u,updated){
 const p=o.people?.[u];
 if(o.status!=="Closed" || !p)return null;
 const history=o.history||[];
 const cancelled=history.some(e=>e.a==="cancel" || e.state==="Cancelled");
 return {id:o.id,gid:o.gid,target:o.target,store:o.store,currency:o.currency||"INR",closedAt:Number(history.findLast(e=>e.a==="close")?.at||updated),
  outcome:o.outcome || (cancelled?"Cancelled":p.removed?"Excluded":"Completed"),role:o.host===u?"Organiser":"Buyer",
  due:p.due||0,paid:p.paid||0,refunded:(p.payments||[]).reduce((n,e)=>n+(e.kind==="Refund confirmed"?e.amount:0),0),
  items:(o.lines||[]).filter(l=>l.uid===u).map(l=>({label:l.label,qty:l.qty,total:l.total}))};
}
