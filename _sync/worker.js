/* Progress sync for the learning games. One family, one secret code.

   POST /sync  { now, have:{"kid/key":rev}, changes:[{kid,key,value,base,played}] }
            -> { kids, saves:[{kid,key,value,rev}] }   every save that isn't at the rev in `have`
   PUT  /kids  { id, name, emoji }  -> { kids }

   When two devices disagree (`base` isn't the current rev), the one he played
   most recently wins and the other copy goes to `history`. */

const HOUR = 3600e3, KEEP = 50, MAX_BODY = 4e6, MAX_VALUE = 300e3, MAX_KIDS = 8;
const ID = /^[a-z0-9]{4,32}$/, KEY = /^[A-Za-z0-9:_-]{1,64}$/;

class Bad extends Error {
  constructor(status, message){ super(message); this.status = status; }
}
const need = (ok, what) => { if (!ok) throw new Bad(400, "bad " + what); };

/* Same rules as storage.js: people misread O/0 and I/L/1. */
const tidy = code => String(code || "").toUpperCase()
  .replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");

async function allowed(request, env){
  const secret = tidy(env.FAMILY_CODE);
  if (secret.length < 16) throw new Error("FAMILY_CODE is missing or too short");
  const given = tidy((request.headers.get("Authorization") || "").replace(/^Bearer /, ""));
  const hash = s => crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  const [a, b] = await Promise.all([hash(given), hash(secret)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

const listKids = async db =>
  (await db.prepare("SELECT id, name, emoji FROM kids ORDER BY added, id").all()).results;

async function applyChange(db, c, now){
  for (let tries = 0; tries < 12; tries++){
    const row = await db.prepare("SELECT value, rev, played FROM saves WHERE kid = ? AND key = ?")
      .bind(c.kid, c.key).first();

    if (!row){
      const r = await db.prepare(
        "INSERT OR IGNORE INTO saves (kid, key, value, rev, played) VALUES (?, ?, ?, ?, ?)")
        .bind(c.kid, c.key, c.value, now, c.played).run();
      if (r.meta.changes) return;
      continue;                       // someone else got there first; look again
    }
    if (row.value === c.value) return;

    const agree = c.base === row.rev;
    if (!agree && c.played < row.played){
      await db.batch([
        db.prepare("INSERT INTO history (kid, key, value, played, saved_at, reason) VALUES (?, ?, ?, ?, ?, 'conflict')")
          .bind(c.kid, c.key, c.value, c.played, now),
        prune(db, c)
      ]);
      return;
    }

    /* Both statements check rev, so if another device writes in between,
       neither does anything and we go round again. */
    const res = await db.batch([
      db.prepare(
        `INSERT INTO history (kid, key, value, played, saved_at, reason)
         SELECT kid, key, value, played, ?1, ?2 FROM saves
         WHERE kid = ?3 AND key = ?4 AND rev = ?5 AND (?2 = 'conflict' OR NOT EXISTS
           (SELECT 1 FROM history WHERE kid = ?3 AND key = ?4 AND saved_at > ?6))`)
        .bind(now, agree ? "hourly" : "conflict", c.kid, c.key, row.rev, now - HOUR),
      db.prepare("UPDATE saves SET value = ?, rev = ?, played = ? WHERE kid = ? AND key = ? AND rev = ?")
        .bind(c.value, Math.max(now, row.rev + 1), Math.max(c.played, row.played), c.kid, c.key, row.rev),
      prune(db, c)
    ]);
    if (res[1].meta.changes) return;
  }
  throw new Error("too much contention on " + c.key);
}

const prune = (db, c) => db.prepare(
  `DELETE FROM history WHERE kid = ?1 AND key = ?2 AND id NOT IN
     (SELECT id FROM history WHERE kid = ?1 AND key = ?2 ORDER BY id DESC LIMIT ${KEEP})`)
  .bind(c.kid, c.key);

async function sync(db, body){
  const now = Date.now();
  const changes = body.changes || [], have = body.have || {};
  need(Array.isArray(changes) && changes.length <= 200, "changes");
  need(Number.isFinite(body.now), "now");
  const kids = await listKids(db), ids = new Set(kids.map(k => k.id));

  for (const c of changes){
    need(c && ids.has(c.kid), "kid");
    need(KEY.test(c.key), "key");
    need(typeof c.value === "string" && c.value.length <= MAX_VALUE, "value");
    need(Number.isFinite(c.base) && Number.isFinite(c.played), "change");
  }
  for (const c of changes){
    /* Correct for a device whose clock is wrong, and never trust the future. */
    const played = Math.max(0, Math.min(now, Math.round(c.played + (now - body.now))));
    await applyChange(db, { ...c, played }, now);
  }

  const revs = (await db.prepare("SELECT kid, key, rev FROM saves").all()).results
    .filter(s => have[s.kid + "/" + s.key] !== s.rev);
  const saves = revs.length ? (await db.batch(revs.map(s =>
    db.prepare("SELECT kid, key, value, rev FROM saves WHERE kid = ? AND key = ?").bind(s.kid, s.key)
  ))).flatMap(r => r.results) : [];
  return { kids, saves };
}

async function putKid(db, k){
  need(k && ID.test(k.id), "id");
  const name = String(k.name || "").trim().slice(0, 20), emoji = String(k.emoji || "").slice(0, 8);
  need(name && emoji, "name");
  const r = await db.prepare(
    `INSERT INTO kids (id, name, emoji, added)
     SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM kids) < ${MAX_KIDS} OR EXISTS (SELECT 1 FROM kids WHERE id = ?1)
     ON CONFLICT (id) DO UPDATE SET name = excluded.name, emoji = excluded.emoji`)
    .bind(k.id, name, emoji, Date.now()).run();
  need(r.meta.changes, "kid count");
  return { kids: await listKids(db) };
}

async function readJson(request){
  if (+request.headers.get("Content-Length") > MAX_BODY) throw new Bad(413, "too big");
  try { return await request.json(); } catch { throw new Bad(400, "bad json"); }
}

export default {
  async fetch(request, env){
    const origin = request.headers.get("Origin");
    const headers = { "Vary": "Origin", "Cache-Control": "no-store" };
    if (origin && env.ORIGINS.split(" ").includes(origin))
      headers["Access-Control-Allow-Origin"] = origin;

    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: { ...headers,
        "Access-Control-Allow-Methods": "POST, PUT",
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
        "Access-Control-Max-Age": "86400" } });

    const reply = (status, body) => Response.json(body, { status, headers });
    try {
      if (!(await allowed(request, env))) return reply(401, { error: "wrong code" });
      const route = request.method + " " + new URL(request.url).pathname;
      if (route === "POST /sync") return reply(200, await sync(env.DB, await readJson(request)));
      if (route === "PUT /kids") return reply(200, await putKid(env.DB, await readJson(request)));
      return reply(404, { error: "not found" });
    } catch (e) {
      if (e instanceof Bad) return reply(e.status, { error: e.message });
      console.error(JSON.stringify({ message: "request failed", error: String(e) }));
      return reply(500, { error: "server error" });
    }
  }
};
