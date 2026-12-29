import {configureUpi, paymentEvent, outstanding, startTransfer} from "./settlement.mjs";
import { ok, id, num, str, ready, code, quote } from "./core.mjs";
export const person = (name) => ({ name, paid: 0, due: 0, approved: false });
export function change(o, b, u, name, now) {
  let a = b.action,
    host = o.host === u,
    p = o.people[u],
    q = o.people[b.who],
    state = o.status,
    pre = ["Open", "Locked", "Collecting"].includes(state);
  const requireHost = () => ok(host, "Organiser only", 403);
  const only = (...states) =>
    ok(states.includes(state), "Order stage changed. Refresh and retry.");
  ok(
    a === "joinOrder" || o.rev === b.rev,
    "Cart changed. Refresh before retrying.",
    409,
  );
  const event=(person,label,value,reference)=>paymentEvent(person,label,value,now,o.version,reference);
  if(["withdraw","exclude","quote","cancel"].includes(a)){
    ok(!Object.values(o.people).some(m=>m.attempt || m.sent),"Reconcile all transfers in progress first.");
  }
  if (a === "joinOrder") {
    only("Open");
    ok(
      !p && now < o.until && Object.keys(o.people).length < o.limit,
      "Order full or expired",
    );
    o.people[u] = person(name);
  } else {
    ok(p, "Join first", 403);
    if(p.removed) ok(["refundOk","issue","resolve"].includes(a),"Only refund and dispute actions remain available",403);
    switch (a) {
      case "item": {
        only("Open");
        ok(now < o.until && o.lines.length < 100, "Cart closed or full");
        let line = {
          uid: u,
          id: b.line || id(),
          label: str(b.label, 120),
          qty: num(b.qty, 99, 1),
          total: num(b.total),
          max: num(b.max),
          sub: str(b.sub, 160, false),
          link: str(b.link, 250, false),
        };
        ok(line.max >= line.total, "Maximum must cover estimate");
        if (b.line) {
          let i = o.lines.findIndex((l) => l.id === b.line && l.uid === u);
          ok(i >= 0);
          o.lines[i] = line;
        } else o.lines.push(line);
        break;
      }
      case "remove":
        only("Open");
        ok(now < o.until);
        o.lines = o.lines.filter((l) => l.id !== b.line || l.uid !== u);
        break;
      case "withdraw":
        only("Open", "Locked", "Collecting");
        ok(!host && !p.sent && !p.paid && !p.issue,"Resolve payments and disputes first");
        delete o.people[u];
        o.lines = o.lines.filter((l) => l.uid !== u);
        if (state !== "Open") o.status = "Locked";
        break;
      case "extendVote":
        only("Open");
        p.extend = true;
        break;
      case "extend":
        requireHost();
        only("Open");
        ok(
          Object.values(o.people).every((p) => p.extend),
          "All members must agree",
        );
        o.until = Math.max(now, o.until) + 600000;
        Object.values(o.people).forEach((p) => (p.extend = false));
        break;
      case "lock":
        requireHost();
        only("Open");
        ok(o.lines.length, "Add an item first");
        for (let i in o.people)
          if (i !== u && !o.lines.some((l) => l.uid === i)) delete o.people[i];
        o.status = "Locked";
        break;
      case "exclude":
        requireHost();
        only("Locked", "Collecting");
        ok(
          q && !q.removed &&
            b.who !== u &&
            !q.sent &&
            !q.issue && !q.refunding &&
            (now >= (o.deadline || o.until) && (!o.version || q.paid < q.due || (!q.approved && !q.paid))),
          "Wait until the deadline and resolve pending transfers",
        );
        event(q,"Excluded from order",q.due);
        q.removed = true;
        q.due = 0;
        o.lines = o.lines.filter((l) => l.uid !== b.who);
        o.status = "Locked";
        break;
      case "quote":
        requireHost();
        only("Locked", "Collecting");
        ok(
          !Object.values(o.people).some((p) => p.sent || p.refunding),
          "Resolve pending transfers first",
        );
        o.payoutVersion=b.payoutVersion||0;
        quote(o, b);
        o.pay = str(b.pay, 120);
        configureUpi(o,b);
        for(const [uid,m] of Object.entries(o.people))if(!m.removed && uid!==o.host)event(m,"Share quoted",m.due);
        o.deadline = now + num(b.minutes, 120, 1) * 60000;
        break;
      case "approve":
        only("Collecting");
        ok(!p.removed && (!p.approved) && (host || p.due<=p.paid || now<o.deadline),"Quote expired or already approved. Ask for an updated quote.");
        ok(
          p.due <=
            o.lines.filter((l) => l.uid === u).reduce((s, l) => s + l.max, 0) ||
            b.override === true,
          "Confirm the higher amount explicitly",
        );
        p.approved = true;
        // Persist approval and one amount-bound QR attempt in the same cart transaction.
        if (b.autoQR === true) {
          ok(!host, "Organisers do not pay themselves.");
          startTransfer(o,p,now);
        }
        break;
      case "startTransfer":
        only("Collecting");
        ok(!host);
        startTransfer(o,p,now);
        break;
      case "resetTransfer":
        only("Collecting");
        ok(p.attempt && b.attemptId===p.attempt.id && b.checked===true,"Check the transfer status with your bank first.");
        event(p,"Buyer reported no transfer",p.attempt.amount);
        delete p.attempt;
        break;
      case "sent":
        only("Collecting");
        ok(!host && (!p.issue || p.attempt) && !p.refunding && p.approved && p.paid < p.due && !p.sent);
        if(o.upi)ok(p.attempt && p.attempt.id===b.attemptId && p.attempt.version===o.version && p.attempt.amount===p.due-p.paid,"Check your current transfer first.");
        const ref=str(b.reference,80);
        ok(!p.payments?.some(e=>e.kind==="Payment confirmed" && e.reference?.toLowerCase()===ref.toLowerCase()),"You already used this confirmed reference.");
        p.sent = p.due - p.paid;
        p.reference = ref;
        event(p,"Buyer reported payment",p.sent,ref);
        delete p.attempt;
        break;
      case "received":
        requireHost();
        ok(b.who!==o.host && q?.sent);
        event(q,"Payment confirmed",q.sent,q.reference);
        q.paid += q.sent;
        q.sent = 0;
        break;
      case "rejectPayment":
        requireHost();
        ok(b.who!==o.host && q?.sent);
        event(q,"Payment disputed",q.sent,q.reference);
        q.sent = 0;
        q.issue = "Transfer not found. Please reconcile.";
        break;
      case "claim":
        requireHost();
        only("Collecting");
        ok(ready(o), "Approvals or balances pending");
        o.status = "Placing";
        o.placeBy = now + 600000;
        break;
      case "back":
        requireHost();
        only("Placing");
        o.status = "Locked";
        break;
      case "placed":
        requireHost();
        only("Placing");
        o.reference = str(b.reference);
        o.etaAt = num(b.etaAt,now+7*86400000,now+1);
        delete o.eta;
        o.receipt = str(b.receipt, 1500,false);
        o.status = "Placed";
        break;
      case "arrive":
        requireHost();
        only("Placed");
        o.status = "Pickup";
        for (let m of Object.values(o.people)) if(!m.removed)m.code = code();
        break;
      case "delegate":
        only("Pickup");
        ok(!p.collected);
        p.collector = str(b.collector);
        p.code = code();
        break;
      case "collect":
        requireHost();
        only("Pickup");
        ok(
          q && !q.collected && !q.removed && q.code === b.code,
          "Check the collection code",
        );
        delete q.code;
        q.collected = true;
        break;
      case "reschedule":
        requireHost();
        only("Placed", "Pickup");
        o.etaAt = num(b.etaAt,now+7*86400000,now+1);
        delete o.eta;
        for (let m of Object.values(o.people)) m.slotOk = false;
        break;
      case "pickupSignal":
        only("Placed","Pickup");
        ok(!host && !p.collected && ["coming","late","accept","decline"].includes(b.signal));
        ok(!p.signalAt || now-p.signalAt>=30000,"Wait 30 seconds before updating your pickup.");
        ok(["coming","late"].includes(b.signal) && b.signal!==p.signal,"Choose a different pickup update.");
        p.signal=b.signal;p.signalAt=now;delete p.lateReply;
        break;
      case "pickupReply":
        requireHost();
        only("Placed","Pickup");
        ok(q && !q.collected && !q.removed && q.signal==="late" && !q.lateReply && ["accept","decline"].includes(b.signal));
        q.lateReply=b.signal;
        break;
      case "confirmTime":
        only("Placed", "Pickup");
        p.slotOk = true;
        break;
      case "cancel":
        requireHost();
        ok(pre);
        ok(!Object.values(o.people).some(m=>m.refunding),"Wait for outstanding refund confirmations.");
        o.status = "Cancelled";
        for (let m of Object.values(o.people)) m.due = 0;
        break;
      case "credit":
        requireHost();
        only("Placed", "Pickup");
        ok(q && !q.removed && !q.pending && !q.refunding,"Resolve the previous credit first");
        q.pending = num(b.amount, q.due, 1);
        event(q,"Merchant credit requested",q.pending);
        break;
      case "creditReceived":
        requireHost();
        ok(q?.pending);
        event(q,"Merchant credit received",q.pending);
        q.due -= q.pending;
        q.pending = 0;
        break;
      case "refund":
        requireHost();
        ok(b.who!==o.host && q && q.paid > q.due && !q.refunding && !q.sent);
        q.refunding = q.paid - q.due;
        event(q,"Organiser reported refund",q.refunding);
        break;
      case "refundOk":
        ok(p.refunding);
        event(p,"Refund confirmed",p.refunding);
        p.paid -= p.refunding;
        p.refunding = 0;
        break;
      case "issue":
        ok(state !== "Closed");
        ok(!p.removed || p.paid || p.refunding,"Use Contact reviewer to appeal an exclusion.");
        ok(!p.issue,"This dispute is already open.");
        ok(p.reviewedVersion!==(o.version||0),"Already reviewed for this quote. Use Contact reviewer to appeal.");
        p.issue = str(b.body, 400);
        event(p,"Dispute filed",Math.max(p.due,p.paid));
        break;
      case "resolve":
        ok(p.issue);
        event(p,"Dispute resolved",Math.max(p.due,p.paid));
        p.issue = "";
        break;
      case "remind":
        requireHost();
        ok(state!=="Closed" && (!o.lastReminder || now-o.lastReminder>=60000),"Wait a minute between reminders");
        only("Collecting");
        ok(outstanding(o).length,"No outstanding buyers to remind.");
        o.lastReminder=now;
        break;
      case "close":
        requireHost();
        only("Cancelled", "Pickup");
        ok(
          Object.entries(o.people).every(
            ([i, m]) =>
              !m.issue &&
              !m.sent &&
              !m.pending &&
              !m.refunding &&
              (i === u || m.paid === m.due) &&
              (state === "Cancelled" ||
                m.removed ||
                m.collected ||
                !o.lines.some((l) => l.uid === i)),
          ),
          "Pending pickup, dispute or refund",
        );
        o.status = "Closed";
        break;
      default:
        ok(false, "Unknown action");
    }
  }
  o.rev++;
  if(["pickupReply","pickupSignal","startTransfer","resetTransfer","sent","received","rejectPayment","refund","refundOk","issue","resolve","credit","creditReceived","remind"].includes(a))return;
  o.history.push({
    at: now,
    name,
    a,
    state: o.status,
    version: o.version,
    bill: o.bill,
  });
}
