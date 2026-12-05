/* ════════════════════════════════════════════════════════════════════════
   Krav0n Pets — Cloudflare Worker
   Viewers buy a sea pet with Kick channel points (via Streamer.bot),
   then raise it on https://krav0n.github.io/pets.html

   Bindings (Cloudflare dashboard → Worker → Settings):
     DB         D1 database (the table is created automatically)
     BOT_KEY    secret — goes into the Streamer.bot Fetch URL
     ADMIN_KEY  secret — for pets.html#admin
   ════════════════════════════════════════════════════════════════════════ */

const H = 3600e3;
const SPECIES = ['whale', 'octopus', 'turtle', 'fish', 'shark', 'crab', 'dolphin', 'seal', 'jelly', 'urchin', 'seahorse', 'puffer', 'star', 'penguin', 'otter', 'manta'];
/* % per hour. Gentle on purpose: visiting once a day keeps a pet happy */
const RATE = {
  awake:  { hunger: -4,   fun: -4.5, energy: -3, clean: -2.5 },
  asleep: { hunger: -1.5, fun: -1,   energy: 15, clean: -1 }
};
const STAGES = [0, 24, 72, 168];          // care-hours for: baby, young, adult, legendary
const DIE_AFTER = 48 * H;                 // hours with an empty bar (hunger / fun / clean) before it dies
const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;           // no I, O, 0, 1
const MAX_SIM = 8 * 24 * H;

const clamp = v => Math.max(0, Math.min(100, v));

function simulate(p, now) {
  if (p.status !== 'alive') return p;
  let left = Math.min(Math.max(0, now - p.last), MAX_SIM);
  while (left > 0 && p.status === 'alive') {
    const step = Math.min(left, 5 * 60e3); left -= step;
    const h = step / H, r = p.asleep ? RATE.asleep : RATE.awake;
    for (const k in r) p[k] = clamp(p[k] + r[k] * h);
    if (!p.asleep && p.energy <= 0) p.asleep = 1;           // falls asleep by itself
    else if (p.asleep && p.energy >= 100) p.asleep = 0;     // wakes up by itself
    if (p.hunger <= 0 || p.fun <= 0 || p.clean <= 0) {
      p.neglect += step;
      if (p.neglect >= DIE_AFTER) { p.status = 'dead'; p.died = now - left; }
    } else {
      p.neglect = 0;
      if ((p.hunger + p.fun + p.energy + p.clean) / 4 > 35) p.care += step;
    }
  }
  p.last = now;
  return p;
}

function stageOf(p) { let s = 0; STAGES.forEach((h, i) => { if (p.care / H >= h) s = i; }); return s; }

/* ── HTTP helpers ─────────────────────────────────────────────────────── */
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400'
};
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
const text = (t, s = 200) => new Response(t, { status: s, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
const normCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const cleanName = n => String(n || '').replace(/[<>"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
const cleanUser = u => String(u || '').replace(/[^\w.\-]/g, '').slice(0, 40);
const safeEq = (a, b) => { a = String(a || ''); b = String(b || ''); if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

/* ── Storage (D1) ─────────────────────────────────────────────────────── */
let ready = false;
async function init(db) {
  if (ready) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS pets (
      code TEXT PRIMARY KEY, owner TEXT NOT NULL, status TEXT NOT NULL, species TEXT, name TEXT,
      born INTEGER, last INTEGER, care INTEGER DEFAULT 0,
      hunger REAL, fun REAL, energy REAL, clean REAL, asleep INTEGER DEFAULT 0, neglect INTEGER DEFAULT 0,
      fed INTEGER DEFAULT 0, games INTEGER DEFAULT 0, lastPlay INTEGER DEFAULT 0, lastAct INTEGER DEFAULT 0,
      died INTEGER DEFAULT 0, bought INTEGER, lives INTEGER DEFAULT 0)`),
    db.prepare('CREATE INDEX IF NOT EXISTS pets_owner ON pets(owner)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS log (t INTEGER, action TEXT, code TEXT, owner TEXT, info TEXT)`)
  ]);
  ready = true;
}
const getPet = (db, code) => db.prepare('SELECT * FROM pets WHERE code = ?').bind(code).first();
async function savePet(db, p) {
  await db.prepare(`UPDATE pets SET owner=?, status=?, species=?, name=?, born=?, last=?, care=?, hunger=?, fun=?, energy=?, clean=?,
    asleep=?, neglect=?, fed=?, games=?, lastPlay=?, lastAct=?, died=?, bought=?, lives=? WHERE code=?`)
    .bind(p.owner, p.status, p.species, p.name, p.born, p.last, Math.round(p.care), p.hunger, p.fun, p.energy, p.clean,
      p.asleep ? 1 : 0, Math.round(p.neglect), p.fed, p.games, p.lastPlay, p.lastAct, p.died || 0, p.bought, p.lives || 0, p.code).run();
}
const log = (db, action, code, owner, info) => db.prepare('INSERT INTO log VALUES (?,?,?,?,?)').bind(Date.now(), action, code || '', owner || '', info ? JSON.stringify(info) : '').run();

function publicPet(p) {
  return {
    status: p.status, species: p.species, name: p.name, owner: p.owner, born: p.born, last: p.last, care: p.care,
    hunger: p.hunger, fun: p.fun, energy: p.energy, clean: p.clean, asleep: !!p.asleep, neglect: p.neglect,
    fed: p.fed, games: p.games, died: p.died, stage: stageOf(p), lives: p.lives || 0
  };
}

/* An egg = paid for, animal not chosen yet */
function hatch(p, species, name, now) {
  Object.assign(p, { status: 'alive', species, name: cleanName(name) || 'KRAVON', born: now, last: now, care: 0,
    hunger: 80, fun: 80, energy: 90, clean: 90, asleep: 0, neglect: 0, fed: 0, games: 0, lastPlay: 0, lastAct: 0, died: 0 });
}

/* ── Routes ───────────────────────────────────────────────────────────── */
async function redeem(env, url) {
  if (!safeEq(url.searchParams.get('key'), env.BOT_KEY)) return text('BAD_KEY', 403);
  const user = cleanUser(url.searchParams.get('user'));
  const code = normCode(url.searchParams.get('code'));
  if (!user) return text('NO_USER', 400);
  if (!CODE_RE.test(code)) { await log(env.DB, 'redeem-badcode', code, user); return text('BAD_CODE'); }
  const now = Date.now();
  // one living pet per Kick user
  const owned = await env.DB.prepare("SELECT * FROM pets WHERE lower(owner) = lower(?) AND status != 'dead'").bind(user).all();
  for (const o of owned.results || []) {
    simulate(o, now); await savePet(env.DB, o);
    if (o.status !== 'dead' && o.code !== code) { await log(env.DB, 'redeem-haspet', code, user); return text('HAS_PET'); }
  }
  let p = await getPet(env.DB, code);
  if (p) {
    simulate(p, now);
    if (p.status !== 'dead') { await savePet(env.DB, p); await log(env.DB, 'redeem-haspet', code, user); return text('HAS_PET'); }
    // the old pet died: same code gets a new egg
    Object.assign(p, { owner: user, status: 'egg', bought: now, lives: (p.lives || 0) + 1 });
    await savePet(env.DB, p);
  } else {
    await env.DB.prepare("INSERT INTO pets (code, owner, status, bought, lives) VALUES (?, ?, 'egg', ?, 1)").bind(code, user, now).run();
  }
  await log(env.DB, 'redeem', code, user);
  return text('OK');
}

async function getState(env, code) {
  const p = await getPet(env.DB, code);
  if (!p) return { status: 'none' };
  const was = p.status;
  simulate(p, Date.now());
  if (p.status !== was || p.status === 'alive') await savePet(env.DB, p);
  if (p.status === 'dead' && was === 'alive') await log(env.DB, 'died', p.code, p.owner, { name: p.name, species: p.species });
  return { status: p.status, owner: p.owner, pet: p.status === 'egg' ? null : publicPet(p), _p: p };
}

async function act(env, body) {
  const code = normCode(body.code);
  if (!CODE_RE.test(code)) return json({ error: 'BAD_CODE' }, 400);
  const st = await getState(env, code);
  const p = st._p;
  if (!p || p.status !== 'alive') return json({ error: 'NO_PET', status: st.status });
  const now = Date.now(), a = String(body.a || '');
  if (now - (p.lastAct || 0) < 350) return json({ error: 'SLOW_DOWN', pet: publicPet(p) });
  let msg = '';
  switch (a) {
    case 'feed':
      if (p.asleep) msg = 'ASLEEP';
      else if (p.hunger > 95) { msg = 'FULL'; p.fun = clamp(p.fun - 3); }
      else { p.hunger = clamp(p.hunger + 20); p.fed++; }
      break;
    case 'play': {
      if (p.asleep) { msg = 'ASLEEP'; break; }
      if (p.energy < 12) { msg = 'TIRED'; break; }
      if (now - (p.lastPlay || 0) < 45e3) { msg = 'COOLDOWN'; break; }
      const score = Math.max(0, Math.min(60, Math.floor(Number(body.score) || 0)));
      p.fun = clamp(p.fun + Math.min(45, score * 2)); p.energy = clamp(p.energy - 10); p.hunger = clamp(p.hunger - 5);
      p.games++; p.lastPlay = now;
      break;
    }
    case 'clean':
      if (p.asleep) msg = 'ASLEEP'; else p.clean = 100;
      break;
    case 'pet':
      if (p.asleep) { p.asleep = 0; p.fun = clamp(p.fun - 6); msg = 'WOKE_ANGRY'; } else p.fun = clamp(p.fun + 2);
      break;
    case 'sleep':
      if (p.asleep) break;
      if (p.energy > 85) msg = 'NOT_TIRED'; else p.asleep = 1;
      break;
    case 'wake':
      p.asleep = 0;
      break;
    case 'rename':
      p.name = cleanName(body.name) || p.name;
      break;
    default:
      return json({ error: 'BAD_ACTION' }, 400);
  }
  if (p.neglect && p.hunger > 0 && p.fun > 0 && p.clean > 0) p.neglect = 0;
  p.lastAct = now;
  await savePet(env.DB, p);
  return json({ ok: !msg, msg, pet: publicPet(p), now });
}

async function adopt(env, body) {
  const code = normCode(body.code);
  if (!CODE_RE.test(code)) return json({ error: 'BAD_CODE' }, 400);
  if (!SPECIES.includes(body.species)) return json({ error: 'BAD_SPECIES' }, 400);
  const p = await getPet(env.DB, code);
  if (!p || p.status !== 'egg') return json({ error: 'NO_EGG', status: p ? p.status : 'none' });
  const now = Date.now();
  hatch(p, body.species, body.name, now);
  await savePet(env.DB, p);
  await log(env.DB, 'adopt', code, p.owner, { species: p.species, name: p.name });
  return json({ ok: true, status: 'alive', owner: p.owner, pet: publicPet(p), now });
}

async function aquarium(env) {
  const r = await env.DB.prepare("SELECT * FROM pets WHERE status = 'alive' ORDER BY care DESC LIMIT 80").all();
  const now = Date.now();
  const list = (r.results || []).map(p => simulate(p, now)).filter(p => p.status === 'alive').map(p => ({
    name: p.name, species: p.species, owner: p.owner, stage: stageOf(p), asleep: !!p.asleep,
    hunger: Math.round(p.hunger), fun: Math.round(p.fun), energy: Math.round(p.energy), clean: Math.round(p.clean), born: p.born
  }));
  return json({ pets: list, now });
}

async function admin(env, request, url) {
  const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
  const key = body.key || url.searchParams.get('key');
  if (!safeEq(key, env.ADMIN_KEY)) return json({ error: 'BAD_KEY' }, 403);
  const db = env.DB, now = Date.now();
  const what = body.do || 'list';
  if (what === 'list') {
    const r = await db.prepare('SELECT * FROM pets ORDER BY bought DESC LIMIT 300').all();
    const pets = (r.results || []).map(p => { if (p.status === 'alive') simulate(p, now); return { code: p.code, ...publicPet(p) }; });
    const lg = await db.prepare('SELECT * FROM log ORDER BY t DESC LIMIT 80').all();
    return json({ pets, log: lg.results || [], botUrl: url.origin + '/api/redeem?key=' + encodeURIComponent(env.BOT_KEY || '') + '&user=%user%&code=%rawInputUrlEncoded%', now });
  }
  const code = normCode(body.code);
  let p = code ? await getPet(db, code) : null;
  if (what === 'give') {                                   // free pet (refund / giveaway)
    const user = cleanUser(body.user);
    if (!CODE_RE.test(code) || !user) return json({ error: 'BAD_INPUT' }, 400);
    if (p && p.status !== 'dead') return json({ error: 'HAS_PET' });
    if (p) { Object.assign(p, { owner: user, status: 'egg', bought: now, lives: (p.lives || 0) + 1 }); await savePet(db, p); }
    else await db.prepare("INSERT INTO pets (code, owner, status, bought, lives) VALUES (?, ?, 'egg', ?, 1)").bind(code, user, now).run();
    await log(db, 'admin-give', code, user);
    return json({ ok: true });
  }
  if (!p) return json({ error: 'NOT_FOUND' }, 404);
  if (what === 'revive' || what === 'fill') {
    if (p.status === 'egg') return json({ error: 'IS_EGG' });
    simulate(p, now);
    Object.assign(p, { status: 'alive', hunger: 100, fun: 100, energy: 100, clean: 100, neglect: 0, asleep: 0, died: 0, last: now });
    await savePet(db, p); await log(db, 'admin-' + what, code, p.owner);
    return json({ ok: true });
  }
  if (what === 'delete') {
    await db.prepare('DELETE FROM pets WHERE code = ?').bind(code).run();
    await log(db, 'admin-delete', code, p.owner, { name: p.name });
    return json({ ok: true });
  }
  return json({ error: 'BAD_ACTION' }, 400);
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    try {
      if (!env.DB) return text('D1 database "DB" is not bound to this worker', 500);
      await init(env.DB);
      const path = url.pathname.replace(/\/+$/, '');
      if (path === '/api/redeem') return await redeem(env, url);
      if (path === '/api/pet') {
        const code = normCode(url.searchParams.get('code'));
        if (!CODE_RE.test(code)) return json({ error: 'BAD_CODE' }, 400);
        const st = await getState(env, code); delete st._p;
        return json({ ...st, now: Date.now() });
      }
      if (path === '/api/adopt' && request.method === 'POST') return await adopt(env, await request.json().catch(() => ({})));
      if (path === '/api/act' && request.method === 'POST') return await act(env, await request.json().catch(() => ({})));
      if (path === '/api/aquarium') return await aquarium(env);
      if (path === '/api/admin') return await admin(env, request, url);
      if (path === '' || path === '/api/health') return json({ ok: true, service: 'krav0n-pets' });
      return json({ error: 'NOT_FOUND' }, 404);
    } catch (e) {
      return json({ error: 'SERVER', detail: String(e && e.message || e) }, 500);
    }
  }
};
