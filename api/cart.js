import {paymentSetup,payoutAction,paymentText,audit,reserve,quoteInput} from "../lib/payments.mjs";
import {archiveDue,archiveReason,duplicate,available} from "../lib/lifecycle.mjs";
import {requestSchema,balances,peer} from "../lib/requests.mjs";
import {completedSummary} from "../lib/completed.mjs";
import {sendSupportMail} from "../lib/support-mail.mjs";
import {signInOrigin} from '../lib/origin.mjs';
import {notificationRecipients} from "../lib/settlement.mjs";
import {beginGoogle,readGoogle,googleIdentity} from "../lib/google.mjs";
import {revision} from "../lib/legal.mjs";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env, local, tx, schema, single } from "../lib/db.mjs";
import { change, person } from "../lib/order.mjs";
import {
  id,
  ok,
  project,
  code,
  num,
  str,
  fresh,
  near,
  distance,
} from "../lib/core.mjs";
import * as webpush from "web-push";
const secret = env.APP_SECRET || (local ? "loopback-test" : "");
const hash = (s) => createHmac("sha256", secret).update(s).digest("hex");
const same = (a, b) =>
  a?.length === b.length &&
  Buffer.byteLength(a) === b.length &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b));
// Cache candidate IDs only. Exact permission and distance checks always run.
const cache = new Map();
const messageRow = m => ({...m,id:String(m.id)});
function messageId(value){
  ok((typeof value==="string" || Number.isSafeInteger(value)) && /^[1-9]\d{0,18}$/.test(String(value)) &&
    BigInt(value)<=9223372036854775807n,"Invalid message identifier");
  return String(value);
}
async function candidates(q, l) {
  if (!fresh(l)) return [];
  const cell = Math.floor(l.lat * 100);
  let item = cache.get(cell);
  if (!item || item.exp < Date.now()) {
    const ids = (
      await q(
        "select id from circles where lat between $1 and $2 and d->>'policy'!='Hidden'",
        [cell / 100 - 0.01, cell / 100 + 0.02],
      )
    ).map((r) => r.id);
    if (cache.size >= 100) cache.clear();
    cache.set(cell, (item = { ids, exp: Date.now() + 10000 }));
  }
  return item.ids;
}
let init;
const setup = () =>
  tx(async (q) => {
    await q("select pg_advisory_xact_lock(54018)");
    for (let s of (schema+requestSchema).split(";")) if (s.trim()) await q(s);
    await paymentSetup(q);
  });
const token = (g, t) =>
  String(
    (parseInt(hash(g + ":" + Math.floor(t / 300000)).slice(0, 10), 16) %
      900000) +
      100000,
  );
const notify = async (q, ids, body) => {
  if (ids.length)
    await q(
      "insert into inbox(uid,body,stamp) select unnest($1::text[]),$2,$3",
      [ids, body, Date.now()],
    );
};
const locValid = (l) =>
  l &&
  Number.isFinite(l.lat) &&
  Math.abs(l.lat) <= 90 &&
  Number.isFinite(l.lng) &&
  Math.abs(l.lng) <= 180 &&
  Number.isFinite(l.err) &&
  l.err >= 0 &&
  l.err <= 900 &&
  [100, 300, 500, 900].includes(l.radius);
const band = (d) => [100, 300, 500, 900].find((n) => d <= n);
async function main(q, b, user, now) {
  const { id: u, name, profile: f, loc: l, email } = user,
    a = b.action,
    keys = Object.keys;
  const windowFields = () => {
    if (!b.start && !b.end) return {};
    let start = num(b.start, now + 172800000, b.until),
      end = num(b.end, now + 172800000, start + 1);
    return { start, end };
  };
  const save = () => q("update users set profile=$1 where id=$2", [f, u]);
  const admin = !!email && env.REVIEWER_EMAIL?.trim().toLowerCase() === email;
  const reviewer = admin || (!!email && env.BACKUP_REVIEWER_EMAIL?.trim().toLowerCase() === email);
  if(["preparePayout","confirmPayout","discardPayout"].includes(a))return payoutAction(q,b,user,now);
  if(a==="peerCreate" || a==="peerUpdate")return peer(q,b,user,now,notify);
  if(["state","deleteAccount"].includes(a))await archiveDue(q,u,now);
  if (a === "clearLocation") {
    await q("update users set loc=null, expires=null where id=$1", [u]);
    return {};
  }
  if (a === "logout") {
    await q(
      "update users set epoch=epoch+1,loc=null,profile=profile-'push' where id=$1",
      [u],
    );
    return {};
  }
  if (a === "profile") {
    await q("update users set name=$1 where id=$2", [str(b.name, 35), u]);
    f.language = str(b.language, 30);
    f.area = str(b.area, 80, false);
    await save();
    return {};
  }
  if (a === "push") {
    let s = b.subscription;
    if (s) {
      ok(typeof s.endpoint==="string" && URL.canParse(s.endpoint));
      let url = new URL(s.endpoint);
      ok(
        url.protocol === "https:" &&
          !url.port &&
          !url.username &&
          !url.password &&
          /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com)$/.test(
            url.hostname,
          ),
      );
      ok(s.keys?.auth && s.keys.p256dh);
    }
    f.push = s;
    await save();
    return {};
  }
  if (a === "block" || a === "mute") {
    let key = str(b.who);
    let set = new Set(f[a] || []);
    set.has(key) ? set.delete(key) : set.add(key);
    f[a] = [...set];
    await save();
    return {};
  }
  if (a === "read") {
    await q("update inbox set seen=true where uid=$1 and not seen", [u]);
    return {};
  }
  if (a === "report") {
    let ref = str(b.ref, 140),
      body = str(b.body, 500);
    const category = ref === "General" ? (b.category || "General query or doubt") : null;
    if (category) ok(["General query or doubt", "Technical bug report"].includes(category), "Invalid support category");
    const ticketId = id();
    await q("insert into cases values($1,$2,$3,$4,null,$5)", [ticketId,u,category || ref,body,now]);
    return {ticketId, ...(category ? {supportMail: {id:ticketId,category,name,email,body,stamp:now}} : {})};
  }
  if (a === "answer") {
    ok(admin,"Reviewer access required.",403);
    const [ticket]=await q("update cases set answer=$1 where id=$2 and uid<>$3 and answer is null returning uid",
      [str(b.answer,500),str(b.case,80),u]);
    ok(ticket,"This ticket is unavailable, already answered or your own.",409);
    await notify(q,[ticket.uid],"Support replied. Open Account → My support requests.");
    return {};
  }
  if (a === "export") {
    return {
      user: { id: u, name, email, area: f.area, agreement:f.agreement, favourites:f.favourites||[] },
      comparisons:await q("select cart,total from solo_quotes where uid=$1",[u]),
      messages: (await q("select id::text as id,room,uid,name,body,stamp,reply from messages where uid=$1", [u])).map(messageRow),
      orders: (await q("select d from carts where d->'people' ? $1", [u])).map(
        (r) => project(r.d, u),
      ),
      paymentRequests: (await q("select d from peer_requests where payer=$1 or receiver=$1",[u])).map(x=>x.d),
      reports: await q("select * from cases where uid=$1", [u]),
    };
  }
  if (a === "deleteAccount") {
    ok(!(await q("select 1 from peer_requests where (payer=$1 or receiver=$1) and not closed limit 1",[u])).length,"Resolve open payment requests before deleting your account.");
    ok(
      !(
        await q(
          "select 1 from circles where d->'members' ? $1 union all select 1 from carts where d->'people' ? $1 and d->>'status'!='Closed'",
          [u],
        )
      ).length,
      "Leave your circles and settle all orders first",
    );
    await q("delete from messages where uid=$1", [u]);
    await q("delete from inbox where uid=$1", [u]);
    await q("delete from users where id=$1", [u]);
    return {};
  }
  if (a === "loc") {
    let point = b.point;
    if (b.zone) {
      let g = (await q("select d from circles where id=$1", [b.zone]))[0]?.d;
      ok(g?.zone && token(g.id, now) === b.pin, "This circle has no GPS check-in point or the code is invalid");
      point = { ...g.zone, err: 30, radius: b.radius };
    }
    ok(locValid(point), "Location unavailable or too imprecise");
    await q("update users set loc=$1,expires=$2 where id=$3", [
      {
        zoneId:b.zone || null,
        lat: point.lat,
        lng: point.lng,
        radius: point.radius,
        err: point.err,
        exp: now + 300000,
      },
      now + 300000,
      u,
    ]);
    return {};
  }
  if (a === "create") {
    let zone = null;
    if (b.anchor === true && fresh(l) && locValid(l)) {
      const candidate = {lat:+l.lat.toFixed(4), lng:+l.lng.toFixed(4), radius:l.radius, err:l.err+8};
      if (locValid(candidate) && near(l,candidate)) zone = candidate;
    }
    ok(["Open", "Approval", "Hidden"].includes(b.policy));
    let currency = str(b.currency, 3).toUpperCase();
    ok(
      Intl.supportedValuesOf("currency").includes(currency),
      "Use a three-letter currency code",
    );
    let g = {
      id: id(),
      owner: u,
      name: str(b.name, 60),
      area: str(b.area,80,false),
      pickup: str(b.pickup, 150),
      rules: str(b.rules, 400),
      access: str(b.access, 160,false)||"Public pickup",
      currency,
      policy: b.policy,
      zone,
      tz: str(b.tz),
      members: { [u]: name },
      pending: {},
      banned: {},
      requests: [],
    };
    await q("insert into circles values($1,$2,$3,$4)", [
      g.id,
      zone?.lat ?? null,
      zone?.lng ?? null,
      g,
    ]);
    cache.clear();
    return { gid: g.id, anchored:!!zone };
  }
  if (a === "state") {
    delete f.googleSub;
    const gps = b.discovery === "gps";
    const skipped = b.discovery === "skip";
    const query = str(b.query,100,false).toLowerCase();
    const nearbyIds = gps ? await candidates(q,l) : [];
    const groups = await q(
      `select d from (
        select d,0 as priority from circles where d->'members' ? $2
        union all
        (select d,case when d->>'invite'=$3 then 1 else 2 end as priority
         from circles where not (d->'members' ? $2) and
          (d->>'invite'=$3 or (d->>'policy'!='Hidden' and
           (($4::boolean and id=any($1::text[])) or ($5::boolean and ($6='' or strpos(lower(concat_ws(' ',d->>'name',d->>'area')), $6)>0)))))
         order by priority,lower(d->>'name'),id limit 150)
      ) matches order by priority,lower(d->>'name'),d->>'id'`,
      [nearbyIds,u,b.invite||"-",gps,!gps&&!skipped,query],
    );
    let circles = [], active;
    for (let {d:g} of groups) {
      const member = !!g.members[u], owner = g.owner === u;
      const nearby = fresh(l) && near(l,g.zone);
      const invited = !!(g.invite && b.invite===g.invite && now<g.inviteUntil);
      if ((!member && g.banned[u]) || (!member && !invited && (g.policy==="Hidden" || skipped || (gps && !nearby)))) continue;
      const allowed = member;
      let item = {
        id: g.id,
        name: g.name,
        area: g.area,
        policy: g.policy,
        access: g.access,
        rules: g.rules,
        count: keys(g.members).length,
        currency: g.currency,
        cap: g.zone?.radius ?? null,
        anchored: !!g.zone,
        chatAllowed:member && !g.banned[u] && (!g.zone || nearby || (fresh(l) && l.zoneId===g.id)),
        tz: g.tz,
        member,
        owner,
        allowed,
        pending: !!g.pending[u],
        band: gps && nearby ? band(distance(l,g.zone)+l.err+g.zone.err) : 0,
      };
      if (owner)
        Object.assign(item, {
          applications: g.pending,
          invite: g.inviteUntil > now ? g.invite : null,
          pin: g.zone ? token(g.id,now) : null,
          banned: g.banned,
        });
      if(member){
        if(!b.light || owner || b.payments===true)item.members=g.members;
        item.pickup=g.pickup;
        item.requests=g.requests.filter(r=>r.until>now && g.members[r.uid] && !f.block?.includes(r.uid))
          .map(({offers=[],...r})=>({...r,offers:offers.filter(x=>x.until>now && (r.uid===u||x.host===u) && !f.block?.includes(x.host) && g.members[x.host])}));
        if(!active || g.id===b.gid) active=g;
      }
      circles.push(item);
    }
    let rows = await q(
      "select d from carts where d->>'status'<>'Closed' and d->'people' ? $2 union all (select d from carts where g=$1 and d->>'status'='Open' and not (d->'people' ? $2) and (d->>'until')::bigint>$3 order by updated desc limit 100)",
      [active?.id || "", u,now],
    );
    const closed=`d->>'status'='Closed' and coalesce(d->>'outcome','Completed')='Completed'
       and not (d->'history' @> '[{"a":"cancel"}]'::jsonb or d->'history' @> '[{"state":"Cancelled"}]'::jsonb)`;
    const hosts=[...new Set(rows.filter(x=>!x.d.people[u]?.removed).map(x=>x.d.host))];
    const hosted=new Map(hosts.length?(await q(`select d->>'host' as host,count(*)::int as n from carts
      where ${closed} and d->>'host'=any($1::text[]) group by d->>'host'`,[hosts])).map(x=>[x.host,x.n]):[]);
    const stats=b.profileStats===true?await q(`select d->>'currency' as currency,count(*)::int as orders,
       sum(coalesce((d->'people'->$1->>'due')::bigint,0)) as spent,
       count(s.total)::int as compared, sum(s.total-(d->'people'->$1->>'due')::bigint) as saved
       from carts c left join solo_quotes s on s.cart=c.id and s.uid=$1
       where ${closed} and d->'people' ? $1 and coalesce(d->'people'->$1->>'removed','false')<>'true'
       group by d->>'currency'`,[u]):undefined;
    let orders = [];
    for (let { d: o } of rows) {
      if (!o.people[u]) {
        if(!active || !available(o,u,active,f.block,now))continue;
      }
      const buyer=o.people[u];
      if(o.status==="Collecting" && o.host!==u && buyer && !buyer.removed && !buyer.sent && !buyer.issue && !buyer.attempt &&
        buyer.due>buyer.paid && o.deadline>now && o.deadline-now<=300000){
        const sent=await q("insert into attempts values($1,$2) on conflict do nothing returning k",
          ["due:"+o.id+":"+o.version+":"+u,o.deadline+86400000]);
        if(sent.length)await notify(q,[u],o.store+" · Payment window closes within 5 minutes. Review your balance in Orders.");
      }
      if(buyer && !buyer.removed && !buyer.collected && o.status==="Placed" && o.etaAt>now && o.etaAt-now<=600000){
        const once=await q("insert into attempts values($1,$2) on conflict do nothing returning k",["pickup:"+o.id+":"+o.etaAt+":"+u,o.etaAt+86400000]);
        if(once.length)await notify(q,[u],o.store+" · Pickup soon. Check the latest arrival time before leaving.");
      }
      let view = project(o, u);
      if(!view.excluded)view.hosted=hosted.get(o.host)||0;
      if(view.joined) view.needsSettlement=Object.values(o.people).some(p=>p.issue||p.sent||p.pending||p.refunding||p.attempt||p.paid>p.due);
      if (view.joined && o.until <= now && o.status === "Open")
        view.expired = true;
      orders.push(view);
    }
    // Separate private history so active carts cannot crowd completed orders out.
    const outcome=b.orderFilter??"All",page=num(b.orderPage??0,100000);
    ok(["All","Completed","Expired","Excluded","Cancelled"].includes(outcome));
    const completedRows = b.light===true ? [] : await q(
      `select d,updated from carts where d->>'status'='Closed' and d->'people' ? $1 and
       ($2::text='All' or $2=case when d->>'outcome'='Expired' then 'Expired'
       when d->>'outcome'='Cancelled' or d->'history' @> '[{"a":"cancel"}]'::jsonb or d->'history' @> '[{"state":"Cancelled"}]'::jsonb then 'Cancelled'
       when d->'people'->$1->>'removed'='true' then 'Excluded' else 'Completed' end)
       order by updated desc,id desc limit 21 offset $3`, [u,outcome,page*20]);
    const completedOrders = completedRows.slice(0,20).map(({d:o,updated}) => completedSummary(o,u,updated)).filter(Boolean);
    return {
      ...(b.payments===true?{payments:await balances(q,u,b.historyPage)}:{}),
      stats,completedOrders,
      orderFilter:outcome,orderPage:page,completedMore: completedRows.length > 20,
      me: {
        id: u,
        email,
        name,
        ...f,
        push: !!f.push,
        radius: l?.radius,
        exp: l?.exp,
      },
      local,
      server: now,
      circles,
      orders,
      admin,
      pushKey: env.VAPID_PUBLIC_KEY,
      alerts: await q(
        "select * from inbox where uid=$1 order by id desc limit 40",
        [u],
      ),
      reviews: reviewer && !b.light ? await q(
        `select c.id as oid,c.g as gid,c.d->>'store' as store,(c.d->>'rev')::int as rev,
         m.key as who,m.value->>'name' as buyer,m.value->>'issue' as issue
         from carts c cross join lateral jsonb_each(c.d->'people') m
         where c.d->>'status'!='Closed' and not (c.d->'people' ? $1)
         and c.d->>'host'<>$1 and coalesce(m.value->>'issue','')<>''
         order by c.updated,c.id,m.key limit 100`,[u]) : [],
      cases: b.light ? [] : await q(
        `select t.*, nullif(trim(sender.name),'') as sender_name
         from (
           (select * from cases where uid=$1 order by stamp desc limit 50)
           union all
           (select * from cases where uid<>$1 and $2::boolean order by (answer is null) desc, stamp desc limit 50)
         ) t left join users sender on sender.id=t.uid
         order by (t.uid=$1) desc, (t.uid<>$1 and t.answer is null) desc, t.stamp desc`,
        [u, admin],
      ),
    };
  }
  let g = (
    await q(
      "select d from circles where id=$1" +
        (a === "messages" ? "" : ["send","pickupSignal","pickupReply","confirmTime","compareSolo","favourite","item","remove","approve","startTransfer","sent","received","joinOrder"].includes(a) ? " for share" : " for update"),
      [b.gid],
    )
  )[0]?.d;
  ok(g, "Select a community", 404);
  const owner = g.owner === u,
    member = !!g.members[u],
    nearby = fresh(l) && near(l, g.zone);
  const write = async () => {
    await q("update circles set d=$1 where id=$2", [g, g.id]);
    return {};
  };
  const localOnly = () =>
    ok(member && !g.banned[u], "Join this circle first", 403);
  if(a==="favourite"){
    localOnly();
    const pins=new Set(f.favourites||[]);
    if(b.pinCircle===true){ok(pins.size<30,"Unpin another circle first.");pins.add(g.id)}else pins.delete(g.id);
    f.favourites=[...pins];await save();return {};
  }
  if (a === "join") {
    ok(!member && !g.banned[u], "Membership unavailable");
    const invited = g.invite && b.invite===g.invite && g.inviteUntil>now;
    if(b.discovery==="gps" && !invited)ok(nearby,"No match within your radius. Use manual search to join without GPS.");
    if (
      g.policy === "Open" ||
      (g.invite && g.invite === b.invite && g.inviteUntil > now)
    )
      {ok(keys(g.members).length<250,"Circle is full");g.members[u] = name;}
    else {
      ok(g.policy === "Approval");
      ok(keys(g.pending).length<250,"Applications are full");
      ok(!g.pending[u],"Already requested");
      g.pending[u] = name;
      await notify(q, [g.owner], "New request to join " + g.name);
    }
    if(g.members[u])delete g.pending[u];
    return write();
  }
  if (a === "leave") {
    await archiveDue(q,u,now);
    ok(member, "Membership required");
    ok(!(await q("select 1 from carts where g=$1 and d->'people' ? $2 and d->>'status'!='Closed' limit 1",[g.id,u])).length,"Finish or withdraw from active orders before leaving");
    if (owner) {
      ok(keys(g.members).length === 1, "Transfer ownership before leaving");
      g.policy = "Hidden";
      g.owner = "";
      delete g.invite;
    }
    delete g.members[u];
    f.favourites=(f.favourites||[]).filter(i=>i!==g.id);await save();
    return write();
  }
  if (
    [
      "invite",
      "revoke",
      "accept",
      "decline",
      "suspend",
      "transfer",
      "removePost",
      "restore",
    ].includes(a)
  ) {
    ok(owner, "Admin only", 403);
    let w = b.who;
    if (a === "invite") {
      g.invite = id();
      g.inviteUntil = now + 86400000;
    }
    if (a === "revoke") delete g.invite;
    if (a === "accept" || a === "decline") {
      ok(g.pending[w]);
      if (a === "accept") {ok(!g.banned[w] && keys(g.members).length<250,"Membership unavailable");g.members[w] = g.pending[w];}
      delete g.pending[w];
    }
    if (a === "transfer") {
      ok(g.members[w]);
      g.owner = w;
    }
    if (a === "suspend") {
      ok(w !== u && g.members[w]);
      g.banned[w] = str(b.reason, 200);
      delete g.pending[w];
      delete g.members[w];
      await notify(q, [w], "Suspension from " + g.name + ": " + g.banned[w]);
    }
    if (a === "restore") delete g.banned[w];
    if (a === "removePost")
      await q("delete from messages where room=$1 and id=$2", [g.id, b.mid]);
    return write();
  }
  if (a === "request" || a === "removeRequest") {
    localOnly();
    g.requests = g.requests.filter((r) => r.until > now);
    if (a === "request") {
      ok(g.requests.length < 100, "Request board full");
      g.requests.push({
        uid: u,
        id: id(),
        name,
        label: str(b.label, 120),
        store: str(b.store),
        max: num(b.max,100000000,1),
        until: num(b.until, now + 86400000, now),
        slot: str(b.slot),
        ...windowFields(),
        alert: true,
      });
    } else
      g.requests = g.requests.filter(
        (r) => r.id !== b.rid || (!owner && r.uid !== u),
      );
    return write();
  }
  if (a === "newOrder") {
    localOnly();
    ok(
      !(
        await q(
          "select 1 from carts where d->>'host'=$1 and d->>'status'='Placing' and (d->>'placeBy')::bigint<$2",
          [u, now],
        )
      ).length,
      "Resolve your overdue checkout first",
    );
    let o = {
      id: id(),
      gid: g.id,
      host: u,
      hostName: name,
      store: str(b.store),
      target: num(b.target),
      limit: num(b.limit, 30, 2),
      slot: str(b.slot),
      ...windowFields(),
      until: num(b.until, now + 86400000, now),
      pickup: g.pickup,
      access: g.access,
      currency: g.currency,
      status: "Open",
      people: { [u]: person(name) },
      lines: [],
      rev: 0,
      history: [],
    };
    if(b.repeatId){
      const prev=(await q("select d from carts where id=$1 and g=$2 and d->>'status'='Closed' and d->'people' ? $3",[str(b.repeatId,60),g.id,u]))[0]?.d;
      ok(prev && prev.currency===g.currency && completedSummary(prev,u,0)?.outcome==="Completed","Choose a completed order from this circle.",403);
      o.lines=prev.lines.filter(l=>l.uid===u).map(l=>({uid:u,id:id(),label:l.label,qty:l.qty,total:l.total,max:Math.max(l.max||0,l.total),sub:"None",link:""}));
      ok(o.lines.length,"No saved items to repeat.");
    }
    const existing=await duplicate(q,g,o.store,now,u,f.block);
    if(existing && existing.id!==b.confirmDuplicate)return {duplicate:existing.id,basket:project(existing,u)};
    await audit(q,o.id,u,"newOrder",now,{to:o.status});
    await q("insert into carts values($1,$2,$3,$4)", [o.id, g.id, o, now]);
    for (let r of g.requests.filter(
      (r) =>
        r.alert &&
        r.uid !== u &&
        r.until > now &&
        (!r.start || !o.start || (r.start < o.end && r.end > o.start)) &&
        r.store.toLowerCase() === o.store.toLowerCase(),
    )) {
      if (g.members[r.uid]) {
        await notify(
          q,
          [r.uid],
          "A matching " + o.store + " order opened in " + g.name,
        );
        r.alert = false;
      }
    }
    await write();
    return { oid: o.id };
  }
  let o = b.oid
    ? (await q("select d from carts where g=$1 and id=$2"+(a==="messages"?"":" for update"), [g.id, b.oid]))[0]?.d
    : null;
  if (b.oid) ok(o, "Order unavailable");
  if(["offerItem","acceptItem","declineItem"].includes(a)){
    localOnly();
    const r=g.requests.find(x=>x.id===b.rid);
    ok(o && r && r.until>now && g.members[r.uid],"This request is no longer available.",409);
    const host=o.host;
    ok(host!==r.uid && g.members[host] && !f.block?.includes(r.uid) && !f.block?.includes(host),"Request unavailable",403);
    const offers=r.offers??=[];
    const offer=offers.find(x=>x.oid===o.id);
    if(a==="offerItem"){
      ok(host===u,"Organiser only",403);
      ok(!offer && offers.length<20,"Offer already sent or request full.",409);
      const [buyer]=await q("select profile->'block' as blocked from users where id=$1",[r.uid]);
      ok(buyer && !buyer.blocked?.includes(host),"Request unavailable",403);
    }else{
      ok(u===r.uid && offer && offer.until>now && offer.id===b.offerId,"Only the requester can answer a current offer.",403);
      if(a==="declineItem"){
        r.offers=offers.filter(x=>x!==offer);
        await notify(q,[host],name+" declined your offer for "+r.label+" in "+g.name+".");
        return write();
      }
    }
    ok(available(o,r.uid,g,[],now) && o.store.toLowerCase()===r.store.toLowerCase() &&
       (!r.start||!o.start||(r.start<o.end && r.end>o.start)),
       "The basket is full, closed or outside the pickup window.",409);
    if(a==="offerItem"){
      const total=num(b.total,r.max,1), note=str(b.note,160,false);
      offers.push({id:id(),oid:o.id,host,total,note,until:o.until});
      await notify(q,[r.uid],name+" offered to add "+r.label+" to "+o.store+". Open "+g.name+" → Item requests to accept or decline."+(note?" Message from "+name+" · "+note:""));
      return write();
    }
    if(!o.people[u]){
      change(o,{action:"joinOrder"},u,name,now);
      if(o.start){
        o.people[u].from=Math.max(o.start,r.start||0);
        o.people[u].to=Math.min(o.end,r.end||Infinity);
      }
    }
    ok(!o.lines.some(l=>l.uid===u && l.label.toLowerCase()===r.label.toLowerCase()),"You already added this item. Review your basket.",409);
    change(o,{action:"item",rev:o.rev,label:r.label,qty:1,total:offer.total,max:r.max},u,name,now);
    g.requests=g.requests.filter(x=>x!==r);
    await write();
    await q("update carts set d=$1,updated=$2 where id=$3",[o,now,o.id]);
    await notify(q,[host],name+" accepted. "+r.label+" is in your "+o.store+" basket.");
    await notify(q,[u],r.label+" was added to "+o.store+" with "+o.hostName+". See Orders for details.");
    return {oid:o.id};
  }
  if (a === "messages" || a === "send") {
    localOnly();
    if(o)ok(o.people[u] && !o.people[u].removed,"Order chat unavailable",403);
    ok(!g.zone || nearby || (fresh(l) && l.zoneId===g.id),
       "Check in near the pickup point or use the on-site code to open chat.",403);
    const room = o?.id || g.id;
    const visible = o ? keys(o.people).filter(i=>!o.people[i].removed && g.members[i] && !g.banned[i]) : keys(g.members);
    if(a==="messages"){
      // Access belongs to the reader. History remains when a writer moves or leaves.
      const blocked=f.block||[];
      const rows=await q(
        b.after ?
        "select id::text as id,room,uid,name,body,stamp,reply from messages where room=$1 and id>$2 and not(uid=any($3::text[])) order by messages.id asc limit 100" :
        "select id::text as id,room,uid,name,body,stamp,reply from messages where room=$1 and id<$2 and not(uid=any($3::text[])) order by messages.id desc limit 30",
        [room,b.after || b.before || "9223372036854775807",blocked]);
      const messages=(b.after?rows:rows.reverse()).map(messageRow);
      let removed=[];
      if(b.loaded?.length){
        const live=new Set((await q("select id::text as id from messages where room=$1 and id=any($2::bigint[]) and not(uid=any($3::text[]))",[room,b.loaded,blocked])).map(x=>x.id));
        removed=b.loaded.filter(i=>!live.has(i));
      }
      return {messages,removed};
    }
    let body = str(b.body, 700);
    const [message] = await q(
      "insert into messages(room,uid,name,body,stamp,reply) values($1,$2,$3,$4,$5,$6) returning id::text as id,room,uid,name,body,stamp,reply",
      [room, u, name, body, now, str(b.reply, 100, false)],
    );
    let targets = visible.filter((i) => i !== u);
    await q(
      "insert into inbox(uid,body,stamp) select id,$1,$2 from users where id=any($3::text[]) and not(coalesce(profile->'mute','[]') ? $4 or coalesce(profile->'block','[]') ? $5)",
      ["New message in " + (o?.store || g.name), now, targets, room, u],
    );
    return {message:messageRow(message)};
  }
  ok(o);
  ok(o.status!=="Closed" && !(archiveReason(o,now)==="Expired"),"Order closed or expired. Check Account for history.",409);
  if(["pickupSignal","pickupReply","compareSolo"].includes(a))localOnly();
  if(a==="compareSolo"){
    ok(o.people[u] && !o.people[u].removed && o.status==="Collecting" && o.version && o.rev===b.rev,"Refresh to compare your current share.",409);
    const solo=num(b.solo,100000000,1);
    await q("insert into solo_quotes values($1,$2,$3) on conflict(uid,cart) do update set total=excluded.total",[u,o.id,solo]);
    return {gap:solo-o.people[u].due};
  }
  if(a==="reviewDispute"){
    ok(reviewer && !o.people[u] && o.host!==u,"An independent reviewer is required.",403);
    ok(o.rev===b.rev,"The order changed. Review the latest case.",409);
    const buyer=o.people[b.who];
    ok(buyer?.issue && o.status!=="Closed","Dispute is no longer active.",409);
    const reason=str(b.answer,500);
    const caseId=buyer.caseId || id();
    if(!buyer.caseId)await q("insert into cases values($1,$2,$3,$4,null,$5)",[caseId,b.who,o.id,buyer.issue,now]);
    await q("update cases set answer=$1 where id=$2 and uid=$3 and ref=$4",["Reviewer decision: "+reason,caseId,b.who,o.id]);
    buyer.reviewedVersion=o.version||0;
    (buyer.payments??=[]).push({kind:"Dispute cleared by reviewer",at:now,amount:Math.max(buyer.paid,buyer.due),version:o.version||0});
    (o.reviews??=[]).push({caseId,reviewer:u,who:b.who,reason,at:now});
    buyer.issue="";delete buyer.caseId;o.rev++;
    await q("update carts set d=$1,updated=$2 where id=$3",[o,now,o.id]);
    await audit(q,o.id,u,a,now,{caseId,target:b.who});
    await notify(q,[...new Set([b.who,o.host])],o.store+" · Reviewer cleared a dispute. Payment and refund amounts are unchanged.");
    return {};
  }
  if (a === "joinOrder") {
    ok(!f.block?.includes(o.host) && keys(o.people).every(i=>g.members[i]),"Order membership changed");
    if (o.start)
      ok(
        Number.isSafeInteger(b.availableFrom) &&
          Number.isSafeInteger(b.availableTo) &&
          b.availableFrom < b.availableTo &&
          b.availableFrom < o.end &&
          b.availableTo > o.start,
        "Your pickup window does not overlap this order",
      );
  }
  if (a === "joinOrder" || a === "lock") {
    localOnly();
    let ids = keys(o.people).filter(
      (i) =>
        !o.people[i].removed &&
        i !== u &&
        (a !== "lock" || o.lines.some((l) => l.uid === i)),
    );
    ok(ids.every(i=>g.members[i]),"A participant left or was suspended. Resolve membership first.");
  }
  if (["item", "remove"].includes(a)) localOnly();
  if(a==="startTransfer" || (a==="approve" && b.autoQR===true))localOnly();
  const oldStatus=o.status,previousAttempt=o.people[u]?.attempt?.id;
  if((a==="startTransfer" || (a==="approve" && b.autoQR===true)) && o.payoutVersion!==1)ok(b.payeeChecked===true,"Confirm the receiving ID first.");
  if(a==="quote")b={action:a,rev:b.rev,...quoteInput(o,b,user)};
  if(a==="issue")paymentText(b.body,400);
  if(a==="sent"){
    ok(u!==o.host && o.people[u] && !o.people[u].removed,"Payer only",403);
    ok(!b.who || b.who===u,"Only report your own transfer.",403);
  }
  change(o, b, u, name, now);
  if(a==="sent")await reserve(q,o.id,b.reference);
  if(oldStatus!==o.status || ["approve","quote","received","rejectPayment","sent","startTransfer","resetTransfer","refund","refundOk","issue","resolve","credit","creditReceived","exclude","withdraw"].includes(a)){
    const target=["received","rejectPayment","refund","credit","creditReceived","exclude"].includes(a)?b.who:u;
    const m=o.people[target];
    await audit(q,o.id,u,a,now,{from:oldStatus,to:o.status,version:o.version,rev:o.rev,target,receiver:o.host,bill:o.bill,
      shares:a==="quote"?Object.entries(o.people).map(([uid,p])=>({uid,base:p.base,fee:p.fee,discount:p.discount,due:p.due})):undefined,
      pending:m?.pending,due:m?.due,paid:m?.paid,sent:m?.sent,attempt:m?.attempt?.id||previousAttempt,refund:m?.refunding,recipientVersion:o.payoutVersion});
  }
  if (a === "joinOrder" && o.start) {
    o.people[u].from = b.availableFrom;
    o.people[u].to = b.availableTo;
  }
  if(a==="issue" || a==="rejectPayment"){
    const who=a==="issue"?u:b.who;
    const buyer=o.people[who];
    buyer.caseId=id();
    await q("insert into cases values($1,$2,$3,$4,null,$5)",[buyer.caseId,who,o.id,buyer.issue,now]);
  }
  if(a==="resolve" && o.people[u].caseId){
    await q("update cases set answer=coalesce(answer,'Resolved by participant') where id=$1",[o.people[u].caseId]);
    delete o.people[u].caseId;
  }
  await q("update carts set d=$1,updated=$2 where id=$3", [o, now, o.id]);
  if(a==="pickupSignal")await notify(q,[o.host],o.store+" · "+name+(b.signal==="coming"?" is on the way to pickup.":" requests 10 extra minutes for pickup."));
  else if(a==="pickupReply")await notify(q,[b.who],o.store+" · Pickup extension "+(b.signal==="accept"?"accepted (+10 min).":"declined. Contact the organiser."));
  else if (!["item", "remove","startTransfer","resetTransfer"].includes(a))
    await notify(
      q,
      notificationRecipients(o,a,b.who,u),
      a==="remind" ? o.store+" · Payment outstanding. Review your share in Orders." : o.store +
        " · " +
        o.status +
        " · " +
        a.replace(/[A-Z]/g, (x) => " " + x.toLowerCase()),
    );
  return {};
}
async function limit(k, max, sec, now) {
  const end = (Math.floor(now / (sec * 1000)) + 1) * sec * 1000;
  const [{n}] = await single(
    "insert into limits values($1,1,$2) on conflict(k) do update set n=limits.n+1 returning n",
    [hash(k + ":" + end), end],
  );
  ok(
    n <= max,
    "Please retry in " + Math.ceil((end - now) / 1000) + " seconds",
    429,
  );
}
function publicOrigin(){
  return signInOrigin(env.APP_ORIGIN);
}
function googleConfig(req){
  ok('https://'+req.headers.host.toLowerCase()===publicOrigin(),'Restart sign-in on GateBasket.',403);
  ok(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.APP_SECRET?.length>=32,'Google sign-in is not configured',503);
  return {clientId:env.GOOGLE_CLIENT_ID,clientSecret:env.GOOGLE_CLIENT_SECRET,secret,redirectUri:publicOrigin()+'/api/cart'};
}
function sessionCookie(user,now){
  const s=[user.id,user.epoch,now+604800000].join('.');
  return 'cc='+s+'.'+hash(revision+s)+'; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800'+(local?'':'; Secure');
}
const googleCookie=(value,age)=>'cc_google='+value+'; HttpOnly; Secure; SameSite=Lax; Path=/api/cart; Max-Age='+age;
async function googleCallback(req,res){
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  const clear=googleCookie('',0);
  res.setHeader('Set-Cookie',clear);
  try{
    const config=googleConfig(req);
    const query=new URL(req.url,publicOrigin()).searchParams;
    const data=readGoogle(req.headers.cookie?.match(/(?:^|;\s*)cc_google=([^;]+)/)?.[1],query.get('state'),config,revision);
    ok(!query.has('error'),'Google sign-in cancelled');
    if(!init) init=setup().catch(e=>{init=null;throw e});
    await init;
    const once=await single('insert into attempts values($1,$2) on conflict do nothing returning k',['oauth:'+hash(data.state),data.exp]);
    ok(once.length,'Already used');
    const p=await googleIdentity(query.get('code'),data.verifier,config);
    const now=Date.now();
    const user=await tx(async q=>{
      const linked=await q("select id,email,epoch from users where profile->>'googleSub'=$1 for update",[p.sub]);
      if(linked.length){
        ok(linked[0].email===p.email,'Account email changed',403);
        await q("update users set profile=profile || $1::jsonb where id=$2",[{agreement:{revision,acceptedAt:now,adultDeclared:true}},linked[0].id]);
        return linked[0];
      }
      const rows=await q("insert into users(id,email,name,profile) values($1,$2,$3,$4) on conflict(email) do update set profile=users.profile || excluded.profile where users.profile->>'googleSub' is null or users.profile->>'googleSub'=$5 returning id,epoch",[id(),p.email,p.name,{googleSub:p.sub,agreement:{revision,acceptedAt:now,adultDeclared:true}},p.sub]);
      ok(rows.length===1,'Account identity mismatch',403);
      return rows[0];
    });
    res.setHeader('Set-Cookie',[clear,sessionCookie(user,now)]);
    res.setHeader('Location',data.invite?'/?invite='+encodeURIComponent(data.invite):'/');
  }catch(e){
    if(!e.status || e.status>=500)console.error('Google sign-in failed',e.status||500);
    res.setHeader('Location','/?google_error=1');
  }
  res.statusCode=303;res.end();
}
function requireConsent(b){
  if(b.terms!==revision || b.privacy!==revision)
    throw Object.assign(new Error("Review the current terms and privacy notice before continuing."),{status:400,consent:true});
}
async function handler(req, res) {
  const now = Date.now();
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", "application/json");
  ok(
    req.method === "POST" &&
      req.headers["x-cartcircle"] === "1" &&
      req.headers.origin ===
        (local ? "http://" : "https://") + req.headers.host,
    "Invalid origin",
    403,
  );
  if (!init)
    init = setup().catch((e) => {
      init = null;
      throw e;
    });
  await init;
  let b=req.body;
  if(typeof b==='string'){
    ok(Buffer.byteLength(b)<=32000,'Request too large',413);
    try { b=JSON.parse(b); } catch { ok(false,'Invalid JSON'); }
  }
  ok(b && typeof b==='object' && !Array.isArray(b));
  if(["peerCreate","peerUpdate","quote","approve","received","sent","startTransfer","resetTransfer","refund","refundOk","preparePayout","confirmPayout","rejectPayment","issue","resolve"].includes(b.action)){
    ok(!Object.keys(b).some(k=>/pin|otp|password|passcode|card|cvv|secret/i.test(k)),"Never enter payment credentials here.");
    ok(!["receiver","payer","status","paid","due","attempt","receiverName","amount","payoutVersion"].some(k=>k in b),"Payment details are set by the server.");
  }
  if(b.action==="removePost")b.mid=messageId(b.mid);
  for(const key of ["before","after"])if(b[key]!=null && b[key]!=="")b[key]=messageId(b[key]);
  ok(!(b.after && b.before));
  if(b.loaded!=null){
    ok(Array.isArray(b.loaded) && b.loaded.length<=600);
    b.loaded=b.loaded.map(messageId);
  }
  for(const k of ['gid','oid','key','action','before','mid','zone','who','line']) if(b[k]!=null) ok(typeof b[k]==='string' && b[k].length<=100,'Invalid request field');

  ok(b && JSON.stringify(b).length < 32000);
  let a = str(b.action, 30);
  if (b.who)
    ok(typeof b.who === "string" && !Object.hasOwn(Object.prototype, b.who));
  if (b.line) ok(typeof b.line === "string");
  if (b.invite) ok(typeof b.invite === "string" && /^[a-f0-9-]{36}$/i.test(b.invite),"Invalid invitation");
  if (Math.random() < 0.03)
    await tx(async (q) => {
      for (let table of ["limits", "otp", "attempts"])
        await q("delete from " + table + " where ctid in (select ctid from "+table+" where expires<$1 limit 500)", [now]);
      await q("update users set loc=null,expires=null where expires<$1", [now]);
    });
  if(a==='googleStart'){
    requireConsent(b);
    await limit('google:'+ (req.headers['x-vercel-forwarded-for']||'local'),30,900,now);
    // An alias cannot share the OAuth state cookie with the callback host.
    if ('https://'+req.headers.host.toLowerCase() !== publicOrigin()) {
      const home = new URL(publicOrigin());
      if (b.invite) home.searchParams.set('invite', b.invite);
      return {url: home.href};
    }
    const g=beginGoogle(googleConfig(req),revision,now,b.invite||null);
    res.setHeader('Set-Cookie',googleCookie(g.cookie,600));
    return {url:g.url};
  }
  if (a === "login" || a === "verify") {
    requireConsent(b);
    let email = str(b.email, 200).toLowerCase();
    ok(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Enter a valid email");
    await limit(
      "ip" + (req.headers["x-vercel-forwarded-for"] || "local"),
      500,
      900,
      now,
    );
    if(!local){
      ok(env.RESEND_API_KEY && env.MAIL_FROM && env.ENABLE_EMAIL_OTP!=="false","Email sign-in is unavailable. Use Google.",503);
      if(/@resend\.dev/i.test(env.MAIL_FROM))ok(email===env.RESEND_TEST_EMAIL?.toLowerCase(),"Use Google during email testing.",403);
    }
    if (a === "login") {
      await limit("send:"+ (req.headers["x-vercel-forwarded-for"] || "local"),30,900,now);
      await limit("mail" + email, 3, 900, now);
      const pin = code();
      await tx((q) =>
        q(
          "insert into otp values($1,$2,$3,0) on conflict(email) do update set hash=excluded.hash,expires=excluded.expires,tries=0",
          [email, hash(email + pin), now + 600000],
        ),
      );
      if (local) return { pin };
      ok(env.RESEND_API_KEY && env.MAIL_FROM, "Configure email delivery", 503);
      let r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        signal: AbortSignal.timeout(8000),
        redirect:"error",
        headers: {
          authorization: "Bearer " + env.RESEND_API_KEY,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          from: env.MAIL_FROM,
          to: [email],
          subject: "GateBasket sign-in code",
          text: "Your code is " + pin + ". It expires in 10 minutes.",
        }),
      });
      ok(r.ok, "Email delivery failed. Try Google or contact support.", 502);
      return {};
    }
    ok(typeof b.pin==="string" && /^\d{6}$/.test(b.pin),"Enter a six-digit code");
    let user = await tx(async (q) => {
      let t = (
        await q(
          "update otp set tries=tries+1 where email=$1 and expires>$2 and tries<5 returning hash",
          [email, now],
        )
      )[0];
      if (!t || !same(t.hash, hash(email + b.pin))) return null;
      await q("delete from otp where email=$1", [email]);
      return (
        await q(
          "insert into users(id,email,name,profile) values($1,$2,$3,$4) on conflict(email) do update set profile=users.profile || excluded.profile returning id,epoch",
          [id(), email, str(b.name, 35), {agreement:{revision,acceptedAt:now,adultDeclared:true}}],
        )
      )[0];
    });
    ok(user, "Invalid or expired code", 401);
    let s = [user.id, user.epoch, now + 604800000].join(".");
    res.setHeader(
      "Set-Cookie",
      "cc=" +
        s +
        "." +
        hash(revision+s) +
        "; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800" +
        (local ? "" : "; Secure"),
    );
    return {};
  }
  let [uid, epoch, exp, sig] = (
    req.headers.cookie?.match(/(?:^|; )cc=([^;]+)/)?.[1] || ""
  ).split(".");
  ok(
    exp > now && same(sig, hash(revision+[uid, epoch, exp].join("."))),
    "Sign in again",
    401,
  );
  let [type, max, period] =
    a === "send"
      ? ["chat" + (b.oid || b.gid), 20, 60]
      : ["pickupSignal","pickupReply","favourite","compareSolo"].includes(a) ? [a+":",a==="pickupSignal"?6:30,60]
      : a === "create" ? ["circle"+uid, 8,3600]
      : a === "export" ? ["export"+uid, 5,3600]
      : a === "peerCreate" ? ["peerCreate",10,3600]
      : a === "report" ? ["report"+uid, 10,3600]
      : a === "newOrder"
        ? ["order", 5, 3600]
        : ["state", "messages"].includes(a)
          ? ["read", 60, 60]
          : a === "collect" || a === "loc"
            ? [a, 10, 60]
            : ["write", 30, 60];
  if(a==="send")await limit("allChats:"+uid,40,60,now);
  await limit(type + uid, max, period, now);
  let out = await tx(async (q) => {
    const user = (
      await q(
        "select * from users where id=$1 and epoch=$2" +
          (type === "read" ? "" : " for update"),
        [uid, epoch],
      )
    )[0];
    ok(user, "Sign in again", 401);
    ok(!b.accountId || b.accountId===user.id,"Account changed. Reload before continuing.",401);
    if (type !== "read")
      ok(
        (
          await q(
            "insert into attempts values($1,$2) on conflict do nothing returning k",
            [uid + str(b.key, 60), now + 86400000],
          )
        ).length,
        "Already processed. Refresh.",
        409,
      );
    return main(q, b, user, Date.now());
  });
  // Send only after the report transaction commits. Never return the private mail payload.
  if (out.supportMail) {
    const ticket = out.supportMail;
    delete out.supportMail;
    out.emailStatus = local ? "demo" : await sendSupportMail(ticket, env);
    if (out.emailStatus !== "accepted" && !local) console.warn("Support email not accepted", ticket.id, out.emailStatus);
  }
  if(["logout","deleteAccount"].includes(a) || (a==="preparePayout" && out.reauth))res.setHeader("Set-Cookie","cc=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0"+(local?"":"; Secure"));
  if (env.VAPID_PRIVATE_KEY && a === "state" && Math.random() < 0.15) {
    const jobs = await tx((q) =>
      q(
        "update inbox set pushed=true where id in (select i.id from inbox i join users u on u.id=i.uid where not i.pushed and not i.seen and u.profile->>'push' is not null order by i.id limit 5 for update of i skip locked) returning uid,(select profile->'push' from users where id=inbox.uid) as sub",
      ),
    );
    await Promise.allSettled(
      jobs.map((j) =>
        webpush.sendNotification(j.sub, "GateBasket has an update", {
          timeout: 2000,
          vapidDetails: {
            subject: env.VAPID_SUBJECT,
            publicKey: env.VAPID_PUBLIC_KEY,
            privateKey: env.VAPID_PRIVATE_KEY,
          },
        }),
      ),
    );
  }
  return out;
}
export default async (req, res) => {
  try {
    if(req.method==='GET'){
      if(!req.url?.includes('?')){res.statusCode=405;res.end();return;}
      return await googleCallback(req,res);
    }
    res.end(JSON.stringify(await handler(req, res)));
  } catch (e) {
    if (!e.status) console.error("GateBasket request failed",e.code || e.name);
    if(["55P03","57014","40P01","53300","ECONNRESET"].includes(e.code)){
      res.setHeader("Retry-After","3");
      e=Object.assign(new Error("Database busy. Refresh before retrying."),{status:503});
    }
    res.statusCode = e.status || 500;
    res.end(
      JSON.stringify({
        ...(e.status===401 || e.consent ? {legalRevision:revision} : {}),
        error: e.status ? e.message : "Request failed. Refresh and try again.",
      }),
    );
  }
};
