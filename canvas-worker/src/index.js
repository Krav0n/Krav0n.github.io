/* ════════════════════════════════════════════════════════════════════════
   Krav0n Canvas — Cloudflare Worker + Durable Object
   A shared pixel canvas (like r/place) for the viewers, in real time over
   WebSocket, with a moderation panel for the streamer:
   - see who painted every pixel, or everyone who painted inside an area
   - timeout (5 min … 7 days) or permanent ban, by user and/or by network
   - unban (in case the wrong person was banned)
   - erase everything one user painted / clear an area
   - change the cooldown, lock the canvas
   Secrets:  ADMIN_KEY  (wrangler secret put ADMIN_KEY)
   ════════════════════════════════════════════════════════════════════════ */

// The OBS overlay and control panel pages are served by this server (not by the public website)
import OVERLAY_HTML from './obs/overlay.html';
import PANEL_HTML from './obs/panel.html';

export const W = 256;
export const H = 256;
// Pixels are stored as 0xRRGGBB — viewers can use any color they want.
export const BG = 0xffffff; // white
const MAX_COLOR = 0xffffff;
// The first version stored palette numbers; used once to convert old pixels to colors.
const OLD_PALETTE = ["#ffffff", "#d4d7d9", "#898d90", "#515252", "#2f4f4f", "#000000", "#ff99aa", "#ff8c69", "#ff0000", "#ff4500", "#ffe0c2", "#f5deb3", "#ffcc99", "#ffb470", "#e0a370", "#ffd635", "#ffa800", "#9c6926", "#8d5524", "#6d482f", "#fff8b8", "#ffd700", "#ffff00", "#7eed56", "#53fc18", "#556b2f", "#00ff7f", "#00cc78", "#00a368", "#bfefff", "#87ceeb", "#51e9f4", "#00ccc0", "#009eaa", "#00756f", "#94b3ff", "#2e9bff", "#3690ea", "#2450a4", "#0b1d51", "#6a5cff", "#493ac1", "#e4abff", "#811e9f", "#4b0082", "#c8a2c8", "#b44ac0", "#ff00ff", "#ff3881", "#de107f", "#be0039", "#6d001a"];

const DEFAULT_COOLDOWN = 5;          // seconds between pixels
const MAX_MSG_PER_10S = 60;          // per socket
const NAME_RE_BAD = /\d[\d\s\-.]{5,}\d/; // looks like a phone number

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...extra } });

function corsHeaders(req, env) {
  const origin = req.headers.get('Origin') || '';
  const ok = isAllowedOrigin(origin, env);
  return {
    'Access-Control-Allow-Origin': ok ? origin : (env.ALLOWED_ORIGIN || '*'),
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type',
    'Vary': 'Origin'
  };
}

export function isAllowedOrigin(origin, env) {
  if (!origin) return false;
  const list = String(env.ALLOWED_ORIGIN || 'https://krav0n.github.io').split(',').map(s => s.trim()).filter(Boolean);
  if (list.includes('*') || list.includes(origin)) return true;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

async function sha256hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}


/* ───── Login with Kick (token is issued by the krav0n-pets worker; same AUTH_SECRET in both) ───── */
const k64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unk64 = t => Uint8Array.from(atob(String(t).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const normKick = u => String(u || '').toLowerCase().replace(/[^a-z0-9]/g, '');
async function kickHmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return k64(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg)));
}
export async function verifyKickToken(env, tok) {
  if (!env.AUTH_SECRET) return null;
  const m = /^k1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(String(tok || ''));
  if (!m || !safeEqual(m[2], await kickHmac(env.AUTH_SECRET, 'k1.' + m[1]))) return null;
  try { const d = JSON.parse(new TextDecoder().decode(unk64(m[1]))); return d.e > Date.now() && d.u ? d : null; } catch (e) { return null; }
}

export function cleanName(raw) {
  let n = String(raw || '').normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, '').trim();
  n = n.replace(/\s+/g, ' ');
  if (n.length < 2 || n.length > 20) return null;
  if (NAME_RE_BAD.test(n)) return null;
  return n;
}

// Key used to keep nicknames unique: "Dani", "dani" and "D a n i" are the same nickname
export function nameKey(name) {
  return String(name || '').normalize('NFKC').toLowerCase().replace(/[\s._\-]+/g, '');
}
// Nicknames nobody can take except the streamer (logged in as admin)
const RESERVED_PREFIX = ['krav0n', 'kravon'];
const RESERVED = ['admin', 'administrator', 'mod', 'moderator', 'kick', 'system', 'owner', 'streamer'];

function randomKey() {
  const b = new Uint8Array(18); crypto.getRandomValues(b);
  return [...b].map(x => x.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a, b) {
  a = String(a || ''); b = String(b || '');
  if (!a || !b) return false;
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i % a.length) || 0) ^ (b.charCodeAt(i % b.length) || 0);
  return diff === 0;
}

function boardB64(board) {
  const u = new Uint8Array(board.length * 3);
  for (let i = 0; i < board.length; i++) { const c = board[i]; u[i * 3] = (c >> 16) & 255; u[i * 3 + 1] = (c >> 8) & 255; u[i * 3 + 2] = c & 255; }
  return toB64(u);
}
const isColor = (c) => Number.isInteger(c) && c >= 0 && c <= MAX_COLOR;

function toB64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

/* ─────────────────────────── Worker (router) ─────────────────────────── */
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    if (url.pathname === '/' || url.pathname === '/health') return json({ ok: true, service: 'krav0n-canvas' }, 200, cors);

    // Kick emotes proxy (used by the INFO page if the browser can't reach Kick directly)
    if (url.pathname === '/emotes') {
      const slug = String(env.KICK_SLUG || 'krav0n').toLowerCase();
      const cache = caches.default;
      const key = new Request('https://cache.krav0n/emotes/' + slug);
      let res = await cache.match(key);
      if (!res) {
        const r = await fetch('https://kick.com/emotes/' + slug, { headers: { 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0 (krav0n-canvas)' } });
        if (!r.ok) return json({ error: 'kick ' + r.status }, 502, cors);
        res = new Response(await r.text(), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=600' } });
        ctx.waitUntil(cache.put(key, res.clone()));
      }
      return new Response(res.body, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300', ...cors } });
    }

    if (url.pathname === '/ws') {
      if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'expected websocket' }, 426, cors);
      const origin = req.headers.get('Origin') || '';
      if (!isAllowedOrigin(origin, env)) return json({ error: 'origin not allowed' }, 403, cors);
      const ip = req.headers.get('CF-Connecting-IP') || '0.0.0.0';
      const ipHash = (await sha256hex((env.IP_SALT || env.ADMIN_KEY || 'krav0n') + '|' + ip)).slice(0, 16);
      const stub = env.CANVAS.get(env.CANVAS.idFromName('main'));
      const fwd = new Request(req.url, req);
      fwd.headers.set('X-Ip-Hash', ipHash);
      return stub.fetch(fwd);
    }

    // Streamer.bot (Kick channel-points shop) -> opens the canvas
    //   /api/redeem?key=KEY&type=all&user=NAME&minutes=30
    //   /api/redeem?key=KEY&type=personal&code=12345&user=NAME&minutes=30
    // Answers with plain text so Streamer.bot can read it: OK ... / BAD_CODE / BAD_KEY
    if (url.pathname === '/api/redeem') {
      const stub = env.CANVAS.get(env.CANVAS.idFromName('main'));
      const r = await stub.fetch(new Request('https://do/redeem' + url.search));
      return new Response(await r.text(), { status: r.status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
    }

    // Read-only snapshot (for a stream overlay / OBS browser source)
    if (url.pathname === '/board') {
      const stub = env.CANVAS.get(env.CANVAS.idFromName('main'));
      const r = await stub.fetch(new Request('https://do/board'));
      return new Response(r.body, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors } });
    }

    // Stream TTS + coin flip (OBS overlay & control panel)
    if (url.pathname === '/obs/panel') return html(PANEL_HTML);
    if (url.pathname === '/obs/overlay') return (await obsKeyOk(url, env)) ? html(OVERLAY_HTML) : new Response('Not found', { status: 404 });
    if (url.pathname.startsWith('/stream/')) return handleStream(req, env, url, cors, ctx);

    return json({ error: 'not found' }, 404, cors);
  }
};

/* ═══════════════════════════════ Stream TTS ═══════════════════════════════
   Replaces the kick-stream-suite program that ran on the PC:
   - /obs/panel                        → control panel (admin password)
   - /obs/overlay?k=OBS_KEY             → the OBS Browser Source (secret key, shown in the panel)
   - /stream/tts?k=OBS_KEY&v=male|female&t=TEXT → mp3 (Microsoft Avri / Hila, the same
     voices as before; falls back to Google's Hebrew voice if Microsoft refuses)
   - /stream/pusher                    → Kick's current chat (Pusher) key
   - /stream/channel                   → chatroom id of the channel (backup for the overlay)
   - /stream/ws?role=overlay&k=OBS_KEY → the OBS overlay listens here
   - /stream/ws?role=panel&key=ADMIN   → the control panel (TTS users, mods, tests)
   ═════════════════════════════════════════════════════════════════════════ */
const EDGE_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
/* Voices that can read Hebrew. avri / hila are the Hebrew voices; the "Multilingual" ones are newer,
   more natural voices that speak Hebrew too (with a slight accent). Choose with the Worker variables
   TTS_MALE / TTS_FEMALE (e.g. TTS_MALE = andrew). Listen first: /stream/sample?v=andrew            */
const VOICE_OPTIONS = {
  avri: ['he-IL', 'AvriNeural', 'male'], hila: ['he-IL', 'HilaNeural', 'female'],
  andrew: ['en-US', 'AndrewMultilingualNeural', 'male'], brian: ['en-US', 'BrianMultilingualNeural', 'male'],
  william: ['en-AU', 'WilliamMultilingualNeural', 'male'], florian: ['de-DE', 'FlorianMultilingualNeural', 'male'],
  remy: ['fr-FR', 'RemyMultilingualNeural', 'male'], giuseppe: ['it-IT', 'GiuseppeMultilingualNeural', 'male'],
  ava: ['en-US', 'AvaMultilingualNeural', 'female'], emma: ['en-US', 'EmmaMultilingualNeural', 'female'],
  seraphina: ['de-DE', 'SeraphinaMultilingualNeural', 'female'], vivienne: ['fr-FR', 'VivienneMultilingualNeural', 'female'],
  thalita: ['pt-BR', 'ThalitaMultilingualNeural', 'female']
};
const voiceFull = id => { const v = VOICE_OPTIONS[id] || VOICE_OPTIONS.avri; return 'Microsoft Server Speech Text to Speech Voice (' + v[0] + ', ' + v[1] + ')'; };
function voiceIdFor(env, gender) {
  const want = String((gender === 'female' ? env.TTS_FEMALE : env.TTS_MALE) || '').toLowerCase().trim();
  return VOICE_OPTIONS[want] ? want : (gender === 'female' ? 'hila' : 'avri');
}
const EDGE_VOICES = {
  male: voiceFull('avri'),
  female: voiceFull('hila')
};
const TTS_MAX_CHARS = 300;
const KICK_PUSHER_FALLBACK = { key: '34bf7a0ff419a2a775b9', cluster: 'us2' };

// Secret key for the OBS overlay. Made from ADMIN_KEY, so there is nothing extra to set up;
// changing ADMIN_KEY also changes this key.
async function obsKey(env) {
  if (!env.ADMIN_KEY) return '';
  return (await hmacHex(env.ADMIN_KEY, 'krav0n-obs-overlay')).slice(0, 24);
}
async function obsKeyOk(url, env) {
  const k = url.searchParams.get('k') || '';
  const real = await obsKey(env);
  return !!real && safeEqual(k, real);
}
async function hmacHex(key, text) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}
// Simple per-IP limit for new voices (cached voices don't count)
const ttsHits = new Map();
function ttsRateOk(req) {
  const ip = req.headers.get('CF-Connecting-IP') || '0';
  const now = Date.now();
  const list = (ttsHits.get(ip) || []).filter(t => now - t < 60000);
  if (list.length >= 40) { ttsHits.set(ip, list); return false; }
  list.push(now); ttsHits.set(ip, list);
  if (ttsHits.size > 2000) ttsHits.clear();
  return true;
}
const html = (body) => new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY' } });

function xmlEscape(s) {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
}

/* Sec-MS-GEC v2 token for Microsoft's Read Aloud voices.
   Line-by-line port of edge_tts/drm.py (edge-tts 7.3.1), checked against it. */
const DRM = (() => {
  const M = 0xFFFFFFFFn;
  const big = (a) => a.map(BigInt);
  const SHA_INITIAL = big([0x6A09E667, 0xBB67AE85, 0x3C6EF372, 0xA54FF53A, 0x510E527F, 0x9B05688C, 0x1F83D9AB, 0x5BE0CD19]);
  const SHA_STATE = big([0xFD9FBEA2, 0x91243CE7, 0xBE499094, 0xCD2E1E0A, 0x6C006F49, 0x04BD35AB, 0xFEB0A7E4, 0x03EFFBD2]);
  const SHA_SCHEDULE = big([0xEB24BF9E, 0x1558691F, 0xA0C09EE2, 0x0CFA32BA, 0xA622EE8C, 0xD1DD9491, 0xC0DD25A0, 0xF9E70AB6, 0xF0C31573, 0x7058CE4E, 0x7188E606, 0x00E5AB33, 0xD258B060, 0x72766564]);
  const RC = big([0x428A2F98, 0x71374491, 0xB5C0FBCF, 0xE9B5DBA5, 0x3956C25B, 0x59F111F1, 0x923F82A4, 0xAB1C5ED5, 0xD807AA98, 0x12835B01, 0x243185BE, 0x550C7DC3, 0x72BE5D74, 0x80DEB1FE, 0x9BDC06A7, 0xC19BF174, 0xE49B69C1, 0xEFBE4786, 0x0FC19DC6, 0x240CA1CC, 0x2DE92C6F, 0x4A7484AA, 0x5CB0A9DC, 0x76F988DA, 0x983E5152, 0xA831C66D, 0xB00327C8, 0xBF597FC7, 0xC6E00BF3, 0xD5A79147, 0x06CA6351, 0x14292967, 0x27B70A85, 0x2E1B2138, 0x4D2C6DFC, 0x53380D13, 0x650A7354, 0x766A0ABB, 0x81C2C92E, 0x92722C85, 0xA2BFE8A1, 0xA81A664B, 0xC24B8B70, 0xC76C51A3, 0xD192E819, 0xD6990624, 0xF40E3585, 0x106AA070, 0x19A4C116, 0x1E376C08, 0x2748774C, 0x34B0BCB5, 0x391C0CB3, 0x4ED8AA4A, 0x5B9CCA4F, 0x682E6FF3, 0x748F82EE, 0x78A5636F, 0x84C87814, 0x8CC70208, 0x90BEFFFA, 0xA4506CEB, 0xBEF9A3F7, 0xC67178F2]);
  const ADJ = 0xC9DC06A7n;
  const BLOCK_RC = RC.slice(0, 14).concat([ADJ], RC.slice(15));
  const SIG0_ADJ = 0x059C0B80n, SIG1_ADJ = 0x000B92C0n;
  const CS64 = [[0xE82E91B1, 0xB32700D0], [0x44DE24C6, 0x88DFF51D], [0x3BEB65BC, 0x29514038], [0xC89C5933, 0xB328CBDF], [0x8D1EC211, 0xD405B4D5], [0x314EF5D5, 0x26E55F3C], [0xE92491B1, 0x607801C6], [0xF0A5B9D5, 0x82B2C1FB], [0x06064CF3, 0xFA51A3DA], [0xDA79FA60, 0x207CC464], [0xBED20560, 0x3C3C74F3], [0x89F9C9F8, 0xD2D14B61], [0x35FA38C6, 0xBB04A2C1], [0xCB49E3C6, 0xC5626167]].map(p => p.map(BigInt));
  const CS64_FACTOR = 0x82893933n, CS64_ADJ0 = 0xF2F90B1An, CS64_ADJ1 = 0x0B1A0000n;

  const rotr = (x, n) => ((x >> n) | (x << (32n - n))) & M;
  const rol16 = (x) => { x &= M; return ((x << 16n) | (x >> 16n)) & M; };
  const sigma0 = (x) => (rotr(x, 7n) ^ rotr(x, 18n) ^ (x >> 3n)) & M;
  const sigma1 = (x) => (rotr(x, 17n) ^ rotr(x, 19n) ^ (x >> 10n)) & M;

  function rounds(state, w, first = 0) {
    let [a, b, c, d, e, f, g, h] = state;
    const K = first === 14 ? BLOCK_RC : RC;
    for (let i = first; i < 64; i++) {
      const t1 = (h + (rotr(e, 6n) ^ rotr(e, 11n) ^ rotr(e, 25n)) + (g ^ (e & (f ^ g))) + K[i] + w[i]) & M;
      const t2 = ((rotr(a, 2n) ^ rotr(a, 13n) ^ rotr(a, 22n)) + ((a & b) | (c & (a | b)))) & M;
      h = g; g = f; f = e; e = (d + t1) & M; d = c; c = b; b = a; a = (t1 + t2) & M;
    }
    return [a, b, c, d, e, f, g, h];
  }
  function expand(w, from = 16) {
    for (let i = from; i < 64; i++) w.push((sigma1(w[i - 2]) + w[i - 7] + sigma0(w[i - 15]) + w[i - 16]) & M);
  }
  function beWord(bytes, o, n) { let v = 0n; for (let i = 0; i < n; i++) v = (v << 8n) | BigInt(bytes[o + i] || 0); return v; }

  function shaInit(d7) {
    const w = new Array(14).fill(0n);
    w.push(beWord(d7, 0, 3)); w.push(beWord(d7, 3, 4));
    for (let i = 16; i < 30; i++) {
      let v = SHA_SCHEDULE[i - 16];
      if (i - 2 >= 14) v += i === 16 ? (sigma1(w[i - 2]) ^ SIG1_ADJ) : sigma1(w[i - 2]);
      if (i - 7 >= 14) v += w[i - 7];
      if (i - 15 >= 14) v += i === 29 ? (sigma0(w[i - 15]) ^ SIG0_ADJ) : sigma0(w[i - 15]);
      w.push(v & M);
    }
    w.push((sigma1(w[28]) + w[23] + sigma0(w[15]) + w[14] + ADJ - RC[14]) & M);
    expand(w, 31);
    const work = rounds(SHA_STATE, w, 14);
    return SHA_INITIAL.map((x, i) => (x + work[i]) & M);
  }

  function shaDigest(data) {
    const length = 57 + data.length;
    const padLen = (((55 - length) % 64) + 64) % 64;
    const tail = [...data.slice(7), 0x80, ...new Array(padLen).fill(0)];
    let bits = BigInt(length * 8);
    const lenBytes = []; for (let i = 7; i >= 0; i--) lenBytes.push(Number((bits >> BigInt(i * 8)) & 0xFFn));
    const padded = tail.concat(lenBytes);
    let state = shaInit(data.slice(0, 7));
    for (let o = 0; o < padded.length; o += 64) {
      const w = []; for (let i = 0; i < 16; i++) w.push(beWord(padded, o + i * 4, 4));
      expand(w);
      const work = rounds(state, w);
      state = state.map((x, i) => (x + work[i]) & M);
    }
    const out = []; state.forEach(x => { for (let i = 3; i >= 0; i--) out.push(Number((x >> BigInt(i * 8)) & 0xFFn)); });
    return out;
  }

  function wordsLe4Even(bytes) {
    const p = bytes.concat(new Array((4 - bytes.length % 4) % 4).fill(0));
    const w = []; for (let o = 0; o < p.length; o += 4) w.push(BigInt(p[o]) | (BigInt(p[o + 1]) << 8n) | (BigInt(p[o + 2]) << 16n) | (BigInt(p[o + 3]) << 24n));
    if (w.length % 2) w.push(0n);
    return w;
  }

  function cs64(data, digest) {
    let keyA = BigInt(digest[0]) | (BigInt(digest[1]) << 8n) | (BigInt(digest[2]) << 16n) | (BigInt(digest[3]) << 24n);
    let keyB = BigInt(digest[4]) | (BigInt(digest[5]) << 8n) | (BigInt(digest[6]) << 16n) | (BigInt(digest[7]) << 24n);
    keyA |= 1n; keyB |= 1n;
    const factors = [(keyA * CS64_FACTOR) & M, (keyB * CS64_FACTOR) & M];
    const terms = CS64.map(([c], i) => (c * factors[i % 2]) & M);
    const offsets = CS64.map(([, o]) => o);
    wordsLe4Even([0].concat(data)).forEach((word, i) => {
      let term = word * (i % 2 === 0 ? keyA : keyB);
      let off = rol16(word) * (i % 2 === 0 ? 0xEF0569FBn : 0xC31713DBn);
      if (i === 0) { term += CS64_ADJ0 * factors[0]; off += CS64_ADJ1; }
      terms.push(term & M); offsets.push(off & M);
    });
    let swapAcc = 0n, swapLast = 0n, state = 0n, acc = 0n;
    for (let i = 0; i < terms.length; i += 2) {
      const x = terms[i], y = terms[i + 1];
      let t = rol16((offsets[i] + x) & M);
      let q = (t * 0x76F50F34n) & M;
      swapAcc += (rol16(q) * 0xC3EFEA97n + q) & M;
      t = rol16((offsets[i + 1] + y) & M);
      q = (t * 0x1881CE3Cn) & M;
      swapLast = (rol16(q) * 0x35BD1EC9n + q) & M;
      swapAcc = (swapAcc + swapLast) & M;
      state = (state * keyA + x) & M;
      state = (rol16(state) * 0xCF98B111n) & M;
      state = (rol16(state) * 0x87085B9Fn) & M;
      state = (rol16(state) * 0x12CEB96Dn) & M;
      state = (rol16(state) * 0x257E1D83n) & M;
      acc += state;
      t = (state * keyB + y) & M;
      t = (rol16(t) * 0xA27416F5n) & M;
      t = (rol16(t) * 0xD38396FFn) & M;
      state = (rol16((rol16(t) * 0x7C932B89n) & M) * 0xBFA49F69n) & M;
      acc = (acc + state) & M;
    }
    return [swapLast ^ state, swapAcc ^ acc];
  }

  const hex = (bytes) => bytes.map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const le32 = (v) => [0, 1, 2, 3].map(i => Number((v >> BigInt(i * 8)) & 0xFFn));
  let cache = { ticks: '', token: '' };

  return function secMsGec(token, unixSeconds) {
    let t = (unixSeconds == null ? Date.now() / 1000 : unixSeconds) + 11644473600;
    t -= t % 300;
    const ticks = BigInt(t * (1e9 / 100)).toString();      // same double maths as Python's f"{ticks:.0f}"
    if (cache.ticks === ticks) return cache.token;
    const data = [...new TextEncoder().encode(ticks + token)];
    const digest = shaDigest(data);
    const [c0, c1] = cs64(data, digest);
    const out = hex(le32(c0).concat(le32(c1))) + '-' + hex(digest);
    cache = { ticks, token: out };
    return out;
  };
})();

async function edgeTTS(text, voiceName, env) {
  // same values as edge-tts 7.3.1 (the version that works on the PC)
  const chromium = env.EDGE_CHROMIUM || '143.0.3650.75';
  const major = chromium.split('.')[0];
  const gec = DRM(EDGE_TOKEN);
  const connId = crypto.randomUUID().replace(/-/g, '');
  const muid = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const url = 'https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=' + EDGE_TOKEN +
    '&ConnectionId=' + connId + '&Sec-MS-GEC=' + gec + '&Sec-MS-GEC-Version=2-' + chromium;
  const res = await fetch(url, {
    headers: {
      Upgrade: 'websocket',
      Origin: 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + major + '.0.0.0 Safari/537.36 Edg/' + major + '.0.0.0',
      Pragma: 'no-cache', 'Cache-Control': 'no-cache', 'Accept-Language': 'en-US,en;q=0.9', 'Accept-Encoding': 'gzip, deflate, br, zstd',
      Cookie: 'muid=' + muid + ';'
    }
  });
  const ws = res.webSocket;
  if (!ws) throw new Error('edge: no websocket (' + res.status + ')');
  ws.accept();
  // same date format edge-tts sends: "Tue Nov 24 2026 10:00:00 GMT+0000 (Coordinated Universal Time)"
  const d = new Date(), D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const p2 = (n) => String(n).padStart(2, '0');
  const stamp = D[d.getUTCDay()] + ' ' + M[d.getUTCMonth()] + ' ' + p2(d.getUTCDate()) + ' ' + d.getUTCFullYear() + ' ' +
    p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()) + ':' + p2(d.getUTCSeconds()) + ' GMT+0000 (Coordinated Universal Time)';
  const parts = [];
  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { try { ws.close(); } catch (e) {} reject(new Error('edge: timeout')); }, 9000);
    const done = (err) => {
      clearTimeout(timer);
      try { ws.close(); } catch (e) {}
      if (err) return reject(err);
      const len = parts.reduce((n, p) => n + p.length, 0);
      if (!len) return reject(new Error('edge: no audio'));
      const out = new Uint8Array(len); let o = 0;
      parts.forEach(p => { out.set(p, o); o += p.length; });
      resolve(out);
    };
    ws.addEventListener('message', (ev) => {
      if (typeof ev.data === 'string') {
        if (ev.data.includes('Path:turn.end')) done();
        return;
      }
      const b = new Uint8Array(ev.data);
      if (b.length < 2) return;
      const hl = (b[0] << 8) | b[1];
      const head = new TextDecoder().decode(b.subarray(2, 2 + hl));
      if (head.includes('Path:audio')) parts.push(b.slice(2 + hl));
    });
    ws.addEventListener('close', () => done(parts.length ? null : new Error('edge: closed')));
    ws.addEventListener('error', () => done(new Error('edge: socket error')));
    ws.send('X-Timestamp:' + stamp + '\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n' +
      '{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"true","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n');
    ws.send('X-RequestId:' + crypto.randomUUID().replace(/-/g, '') + '\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:' + stamp + 'Z\r\nPath:ssml\r\n\r\n' +
      "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'><voice name='" + voiceName + "'>" +
      "<prosody pitch='+0Hz' rate='+0%' volume='+0%'>" + (/Multilingual/.test(voiceName) ? "<lang xml:lang='he-IL'>" + xmlEscape(text) + '</lang>' : xmlEscape(text)) + '</prosody></voice></speak>');
  });
}

// Google's free Hebrew voice (one voice only), split into ≤190-character pieces
async function googleTTS(text) {
  const words = text.split(' '), chunks = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > 190) { if (cur) chunks.push(cur); cur = w.slice(0, 190); }
    else cur = (cur + ' ' + w).trim();
  }
  if (cur) chunks.push(cur);
  const bufs = [];
  for (let i = 0; i < chunks.length; i++) {
    const u = 'https://translate.google.com/translate_tts?ie=UTF-8&tl=iw&client=tw-ob&total=' + chunks.length + '&idx=' + i +
      '&textlen=' + chunks[i].length + '&q=' + encodeURIComponent(chunks[i]);
    const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://translate.google.com/' } });
    if (!r.ok) throw new Error('google ' + r.status);
    bufs.push(new Uint8Array(await r.arrayBuffer()));
  }
  const len = bufs.reduce((n, b) => n + b.length, 0), out = new Uint8Array(len); let o = 0;
  bufs.forEach(b => { out.set(b, o); o += b.length; });
  return out;
}

function cleanTtsText(t) {
  return String(t || '').normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, TTS_MAX_CHARS);
}

async function handleStream(req, env, url, cors, ctx) {
  const route = url.pathname.slice(7); // after "/stream"

  if (route === '/tts') {
    if (!(await obsKeyOk(url, env))) return json({ error: 'forbidden' }, 403, cors);
    const gender = url.searchParams.get('v') === 'female' ? 'female' : 'male';
    const text = cleanTtsText(url.searchParams.get('t'));
    if (!text) return json({ error: 'empty' }, 400, cors);
    const cache = caches.default;
    const vid = voiceIdFor(env, gender);
    const key = new Request('https://cache.krav0n/tts3/' + vid + '/' + (await sha256hex(text)));
    let hit = await cache.match(key);
    if (hit) return new Response(hit.body, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=86400', 'x-tts': hit.headers.get('x-tts') || 'edge', 'access-control-expose-headers': 'x-tts', ...cors } });
    if (!ttsRateOk(req)) return json({ error: 'too many' }, 429, cors);
    let audio = null, source = 'edge';
    try { audio = await edgeTTS(text, voiceFull(vid), env); }
    catch (e) {
      console.log('edge tts failed:', e.message);
      source = 'google';
      try { audio = await googleTTS(text); } catch (e2) { console.log('google tts failed:', e2.message); }
    }
    if (!audio) return json({ error: 'tts failed' }, 502, cors);
    const res = new Response(audio, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=86400', 'x-tts': source } });
    ctx.waitUntil(cache.put(key, res.clone()));
    return new Response(res.body, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=86400', 'x-tts': source, 'access-control-expose-headers': 'x-tts', ...cors } });
  }

  // Voice samples to choose from (fixed sentence, so it can't be used as a free TTS): /stream/sample?v=andrew
  if (route === '/sample') {
    const id = String(url.searchParams.get('v') || '').toLowerCase();
    if (!VOICE_OPTIONS[id]) return json({ voices: Object.keys(VOICE_OPTIONS), male: voiceIdFor(env, 'male'), female: voiceIdFor(env, 'female') }, 200, cors);
    const cache = caches.default, key = new Request('https://cache.krav0n/sample2/' + id);
    const hit = await cache.match(key);
    if (hit) return new Response(hit.body, { headers: { 'content-type': 'audio/mpeg', ...cors } });
    let audio;
    try { audio = await edgeTTS('היי חברים, ברוכים הבאים ללייב! תודה רבה על הסאב, אתם מדהימים. מה שלומכם היום?', voiceFull(id), env); }
    catch (e) { return json({ error: e.message }, 502, cors); }
    const res = new Response(audio, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=86400' } });
    ctx.waitUntil(cache.put(key, res.clone()));
    return new Response(res.body, { headers: { 'content-type': 'audio/mpeg', ...cors } });
  }

  // Quick health check of the voices (no secret needed, no audio returned): /stream/voice-check
  if (route === '/voice-check') {
    const cache = caches.default, key = new Request('https://cache.krav0n/voice-check');
    const hit = await cache.match(key);
    if (hit) return new Response(hit.body, { headers: { 'content-type': 'application/json', ...cors } });
    const out = { at: new Date().toISOString() };
    try { const a = await edgeTTS('בדיקה', EDGE_VOICES.male, env); out.microsoft = 'ok (' + a.length + ' bytes)'; }
    catch (e) { out.microsoft = 'error: ' + e.message; }
    const res = json(out, 200, { 'cache-control': 'public, max-age=60' });
    ctx.waitUntil(cache.put(key, res.clone()));
    return new Response(res.body, { headers: { 'content-type': 'application/json', ...cors } });
  }

  if (route === '/pusher') {
    let creds = null;
    try {
      const r = await fetch('https://web.kick.com/api/v1/realtime/connection', {
        method: 'POST',
        headers: { 'content-type': 'application/json', Origin: 'https://kick.com', Referer: 'https://kick.com/', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36' },
        body: JSON.stringify({ client: { id: crypto.randomUUID(), type: 'web' }, capabilities: { accepted_providers: [{ provider: 'pusher' }] } })
      });
      if (r.ok) creds = findPusher(await r.json());
    } catch (e) {}
    return json(creds || KICK_PUSHER_FALLBACK, 200, { 'cache-control': 'public, max-age=300', ...cors });
  }

  if (route === '/channel') {
    const slug = String(url.searchParams.get('slug') || env.KICK_SLUG || 'krav0n').toLowerCase().replace(/[^a-z0-9_-]/g, '');
    try {
      const r = await fetch('https://kick.com/api/v2/channels/' + slug, { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (krav0n-stream)' } });
      if (!r.ok) return json({ error: 'kick ' + r.status }, 502, cors);
      const d = await r.json();
      return json({ chatroomId: d.chatroom && d.chatroom.id, channelId: d.id, slug: d.slug }, 200, { 'cache-control': 'public, max-age=3600', ...cors });
    } catch (e) { return json({ error: 'kick unreachable' }, 502, cors); }
  }

  if (route === '/ws') {
    if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'expected websocket' }, 426, cors);
    const role = url.searchParams.get('role') === 'panel' ? 'panel' : 'overlay';
    if (role === 'panel' && (!env.ADMIN_KEY || !safeEqual(url.searchParams.get('key'), env.ADMIN_KEY))) return json({ error: 'forbidden' }, 403, cors);
    if (role === 'overlay' && !(await obsKeyOk(url, env))) return json({ error: 'forbidden' }, 403, cors);
    const stub = env.STREAM.get(env.STREAM.idFromName('main'));
    const fwd = new Request('https://do/ws', req);
    fwd.headers.set('X-Role', role);
    if (role === 'panel') fwd.headers.set('X-Obs-Key', await obsKey(env));
    return stub.fetch(fwd);
  }
  return json({ error: 'not found' }, 404, cors);
}

function findPusher(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 6) return null;
  const key = obj.app_key || obj.appKey || obj.key, cluster = obj.cluster;
  if (typeof key === 'string' && /^[a-f0-9]{16,40}$/.test(key) && typeof cluster === 'string' && /^[a-z0-9-]{1,20}$/.test(cluster)) return { key, cluster };
  for (const v of Object.values(obj)) { const r = findPusher(v, depth + 1); if (r) return r; }
  return null;
}

const STREAM_DEFAULTS = {
  channel: 'krav0n',
  ttsEnabled: true,
  ttsUsers: ['Laviehoyo', 'Krav0n', 'SchweppeS_9'],
  mods: [],
  betCommand: '!e'
};

// Settings + a relay between the control panel and the OBS overlay (hibernating WebSockets: free when idle)
export class StreamRoom {
  constructor(state, env) {
    this.state = state;
    this.sql = state.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)`);
  }
  get config() {
    const row = this.sql.exec(`SELECT v FROM kv WHERE k = 'config'`).toArray()[0];
    let c = {};
    try { c = row ? JSON.parse(row.v) : {}; } catch (e) {}
    return { ...STREAM_DEFAULTS, ...c };
  }
  saveConfig(c) {
    this.sql.exec(`INSERT INTO kv (k, v) VALUES ('config', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`, JSON.stringify(c));
  }
  sockets(role) { return this.state.getWebSockets(role); }
  send(ws, obj) { try { ws.send(JSON.stringify(obj)); } catch (e) {} }
  broadcast(role, obj) { const m = JSON.stringify(obj); for (const ws of this.sockets(role)) { try { ws.send(m); } catch (e) {} } }
  presence() { this.broadcast('panel', { t: 'overlays', n: this.sockets('overlay').length }); }

  async fetch(req) {
    const role = req.headers.get('X-Role') === 'panel' ? 'panel' : 'overlay';
    const [client, server] = Object.values(new WebSocketPair());
    this.state.acceptWebSocket(server, [role]);
    this.send(server, { t: 'config', config: this.config });
    if (role === 'panel') {
      this.send(server, { t: 'obs', k: req.headers.get('X-Obs-Key') || '' });
      this.send(server, { t: 'overlays', n: this.sockets('overlay').length });
      for (const o of this.sockets('overlay')) {
        let att = null; try { att = o.deserializeAttachment(); } catch (e) {}
        if (att && att.status) this.send(server, { t: 'status', status: att.status });
      }
    }
    else this.presence();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 4000) return;
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    const role = this.state.getTags(ws)[0];
    if (role === 'overlay') {
      // remember the overlay's last chat status for panels that open later
      if (m.t === 'status' && m.status) { try { ws.serializeAttachment({ status: m.status }); } catch (e) {} }
      // chat lines and status go to the panel so the streamer can see them
      if (m.t === 'chat' || m.t === 'status' || m.t === 'tts' || m.t === 'deleted') this.broadcast('panel', m);
      return;
    }
    // ── panel ──
    if (m.t === 'config' && m.config && typeof m.config === 'object') {
      const c = this.config, n = m.config;
      const list = (a) => Array.isArray(a) ? [...new Set(a.map(x => String(x).trim().replace(/^@/, '')).filter(x => /^[A-Za-z0-9_.-]{2,25}$/.test(x)))].slice(0, 100) : undefined;
      if (typeof n.ttsEnabled === 'boolean') c.ttsEnabled = n.ttsEnabled;
      if (list(n.ttsUsers)) c.ttsUsers = list(n.ttsUsers);
      if (list(n.mods)) c.mods = list(n.mods);
      if (typeof n.channel === 'string' && /^[A-Za-z0-9_-]{2,25}$/.test(n.channel.trim())) c.channel = n.channel.trim().toLowerCase();
      if (typeof n.betCommand === 'string' && /^!\S{1,15}$/.test(n.betCommand.trim())) c.betCommand = n.betCommand.trim().toLowerCase();
      this.saveConfig(c);
      this.broadcast('panel', { t: 'config', config: c });
      this.broadcast('overlay', { t: 'config', config: c });
      return;
    }
    if (m.t === 'cmd' && ['test_tts', 'flip', 'simulate', 'delete_last', 'stop'].includes(m.cmd)) {
      this.broadcast('overlay', { t: 'cmd', cmd: m.cmd, data: m.data || {} });
    }
  }
  async webSocketClose(ws) { try { ws.close(); } catch (e) {} if (this.state.getTags(ws)[0] === 'overlay') this.presence(); }
  async webSocketError(ws) { if (this.state.getTags(ws)[0] === 'overlay') this.presence(); }
}

/* ─────────────────────────── Durable Object ─────────────────────────── */
export class CanvasRoom {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.sql = state.storage.sql;
    this.board = new Uint32Array(W * H).fill(BG);
    this.owner = new Uint32Array(W * H);    // user number per pixel (0 = nobody)
    this.users = new Map();                 // n -> user row
    this.byUid = new Map();                 // uid -> n
    this.byName = new Map();                // nameKey -> n (nicknames are unique and permanent)
    this.bans = new Map();                  // key -> ban row
    this.last = new Map();                  // 'u:uid' / 'ip:hash' -> last place ms
    this.settings = { cooldown: DEFAULT_COOLDOWN, locked: 0, gate: 1, openUntil: 0 };
    this.meta = {};                         // text settings: botKey, openBy
    this.grants = new Map();                // n -> { until, kick } personal drawing time bought in the Kick shop
    this.byCode = new Map();                // personal code -> n
    this.byKick = new Map();                // normalised Kick name -> n (users who logged in with Kick)
    this.onlineTimer = 0;

    state.blockConcurrencyWhile(async () => this.load());
  }

  load() {
    const s = this.sql;
    s.exec(`CREATE TABLE IF NOT EXISTS pixels (i INTEGER PRIMARY KEY, c INTEGER NOT NULL, u INTEGER NOT NULL, t INTEGER NOT NULL)`);
    s.exec(`CREATE TABLE IF NOT EXISTS users (n INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT UNIQUE NOT NULL, name TEXT NOT NULL, ip TEXT NOT NULL, placed INTEGER NOT NULL DEFAULT 0, first INTEGER NOT NULL, last INTEGER NOT NULL)`);
    s.exec(`CREATE TABLE IF NOT EXISTS bans (key TEXT PRIMARY KEY, kind TEXT NOT NULL, until INTEGER NOT NULL, n INTEGER, name TEXT, reason TEXT, at INTEGER NOT NULL)`);
    s.exec(`CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)`);
    s.exec(`CREATE TABLE IF NOT EXISTS log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, action TEXT NOT NULL, detail TEXT)`);
    s.exec(`CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)`);
    s.exec(`CREATE TABLE IF NOT EXISTS grants (n INTEGER PRIMARY KEY, until INTEGER NOT NULL, kick TEXT)`);
    try { s.exec(`ALTER TABLE users ADD COLUMN code TEXT`); } catch (e) { /* already there */ }
    try { s.exec(`ALTER TABLE users ADD COLUMN kk TEXT`); } catch (e) { /* already there */ }
    s.exec(`CREATE TABLE IF NOT EXISTS pgrants (kk TEXT PRIMARY KEY, minutes INTEGER NOT NULL, at INTEGER NOT NULL, kick TEXT)`);

    // one-time upgrade: palette numbers -> real colors
    const fmt = s.exec(`SELECT v FROM settings WHERE k = 'fmt'`).toArray()[0];
    if (!fmt) {
      for (const r of s.exec(`SELECT i, c FROM pixels`).toArray()) {
        const hex = OLD_PALETTE[r.c] || '#ffffff';
        s.exec(`UPDATE pixels SET c = ? WHERE i = ?`, parseInt(hex.slice(1), 16), r.i);
      }
      s.exec(`INSERT INTO settings (k, v) VALUES ('fmt', 'rgb') ON CONFLICT(k) DO UPDATE SET v = 'rgb'`);
    }
    // one-time upgrade when the canvas size changes: move every pixel to its new place (same x, y)
    const sizeRow = s.exec(`SELECT v FROM settings WHERE k = 'size'`).toArray()[0];
    const oldW = sizeRow ? Number(sizeRow.v) : 128;
    if (oldW !== W) {
      const rows = s.exec(`SELECT i FROM pixels ORDER BY i ${W > oldW ? 'DESC' : 'ASC'}`).toArray();
      for (const r of rows) {
        const x = r.i % oldW, y = Math.floor(r.i / oldW);
        if (x >= W || y >= H) s.exec(`DELETE FROM pixels WHERE i = ?`, r.i);
        else s.exec(`UPDATE pixels SET i = ? WHERE i = ?`, y * W + x, r.i);
      }
      s.exec(`INSERT INTO settings (k, v) VALUES ('size', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`, String(W));
    }
    for (const r of s.exec(`SELECT i, c, u FROM pixels`)) {
      if (r.i >= 0 && r.i < W * H) { this.board[r.i] = r.c; this.owner[r.i] = r.u; }
    }
    for (const r of s.exec(`SELECT * FROM users`)) { this.users.set(r.n, r); this.byUid.set(r.uid, r.n); if (r.name) this.byName.set(nameKey(r.name), r.n); if (r.code) this.byCode.set(r.code, r.n); if (r.kk) this.byKick.set(r.kk, r.n); }
    for (const u of this.users.values()) if (!u.code) { u.code = this.newCode(); s.exec(`UPDATE users SET code = ? WHERE n = ?`, u.code, u.n); this.byCode.set(u.code, u.n); }
    for (const r of s.exec(`SELECT k, v FROM meta`)) this.meta[r.k] = r.v;
    if (!this.meta.botKey) this.setMeta('botKey', randomKey());
    if (!this.meta.modKey) this.setMeta('modKey', randomKey().slice(0, 16));
    for (const r of s.exec(`SELECT * FROM grants`)) if (r.until > Date.now()) this.grants.set(r.n, { until: r.until, kick: r.kick || '' });
    s.exec(`DELETE FROM grants WHERE until < ?`, Date.now());
    const now = Date.now();
    for (const r of s.exec(`SELECT * FROM bans`)) {
      if (r.until && r.until < now) continue;
      this.bans.set(r.key, r);
    }
    s.exec(`DELETE FROM bans WHERE until > 0 AND until < ?`, now);
    for (const r of s.exec(`SELECT k, v FROM settings`)) if (r.k !== 'fmt' && r.k !== 'size') this.settings[r.k] = Number(r.v);
    if (this.settings.gate == null || isNaN(this.settings.gate)) this.settings.gate = 1;
  }

  setMeta(k, v) {
    this.meta[k] = v;
    this.sql.exec(`INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`, k, String(v));
  }
  kickMods() {   // a new mod key logs every moderator out
    for (const ws of this.state.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a && a.role === 'mod') { a.admin = false; a.role = null; ws.serializeAttachment(a); this.send(ws, { t: 'auth', ok: false, revoked: true }); }
    }
  }
  newCode() {
    for (;;) { const c = String(10000 + Math.floor(Math.random() * 90000)); if (!this.byCode.has(c)) return c; }
  }
  grantUntil(n) {
    const g = n && this.grants.get(n);
    if (!g) return 0;
    if (g.until <= Date.now()) { this.grants.delete(n); this.sql.exec(`DELETE FROM grants WHERE n = ?`, n); return 0; }
    return g.until;
  }
  openState() { return { gate: !!this.settings.gate, openUntil: this.settings.openUntil > Date.now() ? this.settings.openUntil : 0, openBy: this.meta.openBy || '' }; }
  canDraw(a) {
    if (a.admin) return true;
    if (this.settings.locked) return false;
    if (!this.settings.gate) return true;
    return this.settings.openUntil > Date.now() || this.grantUntil(a.n) > 0;
  }
  sendToUser(n, obj) {
    for (const ws of this.state.getWebSockets()) { const a = ws.deserializeAttachment(); if (a && a.n === n) this.send(ws, Object.assign({}, obj)); }
  }
  openForAll(minutes, by) {
    const now = Date.now();
    const until = minutes > 0 ? Math.max(now, this.settings.openUntil || 0) + minutes * 60000 : 0;
    this.saveSetting('openUntil', until);
    this.setMeta('openBy', minutes > 0 ? String(by || '') : '');
    this.broadcast(Object.assign({ t: 'access' }, this.openState()));
    return until;
  }
  grantUser(n, minutes, kick) {
    const now = Date.now();
    const until = minutes > 0 ? Math.max(now, this.grantUntil(n)) + minutes * 60000 : 0;
    if (until) { this.grants.set(n, { until, kick: kick || '' }); this.sql.exec(`INSERT INTO grants (n, until, kick) VALUES (?, ?, ?) ON CONFLICT(n) DO UPDATE SET until = excluded.until, kick = excluded.kick`, n, until, kick || ''); }
    else { this.grants.delete(n); this.sql.exec(`DELETE FROM grants WHERE n = ?`, n); }
    this.sendToUser(n, { t: 'grant', until });
    this.broadcast({ t: 'shop' }, true);      // admins refresh their list
    return until;
  }
  redeem(url) {
    const q = url.searchParams;
    const shop = this.env && this.env.SHOP_KEY;   // the krav0n-pets worker forwards Kick purchases with this secret
    if (!safeEqual(q.get('key'), this.meta.botKey) && !(shop && safeEqual(q.get('key'), shop))) return new Response('BAD_KEY', { status: 403 });
    const type = String(q.get('type') || 'all').toLowerCase();
    const minutes = Math.max(1, Math.min(240, Number(q.get('minutes')) || 30));
    const kick = String(q.get('user') || '').replace(/[\u0000-\u001f]/g, '').slice(0, 40);
    if (type === 'all') {
      const until = this.openForAll(minutes, kick);
      this.logAction('shop-all', { kick, minutes });
      return new Response('OK ALL ' + Math.round((until - Date.now()) / 60000));
    }
    if (!kick) return new Response('NO_USER', { status: 400 });
    {        // the Kick name is the identity (no codes)
      const kk = normKick(kick), n2 = this.byKick.get(kk);
      if (n2) {
        const until = this.grantUser(n2, minutes, kick);
        this.logAction('shop-personal', { kick, name: this.users.get(n2).name, minutes });
        return new Response('OK PERSONAL ' + this.users.get(n2).name + ' ' + Math.round((until - Date.now()) / 60000));
      }
      // hasn't logged in to the site yet: keep the time for them until they do
      const old = this.sql.exec(`SELECT minutes FROM pgrants WHERE kk = ?`, kk).toArray()[0];
      const tot = Math.min(240, (old ? old.minutes : 0) + minutes);
      this.sql.exec(`INSERT INTO pgrants (kk, minutes, at, kick) VALUES (?, ?, ?, ?) ON CONFLICT(kk) DO UPDATE SET minutes = excluded.minutes, at = excluded.at, kick = excluded.kick`, kk, tot, Date.now(), kick);
      this.logAction('shop-pending', { kick, minutes });
      return new Response('OK PENDING ' + kick + ' ' + tot);
    }
  }

  saveSetting(k, v) {
    this.settings[k] = v;
    this.sql.exec(`INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`, k, String(v));
  }

  logAction(action, detail) {
    if (this._by && detail && !detail.by && !String(action).startsWith('shop')) detail.by = this._by;
    this.sql.exec(`INSERT INTO log (at, action, detail) VALUES (?, ?, ?)`, Date.now(), action, JSON.stringify(detail || {}));
    this.sql.exec(`DELETE FROM log WHERE id < (SELECT MAX(id) - 500 FROM log)`);
  }

  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/board') {
      return json({ w: W, h: H, fmt: 'rgb', board: boardB64(this.board) });
    }
    if (url.pathname === '/redeem') return this.redeem(url);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ ip: req.headers.get('X-Ip-Hash') || 'x', uid: null, n: 0, admin: false, fails: 0, msgs: 0, win: Date.now() });
    this.send(server, { t: 'init', w: W, h: H, fmt: 'rgb', board: boardB64(this.board), cooldown: this.settings.cooldown, locked: !!this.settings.locked, access: this.openState() });
    this.scheduleOnline();
    return new Response(null, { status: 101, webSocket: client });
  }

  /* ── helpers ── */
  send(ws, obj) { obj.now = Date.now(); try { ws.send(JSON.stringify(obj)); } catch (e) {} }
  broadcast(obj, onlyAdmins) {
    obj.now = Date.now();
    const msg = JSON.stringify(obj);
    for (const ws of this.state.getWebSockets()) {
      if (onlyAdmins) { const a = ws.deserializeAttachment(); if (!a || !a.admin) continue; }
      try { ws.send(msg); } catch (e) {}
    }
  }
  scheduleOnline() {
    if (this.onlineTimer) return;
    this.onlineTimer = setTimeout(() => {
      this.onlineTimer = 0;
      this.broadcast({ t: 'online', n: this.state.getWebSockets().length });
    }, 1500);
  }

  activeBan(key) {
    const b = this.bans.get(key);
    if (!b) return null;
    if (b.until && b.until < Date.now()) { this.bans.delete(key); this.sql.exec(`DELETE FROM bans WHERE key = ?`, key); return null; }
    return b;
  }
  statusFor(uid, ip) {
    return this.activeBan('u:' + uid) || this.activeBan('ip:' + ip) || null;
  }
  publicStatus(b) { return b ? { kind: b.kind, until: b.until || 0, reason: b.reason || '', of: b.name || '', ofN: b.n || 0 } : null; }

  userView(n) {
    const u = this.users.get(n);
    if (!u) return null;
    const ban = this.activeBan('u:' + u.uid);
    const ipBan = this.activeBan('ip:' + u.ip);
    return { n: u.n, name: u.name, placed: u.placed, first: u.first, last: u.last, ip: u.ip, ban: this.publicStatus(ban), ipBan: this.publicStatus(ipBan), online: this.isOnline(n), code: u.code || '', grant: this.grantUntil(n), kick: (this.grants.get(n) || {}).kick || '' };
  }
  isOnline(n) {
    for (const ws of this.state.getWebSockets()) { const a = ws.deserializeAttachment(); if (a && a.n === n) return true; }
    return false;
  }
  notifyUser(n) {
    const u = this.users.get(n);
    if (!u) return;
    for (const ws of this.state.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a && (a.n === n || a.ip === u.ip)) this.send(ws, { t: 'status', status: this.publicStatus(this.statusFor(a.uid || '', a.ip)) });
    }
  }

  setPixels(changes, n) {
    // changes: [[i, c], ...]  — n = user number (0 = admin clear)
    const now = Date.now();
    const out = [];
    for (const [i, c] of changes) {
      this.board[i] = c; this.owner[i] = n;
      if (c === BG && n === 0) this.sql.exec(`DELETE FROM pixels WHERE i = ?`, i);
      else this.sql.exec(`INSERT INTO pixels (i, c, u, t) VALUES (?, ?, ?, ?) ON CONFLICT(i) DO UPDATE SET c = excluded.c, u = excluded.u, t = excluded.t`, i, c, n, now);
      out.push(i, c);
    }
    if (out.length === 2) this.broadcast({ t: 'p', i: out[0], c: out[1] });
    else if (out.length) {
      for (let k = 0; k < out.length; k += 4000) this.broadcast({ t: 'ps', d: out.slice(k, k + 4000) });
    }
  }

  /* ── WebSocket (hibernation API) ── */
  async webSocketMessage(ws, raw) {
    let a = ws.deserializeAttachment() || {};
    const now = Date.now();
    if (now - a.win > 10000) { a.win = now; a.msgs = 0; }
    a.msgs++;
    if (a.msgs > MAX_MSG_PER_10S && !a.admin) { ws.serializeAttachment(a); return; }

    let m;
    try { m = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;

    if (m.t === 'hello') {      // Kick login: check the signed token first (async), then continue synchronously
      m.kick = null;
      if (m.kt) {
        const t = await verifyKickToken(this.env, m.kt);
        if (t) m.kick = { name: String(t.u), kk: normKick(t.u), uid: 'k' + (await sha256hex('kick|' + normKick(t.u))).slice(0, 40) };
        a = ws.deserializeAttachment() || a;
      }
    }
    delete m.kt;

    try {
      if (m.t === 'hello') return this.onHello(ws, a, m);
      if (m.t === 'place') return this.onPlace(ws, a, m);
      if (m.t === 'auth') return this.onAuth(ws, a, m);
      if (m.t === 'ping') return this.send(ws, { t: 'pong' });
      if (m.t.startsWith('a:')) {
        if (!a.admin) return this.send(ws, { t: 'err', msg: 'not admin' });
        return this.onAdmin(ws, a, m);
      }
    } finally {
      ws.serializeAttachment(a);
    }
  }

  async webSocketClose(ws, code) { try { ws.close(code, 'bye'); } catch (e) {} this.scheduleOnline(); }
  async webSocketError() { this.scheduleOnline(); }

  kickRequired() { return !!this.env.AUTH_SECRET && this.env.REQUIRE_KICK !== 'off'; }
  isStreamer(k) { return k.kk === normKick(this.env.KICK_SLUG || 'krav0n') || k.kk === 'krav0n'; }
  kickName(k, n) {      // the canvas nickname is the Kick name (made unique / safe)
    let base = String(k.name).normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
    if (base.length < 2 || !cleanName(base)) base = ('k_' + k.kk).slice(0, 20);
    const streamer = this.isStreamer(k);
    const bad = key => !streamer && (RESERVED.includes(key) || RESERVED_PREFIX.some(r => key.startsWith(r)));
    let name = base;
    for (let i = 0; i < 6; i++) {
      const key = nameKey(name), owner = this.byName.get(key);
      if (streamer && owner && owner !== n && this.users.get(owner) && !this.users.get(owner).kk) {
        // an older anonymous account (made before Kick login) holds the streamer's name: move it aside
        const old = this.users.get(owner), nn = (base.slice(0, 15) + '_old' + owner).slice(0, 20);
        this.byName.delete(key); old.name = nn; this.byName.set(nameKey(nn), owner);
        this.sql.exec(`UPDATE users SET name = ? WHERE n = ?`, nn, owner);
        return name;
      }
      if (!bad(key) && (!owner || owner === n)) return name;
      name = (base.slice(0, 18) + '_' + (i ? 'k' + i : 'k')).slice(0, 20);
    }
    return ('k_' + k.kk).slice(0, 20);
  }
  onHello(ws, a, m) {
    if (this.kickRequired() && !m.kick && !a.admin) return this.send(ws, { t: 'login' });
    const uid = m.kick ? m.kick.uid : String(m.uid || '');
    if (!/^[a-zA-Z0-9_-]{16,64}$/.test(uid)) return this.send(ws, { t: 'err', msg: 'bad uid' });
    a.uid = uid;
    const now = Date.now();
    let n = this.byUid.get(uid) || 0;
    if (m.kick && n && this.users.get(n).name && this.isStreamer(m.kick)) {
      // the streamer always shows with the exact Kick name (fixes an alias made by an earlier version)
      const u = this.users.get(n), want = this.kickName(m.kick, n);
      if (u.name !== want) {
        this.byName.delete(nameKey(u.name)); u.name = want; this.byName.set(nameKey(want), n);
        this.sql.exec(`UPDATE users SET name = ? WHERE n = ?`, want, n);
      }
    }
    if (m.kick && !(n && this.users.get(n).name)) {
      const name = this.kickName(m.kick, n), code = this.users.get(n) ? this.users.get(n).code : this.newCode();
      if (n) { const u = this.users.get(n); u.name = name; u.ip = a.ip; u.kk = m.kick.kk; this.sql.exec(`UPDATE users SET name = ?, ip = ?, kk = ? WHERE n = ?`, name, a.ip, m.kick.kk, n); }
      else {
        const row = this.sql.exec(`INSERT INTO users (uid, name, ip, placed, first, last, code, kk) VALUES (?, ?, ?, 0, ?, ?, ?, ?) RETURNING n`, uid, name, a.ip, now, now, code, m.kick.kk).one();
        n = row.n; this.users.set(n, { n, uid, name, ip: a.ip, placed: 0, first: now, last: now, code, kk: m.kick.kk }); this.byUid.set(uid, n); this.byCode.set(code, n);
      }
      this.byName.set(nameKey(name), n);
      this.send(ws, { t: 'name', ok: true, name });
    } else if (n && this.users.get(n).name) {
      // The nickname is permanent: a user who already has one keeps it
      const u = this.users.get(n);
      if (u.ip !== a.ip) { u.ip = a.ip; this.sql.exec(`UPDATE users SET ip = ? WHERE n = ?`, a.ip, n); }
      if (m.kick && !u.kk) { u.kk = m.kick.kk; this.sql.exec(`UPDATE users SET kk = ? WHERE n = ?`, m.kick.kk, n); }
      if (m.name != null || m.kick) this.send(ws, { t: 'name', ok: true, name: u.name });
    } else if (n && m.name != null && m.pick) {
      // the admin freed this user's nickname: let them pick a new one (only from the name window, not on auto-reconnect)
      const u = this.users.get(n);
      const name = cleanName(m.name);
      if (!name) return this.send(ws, { t: 'name', ok: false, msg: 'הכינוי חייב להיות 2–20 תווים, בלי מספרי טלפון' });
      const key = nameKey(name);
      if (this.byName.has(key)) return this.send(ws, { t: 'name', ok: false, taken: true, msg: 'הכינוי "' + name + '" כבר תפוס — בחרו כינוי אחר' });
      if (a.role !== 'admin' && (RESERVED.includes(key) || RESERVED_PREFIX.some(r => key.startsWith(r)))) return this.send(ws, { t: 'name', ok: false, taken: true, msg: 'הכינוי הזה שמור — בחרו כינוי אחר' });
      u.name = name; u.ip = a.ip; this.byName.set(key, n);
      this.sql.exec(`UPDATE users SET name = ?, ip = ? WHERE n = ?`, name, a.ip, n);
      this.send(ws, { t: 'name', ok: true, name });
    } else if (m.name != null) {
      const name = cleanName(m.name);
      if (!name) return this.send(ws, { t: 'name', ok: false, msg: 'הכינוי חייב להיות 2–20 תווים, בלי מספרי טלפון' });
      const key = nameKey(name);
      if (key.length < 2) return this.send(ws, { t: 'name', ok: false, msg: 'הכינוי קצר מדי' });
      if (this.byName.has(key)) return this.send(ws, { t: 'name', ok: false, taken: true, msg: 'הכינוי "' + name + '" כבר תפוס — בחרו כינוי אחר' });
      if (a.role !== 'admin' && (RESERVED.includes(key) || RESERVED_PREFIX.some(r => key.startsWith(r)))) return this.send(ws, { t: 'name', ok: false, taken: true, msg: 'הכינוי הזה שמור — בחרו כינוי אחר' });
      const code = this.newCode();
      const row = this.sql.exec(`INSERT INTO users (uid, name, ip, placed, first, last, code) VALUES (?, ?, ?, 0, ?, ?, ?) RETURNING n`, uid, name, a.ip, now, now, code).one();
      n = row.n;
      const u = { n, uid, name, ip: a.ip, placed: 0, first: now, last: now, code };
      this.users.set(n, u); this.byUid.set(uid, n); this.byName.set(key, n); this.byCode.set(code, n);
      this.send(ws, { t: 'name', ok: true, name });
    }
    a.n = n;
    if (m.kick && n) {          // time bought in the Kick shop before the first login
      this.byKick.set(m.kick.kk, n);
      const pg = this.sql.exec(`SELECT * FROM pgrants WHERE kk = ?`, m.kick.kk).toArray()[0];
      if (pg) { this.sql.exec(`DELETE FROM pgrants WHERE kk = ?`, m.kick.kk); if (pg.at > Date.now() - 14 * 864e5) this.grantUser(n, pg.minutes, pg.kick); }
    }
    const st = this.statusFor(uid, a.ip);
    const lastAt = Math.max(this.last.get('u:' + uid) || 0, this.last.get('ip:' + a.ip) || 0);
    this.send(ws, { t: 'me', name: n ? (this.users.get(n).name || null) : null, code: n ? this.users.get(n).code : null, grant: this.grantUntil(n), status: this.publicStatus(st), next: lastAt ? lastAt + this.settings.cooldown * 1000 : 0 });
  }

  onPlace(ws, a, m) {
    const x = m.x | 0, y = m.y | 0, c = Number(m.c);
    if (x < 0 || y < 0 || x >= W || y >= H || !isColor(c)) return;
    if (!a.uid || !a.n) return this.send(ws, { t: 'deny', why: 'name' });
    if (this.settings.locked && !a.admin) return this.send(ws, { t: 'deny', why: 'locked' });
    if (!this.canDraw(a)) return this.send(ws, { t: 'deny', why: 'gate' });
    const st = this.statusFor(a.uid, a.ip);
    if (st && !a.admin) return this.send(ws, { t: 'status', status: this.publicStatus(st) });

    const now = Date.now();
    const cd = this.settings.cooldown * 1000;
    if (a.role !== 'admin') {   // moderators keep the normal cooldown
      const lastAt = Math.max(this.last.get('u:' + a.uid) || 0, this.last.get('ip:' + a.ip) || 0);
      if (now - lastAt < cd) return this.send(ws, { t: 'cd', next: lastAt + cd });
      this.last.set('u:' + a.uid, now); this.last.set('ip:' + a.ip, now);
    }
    const i = y * W + x;
    this.setPixels([[i, c]], a.n);
    const u = this.users.get(a.n);
    if (u) { u.placed++; u.last = now; this.sql.exec(`UPDATE users SET placed = placed + 1, last = ? WHERE n = ?`, now, a.n); }
    this.send(ws, { t: 'cd', next: a.role === 'admin' ? 0 : now + cd });
    if (this.last.size > 20000) this.last.clear();
  }

  onAuth(ws, a, m) {
    if (a.fails >= 3) { try { ws.close(1008, 'too many attempts'); } catch (e) {} return; }
    let role = null;
    if (this.env.ADMIN_KEY && safeEqual(m.key, this.env.ADMIN_KEY)) role = 'admin';
    else if (this.meta.modKey && safeEqual(m.key, this.meta.modKey)) role = 'mod';
    if (!role) { a.fails++; return this.send(ws, { t: 'auth', ok: false }); }
    a.admin = true;           // can moderate
    a.role = role;            // 'admin' = streamer (everything), 'mod' = moderators (limited)
    this.send(ws, { t: 'auth', ok: true, role, settings: this.settings });
  }

  /* ── moderation ── */
  onAdmin(ws, a, m) {
    const reply = (obj) => this.send(ws, Object.assign({ t: m.t, rid: m.rid }, obj));
    const now = Date.now();
    const isMod = a.role === 'mod';
    if (isMod) {
      // moderators: who / area / users / bans / timeout / ban / unban / erase / clear / open-lock / cooldown + full lock
      const MOD_OK = ['a:who', 'a:area', 'a:users', 'a:bans', 'a:punish', 'a:unban', 'a:erase', 'a:clear', 'a:access', 'a:settings'];
      if (!MOD_OK.includes(m.t)) return reply({ ok: false, msg: 'אין הרשאה' });
      if (m.t === 'a:access' && (m.grant != null || m.regenKey || m.regenModKey)) return reply({ ok: false, msg: 'אין הרשאה' });
      if (m.t === 'a:settings') delete m.gate;
      if (m.t === 'a:punish' || m.t === 'a:erase') {
        const target = this.users.get(m.n | 0);
        if (target && RESERVED_PREFIX.some(r => nameKey(target.name).startsWith(r))) return reply({ ok: false, msg: 'אי אפשר להעניש את הסטרימר' });
      }
    }
    const by = (this.users.get(a.n) || {}).name || (isMod ? 'mod' : 'Krav0n');
    this._by = by;

    switch (m.t) {
      case 'a:who': {
        const x = m.x | 0, y = m.y | 0;
        if (x < 0 || y < 0 || x >= W || y >= H) return reply({ user: null });
        const i = y * W + x;
        const row = this.sql.exec(`SELECT t FROM pixels WHERE i = ?`, i).toArray()[0];
        return reply({ x, y, c: this.board[i], at: row ? row.t : 0, user: this.owner[i] ? this.userView(this.owner[i]) : null });
      }
      case 'a:area': {
        const x0 = Math.max(0, Math.min(m.x0, m.x1) | 0), x1 = Math.min(W - 1, Math.max(m.x0, m.x1) | 0);
        const y0 = Math.max(0, Math.min(m.y0, m.y1) | 0), y1 = Math.min(H - 1, Math.max(m.y0, m.y1) | 0);
        const counts = new Map();
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const n = this.owner[y * W + x];
          if (n) counts.set(n, (counts.get(n) || 0) + 1);
        }
        const list = [...counts.entries()].sort((p, q) => q[1] - p[1]).slice(0, 100).map(([n, k]) => Object.assign(this.userView(n) || { n }, { inArea: k }));
        return reply({ area: { x0, y0, x1, y1 }, users: list });
      }
      case 'a:users': {
        const q = String(m.q || '').trim().toLowerCase();
        let list = [...this.users.values()];
        if (q) list = list.filter(u => u.name.toLowerCase().includes(q));
        list.sort((p, q2) => q2.last - p.last);
        return reply({ users: list.slice(0, 60).map(u => this.userView(u.n)), total: this.users.size });
      }
      case 'a:bans': {
        const list = [];
        for (const key of [...this.bans.keys()]) { const b = this.activeBan(key); if (b) list.push(b); }
        list.sort((p, q) => q.at - p.at);
        for (const b of list) if (b.key.startsWith('ip:')) {
          const ip = b.key.slice(3);
          b.others = [...this.users.values()].filter(u => u.ip === ip && u.n !== b.n && u.name).map(u => u.name).slice(0, 20);
        }
        return reply({ bans: list });
      }
      case 'a:punish': {
        const u = this.users.get(m.n | 0);
        if (!u) return reply({ ok: false, msg: 'משתמש לא נמצא' });
        const kind = m.kind === 'ban' ? 'ban' : 'timeout';
        const minutes = Math.max(1, Math.min(60 * 24 * 30, Number(m.minutes) || 10));
        const until = kind === 'ban' ? 0 : now + minutes * 60000;
        const reason = String(m.reason || '').slice(0, 120);
        const keys = ['u:' + u.uid];
        if (m.ip) keys.push('ip:' + u.ip);
        for (const key of keys) {
          const row = { key, kind, until, n: u.n, name: u.name, reason, at: now };
          this.bans.set(key, row);
          this.sql.exec(`INSERT INTO bans (key, kind, until, n, name, reason, at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET kind = excluded.kind, until = excluded.until, n = excluded.n, name = excluded.name, reason = excluded.reason, at = excluded.at`, key, kind, until, u.n, u.name, reason, now);
        }
        this.logAction(kind, { n: u.n, name: u.name, minutes: kind === 'ban' ? null : minutes, ip: !!m.ip });
        this.notifyUser(u.n);
        let erased = 0;
        if (m.erase) erased = this.eraseUser(u.n);
        return reply({ ok: true, user: this.userView(u.n), erased });
      }
      case 'a:unban': {
        let removed = 0;
        const keys = [];
        if (m.key) keys.push(String(m.key));
        if (m.n) { const u = this.users.get(m.n | 0); if (u) keys.push('u:' + u.uid, 'ip:' + u.ip); }
        for (const key of keys) {
          if (this.bans.delete(key)) removed++;
          this.sql.exec(`DELETE FROM bans WHERE key = ?`, key);
        }
        this.logAction('unban', { keys });
        if (m.n) this.notifyUser(m.n | 0);
        else for (const u of this.users.values()) if ('u:' + u.uid === m.key || 'ip:' + u.ip === m.key) this.notifyUser(u.n);
        return reply({ ok: true, removed });
      }
      case 'a:erase': {
        const n = m.n | 0;
        const erased = this.eraseUser(n);
        this.logAction('erase', { n, erased });
        return reply({ ok: true, erased });
      }
      case 'a:clear': {
        const x0 = Math.max(0, Math.min(m.x0, m.x1) | 0), x1 = Math.min(W - 1, Math.max(m.x0, m.x1) | 0);
        const y0 = Math.max(0, Math.min(m.y0, m.y1) | 0), y1 = Math.min(H - 1, Math.max(m.y0, m.y1) | 0);
        const ch = [];
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W + x; if (this.board[i] !== BG || this.owner[i]) ch.push([i, BG]); }
        this.state.storage.transactionSync(() => this.setPixels(ch, 0));
        this.logAction('clear', { x0, y0, x1, y1, n: ch.length });
        return reply({ ok: true, cleared: ch.length });
      }
      case 'a:access': {
        if (m.open != null) { this.openForAll(Math.max(0, Math.min(1440, Number(m.open) || 0)), 'Krav0n'); this.logAction('admin-open', { minutes: Number(m.open) || 0 }); }
        if (m.grant != null && m.n) { this.grantUser(m.n | 0, Math.max(0, Math.min(1440, Number(m.grant) || 0)), 'Krav0n'); this.logAction('admin-grant', { name: (this.users.get(m.n | 0) || {}).name, minutes: Number(m.grant) || 0 }); }
        if (m.regenKey) this.setMeta('botKey', randomKey());
        if (m.regenModKey) { this.setMeta('modKey', randomKey().slice(0, 16)); this.kickMods(); }
        if (isMod) return reply(Object.assign({ grants: [] }, this.openState()));
        const list = [];
        for (const n of [...this.grants.keys()]) { const until = this.grantUntil(n); if (until) list.push(Object.assign(this.userView(n), { grant: until })); }
        return reply(Object.assign({ grants: list, botKey: this.meta.botKey, modKey: this.meta.modKey }, this.openState()));
      }
      case 'a:settings': {
        if (m.cooldown != null) this.saveSetting('cooldown', Math.max(0, Math.min(600, Number(m.cooldown) || 0)));
        if (m.locked != null) this.saveSetting('locked', m.locked ? 1 : 0);
        if (m.gate != null) { this.saveSetting('gate', m.gate ? 1 : 0); this.broadcast(Object.assign({ t: 'access' }, this.openState())); }
        this.broadcast({ t: 'settings', cooldown: this.settings.cooldown, locked: !!this.settings.locked });
        return reply({ ok: true, settings: this.settings });
      }
      case 'a:image': {
        // a picture already turned into pixels by the admin page; -1 = transparent
        const w = m.w | 0, h = m.h | 0, x0 = m.x | 0, y0 = m.y | 0;
        if (w < 1 || h < 1 || w > W || h > H || !Array.isArray(m.d) || m.d.length !== w * h) return reply({ ok: false, msg: 'תמונה לא תקינה' });
        const ch = [];
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          const c = m.d[j * w + i];
          if (!isColor(c)) continue;
          const x = x0 + i, y = y0 + j;
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const k = y * W + x;
          if (this.board[k] !== c || this.owner[k] !== a.n) ch.push([k, c]);
        }
        this.state.storage.transactionSync(() => this.setPixels(ch, a.n || 0));
        this.logAction('image', { n: ch.length, x: x0, y: y0, w, h });
        return reply({ ok: true, placed: ch.length });
      }
      case 'a:rename': {        // admin: give a user another nickname
        const u = this.users.get(m.n | 0); if (!u) return reply({ ok: false, msg: 'משתמש לא נמצא' });
        const name = cleanName(m.name); if (!name) return reply({ ok: false, msg: 'כינוי לא תקין (2–20 תווים)' });
        const key = nameKey(name);
        if (this.byName.has(key) && this.byName.get(key) !== u.n) return reply({ ok: false, msg: 'הכינוי תפוס' });
        const old = u.name;
        if (old) this.byName.delete(nameKey(old));
        u.name = name; this.byName.set(key, u.n);
        this.sql.exec(`UPDATE users SET name = ? WHERE n = ?`, name, u.n);
        this.sendToUser(u.n, { t: 'name', ok: true, name });
        this.logAction('rename', { name: old, to: name });
        return reply({ ok: true, msg: 'השם שונה ל-' + name });
      }
      case 'a:freeName': {      // admin: release the nickname; the user picks a new one next time
        const u = this.users.get(m.n | 0); if (!u || !u.name) return reply({ ok: false, msg: 'משתמש לא נמצא' });
        const old = u.name;
        this.byName.delete(nameKey(old)); u.name = '';
        this.sql.exec(`UPDATE users SET name = '' WHERE n = ?`, u.n);
        this.sendToUser(u.n, { t: 'me', name: null, code: u.code, grant: this.grantUntil(u.n), status: null, next: 0 });
        this.logAction('free-name', { name: old });
        return reply({ ok: true, msg: 'השם "' + old + '" שוחרר' });
      }
      case 'a:deleteUser': {    // admin: remove the user completely (name is freed, bans/grants removed)
        const u = this.users.get(m.n | 0); if (!u) return reply({ ok: false, msg: 'משתמש לא נמצא' });
        const erased = m.erase ? this.eraseUser(u.n) : 0;
        for (const key of ['u:' + u.uid]) { this.bans.delete(key); this.sql.exec(`DELETE FROM bans WHERE key = ?`, key); }
        this.grants.delete(u.n); this.sql.exec(`DELETE FROM grants WHERE n = ?`, u.n);
        if (u.name) this.byName.delete(nameKey(u.name));
        if (u.code) this.byCode.delete(u.code);
        this.byUid.delete(u.uid); this.users.delete(u.n);
        this.sql.exec(`DELETE FROM users WHERE n = ?`, u.n);
        for (const ws2 of this.state.getWebSockets()) {
          const a2 = ws2.deserializeAttachment();
          if (a2 && a2.n === u.n) { a2.n = 0; ws2.serializeAttachment(a2); this.send(ws2, { t: 'me', name: null, code: null, grant: 0, status: null, next: 0 }); }
        }
        this.logAction('delete-user', { name: u.name, erased });
        return reply({ ok: true, msg: 'המשתמש "' + (u.name || '#' + u.n) + '" נמחק' + (erased ? ' (' + erased + ' פיקסלים)' : '') });
      }
      case 'a:unbanAll': {
        const n = this.bans.size;
        this.bans.clear(); this.sql.exec(`DELETE FROM bans`);
        for (const u of this.users.values()) this.notifyUser(u.n);
        this.logAction('unban-all', { n });
        return reply({ ok: true, msg: 'כל החסימות הוסרו (' + n + ')' });
      }
      case 'a:clearAll': {
        const ch = [];
        for (let i = 0; i < this.board.length; i++) if (this.board[i] !== BG || this.owner[i]) ch.push([i, BG]);
        this.state.storage.transactionSync(() => this.setPixels(ch, 0));
        this.logAction('clear-all', { n: ch.length });
        return reply({ ok: true, msg: 'הקנבס נוקה (' + ch.length + ' פיקסלים)' });
      }
      case 'a:log': {
        return reply({ log: this.sql.exec(`SELECT at, action, detail FROM log ORDER BY id DESC LIMIT 60`).toArray() });
      }
    }
  }

  eraseUser(n) {
    if (!n) return 0;
    const ch = [];
    for (let i = 0; i < this.owner.length; i++) if (this.owner[i] === n) ch.push([i, BG]);
    this.state.storage.transactionSync(() => this.setPixels(ch, 0));
    return ch.length;
  }
}
