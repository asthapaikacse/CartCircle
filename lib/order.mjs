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
            !q.issue &&
            (state === "Locked" || now >= o.deadline),
          "Wait until the deadline and resolve pending transfers",
        );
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
        ok(b.prices && typeof b.prices==="object","Prices missing");
        for (let l of o.lines) l.total = num(b.prices[l.id]);
        quote(o, b);
        o.pay = str(b.pay, 120);
        o.deadline = now + num(b.minutes, 120, 1) * 60000;
        break;
      case "approve":
        only("Collecting");
        ok(!p.removed);
        ok(
          p.due <=
            o.lines.filter((l) => l.uid === u).reduce((s, l) => s + l.max, 0) ||
            b.override === true,
          "Confirm the higher amount explicitly",
        );
        p.approved = true;
        break;
      case "sent":
        only("Collecting");
        ok(!host && !p.issue && !p.refunding && p.approved && p.paid < p.due && !p.sent);
        p.sent = p.due - p.paid;
        p.reference = str(b.reference, 80);
        break;
      case "received":
        requireHost();
        ok(q?.sent);
        q.paid += q.sent;
        q.sent = 0;
        break;
      case "rejectPayment":
        requireHost();
        ok(q?.sent);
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
        o.eta = str(b.eta);
        o.receipt = str(b.receipt, 1500);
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
        o.eta = str(b.eta);
        for (let m of Object.values(o.people)) m.slotOk = false;
        break;
      case "confirmTime":
        only("Placed", "Pickup");
        p.slotOk = true;
        break;
      case "cancel":
        requireHost();
        ok(pre);
        o.status = "Cancelled";
        for (let m of Object.values(o.people)) m.due = 0;
        break;
      case "credit":
        requireHost();
        only("Placed", "Pickup");
        ok(q && !q.removed && !q.pending && !q.refunding,"Resolve the previous credit first");
        q.pending = num(b.amount, q.due, 1);
        break;
      case "creditReceived":
        requireHost();
        ok(q?.pending);
        q.due -= q.pending;
        q.pending = 0;
        break;
      case "refund":
        requireHost();
        ok(q && q.paid > q.due && !q.refunding && !q.sent);
        q.refunding = q.paid - q.due;
        break;
      case "refundOk":
        ok(p.refunding);
        p.paid -= p.refunding;
        p.refunding = 0;
        break;
      case "issue":
        ok(state !== "Closed");
        p.issue = str(b.body, 400);
        break;
      case "resolve":
        p.issue = "";
        break;
      case "remind":
        requireHost();
        ok(state!=="Closed" && (!o.lastReminder || now-o.lastReminder>=60000),"Wait a minute between reminders");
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
  o.history.push({
    at: now,
    name,
    a,
    state: o.status,
    version: o.version,
    bill: o.bill,
  });
}
