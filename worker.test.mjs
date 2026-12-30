// Run with: node --test worker.test.mjs
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import worker, { addressKey } from "./worker.js";

const SITE = "https://audio.anaskhan.me";
const RANK = ["drama3", "higgs3", "fish_s2", "voxcpm2"];
let kv, reads, env;

beforeEach(() => {
  kv = new Map();
  reads = 0;
  const cache = new Map();
  globalThis.caches = {
    default: {
      match: async (request) => cache.get(request.url)?.clone(),
      put: async (request, response) => void cache.set(request.url, response),
    },
  };
  env = {
    VOTES: {
      get: async (key) => { reads++; return kv.get(key) ?? null; },
      put: async (key, value) => void kv.set(key, value),
      list: async ({ prefix, limit }) => ({
        keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).sort().slice(0, limit).map((name) => ({ name })),
      }),
    },
    ASSETS: { fetch: async () => new Response("asset") },
  };
});

const call = (path, ip, init = {}) =>
  worker.fetch(
    new Request(`${SITE}${path}`, { ...init, headers: { "cf-connecting-ip": ip, ...init.headers } }),
    env,
    { waitUntil() {} },
  );
const state = async (ip, headers) => (await call("/api/state", ip, { headers })).json();

async function vote(ip, { headers = {}, body = {} } = {}) {
  const { shown, ticket } = await state(ip);
  return call("/api/vote", ip, {
    method: "POST",
    headers: { origin: SITE, "content-type": "application/json", ...headers },
    body: JSON.stringify({ rank: RANK, shown, ticket, name: "Asha", ...body }),
  });
}

test("one address keeps one ballot with other user agents and parallel votes", async () => {
  await Promise.all([1, 2, 3, 4].map((n) => vote("203.0.113.7", { headers: { "user-agent": `UA ${n}` } })));
  await vote("2001:db8:1:2::1");
  await vote("2001:db8:1:2:ffff::9");
  assert.equal(kv.size, 2);
  assert.equal((await state("198.51.100.1")).voted, false);
});

test("only the browser that voted sees its name and ranking", async () => {
  const res = await vote("203.0.113.7");
  const cookie = res.headers.get("set-cookie").split(";")[0];
  assert.match(res.headers.get("set-cookie"), /HttpOnly; Secure; SameSite=Lax/);

  const owner = await state("203.0.113.7", { cookie });
  assert.equal(owner.mine.name, "Asha");
  assert.deepEqual(owner.shown, RANK);

  const neighbour = await state("203.0.113.7");
  assert.equal(neighbour.voted, true);
  assert.equal(neighbour.mine, null);
  assert.doesNotMatch(JSON.stringify(neighbour), /Asha|owner/);
});

test("a ballot from before the change still counts, and can be updated from the same IPv6 address", async () => {
  const ip = "2001:db8:1:2::1";
  await vote("203.0.113.7");
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`dubkit-audio-v4-ip:${ip}`));
  const key = `gold:ip:${Buffer.from(bytes).toString("hex").slice(0, 32)}`;
  kv.set(key, JSON.stringify({ rank: RANK, name: "Old", at: 1 }));

  globalThis.caches.default.match = async () => undefined;
  const before = await state(ip);
  assert.equal(before.ballots, 2);
  assert.equal(before.voted, true);
  assert.equal(before.mine, null);

  const after = await (await vote(ip)).json();
  assert.equal(after.updated, true);
  assert.equal(after.ballots, 2);
  assert.equal(JSON.parse(kv.get(key)).name, "Asha");
});

test("refuses cross-site, non-JSON and large votes", async () => {
  assert.equal((await vote("203.0.113.7", { headers: { origin: "https://evil.example" } })).status, 403);
  assert.equal((await vote("203.0.113.7", { headers: { "content-type": "text/plain" } })).status, 403);
  assert.equal((await vote("203.0.113.7", { body: { name: "x".repeat(20_000) } })).status, 413);
  assert.equal(kv.size, 0);
  const notes = Object.fromEntries(RANK.map((id) => [id, "\u0928".repeat(280)]));
  assert.equal((await vote("203.0.113.7", { body: { notes } })).status, 200);
});

test("reads a limited number of ballots, and not for every request", async () => {
  for (let i = 0; i < 1500; i++) kv.set(`gold:ip:${String(i).padStart(32, "0")}`, JSON.stringify({ rank: RANK }));
  assert.equal((await state("203.0.113.7")).ballots, 900);
  assert.ok(reads <= 901);
  reads = 0;
  await state("203.0.113.8");
  assert.equal(reads, 1);
});

test("stops an address that sends too many requests", async () => {
  const keys = [];
  env.API_LIMITER = { limit: async ({ key }) => { keys.push(key); return { success: false }; } };
  assert.equal((await call("/api/state", "2001:db8:1:2::1")).status, 429);
  assert.equal((await call("/index.html", "2001:db8:1:2::1")).status, 200);
  assert.deepEqual(keys, ["2001:db8:1:2"]);
  assert.equal(addressKey("::ffff:203.0.113.9"), "203.0.113.9");
});
