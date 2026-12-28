import {ok,str,id} from "./core.mjs";

export function outstanding(o){
  return Object.entries(o.people).filter(([uid,p])=>uid!==o.host && !p.removed &&
    !p.issue && !p.sent && !p.attempt && !p.refunding && p.due>p.paid).map(([uid])=>uid);
}
export function paymentEvent(p,kind,amount,now,version,reference){
  (p.payments??=[]).push({kind,amount,at:now,version,reference});
}
export function startTransfer(o,p,now){
  ok(o.currency==="INR" && o.upi && now<o.deadline,"UPI is unavailable or the payment window has closed.");
  ok(p.approved && !p.removed && !p.issue && !p.sent && !p.refunding && p.due>p.paid && !p.attempt,
    "Check the existing payment before trying again.",409);
  p.attempt={id:id().replaceAll("-",""),amount:p.due-p.paid,at:now,version:o.version};
  paymentEvent(p,"Payment opened",p.attempt.amount,now,o.version);
}
export function configureUpi(o,b){
  delete o.upi;
  if(!b.upi)return;
  const vpa=str(b.upi,100);
  ok(o.currency==="INR" && /^[a-z0-9][a-z0-9._-]{1,63}@[a-z0-9][a-z0-9.-]{1,34}$/i.test(vpa),"Check the UPI ID and INR currency.");
  o.upi=vpa;
}
export function notificationRecipients(o,a,who,u){
  if(a==="remind")return outstanding(o);
  if(["received","rejectPayment","refund","credit","creditReceived","exclude"].includes(a))return who!==u?[who]:[];
  if(["sent","refundOk","issue","resolve"].includes(a))return o.host===u?[]:[o.host];
  return Object.keys(o.people).filter(i=>i!==u && !o.people[i].removed);
}
