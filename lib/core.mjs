import { randomUUID, randomInt } from "node:crypto";
export const id = randomUUID;
export function ok(test, msg = "Action unavailable", status = 400) {
  if (!test) throw Object.assign(new Error(msg), { status });
}
export function str(a, len = 80, required = true) {
  let s = String(a ?? "").trim();
  ok(
    (s || !required) && s.length <= len,
    "Check required fields and text lengths",
  );
  return s;
}
export function num(v, max = 100000000, min = 0) {
  ok(
    Number.isSafeInteger(v) && v >= min && v <= max,
    "Invalid amount or quantity",
  );
  return v;
}
export function distance(a, b) {
  const r = Math.PI / 180,
    h =
      Math.sin(((a.lat - b.lat) * r) / 2) ** 2 +
      Math.cos(a.lat * r) *
        Math.cos(b.lat * r) *
        Math.sin(((a.lng - b.lng) * r) / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const fresh = (a) => a && a.exp > Date.now();
export const near = (a, b, cap = 900) =>
  !!(
    a &&
    b &&
    distance(a, b) + a.err + b.err <= Math.min(900, a.radius, b.radius, cap)
  );
export function divide(amount, weights) {
  let sum = weights.reduce((a, b) => a + b, 0);
  ok(sum > 0 || !amount, "Discount exceeds eligible amount");
  let parts = weights.map((w, i) => ({
    i,
    v: Number(BigInt(amount)*BigInt(w)/BigInt(sum||1)),
    r: Number(BigInt(amount)*BigInt(w)%BigInt(sum||1)),
  }));
  let left = amount - parts.reduce((s, p) => s + p.v, 0);
  for (const p of [...parts]
    .sort((a, b) => b.r - a.r || a.i - b.i)
    .slice(0, left))
    p.v++;
  return parts.map((p) => p.v);
}
export function quote(o, b) {
  let ids = Object.keys(o.people)
    .filter((i) => o.lines.some((l) => l.uid === i))
    .sort();
  ok(ids.length, "Cart is empty");
  let values = ids.map((i) =>
    o.lines.filter((l) => l.uid === i).reduce((s, l) => s + l.total, 0),
  );
  let sum = num(values.reduce((s, v) => s + v, 0)),
    discount = num(b.discount, sum),
    fees = num(b.fees);
  let ds = divide(discount, values),
    fs = divide(
      fees,
      ids.map(() => 1),
    );
  ok(
    sum - discount + fees === num(b.bill),
    "Items minus discount plus fees must equal checkout total",
  );
  for (let i of Object.keys(o.people)) {
    let p = o.people[i],
      j = ids.indexOf(i);
    p.base = values[j] || 0;
    p.fee = fs[j] || 0;
    p.discount = ds[j] || 0;
    p.due = p.base + p.fee - p.discount;
    p.approved = false;
  }
  o.bill = b.bill;
  o.version = (o.version || 0) + 1;
  o.status = "Collecting";
}
export const code = () => String(randomInt(100000, 1000000));
export function ready(o) {
  return Object.entries(o.people).every(
    ([i, p]) =>
      (p.removed || p.approved) &&
      !p.attempt && !p.sent &&
      !p.refunding &&
      (i === o.host || p.paid === p.due) &&
      !p.issue,
  );
}
export function project(o, u) {
  let member = o.people[u],
    host = u === o.host;
  let info = {
    id: o.id,
    gid:o.gid,currency:o.currency,
    store: o.store,
    target: o.target,
    status: o.status,
    host: o.host,
    hostName: o.hostName,
    until: o.until,
    slot: o.slot,
    start: o.start,
    end: o.end,
    access: o.access,
    limit: o.limit,
    rev: o.rev,
    joined: !!member,
    count: Object.values(o.people).filter((p) => !p.removed).length,
    total: o.lines.reduce((s, l) => s + l.total, 0),
    items: o.lines.length,
  };
  if (!member) return info;
  if(member.removed){
    const {code:unused,...balance}=member;
    return {id:o.id,gid:o.gid,rev:o.rev,store:o.store,host:o.host,hostName:o.hostName,
      currency:o.currency,status:o.status,version:o.version,joined:true,excluded:true,people:{[u]:balance},lines:[],history:[]};
  }
  let copy = structuredClone(o);
  delete copy.reviews;
  if(!host) copy.history=copy.history.filter(e=>!["sent","received","rejectPayment","refund","refundOk","issue","resolve","credit","creditReceived"].includes(e.a));
  if(!host && o.status!=="Collecting"){delete copy.pay;delete copy.upi;}
  for (let [i, p] of Object.entries(copy.people)) {
    if (i !== u) delete p.code;
    if (i !== u && !host) copy.people[i] = { name: p.name, removed: p.removed };
  }
  if (!host) copy.lines = copy.lines.filter((l) => l.uid === u);
  return { ...copy, ...info, ready: ready(o) };
}
