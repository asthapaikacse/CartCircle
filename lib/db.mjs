import pg from "pg";
import { ok } from "./core.mjs";
export const env = process.env;
export const local = !env.VERCEL && env.LOCAL === "1";
const pool = local
  ? null
  : new pg.Pool({
      connectionString: env.DATABASE_URL,
      max: 4,
      statement_timeout: 8000,
      lock_timeout: 4000,
      idle_in_transaction_session_timeout: 12000,
      connectionTimeoutMillis: 6000,
      idleTimeoutMillis: 10000,
    });
// A single rate-limit upsert is atomic and must commit even when the main action fails.
export async function single(sql, params) {
  if (local) return tx(q => q(sql, params));
  return (await pool.query(sql, params)).rows;
}
export async function tx(fn) {
  if (local)
    return global.localDb.transaction((db) =>
      fn(async (s, a = []) => (await db.query(s, a)).rows),
    );
  ok(
    env.DATABASE_URL && env.APP_SECRET?.length >= 32,
    "Configure DATABASE_URL and APP_SECRET",
    503,
  );
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    let out = await fn(async (s, a = []) => (await db.query(s, a)).rows);
    await db.query("COMMIT");
    return out;
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}
pool?.on('error', () => console.error('Idle database connection lost'));
export const schema = `
create table if not exists users(id text primary key,email text unique, name text, profile jsonb default '{}',loc jsonb, expires bigint, epoch int default 0);
create table if not exists otp(email text primary key,hash text,expires bigint,tries int);
create table if not exists limits(k text primary key,n int,expires bigint);
create table if not exists attempts(k text primary key,expires bigint);
create table if not exists circles(id text primary key,lat double precision,lng double precision,d jsonb);
create index if not exists loc_idx on circles(lat,lng);
create index if not exists member_idx on circles using gin ((d->'members'));
create table if not exists carts(id text primary key,g text references circles(id), d jsonb,updated bigint);
create table if not exists solo_quotes(uid text references users(id) on delete cascade, cart text references carts(id), total bigint not null, primary key(uid,cart));
create index if not exists closed_host on carts ((d->>'host')) where d->>'status'='Closed';
create index if not exists open_by_store on carts (g,lower(trim(d->>'store')),updated desc) where d->>'status' not in ('Closed','Cancelled');
create index if not exists open_by_member on carts using gin ((d->'people')) where d->>'status'<>'Closed';
create index if not exists cart_idx on carts(g,updated desc);
create index if not exists person_idx on carts using gin ((d->'people'));
create table if not exists messages(id bigserial primary key,room text,uid text,name text,body text,stamp bigint,reply text);
create index if not exists msg_idx on messages(room,id desc);
create table if not exists inbox(id bigserial primary key,uid text,body text,stamp bigint,seen boolean default false,pushed boolean default false);
create index if not exists alert_idx on inbox(uid,id desc);
create table if not exists cases(id text primary key,uid text,ref text,body text,answer text,stamp bigint);
create unique index if not exists user_google_sub on users ((profile->>'googleSub')) where profile->>'googleSub' is not null;
create index if not exists expiry_limits on limits(expires);
create index if not exists expiry_attempts on attempts(expires);
create index if not exists expiry_otp on otp(expires);
create index if not exists expiry_loc on users(expires) where expires is not null;
create index if not exists circle_invitation on circles((d->>'invite'));
create index if not exists active_cart on carts(g,updated desc) where d->>'status'='Open';
create index if not exists reviewer_cases on cases(uid,stamp desc);
create index if not exists pending_push on inbox(id) where not pushed and not seen;
`;
