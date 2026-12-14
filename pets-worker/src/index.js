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
const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;           // no I, O, 0, 1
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
      died INTEGER DEFAULT 0, bought INTEGER, lives INTEGER DEFAULT 0, secret TEXT)`),
    db.prepare('CREATE INDEX IF NOT EXISTS pets_owner ON pets(owner)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS log (t INTEGER, action TEXT, code TEXT, owner TEXT, info TEXT)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS links (link TEXT PRIMARY KEY, code TEXT, secret TEXT, exp INTEGER)`)
  ]);
  try { await db.prepare('ALTER TABLE pets ADD COLUMN secret TEXT').run(); } catch (e) { /* already there */ }
  try { await db.prepare('ALTER TABLE pets ADD COLUMN god INTEGER DEFAULT 0').run(); } catch (e) { /* already there */ }
  ready = true;
}
async function sha(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(t)));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
const SECRET_RE = /^[A-Za-z0-9]{24,64}$/;
function randomCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', b = crypto.getRandomValues(new Uint8Array(6)); let o = ''; for (const x of b) o += A[x % A.length]; return o; }

/* The 6-letter code is public (viewers type it in the Kick reward, so others may see it).
   Only the browser that registered it holds the private secret; every pet action needs that secret. */
async function auth(env, code, secret) {
  if (!CODE_RE.test(code)) return { error: 'BAD_CODE' };
  if (!SECRET_RE.test(String(secret || ''))) return { error: 'BAD_SECRET' };
  const p = await getPet(env.DB, code);
  if (!p || p.status === 'open') return { none: true, p };
  const h = await sha(secret);
  if (!p.secret) {                                  // pet from before secrets existed / given by admin: first owner device claims it
    await env.DB.prepare('UPDATE pets SET secret = ? WHERE code = ? AND secret IS NULL').bind(h, code).run();
    p.secret = h;
  }
  if (!safeEq(p.secret, h)) return { error: 'BAD_SECRET' };
  return { p };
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
  if (!p) { await log(env.DB, 'redeem-unknown', code, user); return text('BAD_CODE'); }
  if (p.status === 'open') {
    Object.assign(p, { owner: user, status: 'egg', bought: now, lives: 1 });
    await savePet(env.DB, p);
  } else if (p) {
    simulate(p, now);
    if (p.status !== 'dead') { await savePet(env.DB, p); await log(env.DB, 'redeem-haspet', code, user); return text('HAS_PET'); }
    // the old pet died: same code gets a new egg
    Object.assign(p, { owner: user, status: 'egg', bought: now, lives: (p.lives || 0) + 1 });
    await savePet(env.DB, p);
  }
  await log(env.DB, 'redeem', code, user);
  return text('OK');
}


/* ───────────────────────── Login with Kick ─────────────────────────
   OAuth 2.1 + PKCE, only the "user:read" scope (public name + id, never the e-mail).
   Secrets (Cloudflare → Worker → Settings → Variables and Secrets):
     KICK_CLIENT_ID, KICK_CLIENT_SECRET   from kick.com/settings/developer
     AUTH_SECRET                          long random text; the canvas worker needs the SAME value
   The Kick access token is used once to read the user name and is thrown away.
   The site gets its own signed token (name + expiry), valid 30 days.                          */
const SITE = env => String(env.SITE_URL || 'https://krav0n.github.io').replace(/\/+$/, '');
const RETURN_PAGES = { pets: '/pets.html', canvas: '/canvas.html', home: '/' };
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

async function kickStart(env, url) {
  if (!env.KICK_CLIENT_ID || !env.AUTH_SECRET) return text('LOGIN_NOT_CONFIGURED', 503);
  const page = RETURN_PAGES[url.searchParams.get('return')] ? url.searchParams.get('return') : 'pets';
  const verifier = b64u(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64u(await crypto.subtle.digest('SHA-256', enc(verifier)));
  const state = b64u(crypto.getRandomValues(new Uint8Array(18)));
  const pack = b64u(enc(JSON.stringify({ v: verifier, s: state, p: page, e: Date.now() + 10 * 60e3 })));
  const cookie = pack + '.' + await hmac(env.AUTH_SECRET, 'kauth.' + pack);
  const q = new URLSearchParams({ response_type: 'code', client_id: env.KICK_CLIENT_ID, redirect_uri: url.origin + '/auth/kick/callback', scope: 'user:read', state, code_challenge: challenge, code_challenge_method: 'S256' });
  return redirect('https://id.kick.com/oauth/authorize?' + q, [COOKIE(cookie, 600)]);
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
  if (!tr.ok || !tj.access_token) return back(c.p, 'kerr=token');
  const ur = await fetch('https://api.kick.com/public/v1/users', { headers: { Authorization: 'Bearer ' + tj.access_token } });
  const uj = await ur.json().catch(() => ({}));
  const u = Array.isArray(uj.data) ? uj.data[0] : uj.data;      // the Kick token ends here: it is not stored anywhere
  const name = u && (u.name || u.username);
  if (!ur.ok || !name) return back(c.p, 'kerr=user');
  return back(c.p, 'kt=' + await signToken(env, String(name).slice(0, 40), u.user_id || u.id));
}
/* Only the Kick account that bought a pet may use it (switched on once AUTH_SECRET is set). */
async function loginGate(env, body) {
  if (!env.AUTH_SECRET) return null;
  const code = normCode(body.code);
  if (!CODE_RE.test(code)) return null;
  const p = await getPet(env.DB, code);
  if (!p || p.status === 'open' || !p.owner) return null;
  const t = await verifyToken(env, body.kt);
  if (!t) return json({ error: 'LOGIN_REQUIRED' }, 401);
  if (normUser(t.u) !== normUser(p.owner)) return json({ error: 'WRONG_USER', as: t.u }, 403);
  return null;
}

async function getState(env, code, secret) {
  const a = await auth(env, code, secret);
  if (a.error) return { error: a.error };
  if (a.none) return { status: 'none' };
  const p = a.p;
  const was = p.status;
  simulate(p, Date.now());
  if (p.status !== was || p.status === 'alive') await savePet(env.DB, p);
  if (p.status === 'dead' && was === 'alive') await log(env.DB, 'died', p.code, p.owner, { name: p.name, species: p.species });
  return { status: p.status, owner: p.owner, pet: p.status === 'egg' ? null : publicPet(p), _p: p };
}

async function act(env, body) {
  const code = normCode(body.code);
  const st = await getState(env, code, body.secret);
  if (st.error) return json({ error: st.error }, 403);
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
  if (ADMIN_ONLY.includes(body.species)) return json({ error: 'ADMIN_ONLY' }, 403);
  const a = await auth(env, code, body.secret);
  if (a.error) return json({ error: a.error }, 403);
  const p = a.p;
  if (!p || p.status !== 'egg') return json({ error: 'NO_EGG', status: p ? p.status : 'none' });
  const now = Date.now();
  hatch(p, body.species, body.name, now);
  await savePet(env.DB, p);
  await log(env.DB, 'adopt', code, p.owner, { species: p.species, name: p.name, origin: originOf(p.species) });
  return json({ ok: true, status: 'alive', owner: p.owner, pet: publicPet(p), now });
}

async function register(env, body) {
  const code = normCode(body.code), secret = String(body.secret || '');
  if (!CODE_RE.test(code) || !SECRET_RE.test(secret)) return json({ error: 'BAD_INPUT' }, 400);
  const h = await sha(secret), p = await getPet(env.DB, code);
  if (!p) {
    await env.DB.prepare("INSERT OR IGNORE INTO pets (code, owner, status, secret) VALUES (?, '', 'open', ?)").bind(code, h).run();
    const q = await getPet(env.DB, code);
    return json(q && q.secret === h ? { ok: true } : { error: 'TAKEN' });
  }
  if (!p.secret && p.status !== 'open') { await env.DB.prepare('UPDATE pets SET secret = ? WHERE code = ? AND secret IS NULL').bind(h, code).run(); return json({ ok: true, claimed: true }); }
  return json(safeEq(p.secret, h) ? { ok: true } : { error: 'TAKEN' });
}

/* "Open on another device": a one-time code, valid 10 minutes, that hands over the secret */
async function link(env, body) {
  const code = normCode(body.code), a = await auth(env, code, body.secret);
  if (a.error || a.none) return json({ error: a.error || 'NO_PET' }, 403);
  const now = Date.now();
  await env.DB.prepare('DELETE FROM links WHERE exp < ? OR code = ?').bind(now, code).run();
  let l = '';
  for (let i = 0; i < 5 && !l; i++) {
    const c = randomCode();
    const r = await env.DB.prepare('INSERT OR IGNORE INTO links VALUES (?, ?, ?, ?)').bind(c, code, String(body.secret), now + 10 * 60e3).run();
    if (r.meta && r.meta.changes) l = c;
  }
  return l ? json({ ok: true, link: l, exp: now + 10 * 60e3 }) : json({ error: 'TRY_AGAIN' }, 500);
}
async function join(env, body) {
  const l = normCode(body.link);
  if (!CODE_RE.test(l)) return json({ error: 'BAD_LINK' }, 400);
  const r = await env.DB.prepare('SELECT * FROM links WHERE link = ?').bind(l).first();
  if (!r || r.exp < Date.now()) return json({ error: 'BAD_LINK' });
  await env.DB.prepare('DELETE FROM links WHERE link = ?').bind(l).run();
  return json({ ok: true, code: r.code, secret: r.secret });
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
    return json({ pets, log: lg.results || [], botUrl: url.origin + '/api/redeem?key=' + encodeURIComponent(env.BOT_KEY || '') + '&user=%user%&code=%rawInputUrlEncoded%', now });
  }
  const code = normCode(body.code);
  let p = code ? await getPet(db, code) : null;
  if (what === 'give') {                                   // free pet (refund / giveaway)
    const user = cleanUser(body.user);
    if (!CODE_RE.test(code) || !user) return json({ error: 'BAD_INPUT' }, 400);
    if (p && p.status !== 'dead' && p.status !== 'open') return json({ error: 'HAS_PET' });
    if (p) { Object.assign(p, { owner: user, status: 'egg', bought: now, lives: (p.lives || 0) + 1 }); await savePet(db, p); }
    else await db.prepare("INSERT INTO pets (code, owner, status, bought, lives) VALUES (?, ?, 'egg', ?, 1)").bind(code, user, now).run();
    await log(db, 'admin-give', code, user);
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

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    try {
      if (!env.DB) return text('D1 database "DB" is not bound to this worker', 500);
      await init(env.DB);
      const path = url.pathname.replace(/\/+$/, '');
      if (path === '/api/redeem') return await redeem(env, url);
      if (path === '/auth/kick/start') return await kickStart(env, url);
      if (path === '/auth/kick/callback') return await kickCallback(env, request, url);
      if (path === '/api/pet' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const lg = await loginGate(env, body); if (lg) return lg;
        const st = await getState(env, normCode(body.code), body.secret); delete st._p;
        return json({ ...st, now: Date.now() }, st.error ? 403 : 200);
      }
      if (path === '/api/register' && request.method === 'POST') return await register(env, await request.json().catch(() => ({})));
      if (path === '/api/link' && request.method === 'POST') { const body = await request.json().catch(() => ({})); const lg = await loginGate(env, body); if (lg) return lg; return await link(env, body); }
      if (path === '/api/join' && request.method === 'POST') return await join(env, await request.json().catch(() => ({})));
      if (path === '/api/adopt' && request.method === 'POST') { const body = await request.json().catch(() => ({})); const lg = await loginGate(env, body); if (lg) return lg; return await adopt(env, body); }
      if (path === '/api/act' && request.method === 'POST') { const body = await request.json().catch(() => ({})); const lg = await loginGate(env, body); if (lg) return lg; return await act(env, body); }
      if (path === '/api/aquarium') return await aquarium(env);
      if (path === '/api/admin') return await admin(env, request, url);
      if (path === '' || path === '/api/health') return json({ ok: true, service: 'krav0n-pets' });
      return json({ error: 'NOT_FOUND' }, 404);
    } catch (e) {
      return json({ error: 'SERVER', detail: String(e && e.message || e) }, 500);
    }
  }
};
