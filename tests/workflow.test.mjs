import { test } from "node:test";
import assert from "node:assert/strict";
import { near, divide, id } from "../lib/core.mjs";
import {revision} from "../lib/legal.mjs";
import { PGlite } from "@electric-sql/pglite";
test("radius and uncertainty", () => {
  const x = { lat: 0, lng: 0, radius: 900, err: 5 };
  assert(near(x, { ...x, lat: 0.007 }));
  assert(!near(x, { ...x, lat: 0.009 }));
  assert(!near(x, { ...x, lat: 0.005, radius: 300 }));
  assert(!near(x, { ...x, lat: 0.008, err: 50 }));
});
test("exact split", () => {
  assert.deepEqual(divide(10, [1, 1, 1]), [4, 3, 3]);
  assert.deepEqual(divide(101, [10, 20]), [34, 67]);
});
test("three accounts, one out of range, settlement and pickup", async () => {
  process.env.LOCAL = "1";
  global.localDb = new PGlite();
  const api = (await import("../api/cart.js")).default;
  let gid = "",
    oid = "",
    rev = 0;
  async function user(name, lat = 30) {
    let cookie = "",
      email = name + "@example.org";
    const req = async (action, b = {}, fail = false) => {
      let body = { key: id(), action, gid, oid, rev, ...b };
      let r = await new Promise((resolve) =>
        api(
          {
            body,
            method: "POST",
            headers: {
              cookie,
              host: "localhost",
              origin: "http://localhost",
              "x-cartcircle": "1",
            },
          },
          {
            setHeader(k, v) {
              if (k === "Set-Cookie") cookie = v;
            },
            end(t) {
              resolve(JSON.parse(t));
            },
          },
        ),
      );
      if (fail) assert(r.error, action);
      else assert(!r.error, action + " " + r.error);
      return r;
    };
    const agreement={terms:revision,privacy:revision}
    await req("login",{email},true)
    let { pin } = await req("login", { email,...agreement });
    await req("verify",{name,email,pin,terms:"old",privacy:revision},true)
    await req("verify", { name, email, pin,...agreement });
    assert.equal((await req("export")).user.agreement.revision,revision)
    await req("loc", { point: { lat, lng: 75, radius: 300, err: 8 } });
    return req;
  }
  let h = await user("Host"),
    m = await user("Buyer"),
    far = await user("Far", 30.02);
  const base={name:"Green Park",area:"India",pickup:"Gate",rules:"Be kind",currency:"INR",tz:"Asia/Kolkata",policy:"Open"};
  // GPS-only discovery remains capped even when manual discovery is available.
  const anchored=(await h("create",{...base,name:"GPS Park",anchor:true})).gid;
  assert.equal((await far("state",{discovery:"gps"})).circles.length,0);
  assert.equal((await m("state",{discovery:"gps"})).circles[0].id,anchored);
  await far("join",{gid:anchored,discovery:"gps"},true);
  await h("loc",{point:{lat:30,lng:75,radius:100,err:80}});
  assert.equal((await h("create",{...base,name:"Imprecise",anchor:true})).anchored,false);
  await h("clearLocation");
  await m("clearLocation");
 gid=(await h("create",{...base,area:"",anchor:true})).gid;
  const found=(await m("state",{query:"Green Park"})).circles;
  assert.equal(found.length,1);
  assert.equal(found[0].band,0);
  assert.equal(found[0].anchored,false);
  assert.equal((await m("state",{discovery:"skip"})).circles.length,0);
  assert.equal((await m("state",{discovery:"gps"})).circles.length,0);
  const hidden=(await h("create",{...base,name:"Private",policy:"Hidden"})).gid;
  await m("join",{gid:hidden},true);
  await h("invite",{gid:hidden});
  const invite=(await h("state")).circles.find(c=>c.id===hidden).invite;
  assert((await m("state",{discovery:"skip",invite})).circles.some(c=>c.id===hidden));
  await m("join",{gid:hidden,invite});
  await m("join");
  assert.equal((await m("state")).circles.find(c=>c.id===gid).pickup,"Gate");
  let who = (await m("state")).me.id;
  const sent = await m("send", { body: "Hi" });
  assert.equal(sent.message.body, "Hi");
  assert.equal(sent.message.uid,who);
  assert.equal((await h("messages")).messages.length, 1);
  await m("request", {
    store: "Market",
    max: 2400,
    label: "Milk",
    until: Date.now() + 600000,
    slot: "7pm",
  });
  const board=async who=>(await who("state")).circles.find(c=>c.id===gid).requests;
  assert.equal((await board(h))[0].label,"Milk");
  assert.equal((await board(m))[0].label,"Milk");
  assert.equal(await board(far),undefined);
  oid = (
    await h("newOrder", {
      store: "Market",
      until: Date.now() + 400000,
      target: 20000,
      limit: 5,
      slot: "7pm",
    })
  ).oid;
  assert.equal((await m("state")).orders.length, 1);
  assert.equal((await m("state")).alerts.filter(a=>a.body.includes("matching Market")).length,1);
  assert.equal((await h("state")).orders[0].people[who],undefined);
  const move = async (f, a, d = {}) => {
    await f(a, d);
    rev++;
  };
  await move(m, "joinOrder");
  await move(m, "item", { label: "Milk", total: 2000, qty: 1, max: 2500 });
  await move(h, "item", {
    label: "Groceries",
    total: 18000,
    qty: 1,
    max: 19000,
  });
  await move(h, "lock");
  assert.equal((await m("state")).me.exp,undefined);
  let o = (await h("state")).orders[0];
  await move(h, "quote", {finalPrice:"206"});
  assert.equal((await m("compareSolo",{solo:2800})).gap,500);
  await move(h, "approve");
  await move(m, "approve");
  await move(m, "sent", { reference: "123456789012" });
  await h("claim", {}, true);
  await move(h, "received", { who });
  await move(h, "claim");
  await move(h, "placed", { etaAt:Date.now()+300000, reference: "123", receipt: "2 items" });
  await h("reschedule",{etaAt:1},true);
  await move(m,"pickupSignal",{signal:"late"});
  await move(h,"pickupReply",{signal:"accept",who});
  assert.equal((await m("state")).orders[0].people[who].lateReply,"accept");
  assert.equal((await m("state")).alerts.filter(x=>x.body.includes("Pickup soon")).length,1);
  await move(h, "arrive");
  let code = (await m("state")).orders[0].people[who].code;
  assert.equal((await h("state")).orders[0].people[who].code, undefined);
  await move(h, "collect", { code, who });
  let own = (await h("state")).me.id;
  await move(h, "collect", {
    who: own,
    code: (await h("state")).orders[0].people[own].code,
  });
  await move(h, "credit", { who, amount: 100 });
  await move(h, "creditReceived", { who });
  await move(h, "refund", { who });
  await h("close", {}, true);
  await move(m, "refundOk");
  await move(h, "close");
  assert.equal((await m("state")).orders.length,0);
  assert.equal((await m("state")).completedOrders[0].outcome,"Completed");
  await m("favourite",{pinCircle:true});
  const state=await m("state",{profileStats:true});
  assert.ok(state.me.favourites.includes(gid));
  assert.equal(Number(state.stats[0].saved),600);
  await m("newOrder",{repeatId:oid,store:"Market",slot:"Later",limit:4,target:20000,until:Date.now()+400000});
  const copy=(await m("state")).orders[0];
  assert.deepEqual(copy.lines.map(l=>l.label),["Milk"]);
  assert.equal(copy.people[who].paid,0);
  await global.localDb.close();
});
