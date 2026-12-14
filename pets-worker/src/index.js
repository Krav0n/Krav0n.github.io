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
const ADMIN_ONLY = ['whale'];                              // can't be picked when hatching: only the admin panel can hand these out
const SPECIES = ['whale', 'octopus', 'turtle', 'fish', 'shark', 'crab', 'dolphin', 'seal', 'jelly', 'urchin', 'seahorse', 'puffer', 'star', 'penguin', 'otter', 'manta'];
/* % per hour. Gentle on purpose: visiting once a day keeps a pet happy */
const RATE = {
  awake:  { hunger: -4,   fun: -4.5, energy: -3, clean: -2.5 },
  asleep: { hunger: -1.5, fun: -1,   energy: 15, clean: -1 }
};
/* care-hours for: start (egg / egg case / polyp / newborn pup), baby, young, teen, adult, veteran, legendary, mythic.
   24 / 72 / 168 are the old young / adult / legendary marks, so older pets keep the stage name they had. */
const STAGES = [0, 1, 24, 48, 72, 120, 168, 336];
const STAGE_HE = ['התחלה', 'תינוק', 'צעיר', 'מתבגר', 'בוגר', 'ותיק', 'אגדי', 'מיתולוגי'];
const DIE_AFTER = 48 * H;                 // hours with an empty bar (hunger / fun / clean) before it dies
const MAX_SIM = 8 * 24 * H;

const clamp = v => Math.max(0, Math.min(100, v));

function simulate(p, now) {
  if (p.status !== 'alive') return p;
  if (p.god) { p.care += Math.max(0, now - p.last); p.hunger = p.fun = p.energy = p.clean = 100; p.asleep = 0; p.neglect = 0; p.last = now; return p; }   // god mode: never needs care, never dies, always grows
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

/* ── Natural start + diet ─────────────────────────────────────────────── */
/* How every species starts life (stage 0). Mammals are born as pups — no egg. */
const ORIGIN = {
  fish: 'egg_water', puffer: 'egg_water', seahorse: 'egg_water', octopus: 'egg_water', crab: 'egg_water', urchin: 'egg_water', star: 'egg_water',
  turtle: 'egg_nest', penguin: 'egg_nest',
  shark: 'egg_case', manta: 'egg_case',
  jelly: 'polyp',
  whale: 'pup', dolphin: 'pup', seal: 'pup', otter: 'pup'
};
const originOf = species => ORIGIN[species] || null;

/* What each species eats once it is past the egg / milk stage */
const DIET = {
  whale:    { id: 'krill',    label: 'קריל ופלנקטון',    icon: '🦐' },
  manta:    { id: 'plankton', label: 'פלנקטון',          icon: '🦐' },
  seahorse: { id: 'copepods', label: 'שטרגליים זעירים',  icon: '🦐' },
  jelly:    { id: 'plankton', label: 'פלנקטון',          icon: '🦐' },
  shark:    { id: 'fish',     label: 'דגי ים',           icon: '🐟' },
  dolphin:  { id: 'herring',  label: 'דגי הרינג',        icon: '🐟' },
  seal:     { id: 'sardines', label: 'סרדינים',          icon: '🐟' },
  penguin:  { id: 'krill',    label: 'קריל ודגים קטנים', icon: '🐟' },
  octopus:  { id: 'crab',     label: 'סרטנים וצדפות',    icon: '🦪' },
  otter:    { id: 'clam',     label: 'צדפות וקיפודי ים', icon: '🦪' },
  puffer:   { id: 'shell',    label: 'רכיכות ושרימפס',   icon: '🦪' },
  turtle:   { id: 'seagrass', label: 'עשב ים ואצות',     icon: '🌿' },
  urchin:   { id: 'kelp',     label: 'אצות קלפ',         icon: '🌿' },
  crab:     { id: 'algae',    label: 'אצות וחסרי חוליות', icon: '🪸' },
  star:     { id: 'mussel',   label: 'צדפות זעירות',     icon: '🦪' },
  fish:     { id: 'algae',    label: 'אצות ופלנקטון',    icon: '🌿' }
};
const OXYGEN = { id: 'oxygen', label: 'זרם חמצן ובועות', icon: '🫧' };
const MILK = { id: 'milk', label: 'חלב אם', icon: '🍼' };

/* Eggs / egg cases / polyps live on oxygen, pups drink milk up to the baby stage, then the natural food */
function dietOf(p) {
  if (!p || !DIET[p.species]) return null;           // paid egg, animal not chosen yet
  const st = stageOf(p), origin = originOf(p.species);
  if (st === 0 && origin !== 'pup') return { ...OXYGEN };
  if (st <= 1 && origin === 'pup') return { ...MILK };
  return { ...DIET[p.species] };
}

/* ── HTTP helpers ─────────────────────────────────────────────────────── */
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400'
};
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
const text = (t, s = 200) => new Response(t, { status: s, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...CORS } });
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
      died INTEGER DEFAULT 0, bought INTEGER, lives INTEGER DEFAULT 0, secret TEXT)`),
    db.prepare('CREATE INDEX IF NOT EXISTS pets_owner ON pets(owner)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS log (t INTEGER, action TEXT, code TEXT, owner TEXT, info TEXT)`)
  ]);
  try { await db.prepare('ALTER TABLE pets ADD COLUMN secret TEXT').run(); } catch (e) { /* already there */ }
  try { await db.prepare('ALTER TABLE pets ADD COLUMN god INTEGER DEFAULT 0').run(); } catch (e) { /* already there */ }
  await db.prepare("DELETE FROM pets WHERE status = 'open'").run();   // codes are gone: unclaimed code rows are junk now
  ready = true;
}
async function sha(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(t)));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

/* A pet belongs to a Kick account: the name inside the signed login token decides which pet it is. */
const kid = async user => 'K' + (await sha('kick|' + normUser(user))).slice(0, 15).toUpperCase();
async function petOf(env, user) {
  const r = await env.DB.prepare("SELECT * FROM pets WHERE owner != '' AND status != 'open'").all();
  const mine = (r.results || []).filter(p => normUser(p.owner) === normUser(user));
  mine.sort((a, b) => (a.status === 'dead') - (b.status === 'dead') || (b.bought || 0) - (a.bought || 0));
  return mine[0] || null;
}
async function whoIs(env, body) { const t = await verifyToken(env, body && body.kt); return t ? String(t.u) : ''; }
const needLogin = () => json({ error: 'LOGIN_REQUIRED' }, 401);

const getPet = (db, code) => db.prepare('SELECT * FROM pets WHERE code = ?').bind(code).first();
async function savePet(db, p) {
  await db.prepare(`UPDATE pets SET owner=?, status=?, species=?, name=?, born=?, last=?, care=?, hunger=?, fun=?, energy=?, clean=?,
    asleep=?, neglect=?, fed=?, games=?, lastPlay=?, lastAct=?, died=?, bought=?, lives=? WHERE code=?`)
    .bind(p.owner, p.status, p.species, p.name, p.born, p.last, Math.round(p.care), p.hunger, p.fun, p.energy, p.clean,
      p.asleep ? 1 : 0, Math.round(p.neglect), p.fed, p.games, p.lastPlay, p.lastAct, p.died || 0, p.bought, p.lives || 0, p.code).run();
}
const log = (db, action, code, owner, info) => db.prepare('INSERT INTO log VALUES (?,?,?,?,?)').bind(Date.now(), action, code || '', owner || '', info ? JSON.stringify(info) : '').run();

function publicPet(p) {
  const stage = stageOf(p);
  return {
    status: p.status, species: p.species, name: p.name, owner: p.owner, born: p.born, last: p.last, care: p.care,
    hunger: p.hunger, fun: p.fun, energy: p.energy, clean: p.clean, asleep: !!p.asleep, neglect: p.neglect,
    fed: p.fed, games: p.games, died: p.died, stage, lives: p.lives || 0, god: !!p.god,
    stageName: STAGE_HE[stage], originType: originOf(p.species), diet: dietOf(p)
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
  if (!user) return text('NO_USER', 400);
  return text(await redeemPet(env, user));
}
async function redeemPet(env, user) {
  const now = Date.now();
  const p = await petOf(env, user);                 // one living pet per Kick user
  if (!p) {
    await env.DB.prepare("INSERT OR REPLACE INTO pets (code, owner, status, bought, lives) VALUES (?, ?, 'egg', ?, 1)").bind(await kid(user), user, now).run();
  } else {
    simulate(p, now);
    if (p.status !== 'dead') { await savePet(env.DB, p); await log(env.DB, 'redeem-haspet', p.code, user); return 'HAS_PET'; }
    Object.assign(p, { owner: user, status: 'egg', bought: now, lives: (p.lives || 0) + 1 });   // the old pet died: new egg
    await savePet(env.DB, p);
  }
  await log(env.DB, 'redeem', '', user);
  return 'OK';
}


/* ───────────────────────── Login with Kick ─────────────────────────
   OAuth 2.1 + PKCE, only the "user:read" scope (public name + id, never the e-mail).
   Secrets (Cloudflare → Worker → Settings → Variables and Secrets):
     KICK_CLIENT_ID, KICK_CLIENT_SECRET   from kick.com/settings/developer
     AUTH_SECRET                          long random text; the canvas worker needs the SAME value
   The Kick access token is used once to read the user name and is thrown away.
   The site gets its own signed token (name + expiry), valid 30 days.                          */
const SITE = env => String(env.SITE_URL || 'https://krav0n.github.io').replace(/\/+$/, '');
const RETURN_PAGES = { pets: '/pets.html', canvas: '/canvas.html', home: '/', owner: '/pets.html' };
const b64u = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const enc = t => new TextEncoder().encode(t);
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey('raw', enc(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, enc(msg)));
}
const normUser = u => String(u || '').toLowerCase().replace(/[^a-z0-9]/g, '');   // "Krav0n_5" and "krav0n-5" are the same person
async function signToken(env, name, id) {
  const body = b64u(enc(JSON.stringify({ u: name, i: String(id || ''), e: Date.now() + 30 * 24 * 3600e3 })));
  return 'k1.' + body + '.' + await hmac(env.AUTH_SECRET, 'k1.' + body);
}
async function verifyToken(env, tok) {
  if (!env.AUTH_SECRET) return null;
  const m = /^k1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(String(tok || ''));
  if (!m || !safeEq(m[2], await hmac(env.AUTH_SECRET, 'k1.' + m[1]))) return null;
  try { const d = JSON.parse(new TextDecoder().decode(unb64u(m[1]))); return d.e > Date.now() && d.u ? d : null; } catch (e) { return null; }
}
const getCookie = (req, k) => { const m = new RegExp('(?:^|; )' + k + '=([^;]*)').exec(req.headers.get('Cookie') || ''); return m ? m[1] : ''; };
const redirect = (to, cookies) => { const h = new Headers({ Location: to, 'Cache-Control': 'no-store' }); (cookies || []).forEach(c => h.append('Set-Cookie', c)); return new Response(null, { status: 302, headers: h }); };
const COOKIE = (v, age) => 'kauth=' + v + '; Path=/auth; Max-Age=' + age + '; HttpOnly; Secure; SameSite=Lax';

async function kickStart(env, url, owner) {
  if (!env.KICK_CLIENT_ID || !env.AUTH_SECRET) return text('LOGIN_NOT_CONFIGURED', 503);
  if (owner && !safeEq(url.searchParams.get('key'), env.ADMIN_KEY)) return text('BAD_KEY', 403);
  const page = owner ? 'owner' : RETURN_PAGES[url.searchParams.get('return')] ? url.searchParams.get('return') : 'pets';
  const verifier = b64u(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64u(await crypto.subtle.digest('SHA-256', enc(verifier)));
  const state = b64u(crypto.getRandomValues(new Uint8Array(18)));
  const pack = b64u(enc(JSON.stringify({ v: verifier, s: state, p: page, e: Date.now() + 10 * 60e3 })));
  const cookie = pack + '.' + await hmac(env.AUTH_SECRET, 'kauth.' + pack);
  const q = new URLSearchParams({ response_type: 'code', client_id: env.KICK_CLIENT_ID, redirect_uri: url.origin + '/auth/kick/callback', scope: owner ? OWNER_SCOPES : 'user:read', state, code_challenge: challenge, code_challenge_method: 'S256' });
  return redirect('https://id.kick.com/oauth/authorize?' + String(q).replace(/\+/g, '%20'), [COOKIE(cookie, 600)]);
}
async function kickCallback(env, req, url) {
  const clear = [COOKIE('', 0)];
  const back = (page, tail) => redirect(SITE(env) + RETURN_PAGES[page || 'pets'] + '#' + tail, clear);
  const raw = getCookie(req, 'kauth'), dot = raw.lastIndexOf('.');
  if (!env.KICK_CLIENT_ID || !env.KICK_CLIENT_SECRET || !env.AUTH_SECRET || dot < 1) return back('pets', 'kerr=state');
  const pack = raw.slice(0, dot);
  if (!safeEq(raw.slice(dot + 1), await hmac(env.AUTH_SECRET, 'kauth.' + pack))) return back('pets', 'kerr=state');
  let c; try { c = JSON.parse(new TextDecoder().decode(unb64u(pack))); } catch (e) { return back('pets', 'kerr=state'); }
  if (c.e < Date.now() || !safeEq(c.s, url.searchParams.get('state'))) return back(c.p, 'kerr=state');
  const code = url.searchParams.get('code');
  if (!code) return back(c.p, 'kerr=denied');
  const tr = await fetch('https://id.kick.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: env.KICK_CLIENT_ID, client_secret: env.KICK_CLIENT_SECRET, redirect_uri: url.origin + '/auth/kick/callback', code_verifier: c.v }) });
  const tj = await tr.json().catch(() => ({}));
  if (c.p === 'owner') return await ownerConnected(env, tr.ok ? tj : {});
  if (!tr.ok || !tj.access_token) return back(c.p, 'kerr=token');
  const ur = await fetch('https://api.kick.com/public/v1/users', { headers: { Authorization: 'Bearer ' + tj.access_token } });
  const uj = await ur.json().catch(() => ({}));
  const u = Array.isArray(uj.data) ? uj.data[0] : uj.data;      // the Kick token ends here: it is not stored anywhere
  const name = u && (u.name || u.username);
  if (!ur.ok || !name) return back(c.p, 'kerr=user');
  return back(c.p, 'kt=' + await signToken(env, String(name).slice(0, 40), u.user_id || u.id));
}
/* Only the Kick account that bought a pet may use it (switched on once AUTH_SECRET is set). */
async function getState(env, user) {
  const p = await petOf(env, user);
  if (!p) return { status: 'none', user };
  const was = p.status;
  simulate(p, Date.now());
  if (p.status !== was || p.status === 'alive') await savePet(env.DB, p);
  if (p.status === 'dead' && was === 'alive') await log(env.DB, 'died', p.code, p.owner, { name: p.name, species: p.species });
  return { status: p.status, owner: p.owner, user, pet: p.status === 'egg' ? null : publicPet(p), _p: p };
}

async function act(env, user, body) {
  const st = await getState(env, user);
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

async function adopt(env, user, body) {
  if (!SPECIES.includes(body.species)) return json({ error: 'BAD_SPECIES' }, 400);
  if (ADMIN_ONLY.includes(body.species)) return json({ error: 'ADMIN_ONLY' }, 403);
  const p = await petOf(env, user);
  if (!p || p.status !== 'egg') return json({ error: 'NO_EGG', status: p ? p.status : 'none' });
  const now = Date.now();
  hatch(p, body.species, body.name, now);
  await savePet(env.DB, p);
  await log(env.DB, 'adopt', p.code, p.owner, { species: p.species, name: p.name, origin: originOf(p.species) });
  return json({ ok: true, status: 'alive', owner: p.owner, pet: publicPet(p), now });
}

async function aquarium(env) {
  const r = await env.DB.prepare("SELECT * FROM pets WHERE status = 'alive' ORDER BY care DESC LIMIT 80").all();
  const now = Date.now();
  const list = (r.results || []).map(p => simulate(p, now)).filter(p => p.status === 'alive').map(p => {
    const stage = stageOf(p);
    return {
      name: p.name, species: p.species, owner: p.owner, stage, asleep: !!p.asleep,
      hunger: Math.round(p.hunger), fun: Math.round(p.fun), energy: Math.round(p.energy), clean: Math.round(p.clean), born: p.born,
      stageName: STAGE_HE[stage], originType: originOf(p.species), diet: dietOf(p)
    };
  });
  return json({ pets: list, now });
}

async function admin(env, request, url) {
  const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
  const key = body.key || url.searchParams.get('key');
  if (!safeEq(key, env.ADMIN_KEY)) return json({ error: 'BAD_KEY' }, 403);
  const db = env.DB, now = Date.now();
  const what = body.do || 'list';
  if (what === 'list') {
    const r = await db.prepare("SELECT * FROM pets WHERE status != 'open' ORDER BY bought DESC LIMIT 300").all();
    const pets = (r.results || []).map(p => { if (p.status === 'alive') simulate(p, now); return { code: p.code, ...publicPet(p) }; });
    const lg = await db.prepare('SELECT * FROM log ORDER BY t DESC LIMIT 80').all();
    return json({ pets, log: lg.results || [], botUrl: url.origin + '/api/redeem?key=' + encodeURIComponent(env.BOT_KEY || '') + '&user=%user%', now });
  }
  const code = String(body.code || '').trim().slice(0, 40);
  let p = code ? await getPet(db, code) : null;
  if (what === 'give') {                                   // free pet (refund / giveaway) for a Kick user
    const user = cleanUser(body.user);
    if (!user) return json({ error: 'BAD_INPUT' }, 400);
    const have = await petOf(env, user);
    if (have && have.status !== 'dead') return json({ error: 'HAS_PET' });
    if (have) { Object.assign(have, { owner: user, status: 'egg', bought: now, lives: (have.lives || 0) + 1 }); await savePet(db, have); }
    else await db.prepare("INSERT OR REPLACE INTO pets (code, owner, status, bought, lives) VALUES (?, ?, 'egg', ?, 1)").bind(await kid(user), user, now).run();
    await log(db, 'admin-give', '', user);
    return json({ ok: true });
  }
  if (!p) return json({ error: 'NOT_FOUND' }, 404);
  if (what === 'god') {                                     // admin only: god mode on/off for any pet (never dies, always full, always grows)
    if (p.status === 'egg') return json({ error: 'IS_EGG' });
    const on = body.on ? 1 : 0;
    simulate(p, now);
    if (on && p.status === 'dead') Object.assign(p, { status: 'alive', died: 0 });
    p.god = on; p.last = now;
    if (on) { p.hunger = p.fun = p.energy = p.clean = 100; p.asleep = 0; p.neglect = 0; }
    await savePet(db, p); await db.prepare('UPDATE pets SET god = ? WHERE code = ?').bind(on, code).run(); await log(db, 'admin-god', code, p.owner, { on });
    return json({ ok: true, pet: publicPet(p) });
  }
  if (what === 'stage' || what === 'species') {             // admin only: how grown it is (0 start … 7 mythic), or which animal it is
    simulate(p, now);
    if (p.status !== 'alive') { await savePet(db, p); return json({ error: 'NOT_ALIVE', status: p.status }); }
    let info;
    if (what === 'stage') {
      const st = Math.floor(Number(body.stage));
      if (!(st >= 0 && st < STAGES.length)) return json({ error: 'BAD_STAGE' }, 400);
      p.care = STAGES[st] * H;                              // it keeps growing from here as usual
      p.born = now - STAGES[st] * H; p.fed = Math.floor(STAGES[st] / 5); p.games = Math.floor(STAGES[st] / 6);   // age and counters match the new size
      info = { stage: st, name: STAGE_HE[st] };
    } else {
      if (!SPECIES.includes(body.species)) return json({ error: 'BAD_SPECIES' }, 400);
      info = { from: p.species, to: body.species };
      p.species = body.species;
    }
    await savePet(db, p); await log(db, 'admin-' + what, code, p.owner, info);
    return json({ ok: true, pet: publicPet(p) });
  }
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

/* ═══════════════════ Kick webhooks — no Streamer.bot needed ═══════════════════
   Kick sends every channel-points purchase straight to this worker, 24/7,
   even when the PC is off. The worker then:
     • pet reward  ("גדלו את החיה!")     → gives the buyer an egg (same as /api/redeem)
     • canvas rewards (personal / all)   → forwards to the canvas worker's /api/redeem
   One-time setup (see README):
     1. kick.com/settings/developer → the app → turn on Webhooks,
        URL = https://<this worker>/kick/webhook, and allow the scopes below.
     2. Open https://<this worker>/auth/kick/owner?key=ADMIN_KEY and log in as krav0n.
        That subscribes the channel to purchases and keeps a token for refunds.
   Optional secrets/vars:
     CANVAS_BOT_KEY       the canvas worker's shop key (canvas.html#admin shows it in the URLs)
     CANVAS binding       Service binding to the "krav0n-canvas" worker (needed: a worker
                          can't reach another workers.dev worker of the same account by URL)
     PET_REWARD, CANVAS_PERSONAL_REWARD, CANVAS_ALL_REWARD   exact Kick reward titles
     CANVAS_MINUTES       default 20
     OWNER_SLUG           default "krav0n"                                              */
const OWNER_SCOPES = 'user:read events:subscribe channel:rewards:read channel:rewards:write kicks:read';
const KICK_API = 'https://api.kick.com/public/v1';
const EVENT_NAME = 'channel.reward.redemption.updated';
const ALL_EVENTS = [EVENT_NAME, 'chat.message.sent', 'channel.subscription.gifts', 'kicks.gifted', 'livestream.status.updated'];

async function kv(env) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS kick_kv (k TEXT PRIMARY KEY, v TEXT)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS kick_seen (id TEXT PRIMARY KEY, t INTEGER)').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS lb (user TEXT, day INTEGER, watch INTEGER DEFAULT 0, gifted INTEGER DEFAULT 0, kicks INTEGER DEFAULT 0, PRIMARY KEY (user, day))').run();
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS lb_seen (user TEXT PRIMARY KEY, t INTEGER)').run();
}
const kvGet = async (env, k) => { const r = await env.DB.prepare('SELECT v FROM kick_kv WHERE k = ?').bind(k).first(); return r ? r.v : ''; };
const kvSet = (env, k, v) => env.DB.prepare('INSERT OR REPLACE INTO kick_kv VALUES (?, ?)').bind(k, String(v)).run();

const page = (title, lines, ok) => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>' + title + '</title>' +
  '<body dir="rtl" style="font-family:system-ui;background:#06121f;color:#dbeeff;padding:28px;line-height:1.7"><h2 style="color:' + (ok ? '#4fd1ff' : '#ff7a7a') + '">' + title + '</h2>' +
  lines.map(l => '<p>' + l + '</p>').join('') + '</body>', { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });

async function saveTokens(env, tj) {
  await kvSet(env, 'access', tj.access_token);
  if (tj.refresh_token) await kvSet(env, 'refresh', tj.refresh_token);
  await kvSet(env, 'expires', Date.now() + (Number(tj.expires_in) || 3600) * 1000 - 60e3);
}
async function ownerToken(env) {
  await kv(env);
  if (Number(await kvGet(env, 'expires')) > Date.now()) return await kvGet(env, 'access');
  const refresh = await kvGet(env, 'refresh');
  if (!refresh) return '';
  const tr = await fetch('https://id.kick.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh, client_id: env.KICK_CLIENT_ID, client_secret: env.KICK_CLIENT_SECRET }) });
  const tj = await tr.json().catch(() => ({}));
  if (!tr.ok || !tj.access_token) return '';
  await saveTokens(env, tj);
  return tj.access_token;
}

async function ownerConnected(env, tj) {
  if (!tj.access_token) return page('החיבור נכשל', ['קיק לא החזיר הרשאה. ודא שבאפליקציה ב-kick.com/settings/developer מסומנות ההרשאות: ' + OWNER_SCOPES], false);
  const ur = await fetch(KICK_API + '/users', { headers: { Authorization: 'Bearer ' + tj.access_token } });
  const uj = await ur.json().catch(() => ({}));
  const u = Array.isArray(uj.data) ? uj.data[0] : uj.data;
  const name = u && (u.name || u.username), id = u && (u.user_id || u.id);
  const ownerSlug = env.OWNER_SLUG || 'krav0n';
  if (!name || normUser(name) !== normUser(ownerSlug)) return page('חשבון לא נכון', ['התחברת בתור ' + cleanName(name || '?') + '. צריך להתחבר עם החשבון ' + ownerSlug + '.'], false);
  await kv(env);
  await saveTokens(env, tj);
  await kvSet(env, 'broadcaster', id);
  const results = [];
  for (const ev of ALL_EVENTS) {
    const sr = await fetch(KICK_API + '/events/subscriptions', { method: 'POST', headers: { Authorization: 'Bearer ' + tj.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ broadcaster_user_id: Number(id), events: [{ name: ev, version: 1 }], method: 'webhook' }) });
    results.push({ ev, ok: sr.ok, status: sr.status, body: (await sr.text()).slice(0, 200) });
  }
  await log(env.DB, 'kick-subscribe', '', name, results);
  if (!results[0].ok) return page('ההרשמה לאירועים נכשלה', ['קיק החזיר: <code dir="ltr">' + results[0].status + ' ' + results[0].body.replace(/</g, '&lt;') + '</code>', 'ודא שב-kick.com/settings/developer ה-Webhooks מופעלים עם הכתובת /kick/webhook של השרת הזה.'], false);
  await kvSet(env, 'tracking_since', (await kvGet(env, 'tracking_since')) || Date.now());
  const bad = results.filter(r => !r.ok).map(r => r.ev + ' (' + r.status + ')');
  return page('✅ מחובר!', [(bad.length ? '⚠️ אירועים שלא נרשמו: <code dir="ltr">' + bad.join(', ') + '</code>' : 'כל האירועים נרשמו: קניות, צ׳אט, סאבים במתנה, Kicks ולייב.'),'מעכשיו כל קנייה בחנות הנקודות מגיעה ישר לשרת, גם כשהמחשב כבוי.', 'אפשר לכבות את הפעולות של הקנבס והחיות ב-Streamer.bot (אחרת כל קנייה תיספר פעמיים).', 'בדיקת מצב: <code dir="ltr">/kick/status?key=ADMIN_KEY</code>'], true);
}

/* Kick signs every webhook: RSA-SHA256 over "messageId.timestamp.body" */
let kickKey = null;
async function kickPublicKey() {
  if (kickKey) return kickKey;
  const r = await fetch(KICK_API + '/public-key');
  const j = await r.json().catch(() => ({}));
  const pem = (j.data && (j.data.public_key || j.data.publicKey)) || '';
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), c => c.charCodeAt(0));
  kickKey = await crypto.subtle.importKey('spki', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  return kickKey;
}
async function kickVerify(req, body) {
  const id = req.headers.get('Kick-Event-Message-Id'), ts = req.headers.get('Kick-Event-Message-Timestamp'), sig = req.headers.get('Kick-Event-Signature');
  if (!id || !ts || !sig) return false;
  try {
    const raw = Uint8Array.from(atob(sig), c => c.charCodeAt(0));
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', await kickPublicKey(), raw, enc(id + '.' + ts + '.' + body));
  } catch (e) { return false; }
}

const norm = t => String(t || '').replace(/[\s!?.׳'"״\-_]/g, '').toLowerCase();
function rewardKind(env, title) {
  const t = norm(title);
  if (t === norm(env.PET_REWARD || 'גדלו את החיה!')) return 'pet';
  if (env.CANVAS_ALL_REWARD && t === norm(env.CANVAS_ALL_REWARD)) return 'all';
  if (env.CANVAS_PERSONAL_REWARD && t === norm(env.CANVAS_PERSONAL_REWARD)) return 'personal';
  if (/קנבס|ציור|canvas/i.test(title)) return /לכולם|כולם|everyone|all/i.test(title) ? 'all' : 'personal';
  if (/חיה|pet/i.test(title)) return 'pet';
  return '';
}

async function refund(env, redemptionId) {
  const tok = await ownerToken(env);
  if (!tok || !redemptionId) return 'NO_TOKEN';
  const r = await fetch(KICK_API + '/channels/rewards/redemptions/reject', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids: [String(redemptionId)] }) });
  return r.status + ' ' + (await r.text()).slice(0, 200);
}

async function canvasRedeem(env, type, user) {
  const q = new URLSearchParams({ key: env.CANVAS_BOT_KEY || '', type, minutes: String(env.CANVAS_MINUTES || 20), user });
  const path = '/api/redeem?' + q;
  const svc = [env.CANVAS, env.CANVAS_WORKER].find(b => b && typeof b.fetch === 'function');
  const r = svc ? await svc.fetch('https://canvas' + path)
    : await fetch(String(env.CANVAS_API || 'https://krav0n-canvas.tr1xergggg.workers.dev').replace(/\/+$/, '') + path);
  return r.status + ' ' + (await r.text()).slice(0, 200);
}

async function handleRedemption(env, ev) {
  const user = cleanUser(ev.redeemer && (ev.redeemer.username || ev.redeemer.channel_slug));
  const title = ev.reward && ev.reward.title;
  const kind = rewardKind(env, title);
  const info = { reward: title, kind, status: ev.status, id: ev.id };
  if (!user || !kind) { await log(env.DB, 'kick-ignored', '', user, info); return; }
  if (kind === 'pet') {
    const res = await redeemPet(env, user);
    if (res === 'HAS_PET') info.refund = await refund(env, ev.id);
    info.result = res;
  } else {
    info.result = await canvasRedeem(env, kind, user);
  }
  await log(env.DB, 'kick-' + kind, '', user, info);
}

async function kickWebhook(env, req, ctx) {
  const body = await req.text();
  if (!(await kickVerify(req, body))) return text('BAD_SIGNATURE', 401);
  const type = req.headers.get('Kick-Event-Type');
  let ev; try { ev = JSON.parse(body); } catch (e) { return text('BAD_JSON', 400); }
  if (type !== EVENT_NAME) {
    await kv(env);
    const job = statEvent(env, type, ev, req.headers.get('Kick-Event-Message-Id')).catch(e => log(env.DB, 'kick-error', '', '', { type, err: String(e && e.message || e) }));
    if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
    return text('OK');
  }
  if (ev.status === 'rejected') return text('OK');
  await kv(env);
  const id = String(ev.id || req.headers.get('Kick-Event-Message-Id'));
  const seen = await env.DB.prepare('INSERT OR IGNORE INTO kick_seen VALUES (?, ?)').bind(id, Date.now()).run();
  if (!seen.meta || !seen.meta.changes) return text('OK');              // pending → accepted sends a second event: count it once
  const job = handleRedemption(env, ev).catch(e => log(env.DB, 'kick-error', '', '', { err: String(e && e.message || e) }));
  if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
  return text('OK');
}

/* ═══════════════════ Leaderboard (watch time / gifted subs / Kicks) + live status ═══════════════════
   Filled by the same Kick webhooks. Watch time = time a viewer is active in chat while live:
   each message counts the gap since their previous one (max 5 minutes), or 1 minute for the first. */
const DAY = 864e5;
const dayOf = t => Math.floor(t / DAY);
const lbName = u => String(u || '').replace(/[<>"'`\\]/g, '').trim().slice(0, 40);
async function lbAdd(env, user, col, n) {
  user = lbName(user); if (!user || !(n > 0)) return;
  await env.DB.prepare(`INSERT INTO lb (user, day, ${col}) VALUES (?, ?, ?) ON CONFLICT(user, day) DO UPDATE SET ${col} = ${col} + excluded.${col}`).bind(user, dayOf(Date.now()), Math.round(n)).run();
}
async function statEvent(env, type, ev, msgId) {
  if (msgId) { const r = await env.DB.prepare('INSERT OR IGNORE INTO kick_seen VALUES (?, ?)').bind('m:' + msgId, Date.now()).run(); if (!r.meta || !r.meta.changes) return; }
  if (type === 'livestream.status.updated') {
    await kvSet(env, 'live', ev.is_live ? '1' : '0');
    await log(env.DB, 'kick-live', '', '', { live: !!ev.is_live, title: ev.title });
    return;
  }
  if (type === 'chat.message.sent') {
    if ((await kvGet(env, 'live')) === '0') return;            // only while live
    const user = lbName(ev.sender && ev.sender.username);
    if (!user || normUser(user) === normUser(env.OWNER_SLUG || 'krav0n')) return;
    const now = Date.now();
    const prev = await env.DB.prepare('SELECT t FROM lb_seen WHERE user = ?').bind(user.toLowerCase()).first();
    const gap = prev ? now - prev.t : 0;
    const add = prev && gap < 10 * 60e3 ? Math.min(gap, 5 * 60e3) : 60e3;
    await env.DB.prepare('INSERT OR REPLACE INTO lb_seen VALUES (?, ?)').bind(user.toLowerCase(), now).run();
    await lbAdd(env, user, 'watch', add / 1000);                 // seconds
    return;
  }
  if (type === 'channel.subscription.gifts') {
    const g = ev.gifter || {};
    if (g.is_anonymous || !g.username) return;
    await lbAdd(env, g.username, 'gifted', Array.isArray(ev.giftees) ? ev.giftees.length : 1);
    return;
  }
  if (type === 'kicks.gifted') {
    const u = ev.sender && ev.sender.username, amt = Number(ev.gift && ev.gift.amount) || 0;
    await lbAdd(env, u, 'kicks', amt);
    await log(env.DB, 'kick-kicks', '', u, { amount: amt });
  }
}
async function leaderboard(env) {
  await kv(env);
  const today = dayOf(Date.now());
  const boards = {};
  for (const col of ['watch', 'gifted', 'kicks']) {
    boards[col] = {};
    for (const [p, from] of [['week', today - 6], ['month', today - 29], ['all', 0]]) {
      const r = await env.DB.prepare(`SELECT user, SUM(${col}) AS value FROM lb WHERE day >= ? GROUP BY lower(user) HAVING value > 0 ORDER BY value DESC LIMIT 10`).bind(from).all();
      boards[col][p] = (r.results || []).map(x => ({ user: x.user, value: x.value }));
    }
  }
  const connected = !!(await kvGet(env, 'broadcaster'));
  return { connected, live: (await kvGet(env, 'live')) === '1', updated_at: Date.now(), tracking_since: Number(await kvGet(env, 'tracking_since')) || null, boards };
}
async function liveStatus(env) {
  await kv(env);
  return { connected: !!(await kvGet(env, 'broadcaster')), live: (await kvGet(env, 'live')) === '1' };
}

async function kickStatus(env, url) {
  if (!safeEq(url.searchParams.get('key'), env.ADMIN_KEY)) return json({ error: 'BAD_KEY' }, 403);
  await kv(env);
  const tok = await ownerToken(env);
  let subs = null;
  if (tok) { const r = await fetch(KICK_API + '/events/subscriptions', { headers: { Authorization: 'Bearer ' + tok } }); subs = await r.json().catch(() => r.status); }
  const lg = await env.DB.prepare("SELECT * FROM log WHERE action LIKE 'kick-%' ORDER BY t DESC LIMIT 30").all();
  return json({ connected: !!tok, broadcaster: await kvGet(env, 'broadcaster'), canvasBinding: [env.CANVAS, env.CANVAS_WORKER].some(b => b && typeof b.fetch === 'function'), canvasKey: !!env.CANVAS_BOT_KEY, subscriptions: subs, recent: lg.results || [] });
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    try {
      if (!env.DB) return text('D1 database "DB" is not bound to this worker', 500);
      await init(env.DB);
      const path = url.pathname.replace(/\/+$/, '');
      if (path === '/api/redeem') return await redeem(env, url);
      if (path === '/auth/kick/start') return await kickStart(env, url, false);
      if (path === '/auth/kick/owner') return await kickStart(env, url, true);
      if (path === '/kick/webhook' && request.method === 'POST') return await kickWebhook(env, request, ctx);
      if (path === '/kick/status') return await kickStatus(env, url);
      if (path === '/api/leaderboard') return json(await leaderboard(env));
      if (path === '/api/status') return json(await liveStatus(env));
      if (path === '/auth/kick/callback') return await kickCallback(env, request, url);
      if (path === '/api/pet' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const user = await whoIs(env, body); if (!user) return needLogin();
        const st = await getState(env, user); delete st._p;
        return json({ ...st, now: Date.now() });
      }
      if (path === '/api/adopt' && request.method === 'POST') { const body = await request.json().catch(() => ({})); const user = await whoIs(env, body); if (!user) return needLogin(); return await adopt(env, user, body); }
      if (path === '/api/act' && request.method === 'POST') { const body = await request.json().catch(() => ({})); const user = await whoIs(env, body); if (!user) return needLogin(); return await act(env, user, body); }
      if (path === '/api/aquarium') return await aquarium(env);
      if (path === '/api/admin') return await admin(env, request, url);
      if (path === '' || path === '/api/health') return json({ ok: true, service: 'krav0n-pets' });
      return json({ error: 'NOT_FOUND' }, 404);
    } catch (e) {
      return json({ error: 'SERVER', detail: String(e && e.message || e) }, 500);
    }
  }
};
