import {reserve,audit,minorUnits,paymentText} from "./payments.mjs";
import {ok,id,str,num} from './core.mjs';
import {configureUpi} from './settlement.mjs';
export const requestSchema=`
create table if not exists peer_requests(
 id text primary key, payer text not null, receiver text not null, updated bigint not null,
 closed boolean not null default false, d jsonb not null, check(payer<>receiver)
);
create index if not exists peer_payer on peer_requests(payer,closed,updated desc);
create index if not exists peer_receiver on peer_requests(receiver,closed,updated desc);
create table if not exists peer_refs(payer text, ref text, request_id text references peer_requests(id), primary key(payer,ref));
`;
const terminal=['Declined','Cancelled','Received'];
const hour=3600000;
export async function balances(q,u,page=0){
 num(page,100000,0);
 const active=await q('select d from peer_requests where (receiver=$1 or payer=$1) and not closed order by updated desc,id',[u]);
 const past=await q('select d from peer_requests where (receiver=$1 or payer=$1) and closed order by updated desc,id limit 11 offset $2',[u,page*10]);
 return {active:active.map(x=>x.d),past:past.slice(0,10).map(x=>x.d),more:past.length>10,page};
}
export async function peer(q,b,user,now,notify){
 const u=user.id;
 let r,event;
 if(b.action==='peerCreate'){
  const payer=str(b.who,60);
  ok(payer!==u,'Choose another member.');
  const g=(await q("select d from circles where id=$1 for share",[b.gid]))[0]?.d;
  ok(g && g.currency==='INR' && Object.hasOwn(g.members,u) && Object.hasOwn(g.members,payer) && !g.banned?.[u] && !g.banned?.[payer],'Select a current member of your INR circle.',403);
  const other=(await q('select name,profile from users where id=$1',[payer]))[0];
  ok(other && !other.profile.block?.includes(u) && !user.profile.block?.includes(payer),'Member unavailable.',403);
  const reason=paymentText(b.reason,140);
  const amount=num(minorUnits(b.rupees,"INR"),100000000,1);
  ok(!("upi" in b),"Use the receiving ID saved in Account.");
  const dest=user.profile.payout;
  ok(dest,"Set up your receiving UPI ID in Account first.");
  r={id:id(),circle:g.name,payer,receiver:u,payerName:other.name,receiverName:dest.name,payoutVersion:dest.version,amount,reason,currency:'INR',status:'Requested',rev:0,events:[],lastReminder:now};
  configureUpi(r,dest);
  const open=await q("select d from peer_requests where receiver=$1 and payer=$2 and not closed",[u,payer]);
  ok(open.length<10 && !open.some(({d})=>d.amount===amount && d.reason.toLowerCase()===reason.toLowerCase()),'Check outstanding requests for this member first.',409);
  event='Requested';
 }else{
  r=(await q('select d from peer_requests where id=$1 and (payer=$2 or receiver=$2) and not closed for update',[str(b.requestId,60),u]))[0]?.d;
  ok(r,'Request unavailable.',403);
  ok(r.rev===b.requestRev,'Request changed. Check its latest status.',409);
  const requireRole=(role,...states)=>ok(r[role]===u && states.includes(r.status),'This action is unavailable.',403);
  const set=s=>{event=r.status=s};
  switch(b.step){
   case 'edit':{
    requireRole('receiver','Requested');
    const reason=paymentText(b.reason,140),amount=num(minorUnits(b.rupees,'INR'),100000000,1);
    const others=await q('select d from peer_requests where receiver=$1 and payer=$2 and id<>$3 and not closed',[u,r.payer,r.id]);
    ok(!others.some(({d})=>d.amount===amount && d.reason.toLowerCase()===reason.toLowerCase()),'Another request already covers this amount.',409);
    ok(r.events.length<150 && (amount!==r.amount || reason!==r.reason),'Cancel the request or change the details.');
    r.amount=amount;r.reason=reason;event='Request revised';break;
   }
   case 'accept':requireRole('payer','Requested');set('Accepted');break;
   case 'decline':requireRole('payer','Requested');set('Declined');break;
   case 'cancel':requireRole('receiver','Requested','Accepted');set('Cancelled');break;
   case 'begin':requireRole('payer','Accepted');if(r.payoutVersion!==1)ok(b.payeeChecked===true,'Confirm the receiving ID first.');r.attempt=id().replaceAll('-','');set('In progress');break;
   case 'reset':requireRole('payer','In progress');ok(b.checked===true);delete r.attempt;set('Accepted');event='Payer confirmed no debit or pending transfer';break;
   case 'submit':{
    requireRole('payer','In progress','Not found');
    const ref=b.reference;
    await reserve(q,r.id,ref);
    r.reference=ref;set('Checking');break;
   }
   case 'received':requireRole('receiver','Checking','Not found','Reversal reported');ok(b.checked===true);set('Received');break;
   case 'missing':requireRole('receiver','Checking');set('Not found');break;
   case 'reversed':requireRole('payer','Not found');ok(b.checked===true);set('Reversal reported');break;
   case 'reopen':requireRole('receiver','Reversal reported');ok(b.checked===true);delete r.reference;delete r.attempt;set('Accepted');event='Both confirmed failed or reversed transfer';break;
   case 'remind':{
    if(r.status==='Checking')requireRole('payer','Checking');
    else requireRole('receiver','Requested','Accepted');
    ok(now-r.lastReminder>=24*hour,'One reminder per day.');r.lastReminder=now;event='Reminder';break;
   }
   default:ok(false,'Unknown action');
  }
 }
 ok(r.events.length<150 || ['Received','Cancelled','Declined'].includes(r.status) || b.step!=='remind','Reminder limit reached.');
 r.events.push({at:now,event,...(event==="Requested" || event==="Request revised"?{amount:r.amount,reason:r.reason}:{}),by:u===r.payer?'Payer':'Receiver',...(b.step==='submit'?{reference:r.reference}:{})});
 r.rev++;
 if(b.action==='peerCreate')await q('insert into peer_requests(id,payer,receiver,updated,d) values($1,$2,$3,$4,$5)',[r.id,r.payer,u,now,r]);
 else await q('update peer_requests set updated=$1,d=$2,closed=$3 where id=$4',[now,r,terminal.includes(r.status),r.id]);
 await audit(q,r.id,u,event,now,{status:r.status,rev:r.rev,amount:r.amount,receiver:r.receiver,payer:r.payer,attempt:r.attempt,payoutVersion:r.payoutVersion});
 await notify(q,[u===r.payer?r.receiver:r.payer],'Payment request · '+event+'. Open Orders → Payments.');
 return {requestId:r.id};
}
