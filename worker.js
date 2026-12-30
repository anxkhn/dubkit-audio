const IDS = ["drama3", "higgs3", "fish_s2", "voxcpm2"];
const AXES = ["voice", "hindi", "clarity"];
const SALT = "dubkit-audio-v4-ip";
const PREFIX = "gold:ip:";
const MAX_BODY_BYTES = 16 * 1024;
// shortcut: one request may do about 1,000 KV operations, so only the first 900 ballots
// count. Move the ballots to D1 or a Durable Object before the poll gets that large.
const MAX_BALLOTS = 900;
const BALLOT_CACHE_SECONDS = 60;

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

async function hash(text) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${SALT}:${text}`),
  );
  return hex(digest).slice(0, 32);
}

function clientIp(request) {
  return request.headers.get("cf-connecting-ip") || "local-dev";
}

// One IPv6 customer usually controls a whole /64, so it counts as one address.
export function addressKey(ip) {
  if (!ip.includes(":")) return ip;
  if (ip.includes(".")) return ip.slice(ip.lastIndexOf(":") + 1);
  const [head, tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const zeros = Array(Math.max(0, 8 - left.length - right.length)).fill("0");
  return [...left, ...zeros, ...right]
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16))
    .join(":");
}

// The KV key comes from the address, so parallel votes write the same ballot.
async function findBallot(env, request) {
  const ip = clientIp(request);
  const address = addressKey(ip);
  if (address !== ip) {
    // Older ballots use the full IPv6 address. They stay valid and editable.
    const id = await hash(ip);
    const ballot = await readJson(env, `${PREFIX}${id}`);
    if (ballot) return { id, ballot };
  }
  const id = await hash(address);
  return { id, ballot: await readJson(env, `${PREFIX}${id}`) };
}

function ballotToken(request) {
  return request.headers.get("cookie")?.match(/(?:^|;\s*)ballot=([\w-]{36})(?:;|$)/)?.[1] || "";
}

async function readBody(request) {
  let size = 0;
  const limit = new TransformStream({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > MAX_BODY_BYTES) controller.error(new Error("Body is too large"));
      else controller.enqueue(chunk);
    },
  });
  return new Response(request.body?.pipeThrough(limit)).text();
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
  const set = new Set(rank);
  return IDS.every((id) => set.has(id)) && set.size === IDS.length;
}

function cleanText(raw, maxLen) {
  return String(raw || "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function sanitizeRatings(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const id of IDS) {
    const item = raw[id];
    if (!item || typeof item !== "object") continue;
    const clean = {};
    for (const ax of AXES) {
      const n = Number(item[ax]);
      if (Number.isInteger(n) && n >= 1 && n <= 5) clean[ax] = n;
    }
    if (Object.keys(clean).length) out[id] = clean;
  }
  return out;
}

function sanitizeNotes(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const id of IDS) {
    const text = cleanText(raw[id], 280);
    if (text) out[id] = text;
  }
  return out;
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

async function allBallots(env, ctx, origin) {
  const cacheKey = new Request(`${origin}/api/ballots-cache`);
  const cached = await caches.default.match(cacheKey);
  if (cached) return cached.json();

  const page = await env.VOTES.list({ prefix: PREFIX, limit: MAX_BALLOTS });
  const reads = await Promise.all(page.keys.map((k) => readJson(env, k.name)));
  const list = [];
  reads.forEach((b, i) => {
    if (b && validRank(b.rank)) list.push({ ...b, id: page.keys[i].name.slice(PREFIX.length) });
  });
  ctx.waitUntil(
    caches.default.put(
      cacheKey,
      new Response(JSON.stringify(list), {
        headers: { "cache-control": `max-age=${BALLOT_CACHE_SECONDS}` },
      }),
    ),
  );
  return list;
}

function aggregate(ballots) {
  const stats = Object.fromEntries(
    IDS.map((id) => [
      id,
      {
        id,
        borda: 0,
        wins: 0,
        rankSum: 0,
        rankCount: 0,
        voiceSum: 0,
        voiceCount: 0,
        hindiSum: 0,
        hindiCount: 0,
        claritySum: 0,
        clarityCount: 0,
        feedback: [],
      },
    ]),
  );

  for (const b of ballots) {
    b.rank.forEach((id, idx) => {
      const s = stats[id];
      if (!s) return;
      s.borda += IDS.length - idx;
      if (idx === 0) s.wins += 1;
      s.rankSum += idx + 1;
      s.rankCount += 1;
    });

    for (const id of IDS) {
      const s = stats[id];
      const r = b.ratings?.[id];
      if (r) {
        if (r.voice) { s.voiceSum += r.voice; s.voiceCount += 1; }
        if (r.hindi) { s.hindiSum += r.hindi; s.hindiCount += 1; }
        if (r.clarity) { s.claritySum += r.clarity; s.clarityCount += 1; }
      }
      const note = b.notes?.[id];
      if (note) {
        const rankPos = b.rank.indexOf(id) + 1;
        const vals = r ? AXES.map((a) => r[a]).filter(Boolean) : [];
        const overall = vals.length
          ? Number((vals.reduce((acc, v) => acc + v, 0) / vals.length).toFixed(1))
          : null;
        s.feedback.push({
          name: b.name || "Anonymous",
          text: note,
          at: b.updatedAt || b.at || Date.now(),
          rank: rankPos || null,
          overall,
        });
      }
    }
  }

  const summary = {};
  for (const id of IDS) {
    const s = stats[id];
    const avgRank = s.rankCount ? Number((s.rankSum / s.rankCount).toFixed(2)) : null;
    const voiceAvg = s.voiceCount ? Number((s.voiceSum / s.voiceCount).toFixed(2)) : null;
    const hindiAvg = s.hindiCount ? Number((s.hindiSum / s.hindiCount).toFixed(2)) : null;
    const clarityAvg = s.clarityCount ? Number((s.claritySum / s.clarityCount).toFixed(2)) : null;
    const ratingAvgs = [voiceAvg, hindiAvg, clarityAvg].filter((v) => v !== null);
    const overallAvg = ratingAvgs.length
      ? Number((ratingAvgs.reduce((a, b) => a + b, 0) / ratingAvgs.length).toFixed(2))
      : null;

    s.feedback.sort((a, b) => b.at - a.at);

    summary[id] = {
      id,
      borda: s.borda,
      wins: s.wins,
      avgRank,
      voiceAvg,
      hindiAvg,
      clarityAvg,
      overallAvg,
      feedbackCount: s.feedback.length,
      feedback: s.feedback.slice(0, 30),
    };
  }

  return {
    ballots: ballots.length,
    summary,
  };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.hostname === "anaskhan.me") {
      const rest =
        url.pathname === "/audio" || url.pathname === "/audio/"
          ? "/"
          : url.pathname.replace(/^\/audio/, "") || "/";
      return Response.redirect(`https://audio.anaskhan.me${rest}${url.search}`, 308);
    }

    if (url.pathname.startsWith("/api/") && env.API_LIMITER) {
      const { success } = await env.API_LIMITER.limit({ key: addressKey(clientIp(request)) });
      if (!success) return json({ error: "Too many requests. Wait a minute and try again." }, 429);
    }

    if (url.pathname === "/api/state" && request.method === "GET") {
      const [{ id: voterId, ballot: saved }, listed] = await Promise.all([
        findBallot(env, request),
        allBallots(env, ctx, url.origin),
      ]);
      const byId = new Map(listed.map((b) => [b.id, b]));
      if (saved) byId.set(voterId, saved);
      const agg = aggregate([...byId.values()]);
      // People can share an address, so only the browser that voted gets its ballot back.
      const token = ballotToken(request);
      const mine = saved?.owner && token && saved.owner === (await hash(`owner:${token}`)) ? saved : null;
      const shown = mine ? mine.rank : shuffled();
      return json({
        voted: Boolean(saved),
        ...agg,
        shown,
        ticket: await signShown(shown),
        mine: mine
          ? {
              rank: mine.rank,
              name: mine.name || "",
              ratings: mine.ratings || {},
              notes: mine.notes || {},
              updatedAt: mine.updatedAt || mine.at,
            }
          : null,
      });
    }

    if (url.pathname === "/api/vote" && request.method === "POST") {
      if (
        request.headers.get("origin") !== url.origin ||
        !request.headers.get("content-type")?.startsWith("application/json")
      ) {
        return json({ error: "Vote from the ranking page" }, 403);
      }

      let text;
      try {
        text = await readBody(request);
      } catch {
        return json({ error: "Ballot is too large" }, 413);
      }
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        return json({ error: "Invalid JSON payload" }, 400);
      }

      const rank = body?.rank;
      const shown = body?.shown;
      const ticket = String(body?.ticket || "");
      if (!validRank(rank) || !validRank(shown)) {
        return json({ error: "All four contenders must be ranked" }, 400);
      }
      if (!ticket || !sameHex(ticket, await signShown(shown))) {
        return json({ error: "Session ticket expired; refresh the page and submit again" }, 400);
      }

      const { id: voterId, ballot: prev } = await findBallot(env, request);
      const token = ballotToken(request) || crypto.randomUUID();
      const now = Date.now();
      const ballot = {
        id: voterId,
        owner: await hash(`owner:${token}`),
        rank,
        name: cleanText(body.name, 40) || "Anonymous",
        ratings: sanitizeRatings(body.ratings),
        notes: sanitizeNotes(body.notes),
        at: prev?.at || now,
        updatedAt: now,
      };

      await env.VOTES.put(`${PREFIX}${voterId}`, JSON.stringify(ballot));

      const listed = await allBallots(env, ctx, url.origin);
      const byId = new Map(listed.map((b) => [b.id, b]));
      byId.set(voterId, ballot);
      const agg = aggregate([...byId.values()]);

      return json({
        ok: true,
        voted: true,
        updated: Boolean(prev),
        ...agg,
        shown: ballot.rank,
        ticket: await signShown(ballot.rank),
        mine: {
          rank: ballot.rank,
          name: ballot.name,
          ratings: ballot.ratings,
          notes: ballot.notes,
          updatedAt: ballot.updatedAt,
        },
      }, 200, {
        "set-cookie": `ballot=${token}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`,
      });
    }

    return env.ASSETS.fetch(request);
  },
};
