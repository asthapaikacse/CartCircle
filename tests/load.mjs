// Local smoke test. No external network targets or deployed data.
import {revision} from "../lib/legal.mjs";
import { PGlite } from "@electric-sql/pglite";
import { id } from "../lib/core.mjs";
import { createHmac } from "node:crypto";
import assert from "node:assert/strict";
process.env.LOCAL = "1";
process.env.APP_SECRET = id();
global.localDb = new PGlite();
const handle = (await import("../api/cart.js")).default;
const ids = Array.from({ length: 101 }, () => id()),
  gid = id(),
  oid = id(),
  host = ids[0];
async function call(uid, action, values = {}) {
  let token = uid + ".0." + (Date.now() + 600000);
  let cookie =
    "cc=" +
    token +
    "." +
    createHmac("sha256", process.env.APP_SECRET).update(revision+token).digest("hex");
  let start = performance.now();
  return new Promise((resolve) =>
    handle(
      {
        body: { action, key: id(), gid, ...values },
        headers: {
          cookie,
          host: "localhost",
          origin: "http://localhost",
          "x-cartcircle": "1",
        },
        method: "POST",
      },
      {
        setHeader() {},
        end(result) {
          resolve({
            status: this.statusCode || 200,
            ms: performance.now() - start,
            data: JSON.parse(result),
          });
        },
      },
    ),
  );
}
await call(host, "state");
const loc = { lat: 30, lng: 75, err: 5, radius: 300, exp: Date.now() + 300000 };
let members = Object.fromEntries(ids.map((i, n) => [i, "User " + n]));
await global.localDb.transaction(async (db) => {
  for (let i of ids)
    await db.query(
      "insert into users(id,email,name,loc,expires) values($1,$2,$3,$4,$5)",
      [i, i + "@example.test", members[i], loc, loc.exp],
    );
  await db.query("insert into circles values($1,30,75,$2)", [
    gid,
    {
      id: gid,
      zone: { ...loc, err: 0 },
      name: "Test",
      owner: host,
      policy: "Open",
      members,
      pending: {},
      requests: [],
      banned: {},
    },
  ]);
  await db.query("insert into carts values($1,$2,$3,$4)", [
    oid,
    gid,
    {
      id: oid,
      gid,
      host,
      people: { [host]: { name: "Host" } },
      lines: [],
      store: "Test",
      limit: 11,
      rev: 0,
      until: Date.now() + 300000,
      history: [],
      status: "Open",
    },
    Date.now(),
  ]);
});
let users = ids.slice(1);
for(const light of [false,true]){
let reads = await Promise.all(users.map((i) => call(i, "state",{light})));
assert(reads.every((r) => r.status === 200 && r.data.orders.length === 1));
console.log(
  light?"Light concurrent state reads:":"Full concurrent state reads:",
  reads.length,
  "p95 ms:",
  Math.round(reads.map((r) => r.ms).sort((a, b) => a - b)[94]),
);
console.log("Response bytes per user",Math.round(reads.reduce((n,r)=>n+Buffer.byteLength(JSON.stringify(r.data)),0)/reads.length));
}
let writes = await Promise.all(
  users.map((i) => call(i, "joinOrder", { oid, rev: 0 })),
);
console.log(
  "Join attempts",
  writes.length,
  "accepted",
  writes.filter((w) => w.status === 200).length,
);
const cart = (await call(host, "state")).data.orders[0];
assert.equal(cart.count, 11);
assert.equal(writes.filter((w) => w.status === 200).length, 10);
await global.localDb.close();
