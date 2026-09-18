const IDS = [
  "voxcpm2",
  "omnivoice",
  "chatterbox",
  "spring",
  "dhee",
  "mio",
  "hinglish",
];

const SALT = "dubkit-rank-v3";
const COOKIE = "vid";

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extra,
    },
  });
}

function cookieOf(request) {
  const raw = request.headers.get("cookie") || "";
  const hit = raw.split(/;\s*/).find((part) => part.startsWith(`${COOKIE}=`));
  if (!hit) return "";
  try {
    return decodeURIComponent(hit.slice(COOKIE.length + 1));
  } catch {
    return "";
  }
}

function setCookie(id) {
  return `${COOKIE}=${encodeURIComponent(id)}; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax`;
}

function hex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sameHex(a, b) {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

async function hmacKey() {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(SALT),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

async function signShown(shown) {
  const sig = await crypto.subtle.sign(
    "HMAC",
    await hmacKey(),
    new TextEncoder().encode(shown.join(",")),
  );
  return hex(sig);
}

async function fingerprint(request) {
  const ip = request.headers.get("cf-connecting-ip") || "";
  const ua = request.headers.get("user-agent") || "";
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${SALT}\n${ip}\n${ua}`),
  );
  return hex(bytes);
}

function shuffled() {
  const ids = IDS.slice();
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

function validRank(rank) {
  if (!Array.isArray(rank) || rank.length !== IDS.length) return false;
  const got = new Set(rank);
  return IDS.every((id) => got.has(id)) && got.size === IDS.length;
}

function sameOrder(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((id, i) => id === b[i]);
}

function cleanName(raw) {
  return String(raw || "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
}

function tallyOf(voters) {
  const tally = Object.fromEntries(IDS.map((id) => [id, { score: 0 }]));
  const ballots = Object.values(voters);
  for (const ballot of ballots) {
    if (!Array.isArray(ballot.rank)) continue;
    ballot.rank.forEach((id, i) => {
      if (tally[id]) tally[id].score += IDS.length - i;
    });
  }
  return { tally, ballots: ballots.length };
}

async function readJson(env, key) {
  const raw = await env.VOTES.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function allVoters(env) {
  const voters = {};
  let cursor;
  do {
    const page = await env.VOTES.list({ prefix: "b:", cursor });
    for (const key of page.keys) {
      const ballot = await readJson(env, key.name);
      if (ballot) voters[key.name.slice(2)] = ballot;
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return voters;
}

async function findMine(env, request) {
  const vid = cookieOf(request);
  if (vid) {
    const ballot = await readJson(env, `b:${vid}`);
    if (ballot) return { vid, ballot };
  }
  const fp = await fingerprint(request);
  const mapped = await env.VOTES.get(`f:${fp}`);
  if (!mapped) return { vid, ballot: null };
  const ballot = await readJson(env, `b:${mapped}`);
  return { vid: mapped, ballot };
}

function payload(voters, voted, mine) {
  const { tally, ballots } = tallyOf(voters);
  return {
    voted,
    ballots,
    tally,
    mine: mine?.rank || null,
    name: mine?.name || "",
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === "anaskhan.me") {
      const rest = url.pathname === "/audio" || url.pathname === "/audio/"
        ? "/"
        : url.pathname.replace(/^\/audio/, "") || "/";
      return Response.redirect(`https://audio.anaskhan.me${rest}${url.search}`, 308);
    }

    if (url.pathname === "/api/rank" && request.method === "GET") {
      const { ballot } = await findMine(env, request);
      if (ballot) {
        return json(payload(await allVoters(env), true, ballot));
      }
      const shown = shuffled();
      return json({
        ...payload({}, false, null),
        shown,
        ticket: await signShown(shown),
      });
    }

    if (url.pathname === "/api/rank" && request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "bad json" }, 400);
      }

      const rank = body.rank;
      const shown = body.shown;
      const ticket = String(body.ticket || "");
      if (!validRank(rank) || !validRank(shown)) {
        return json({ error: "need all seven voices" }, 400);
      }
      if (!ticket || !sameHex(ticket, await signShown(shown))) {
        return json({ error: "bad ticket" }, 400);
      }
      if (sameOrder(rank, shown)) {
        return json({ error: "unchanged" }, 400);
      }
      const name = cleanName(body.name);
      if (!name) return json({ error: "need a name" }, 400);

      const fp = await fingerprint(request);
      const { ballot: existing } = await findMine(env, request);
      if (existing || await env.VOTES.get(`f:${fp}`)) {
        return json({ error: "already ranked" }, 409);
      }

      const vid = cookieOf(request) || crypto.randomUUID();
      const ballot = { rank, name, fp, at: Date.now() };
      await env.VOTES.put(`b:${vid}`, JSON.stringify(ballot));
      await env.VOTES.put(`f:${fp}`, vid);
      const voters = await allVoters(env);
      voters[vid] = ballot;
      return json(payload(voters, true, ballot), 200, { "set-cookie": setCookie(vid) });
    }

    return env.ASSETS.fetch(request);
  },
};
