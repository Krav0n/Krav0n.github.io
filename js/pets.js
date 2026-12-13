/* ════════════════════════════════════════════════════════════════════════
   Krav0n Pets — buy a sea pet with Kick channel points, raise it here
   Server: Cloudflare Worker "krav0n-pets" (code in pets-worker/). URL in js/config.js → petsApi
   Flow:  every visitor gets a personal code (saved in this browser)
          → buys the Kick reward and writes the code → Streamer.bot calls /api/redeem
          → this page notices the egg → visitor picks an animal → cares for it
   Admin: pets.html#admin with the ADMIN_KEY
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var CFG = window.KRAV0N_CONFIG || {};
  var API = String(CFG.petsApi || '').replace(/\/+$/, '');
  var PRICE = CFG.petPrice || 1000;
  var REWARD = CFG.petReward || 'גדלו את החיה!';
  var ART = window.KPetArt;

  /* Same numbers as the server (pets-worker/src/index.js) */
  var H = 3600e3;
  var RATE = { awake: { hunger: -4, fun: -4.5, energy: -3, clean: -2.5 }, asleep: { hunger: -1.5, fun: -1, energy: 15, clean: -1 } };
  var STAGES = [0, 1, 24, 48, 72, 120, 168, 336];   // care-hours: start, baby, young, teen, adult, veteran, legendary, mythic
  var OLD_STAGE = [1, 2, 4, 6];                     // stage numbers from the old 4-stage server → the 8 stages
  var DIE_AFTER = 48 * H;
  var DIET = {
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
  var OXYGEN = { id: 'oxygen', label: 'זרם חמצן ובועות', icon: '🫧' };
  var MILK = { id: 'milk', label: 'חלב אם', icon: '🍼' };
  var ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
  var KEY = 'krav0n-pet-code', SKEY = 'krav0n-pet-secret';
  var B62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

  var doc = document, app = doc.getElementById('petApp');
  var $ = function (id) { return doc.getElementById(id); };
  var toast = function (m) { (window.krav0nToast || function () {})(m); };
  var copy = function (t) { return (window.krav0nCopy || function () { return Promise.resolve(false); })(t); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v) { return Math.max(0, Math.min(100, v)); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

  /* ── personal code ─────────────────────────────────────────────────── */
  function newCode() {
    var out = '', b = new Uint8Array(6);
    (window.crypto || window.msCrypto).getRandomValues(b);
    for (var i = 0; i < 6; i++) out += ALPHA[b[i] % ALPHA.length];
    return out;
  }
  /* code = public, typed into the Kick reward. secret = private, never shown, needed for every pet action */
  function newSecret() {
    var out = '', b = new Uint8Array(32);
    (window.crypto || window.msCrypto).getRandomValues(b);
    for (var i = 0; i < 32; i++) out += B62[b[i] % 62];
    return out;
  }
  var code = '', secret = '';
  try { code = localStorage.getItem(KEY) || ''; secret = localStorage.getItem(SKEY) || ''; } catch (e) {}
  function saveIds() { try { localStorage.setItem(KEY, code); localStorage.setItem(SKEY, secret); } catch (e) {} }
  if (!CODE_RE.test(code)) code = newCode();
  if (!/^[A-Za-z0-9]{24,64}$/.test(secret)) secret = newSecret();
  saveIds();

  /* ── server ────────────────────────────────────────────────────────── */
  var skew = 0;                       // server time − local time
  function now() { return Date.now() + skew; }
  function req(path, body) {
    var opt = { cache: 'no-store', headers: { 'Accept': 'application/json' } };
    if (body) { opt.method = 'POST'; opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    return fetch(API + path, opt).then(function (r) { return r.json(); }).then(function (d) {
      if (d && d.now) skew = d.now - Date.now();
      return d;
    });
  }

  /* ── simulation (mirrors the server, for smooth bars between syncs) ── */
  function simulate(p, t) {
    if (!p || p.status !== 'alive') return p;
    if (p.god) { p.care += Math.max(0, t - p.last); p.hunger = p.fun = p.energy = p.clean = 100; p.asleep = false; p.neglect = 0; p.last = t; return p; }   // god mode
    var left = Math.min(Math.max(0, t - p.last), 8 * 24 * H);
    while (left > 0 && p.status === 'alive') {
      var step = Math.min(left, 5 * 60e3); left -= step;
      var h = step / H, r = p.asleep ? RATE.asleep : RATE.awake;
      for (var k in r) p[k] = clamp(p[k] + r[k] * h);
      if (!p.asleep && p.energy <= 0) p.asleep = true;
      else if (p.asleep && p.energy >= 100) p.asleep = false;
      if (p.hunger <= 0 || p.fun <= 0 || p.clean <= 0) { p.neglect += step; if (p.neglect >= DIE_AFTER) p.status = 'dead'; }
      else { p.neglect = 0; if ((p.hunger + p.fun + p.energy + p.clean) / 4 > 35) p.care += step; }
    }
    p.last = t;
    return p;
  }
  function stageOf(p) { var s = 0; STAGES.forEach(function (h, i) { if (p.care / H >= h) s = i; }); return s; }
  /* A stage number sent by the server. Until the new server is deployed, the old one sends 4 stages and no originType */
  function serverStage(p) {
    if (p.originType !== undefined) return Math.max(0, Math.min(7, p.stage | 0));
    if (p.care != null) return stageOf(p);
    return OLD_STAGE[p.stage | 0] || 0;
  }
  function originOf(p) { return (p && p.originType) || ART.origin(p && p.species); }
  /* What it eats now. The server sends pet.diet; the pet can grow between syncs, so the same rule runs here too */
  function dietOf(p, st) {
    if (!p || !DIET[p.species]) return null;
    if (st == null) st = stageOf(p);
    if (p.diet && p.diet.icon && p.stage === st) return p.diet;
    var o = originOf(p);
    if (st === 0 && o !== 'pup') return OXYGEN;
    if (st <= 1 && o === 'pup') return MILK;
    return DIET[p.species];
  }
  function moodOf(p) {
    if (p.status === 'dead') return 'dead';
    if (p.asleep) return 'sleep';
    if (p.neglect > 0) return 'sick';
    if (p.hunger < 25) return 'hungry';
    if (p.clean < 25) return 'dirty';
    if (p.energy < 20) return 'tired';
    if (p.fun < 25) return 'sad';
    return 'happy';
  }
  function ageText(ms) {
    var d = Math.floor(ms / (24 * H)), h = Math.floor(ms % (24 * H) / H);
    if (d) return d + (d === 1 ? ' יום' : ' ימים') + (h ? ' ו-' + h + ' שעות' : '');
    if (h) return h + (h === 1 ? ' שעה' : ' שעות');
    return Math.max(1, Math.floor(ms / 60e3)) + ' דק׳';
  }
  function hoursText(ms) {
    var h = Math.ceil(ms / H);
    return h <= 1 ? 'פחות משעה' : h + ' שעות';
  }

  var LINES = {
    happy: ['איזה כיף לי איתך!', 'אני הכי מאושר באוקיינוס', 'בוא נשחק?', 'אתה הכי טוב 💙', 'KRAVON על המים!'],
    hungry: ['אני רעב…', 'הבטן שלי מקרקרת'],
    dirty: ['אני קצת מלוכלך…', 'אפשר אמבטיה?', 'משהו פה מסריח… אולי זה אני'],
    tired: ['אני גמור…', 'מתי ישנים?', 'העיניים נסגרות לי'],
    sad: ['משעמם לי', 'שכחת ממני?', 'אף אחד לא משחק איתי'],
    sick: ['אני לא מרגיש טוב… תטפל בי', 'בבקשה, אל תעזוב אותי', 'אני חלש…']
  };
  /* still inside the egg / egg case, or still a polyp */
  var EGG_LINES = {
    happy: ['בלוב… בלוב…', 'אני גדל פה בפנים!', 'שומעים אותי מבחוץ?', 'עוד קצת ואני יוצא לעולם 🐣'],
    dirty: ['משהו נדבק אליי מבחוץ…', 'קצת בוץ עליי, אפשר לנקות?'],
    tired: ['ששש… נח פה בפנים', 'מנמנם לי בשקט'],
    sad: ['משעמם לחכות לבד…', 'תשחקו איתי מבחוץ?']
  };
  function line(m) {
    var d = dietOf(pet), egg = stageOf(pet) === 0 && originOf(pet) !== 'pup';
    var L = (egg && EGG_LINES[m]) || LINES[m] || LINES.happy;
    if (m === 'hungry' && d) L = L.concat(['בא לי ' + d.label + '…', d.icon + ' ' + d.label + '? בבקשה?']);
    return pick(L);
  }
  var MSG = {
    ASLEEP: 'ששש… הוא ישן. תעירו אותו קודם', FULL: 'אני מפוצץ! אין לי מקום לעוד', TIRED: 'אין לי כוח לשחק, אני צריך לישון',
    COOLDOWN: 'רגע, אני עוד מתנשף מהמשחק הקודם', NOT_TIRED: 'אני לא עייף בכלל!', WOKE_ANGRY: 'היי! ישנתי!', SLOW_DOWN: 'לאט לאט 🙂'
  };
  function msgText(k) { var d = dietOf(pet); return k === 'FULL' && d ? MSG.FULL + ' ' + d.label + ' ' + d.icon : MSG[k]; }

  /* ── views ─────────────────────────────────────────────────────────── */
  var status = 'loading', pet = null, owner = '', pollT = 0, tickT = 0;

  function codeChip(id) {
    return '<button type="button" class="pt-code" id="' + id + '" title="העתקת הקוד" dir="ltr">' + code + ' <i class="fa-solid fa-copy" aria-hidden="true"></i></button>';
  }
  function wireCopy(id) {
    var b = $(id); if (!b) return;
    b.addEventListener('click', function () { copy(code).then(function (ok) { toast(ok ? 'הקוד הועתק: ' + code : 'הקוד שלך: ' + code); }); });
  }
  var ADMIN_ONLY = ['whale'];                              // the whale is only handed out from the admin panel
  function pickable(s) { return ADMIN_ONLY.indexOf(s) < 0; }
  function previewRow() {
    return '<div class="pt-parade" aria-hidden="true">' + ART.order.filter(pickable).map(function (s, i) {
      return '<div class="pt-parade-item" style="--i:' + i + '">' + ART.svg(s, 2, 'happy') + '<span>' + ART.info[s].he + '</span></div>';
    }).join('') + '</div>';
  }
  function setView(html, cls) { app.className = 'pt-card ' + (cls || ''); app.innerHTML = html; if (window.krav0nIcons) window.krav0nIcons(app); }

  /* The 8-stage row: scrolls sideways (finger, trackpad, scrollbar, or dragging with the mouse) and fades the side that has more */
  function evoRow(species, now, cls) {
    return '<div class="pt-evo-row' + (cls ? ' ' + cls : '') + '" tabindex="0" role="list" aria-label="8 שלבי ההתפתחות">' + ART.stages.map(function (s, i) {
      var name = i === 0 ? s.he + '<small>' + esc(ART.originHe(species)) + '</small>' : s.he;
      return '<div role="listitem" class="' + (now == null ? '' : i > now ? 'locked' : i === now ? 'now' : '') + '">' + ART.svg(species, i, 'happy') + '<span>' + name + '</span></div>';
    }).join(cls ? '' : '<i class="pt-evo-arrow" aria-hidden="true">←</i>') + '</div>';
  }
  function wireScroller(row) {
    if (!row || row.dataset.w) return;
    row.dataset.w = '1';
    var rtl = getComputedStyle(row).direction === 'rtl';
    var edges = function () {
      var max = row.scrollWidth - row.clientWidth, x = Math.abs(row.scrollLeft), more = max > 2;
      var before = more && x > 2, after = more && x < max - 2;     // before = towards the start of the row
      row.classList.toggle('fade-r', rtl ? before : after);
      row.classList.toggle('fade-l', rtl ? after : before);
      row.classList.toggle('scrolls', more);
    };
    row._edges = edges;
    row.addEventListener('scroll', edges, { passive: true });
    var drag = null;
    row.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0 || row.scrollWidth <= row.clientWidth + 2) return;
      drag = { x: e.clientX, left: row.scrollLeft }; row.classList.add('drag');
      try { row.setPointerCapture(e.pointerId); } catch (er) {}
    });
    row.addEventListener('pointermove', function (e) { if (drag) row.scrollLeft = drag.left - (e.clientX - drag.x); });
    var end = function () { if (drag) { drag = null; row.classList.remove('drag'); } };
    row.addEventListener('pointerup', end); row.addEventListener('pointercancel', end);
    edges();
  }
  window.addEventListener('resize', function () { doc.querySelectorAll('.pt-evo-row').forEach(function (r) { if (r._edges) r._edges(); }); });
  /* bring the current stage to the middle of the row, without moving the page */
  function centerNow(row) {
    var el = row && row.querySelector('.now');
    if (!el || row.scrollWidth <= row.clientWidth + 2) { if (row && row._edges) row._edges(); return; }
    var r = row.getBoundingClientRect(), e = el.getBoundingClientRect();
    row.scrollLeft += (e.left + e.width / 2) - (r.left + r.width / 2);
    if (row._edges) row._edges();
  }

  function viewOffline() {
    setView('<h2 class="pt-h2">🐙 חיות המחמד של הקהילה מגיעות בקרוב!</h2>' +
      '<p class="pt-help">בקרוב תוכלו לקנות כאן חיה מהאוקיינוס בנקודות של הערוץ בקיק, לבחור אותה, לטפל בה ולגדל אותה עד שהיא מיתולוגית.</p>' + previewRow(), 'pt-offline');
  }

  function viewBuy(errMsg) {
    stopTick();
    setView(
      '<h2 class="pt-h2">🥚 אמצו חיה מהאוקיינוס</h2>' +
      '<p class="pt-help">כל צופה יכול לאמץ חיה אחת. היא שלכם לתמיד, כל עוד מטפלים בה 💙</p>' +
      previewRow() +
      '<h3 class="pt-h3">📋 איך מאמצים? 5 צעדים פשוטים</h3>' +
      '<ol class="pt-guide">' +
      '<li><span class="pt-num">1</span><div><b>מעתיקים את הקוד האישי שלכם</b><br>לחצו על הקוד כדי להעתיק אותו: ' + codeChip('ptCode') +
      '<small>הקוד שמור בדפדפן הזה. תשאירו את הדף הזה פתוח.</small></div></li>' +
      '<li><span class="pt-num">2</span><div><b>נכנסים לערוץ בקיק</b><br>פתחו את <a href="https://kick.com/' + esc(CFG.kickSlug || 'krav0n') + '" target="_blank" rel="noopener">kick.com/' + esc(CFG.kickSlug || 'krav0n') + '</a>. ' +
      'מתחת לצ\'אט לוחצים על <b>הנקודות של הערוץ</b> (הסמל עם המספר של הנקודות שלכם), ונפתחת חנות הנקודות.' +
      '<small>הנקודות נצברות לבד כשצופים בלייב.</small></div></li>' +
      '<li><span class="pt-num">3</span><div><b>בוחרים את הפרס "' + esc(REWARD) + '"</b><br>הוא עולה <b>' + PRICE.toLocaleString('he-IL') + ' נקודות</b>.</div></li>' +
      '<li><span class="pt-num">4</span><div><b>מדביקים את הקוד ולוחצים Redeem</b><br>בשדה <b>Enter your request</b> מדביקים את הקוד (Ctrl+V, או לחיצה ארוכה ← הדבקה בטלפון), בדיוק כמו שהוא, בלי שום מילה נוספת. ואז לוחצים <b>Redeem</b>.' +
      '<div class="pt-kick" aria-hidden="true"><div class="pt-kick-top">' + esc(REWARD) + '</div><div class="pt-kick-card"><span>🎁</span><b>' + PRICE.toLocaleString('he-IL') + '</b></div>' +
      '<div class="pt-kick-in" dir="ltr">' + code + '</div><div class="pt-kick-btn">Redeem</div></div></div></li>' +
      '<li><span class="pt-num">5</span><div><b>חוזרים לדף הזה</b><br>תוך כמה שניות מופיעה כאן ביצה 🥚. בוחרים חיה, נותנים לה שם, וזהו! היא שלכם.</div></li>' +
      '</ol>' +
      '<p class="pt-wait"><span class="pt-dot"></span> מחכים לקנייה שלכם…</p>' +
      (errMsg ? '<p class="pt-err">' + esc(errMsg) + '</p>' : '') +
      '<details class="pt-other"><summary>שאלות נפוצות</summary><ul class="pt-tips">' +
      '<li><b>קניתי ולא הופיעה ביצה.</b> ודאו שכתבתם בפרס רק את הקוד, בדיוק כמו בדף, ושאתם באותו דפדפן ובאותו מכשיר שבו מופיע הקוד. הקנייה עובדת בזמן שיש לייב. אם עדיין לא עבד, כתבו ל-Krav0n בצ\'אט והוא יסדר.</li>' +
      '<li><b>אפשר לאמץ יותר מחיה אחת?</b> לא. לכל משתמש בקיק יש חיה אחת. אחרי שהיא מתה אפשר לאמץ חדשה.</li>' +
      '<li><b>מישהו ראה את הקוד שלי, זה מסוכן?</b> 🔒 לא. הקוד משמש רק לקנייה. החיה מחוברת לדפדפן שלכם, ואף אחד אחר לא יכול לגעת בה.</li>' +
      '<li><b>החלפתי מחשב או טלפון.</b> במכשיר הישן, בדף של החיה, לוחצים על "📱 פתיחה במכשיר אחר" ומקבלים קוד חד-פעמי. אותו כותבים במכשיר החדש, למטה בדף הזה.</li>' +
      '</ul></details>' +
      '<details class="pt-other"><summary>כבר יש לכם חיה במכשיר אחר?</summary>' +
      '<p class="pt-help">במכשיר שבו החיה שלכם, לחצו למטה על <b>"📱 פתיחה במכשיר אחר"</b>. תקבלו קוד חד-פעמי לעשר דקות. כתבו אותו כאן:</p>' +
      '<form class="pt-row" id="ptSwitch"><input class="pt-input" id="ptSwitchIn" maxlength="8" placeholder="קוד חד-פעמי" dir="ltr" autocomplete="off" spellcheck="false">' +
      '<button class="pt-btn" type="submit">כניסה</button></form></details>', 'pt-buy');
    wireCopy('ptCode');
    $('ptSwitch').addEventListener('submit', function (e) {
      e.preventDefault();
      var c = $('ptSwitchIn').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!CODE_RE.test(c)) { toast('הקוד צריך להיות 6 אותיות ומספרים'); return; }
      req('/api/join', { link: c }).then(function (d) {
        if (!d || !d.ok) { toast('הקוד לא נכון או שפג תוקפו. צרו קוד חדש במכשיר השני'); return; }
        code = d.code; secret = d.secret; saveIds(); status = 'loading';
        toast('מחובר! טוען את החיה…'); load();
      }).catch(function () { toast('אין חיבור לשרת'); });
    });
  }

  function viewChoose() {
    stopTick();
    var chosen = '';
    setView(
      '<h2 class="pt-h2">🥚 הביצה שלך מחכה! איזו חיה תהיה?</h2>' +
      '<p class="pt-help">תודה על הקנייה' + (owner ? ', <b>' + esc(owner) + '</b>' : '') + '! בחרו חיה ותנו לה שם. כל חיה מתחילה את החיים כמו בטבע: ביצה במים, ביצה בקן, נרתיק ביצה, פוליפ או גור, ואוכלת את מה שהיא אוכלת בים. <b>אי אפשר להחליף אחרי הבחירה.</b></p>' +
      '<div class="pt-pick" role="radiogroup" aria-label="בחירת חיה">' + ART.order.filter(pickable).map(function (s) {
        return '<button type="button" class="pt-pick-item" role="radio" aria-checked="false" data-s="' + s + '">' + ART.svg(s, 2, 'happy') + '<span>' + ART.info[s].he + '</span></button>';
      }).join('') + '</div>' +
      '<div class="pt-evo" id="ptEvo" hidden></div>' +
      '<form class="pt-row" id="ptAdopt">' +
      '<input class="pt-input" id="ptName" maxlength="16" placeholder="שם לחיה" autocomplete="off" required>' +
      '<button class="pt-btn" type="submit" id="ptAdoptBtn" disabled>בחרו חיה</button></form>', 'pt-choose');
    var items = app.querySelectorAll('.pt-pick-item');
    items.forEach(function (b) {
      b.addEventListener('click', function () {
        chosen = b.dataset.s;
        items.forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on ? 'true' : 'false'); });
        var n = $('ptName'); if (!n.value || n.dataset.auto) { n.value = ART.info[chosen].he; n.dataset.auto = '1'; }
        $('ptAdoptBtn').disabled = false; $('ptAdoptBtn').textContent = 'לאמץ את ה' + ART.info[chosen].he;
        var evo = $('ptEvo'); evo.hidden = false;
        evo.innerHTML = '<b>כך הוא יתפתח:</b>' + evoRow(chosen);
        wireScroller(evo.querySelector('.pt-evo-row'));
      });
    });
    $('ptName').addEventListener('input', function () { delete this.dataset.auto; });
    $('ptAdopt').addEventListener('submit', function (e) {
      e.preventDefault(); if (!chosen) return;
      var btn = $('ptAdoptBtn'); btn.disabled = true; btn.textContent = 'מאמצים…';
      req('/api/adopt', { code: code, secret: secret, species: chosen, name: $('ptName').value }).then(function (d) {
        if (d && d.ok) {
          status = 'alive'; pet = d.pet; owner = d.owner; viewPet(); loadAqua(); say(hello(), 4200); burst('🫧');
          if (app.getBoundingClientRect().top < 0) app.scrollIntoView({ block: 'start', behavior: 'smooth' });   // the new pet, not the bottom of the old list
        }
        else { toast('משהו השתבש, נסו שוב'); load(); }
      }).catch(function () { btn.disabled = false; btn.textContent = 'נסו שוב'; toast('אין חיבור לשרת'); });
    });
  }

  function viewDead() {
    stopTick();
    var lived = (pet.died || pet.last) - pet.born;
    setView(
      '<div class="pt-grave">' + ART.svg(pet.species, serverStage(pet), 'dead') + '</div>' +
      '<h2 class="pt-h2">🕯️ ' + esc(pet.name) + ' נפטר</h2>' +
      '<p class="pt-help">ה' + esc(ART.info[pet.species].he) + ' חי ' + ageText(Math.max(0, lived)) + ', אכל ' + pet.fed + ' ארוחות ושיחק ' + pet.games + ' משחקים. הוא נשאר בלי טיפול יותר מדי זמן.</p>' +
      '<p class="pt-help">כדי לאמץ חיה חדשה, קנו שוב את <b>"' + esc(REWARD) + '"</b> בחנות הנקודות בקיק וכתבו את אותו הקוד: ' + codeChip('ptCode') + '</p>' +
      '<p class="pt-wait"><span class="pt-dot"></span> מחכים לקנייה…</p>', 'pt-dead');
    wireCopy('ptCode');
  }

  /* ── the living pet ────────────────────────────────────────────────── */
  var lastArt = '', moodOverride = '', moodT = 0, cleanMode = false, busy = false, sayT = 0, lastPetTap = 0, lastStage = -1;

  function hello() {
    var o = originOf(pet);
    return 'שלום! אני ' + pet.name + '! ' + (o === 'pup' ? 'נולדתי עכשיו, איפה החלב? 🍼' : o === 'polyp' ? 'אני עוד פוליפ קטן על סלע' : o === 'egg_case' ? 'אני עוד בתוך נרתיק הביצה' : 'אני עוד בתוך הביצה 🥚');
  }
  /* growing up while you watch */
  function grewUp(st) {
    var o = originOf(pet), t;
    if (st === 1) t = o === 'pup' ? 'גדלתי! עכשיו אני תינוק 💙' : o === 'polyp' ? 'השתחררתי מהפוליפ! 🎉' : o === 'egg_case' ? 'יצאתי מהנרתיק! 🎉' : 'בקעתי! 🐣';
    else if (st === 6) t = 'קיבלתי כתר! עכשיו אני אגדי 👑';
    else if (st === 7) t = 'הפכתי למיתולוגי! 🌌';
    else t = 'גדלתי! עכשיו אני ' + ART.stages[st].he + ' ✨';
    say(t, 4500); burst(st === 1 && o !== 'pup' && o !== 'polyp' ? '🐣' : '✨');
  }

  function viewPet() {
    lastArt = ''; cleanMode = false; lastStage = -1;
    setView(
      '<div class="pt-head">' +
      '  <div class="pt-head-main"><h2 class="pt-name" id="pName"></h2><div class="pt-sub" id="pSub"></div></div>' +
      '  <button type="button" class="pt-icon" id="pRename" title="שינוי שם" aria-label="שינוי שם">✏️</button>' +
      '</div>' +
      '<div class="pt-stats" id="pStats"></div>' +
      '<div class="pt-warn" id="pWarn" hidden></div>' +
      '<div class="pt-tank" id="pTank">' +
      '  <div class="pt-rays" aria-hidden="true"></div><div class="pt-sand" aria-hidden="true"></div>' +
      '  <div class="pt-weed" style="right:7%;height:64px"></div><div class="pt-weed" style="right:12%;height:42px;animation-delay:-1s"></div><div class="pt-weed" style="left:8%;height:54px;animation-delay:-2s"></div>' +
      '  <div class="pt-pet" id="pPet"></div>' +
      '  <div class="pt-dirt" id="pDirt"></div>' +
      '  <div class="pt-say" id="pSay"></div>' +
      '  <div class="pt-hint" id="pHint"></div>' +
      '</div>' +
      '<div class="pt-acts">' +
      '  <button class="pt-act" type="button" id="aFeed"><span id="aFeedIco">🐟</span>האכלה</button>' +
      '  <button class="pt-act" type="button" id="aPlay"><span>🎮</span>משחק</button>' +
      '  <button class="pt-act" type="button" id="aClean"><span>🧽</span>רחצה</button>' +
      '  <button class="pt-act" type="button" id="aSleep"><span>🌙</span>שינה</button>' +
      '</div>' +
      '<div class="pt-skins" id="pSkins" hidden></div>' +
      '<div class="pt-grow"><div class="pt-grow-top"><span id="pGrow"></span></div><div class="pt-bar"><i id="pGrowBar"></i></div>' +
      '  <div id="pEvoBox"></div></div>' +
      '<p class="pt-meta" id="pMeta"></p>' +
      '<details class="pt-other"><summary>איך מטפלים?</summary><ul class="pt-tips">' +
      '<li><b id="pTipFeed">🐟 האכלה:</b> כל ארוחה מוסיפה 20% שובע. כשהוא שבע לגמרי הוא לא אוכל.</li>' +
      '<li><b>🎮 משחק:</b> משחק בועות של 15 שניות. לוחצים על כמה שיותר בועות. בועה זהובה שווה 5 נקודות. מעלה את השמחה. בין משחק למשחק צריך לחכות 45 שניות.</li>' +
      '<li><b>🧽 רחצה:</b> לוחצים, ואז משפשפים עם האצבע או העכבר את הכתמים החומים שעל החיה.</li>' +
      '<li><b>🌙 שינה:</b> מכניסים אותו לישון כשהאנרגיה נמוכה. בזמן שינה האנרגיה מתמלאת והשאר כמעט לא יורד.</li>' +
      '<li><b>💙 ליטוף:</b> לוחצים על החיה עצמה.</li>' +
      '<li>מספיק להיכנס פעם-פעמיים ביום: להאכיל, לשחק ולרחוץ.</li>' +
      '<li>כשהאנרגיה נגמרת הוא נרדם לבד, ומתעורר כשהוא נח.</li>' +
      '<li>כל שעה של טיפול טוב מקדמת אותו ב-8 שלבים: התחלה (' + esc(ART.originHe(pet.species)) + ') ← תינוק (שעה) ← צעיר (יום) ← מתבגר (יומיים) ← בוגר (3 ימים) ← ותיק עם הילה (5 ימים) ← אגדי עם כתר (שבוע) ← מיתולוגי עם כתר כפול (שבועיים).</li>' +
      '<li>⚠️ אם השובע, השמחה או הניקיון מגיעים ל-0 הוא חולה. אם לא מטפלים בו תוך 48 שעות, הוא מת, וכדי לאמץ חיה חדשה צריך לקנות שוב את <b>"' + esc(REWARD) + '"</b> בחנות הנקודות בקיק.</li>' +
      '</ul></details>' +
      '<div class="pt-device"><button class="pt-btn pt-btn--ghost pt-btn--sm" type="button" id="pLink">📱 פתיחה במכשיר אחר</button><span id="pLinkOut"></span></div>', 'pt-alive');
    $('pLink').onclick = makeLink;
    $('aFeed').onclick = feed; $('aPlay').onclick = play; $('aClean').onclick = toggleClean; $('aSleep').onclick = toggleSleep;
    $('pRename').onclick = rename;
    var tank = $('pTank'), down = false;
    tank.addEventListener('pointerdown', function (e) { down = true; if (cleanMode) scrub(e.clientX, e.clientY); else if (e.target.closest('#pPet')) tapPet(e); });
    tank.addEventListener('pointermove', function (e) { if (down && cleanMode) { e.preventDefault(); scrub(e.clientX, e.clientY); } });
    window.addEventListener('pointerup', function () { down = false; });
    render(); startTick();
  }

  function render() {
    if (status !== 'alive' || !pet || !$('pPet')) return;
    simulate(pet, now());
    if (pet.status === 'dead') { status = 'dead'; viewDead(); startPoll(); return; }
    var st = stageOf(pet), m = moodOverride || moodOf(pet), sp = ART.info[pet.species], o = originOf(pet);
    var d = dietOf(pet) || DIET.fish;
    var key = pet.species + st + m + (pet.skin || ''), pp = $('pPet');
    if (key !== lastArt) { pp.innerHTML = ART.svg(pet.species, st, m, { skin: pet.skin }); lastArt = key; pp.dataset.st = st; pp.dataset.o = o || ''; }
    if (lastStage >= 0 && st > lastStage) grewUp(st);
    lastStage = st;
    $('pName').textContent = pet.name;
    $('pSub').textContent = sp.he + ' · ' + (st === 0 ? ART.stages[0].he + ': ' + ART.originHe(pet.species) : ART.stages[st].he) + ' · בן ' + ageText(now() - pet.born);
    /* the food follows the age: the feed button shows it */
    var fb = $('aFeed');
    if (fb.dataset.d !== d.id) {
      fb.dataset.d = d.id;
      $('aFeedIco').textContent = d.icon;
      fb.title = 'האכלה: ' + d.label;
      fb.setAttribute('aria-label', 'האכלה: ' + d.label);
      $('pTipFeed').textContent = d.icon + ' האכלה:';
    }
    var L = [['hunger', 'שובע', d.icon], ['fun', 'שמחה', '😊'], ['energy', 'אנרגיה', '⚡'], ['clean', 'ניקיון', '🧽']];
    $('pStats').innerHTML = L.map(function (x) {
      var v = pet[x[0]];
      return '<div class="pt-stat"><b>' + x[2] + ' ' + x[1] + '</b><span>' + Math.round(v) + '%</span><div class="pt-bar"><i class="' + (v < 25 ? 'low' : '') + '" style="width:' + v + '%"></i></div></div>';
    }).join('');
    var w = $('pWarn');
    if (pet.neglect > 0) { w.hidden = false; w.innerHTML = '⚠️ <b>' + esc(pet.name) + ' חולה!</b> אם לא תטפלו בו תוך <b>' + hoursText(DIE_AFTER - pet.neglect) + '</b> הוא ימות.'; }
    else w.hidden = true;
    $('aSleep').innerHTML = pet.asleep ? '<span>☀️</span>להעיר' : '<span>🌙</span>שינה';
    $('aClean').classList.toggle('on', cleanMode);
    $('pTank').classList.toggle('night', !!pet.asleep);
    $('pHint').textContent = cleanMode ? 'שפשפו את הכתמים עם האצבע או העכבר' : (pet.asleep ? 'ששש… הוא ישן' : '');
    var next = STAGES[st + 1];
    if (next != null) {
      var from = STAGES[st];
      var goal = st > 0 ? 'שלב <b>' + ART.stages[st + 1].he + '</b>'
        : o === 'pup' ? 'שלב <b>תינוק</b>' : o === 'polyp' ? 'שהוא <b>ישתחרר מהפוליפ</b>' : o === 'egg_case' ? 'שהוא <b>ייצא מהנרתיק</b>' : 'שהביצה <b>תבקע</b> 🐣';
      $('pGrow').innerHTML = 'עוד <b>' + hoursText(next * H - pet.care) + '</b> של טיפול טוב עד ' + goal;
      $('pGrowBar').style.width = Math.min(100, (pet.care / H - from) / (next - from) * 100) + '%';
    } else { $('pGrow').innerHTML = '🌌 הגיע לשלב הכי גבוה: <b>' + ART.stages[st].he + '</b>'; $('pGrowBar').style.width = '100%'; }
    var box = $('pEvoBox'), evoKey = pet.species + st;
    if (box.dataset.k !== evoKey) {
      box.dataset.k = evoKey;
      box.innerHTML = evoRow(pet.species, st, 'pt-evo-row--sm');
      var row = box.firstChild; wireScroller(row); centerNow(row);
    }
    renderSkins();
    $('pMeta').textContent = 'אכל ' + pet.fed + ' ארוחות · שיחק ' + pet.games + ' משחקים';
    renderDirt();
  }

  /* the skins this pet owns (won on the stream wheel): wear one or take it off */
  function renderSkins() {
    var box = $('pSkins'); if (!box) return;
    var own = (pet.skins || []).filter(function (id) { return ART.skinHe[id]; }), k = own.join(',') + '|' + (pet.skin || '');
    if (box.dataset.k === k) return;
    box.dataset.k = k; box.hidden = !own.length;
    if (!own.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<h3 class="pt-h3">🎨 הסקינים שלי</h3><div class="pt-skin-row" role="group" aria-label="בחירת סקין">' +
      '<button type="button" class="pt-skin' + (pet.skin ? '' : ' on') + '" data-s="" aria-pressed="' + (pet.skin ? 'false' : 'true') + '">בלי סקין</button>' +
      own.map(function (id) { return '<button type="button" class="pt-skin pt-skin--' + id + (pet.skin === id ? ' on' : '') + '" data-s="' + id + '" aria-pressed="' + (pet.skin === id ? 'true' : 'false') + '">' + esc(ART.skinHe[id]) + '</button>'; }).join('') + '</div>';
    box.querySelectorAll('.pt-skin').forEach(function (b) {
      b.onclick = function () { act('skin', { skin: b.dataset.s }); };
    });
  }

  var linkT = 0;
  function makeLink() {
    var out = $('pLinkOut'); out.textContent = 'יוצר קוד…';
    req('/api/link', { code: code, secret: secret }).then(function (d) {
      if (!d || !d.ok) { out.textContent = 'לא הצלחתי, נסו שוב'; return; }
      clearInterval(linkT);
      var upd = function () {
        var left = d.exp - now(), m = Math.floor(left / 60e3), sec = Math.floor(left % 60e3 / 1e3);
        if (left <= 0 || !$('pLinkOut')) { clearInterval(linkT); if ($('pLinkOut')) $('pLinkOut').textContent = 'פג התוקף. אפשר ליצור קוד חדש'; return; }
        $('pLinkOut').innerHTML = 'במכשיר השני: "כבר יש לכם חיה במכשיר אחר?" ← <b class="pt-link" dir="ltr">' + d.link + '</b> · עוד ' + m + ':' + (sec < 10 ? '0' : '') + sec + ' · לשימוש אחד. אל תראו אותו לאף אחד';
      };
      upd(); linkT = setInterval(upd, 1000);
    }).catch(function () { out.textContent = 'אין חיבור לשרת'; });
  }

  function renderDirt() {
    var lay = $('pDirt'); if (!lay) return;
    var n = pet.asleep ? 0 : Math.min(7, Math.max(0, Math.floor((100 - pet.clean) / 14)));
    if (lay.children.length === n) return;
    var P = [[46, 40], [60, 54], [40, 64], [54, 72], [66, 40], [34, 50], [70, 62]];
    lay.innerHTML = P.slice(0, n).map(function (p) { return '<div class="pt-spot" style="left:' + p[0] + '%;top:' + p[1] + '%"></div>'; }).join('');
  }

  function say(t, ms) {
    var b = $('pSay'); if (!b) return;
    b.textContent = t; b.classList.add('on');
    clearTimeout(sayT); sayT = setTimeout(function () { b.classList.remove('on'); }, ms || 3200);
  }
  function flashMood(m, ms) { moodOverride = m; render(); clearTimeout(moodT); moodT = setTimeout(function () { moodOverride = ''; render(); }, ms || 1200); }
  function fx(ch, x, y, cls) {
    var t = $('pTank'); if (!t) return;
    var r = t.getBoundingClientRect(), el = doc.createElement('div');
    el.className = cls || 'pt-fx'; el.textContent = ch;
    el.style.left = (x - r.left) + 'px'; el.style.top = (y - r.top) + 'px';
    t.appendChild(el); setTimeout(function () { el.remove(); }, 1600);
  }
  function burst(ch) { var p = $('pPet'); if (!p) return; var r = p.getBoundingClientRect(); for (var i = 0; i < 5; i++) fx(ch, r.left + r.width * (.2 + Math.random() * .6), r.top + r.height * (.3 + Math.random() * .4)); }

  function act(a, extra) {
    if (busy) return Promise.resolve(null);
    busy = true; app.classList.add('busy');
    var body = { code: code, secret: secret, a: a }; for (var k in extra || {}) body[k] = extra[k];
    return req('/api/act', body).then(function (d) {
      busy = false; app.classList.remove('busy');
      if (d && d.pet) { pet = d.pet; if (pet.status !== 'alive') { status = pet.status; load(); return d; } }
      if (d && d.error === 'NO_PET') { load(); return d; }
      if (d && d.msg && MSG[d.msg]) say(msgText(d.msg));
      render(); return d;
    }).catch(function () { busy = false; app.classList.remove('busy'); toast('אין חיבור לשרת, נסו שוב'); return null; });
  }

  function feed() {
    cleanMode = false;
    if (pet.asleep) return say(MSG.ASLEEP);
    if (pet.hunger > 95) return say(msgText('FULL'));
    var food = dietOf(pet) || DIET.fish;               // eggs get bubbles, pups get milk, the rest their own food
    var f = $('pTank'), fish = doc.createElement('div');
    fish.className = 'pt-fish'; fish.textContent = food.icon; fish.setAttribute('aria-hidden', 'true'); f.appendChild(fish);
    requestAnimationFrame(function () { fish.classList.add('go'); });
    flashMood('hungry', 900);
    act('feed').then(function (d) {
      setTimeout(function () { fish.remove(); }, 700);
      if (d && d.ok) {
        var L = food.id === 'oxygen' ? ['אחח… ' + food.label + '! 🫧', 'נושם לרווחה: ' + food.label]
          : food.id === 'milk' ? ['גלוגלוג… ' + food.label + ' 🍼', 'אין כמו ' + food.label + '!']
          : ['יאמי! ' + food.label + ' 😋', 'מממ… ' + food.label + '!', 'אין כמו ' + food.label + '!', 'עוד קצת ' + food.label + '?'];
        setTimeout(function () { flashMood('eat', 1100); burst('😋'); say(pick(L)); }, 600);
      }
    });
  }

  function toggleSleep() {
    cleanMode = false;
    if (pet.asleep) act('wake').then(function (d) { if (d && d.ok) say(pet.energy < 60 ? 'אוף… עוד חמש דקות' : 'בוקר טוב!'); });
    else if (pet.energy > 85) say(MSG.NOT_TIRED);
    else act('sleep').then(function (d) { if (d && d.ok) say('לילה טוב…'); });
  }

  function toggleClean() {
    if (pet.asleep) return say('לא רוחצים מישהו ישן');
    if (pet.clean >= 99) { cleanMode = false; render(); return say('אני כבר מבריק!'); }
    if (!cleanMode && !$('pDirt').children.length) return finishClean();
    cleanMode = !cleanMode; render();
  }
  function finishClean() {
    cleanMode = false;
    act('clean').then(function (d) { if (d && d.ok) { burst('🫧'); flashMood('love', 1400); say('אני מבריק! תודה!'); } });
  }
  function scrub(x, y) {
    var spots = $('pDirt').querySelectorAll('.pt-spot');
    spots.forEach(function (s) {
      var r = s.getBoundingClientRect();
      if (x > r.left - 14 && x < r.right + 14 && y > r.top - 14 && y < r.bottom + 14) { s.remove(); fx('🫧', x, y); }
    });
    if (!$('pDirt').children.length) finishClean();
  }

  function tapPet(e) {
    var t = Date.now(); if (t - lastPetTap < 1200) return; lastPetTap = t;
    if (pet.asleep) { act('pet'); return; }
    fx('💙', e.clientX, e.clientY);
    flashMood('love', 900);
    act('pet').then(function (d) { if (d && d.ok) say(pick(['היהי! זה מדגדג', 'עוד!', 'אני אוהב ליטופים', 'בלובלוב'])); });
  }

  function rename() {
    var n = prompt('שם חדש:', pet.name);
    if (n == null) return;
    n = n.trim(); if (!n) return;
    act('rename', { name: n }).then(function (d) { if (d && d.ok) say('קוראים לי ' + pet.name + '!'); });
  }

  /* bubble game: 15 seconds, gold bubble = 5 */
  var lastPlay = 0;
  function play() {
    cleanMode = false;
    if (pet.asleep) return say(MSG.ASLEEP);
    if (pet.energy < 12) return say(MSG.TIRED);
    if (Date.now() - lastPlay < 45e3) return say(MSG.COOLDOWN);
    var tank = $('pTank'), g = doc.createElement('div'), hud = doc.createElement('div'), pts = 0, left = 15;
    g.className = 'pt-game'; hud.className = 'pt-game-hud'; g.appendChild(hud); tank.appendChild(g);
    tank.classList.add('gaming'); busy = true;
    function upd() { hud.textContent = '🫧 ' + pts + ' נקודות · ' + left + ' שניות'; }
    upd();
    var spawn = setInterval(function () {
      var b = doc.createElement('button'), gold = Math.random() < .12, s = gold ? 46 : 34 + Math.random() * 22;
      b.type = 'button'; b.className = 'pt-gb' + (gold ? ' gold' : ''); b.setAttribute('aria-label', 'בועה');
      b.style.width = b.style.height = s + 'px'; b.style.left = (5 + Math.random() * 85) + '%';
      b.style.animationDuration = (2.2 + Math.random() * 1.8) + 's';
      b.addEventListener('pointerdown', function (ev) {
        ev.preventDefault(); var v = gold ? 5 : 1; pts += v;
        var gr = g.getBoundingClientRect(), p = doc.createElement('div'); p.className = 'pt-pop'; p.textContent = '+' + v;
        p.style.left = (ev.clientX - gr.left) + 'px'; p.style.top = (ev.clientY - gr.top) + 'px';
        g.appendChild(p); setTimeout(function () { p.remove(); }, 700); b.remove(); upd();
      });
      b.addEventListener('animationend', function () { b.remove(); });
      g.appendChild(b);
    }, 430);
    var clock = setInterval(function () {
      left--; upd();
      if (left > 0) return;
      clearInterval(clock); clearInterval(spawn);
      setTimeout(function () {
        g.remove(); tank.classList.remove('gaming'); busy = false;
        lastPlay = Date.now();
        act('play', { score: pts }).then(function (d) {
          if (d && d.ok) { burst('🎉'); flashMood('love', 1500); say(pts + ' נקודות! קיבלתי +' + Math.min(45, pts * 2) + '% שמחה', 4000); }
        });
      }, 400);
    }, 1000);
  }

  /* ── loading & polling ─────────────────────────────────────────────── */
  function stopTick() { clearInterval(tickT); tickT = 0; }
  function startTick() {
    stopTick();
    var n = 0;
    tickT = setInterval(function () {
      if (doc.hidden) return;
      n++;
      if (n % 60 === 0) load(true); else render();
      var sb = $('pSay');                                 // random chatter never talks over a message that is still showing
      if (n % 11 === 0 && !busy && !cleanMode && !moodOverride && pet && sb && !sb.classList.contains('on')) {
        var m = moodOf(pet); if (m !== 'sleep' && Math.random() < .55) say(line(m));
      }
    }, 1000);
  }
  function startPoll() {
    clearTimeout(pollT);
    pollT = setTimeout(function () { if (!doc.hidden) load(true); else startPoll(); }, 6000);
  }

  function load(quiet) {
    clearTimeout(pollT);
    return req('/api/pet', { code: code, secret: secret }).then(function (d) {
      if (d && d.error === 'BAD_SECRET') { code = newCode(); secret = newSecret(); saveIds(); return register().then(function () { return load(quiet); }); }
      if (!d || d.error) { if (!quiet) viewBuy(); startPoll(); return; }
      var prev = status;
      status = d.status; owner = d.owner || '';
      if (d.status === 'alive') {
        pet = d.pet;
        if (prev !== 'alive' || !$('pPet')) viewPet(); else render();
      } else if (d.status === 'egg') { if (prev !== 'egg') viewChoose(); startPoll(); }
      else if (d.status === 'dead') { pet = d.pet; if (prev !== 'dead') viewDead(); startPoll(); }
      else { if (prev !== 'none') viewBuy(); startPoll(); }
    }).catch(function () {
      if (!quiet) setView('<h2 class="pt-h2">🌊 השרת לא עונה כרגע</h2><p class="pt-help">נסו לרענן את הדף בעוד רגע.</p>' + previewRow());
      startPoll();
    });
  }
  doc.addEventListener('visibilitychange', function () { if (!doc.hidden && API) { load(true); loadAqua(); } });

  /* ── community aquarium ────────────────────────────────────────────── */
  function loadAqua() {
    if (!API) return;
    req('/api/aquarium').then(function (d) {
      var list = (d && d.pets) || [], box = $('aquaBox');
      box.hidden = false;
      $('aquaInfo').textContent = list.length ? list.length + ' חיות חיות עכשיו באקווריום' : 'האקווריום עוד ריק. תהיו הראשונים לאמץ!';
      $('aquaGrid').innerHTML = list.map(function (p) {
        var m = moodOf({ status: 'alive', asleep: p.asleep, neglect: (p.hunger <= 0 || p.fun <= 0 || p.clean <= 0) ? 1 : 0, hunger: p.hunger, fun: p.fun, energy: p.energy, clean: p.clean });
        var st = serverStage(p);
        return '<div class="pt-aqua-item' + (st === 7 ? ' myth' : st === 6 ? ' legend' : '') + '">' + ART.svg(p.species, st, m, { skin: p.skin }) +
          '<b>' + esc(p.name) + '</b><span>' + esc(ART.info[p.species] ? ART.info[p.species].he : '') + ' · ' + (st === 0 ? esc(ART.originHe(p.species)) : ART.stages[st].he) + '</span><small>של ' + esc(p.owner) + '</small></div>';
      }).join('');
    }).catch(function () {});
  }

  /* ── admin (pets.html#admin) ───────────────────────────────────────── */
  var adminKey = '';
  try { adminKey = sessionStorage.getItem('krav0n-pets-admin') || ''; } catch (e) {}
  function adminReq(body) { body.key = adminKey; return req('/api/admin', body); }
  function adminView() {
    var box = $('adminBox');
    if (location.hash !== '#admin' || !API) { box.hidden = true; return; }
    box.hidden = false;
    if (!adminKey) {
      box.innerHTML = '<h2 class="pt-h2">🔒 ניהול חיות</h2><form class="pt-row" id="admLogin"><input class="pt-input" type="password" id="admKey" placeholder="ADMIN_KEY" autocomplete="current-password" dir="ltr"><button class="pt-btn" type="submit">כניסה</button></form>';
      $('admLogin').onsubmit = function (e) { e.preventDefault(); adminKey = $('admKey').value.trim(); adminLoad(); };
      return;
    }
    adminLoad();
  }
  function adminLoad() {
    var box = $('adminBox');
    adminReq({ do: 'list' }).then(function (d) {
      if (!d || d.error) { adminKey = ''; try { sessionStorage.removeItem('krav0n-pets-admin'); } catch (e) {} toast('מפתח שגוי'); adminView(); return; }
      try { sessionStorage.setItem('krav0n-pets-admin', adminKey); } catch (e) {}
      var names = { redeem: '🛒 קנייה', 'redeem-badcode': '⚠️ קנייה עם קוד שגוי', 'redeem-unknown': '⚠️ קנייה עם קוד לא קיים', 'redeem-haspet': '⚠️ קנייה כשכבר יש חיה', adopt: '🥚 אימוץ', died: '🕯️ מת', 'admin-give': '🎁 מתנה', 'admin-revive': '💖 החייאה', 'admin-fill': '💯 מילוי', 'admin-delete': '🗑️ מחיקה', 'admin-stage': '📏 שינוי גודל', 'admin-species': '🔁 החלפת חיה', 'admin-god': '👑 מצב אלוהים', skin: '🎰 סקין מהגלגל', 'skin-nopet': '⚠️ סקין בלי חיה', 'skin-all': '⚠️ סקין: כבר יש הכול', 'admin-skin': '🎨 סקין מהאדמין' };
      box.innerHTML = '<div class="pt-adm-head"><h2 class="pt-h2">🛠️ ניהול חיות</h2><button class="pt-btn pt-btn--ghost pt-btn--sm" type="button" id="admOut">יציאה</button></div>' +
        '<details class="pt-other"><summary>🎰 פרס סקין עם גלגל מזל</summary>' +
        '<p class="pt-help">ב-Kick צרו פרס "סקין מזל" ב-1000 נקודות <b>בלי בקשת טקסט</b>. ב-Streamer.bot: פעולה עם טריגר <b>Kick → Channel Reward → Reward Redemption</b> לפרס הזה, ותת-פעולה <b>Core → Network → Fetch URL</b> עם הכתובת הזו, ושמירת התשובה במשתנה <b>skinResult</b>:</p>' +
        '<span class="pt-url"><code dir="ltr">' + esc(String(d.botUrl).replace('/api/redeem', '/api/skin').replace(/&code=[^&]*$/, '')) + '</code></span>' +
        '<p class="pt-help">אחרי זה הוסיפו <b>If/Else</b> על <b>skinResult</b>: אם מכיל <b>NO_PET</b> → הודעה "@%user% אין לך חיה באתר, הנקודות יוחזרו" ומחזירים את הנקודות. אם מכיל <b>ALL_OWNED</b> → "@%user% כבר יש לך את כל הסקינים!" ומחזירים נקודות. אם מכיל <b>OK</b> → אין צורך בהודעה: הגלגל יקפוץ לבד על המסך, והסקין נשמר אצל הצופה ומולבש עליו.</p>' +
        '<p class="pt-help">הגלגל עצמו הוא דף שקוף שמוסיפים ל-OBS כ-Browser Source (רוחב 1920, גובה 1080). הכתובת: <code dir="ltr">' + esc(location.origin + '/wheel-overlay.html') + '</code>. אפשר לראות הדגמה עם <code dir="ltr">?demo=1</code> בסוף הכתובת.</p></details>' +
        '<details class="pt-other" open><summary>הגדרת Streamer.bot</summary>' +
        '<p class="pt-help">ב-Kick צרו פרס <b>"' + esc(REWARD) + '"</b> ב-' + PRICE + ' נקודות, עם <b>בקשת טקסט מהצופה</b>. ב-Streamer.bot צרו פעולה (Action) עם טריגר <b>Kick → Channel Reward → Reward Redemption</b> לפרס הזה, ותת-פעולה <b>Core → Network → Fetch URL</b> עם הכתובת הזו, ושמירת התשובה במשתנה <b>petResult</b>:</p>' +
        '<span class="pt-url"><code id="admBot" dir="ltr">' + esc(d.botUrl) + '</code><button class="pt-btn pt-btn--ghost pt-btn--sm" type="button" id="admBotCopy">העתקה</button></span>' +
        '<p class="pt-help">אחרי Fetch URL הוסיפו <b>If/Else</b> על <b>petResult</b>:<br>• מכיל <b>BAD_CODE</b> → <b>Kick → Send Message</b>: <code dir="rtl">@%user% הקוד לא נכון. את הקוד שלך תמצא בדף krav0n.github.io/pets.html</code><br>• מכיל <b>HAS_PET</b> → <code dir="rtl">@%user% כבר יש לך חיה! הנקודות יוחזרו</code> (ואז מחזירים לו את הנקודות בקיק)<br>• מכיל <b>OK</b> → <code dir="rtl">@%user% הביצה שלך מחכה לך באתר 🥚</code></p></details>' +
        '<h3 class="pt-h3">🎁 חיה במתנה (בלי נקודות)</h3><form class="pt-row" id="admGive"><input class="pt-input" id="admGCode" placeholder="קוד" maxlength="8" dir="ltr"><input class="pt-input" id="admGUser" placeholder="שם בקיק" dir="ltr"><button class="pt-btn pt-btn--sm" type="submit">לתת</button></form>' +
        '<h3 class="pt-h3">🐾 כל החיות (' + d.pets.length + ')</h3><div class="pt-adm-list">' + (d.pets.map(function (p) {
          var stTxt = { alive: 'חי', egg: '🥚 מחכה לבחירה', dead: '🕯️ מת' }[p.status] || p.status;
          var st = p.species ? serverStage(p) : 0;
          return '<div class="pt-adm-row"><div class="pt-adm-art">' + (p.species ? ART.svg(p.species, st, p.status === 'dead' ? 'dead' : 'happy', { skin: p.skin }) : '🥚') + '</div>' +
            '<div class="pt-adm-txt"><b>' + esc(p.name || '—') + '</b> · ' + esc(p.owner) + ' · <span dir="ltr">' + p.code + '</span><br><small>' + stTxt +
            (p.status === 'alive' ? ' · ' + ART.stages[st].he + ' · 🍽️' + Math.round(p.hunger) + ' 😊' + Math.round(p.fun) + ' ⚡' + Math.round(p.energy) + ' 🧽' + Math.round(p.clean) + (p.neglect > 0 ? ' · ⚠️ חולה' : '') : '') + '</small>' +
            /* admin only: change how grown it is (= its size) and which animal it is */
            (p.status === 'alive' ? '<div class="pt-adm-edit">' +
              '<label>📏 גודל <select data-edit="stage" data-c="' + p.code + '" aria-label="' + esc('הגודל של ' + (p.name || p.code)) + '">' + ART.stages.map(function (s, i) {
                return '<option value="' + i + '"' + (i === st ? ' selected' : '') + '>' + i + ' · ' + s.he + '</option>';
              }).join('') + '</select></label>' +
              '<label>🔁 חיה <select data-edit="species" data-c="' + p.code + '" aria-label="' + esc('סוג החיה של ' + (p.name || p.code)) + '">' + ART.order.map(function (s) {
                return '<option value="' + s + '"' + (s === p.species ? ' selected' : '') + '>' + ART.info[s].he + '</option>';
              }).join('') + '</select></label>' +
              '<label>🎨 סקין <select data-edit="skin" data-c="' + p.code + '" aria-label="' + esc('סקין של ' + (p.name || p.code)) + '"><option value="">בלי סקין</option>' + ART.skins.map(function (s) {
                return '<option value="' + s + '"' + (s === p.skin ? ' selected' : '') + '>' + ART.skinHe[s] + (p.skins && p.skins.indexOf(s) >= 0 && s !== p.skin ? ' (בבעלות)' : '') + '</option>';
              }).join('') + '</select></label></div>' : '') +
            '</div>' +
            '<div class="pt-adm-acts">' + (p.status !== 'egg' ? '<button class="pt-btn pt-btn--sm' + (p.god ? ' pt-btn--ok' : ' pt-btn--ghost') + '" data-god="' + (p.god ? 0 : 1) + '" data-c="' + p.code + '" aria-pressed="' + (p.god ? 'true' : 'false') + '" title="לא צריך לטפל בו, לא מת, תמיד גדל">👑 מצב אלוהים' + (p.god ? ': פעיל' : '') + '</button>' : '') + (p.status !== 'egg' ? '<button class="pt-btn pt-btn--sm pt-btn--ok" data-do="' + (p.status === 'dead' ? 'revive' : 'fill') + '" data-c="' + p.code + '">' + (p.status === 'dead' ? 'החייאה' : 'מילוי') + '</button>' : '') +
            '<button class="pt-btn pt-btn--sm pt-btn--danger" data-do="delete" data-c="' + p.code + '">מחיקה</button></div></div>';
        }).join('') || '<p class="pt-help">אין עדיין חיות.</p>') + '</div>' +
        '<details class="pt-other"><summary>יומן</summary><ul class="pt-log">' + d.log.map(function (r) {
          return '<li><span dir="ltr">' + new Date(r.t).toLocaleString('he-IL') + '</span> · ' + (names[r.action] || r.action) + ' · ' + esc(r.owner) + ' · <span dir="ltr">' + esc(r.code) + '</span></li>';
        }).join('') + '</ul></details>';
      $('admOut').onclick = function () { adminKey = ''; try { sessionStorage.removeItem('krav0n-pets-admin'); } catch (e) {} adminView(); };
      $('admBotCopy').onclick = function () { copy(d.botUrl).then(function (ok) { toast(ok ? 'הכתובת הועתקה' : 'לא הצלחתי להעתיק'); }); };
      $('admGive').onsubmit = function (e) {
        e.preventDefault();
        adminReq({ do: 'give', code: $('admGCode').value, user: $('admGUser').value }).then(function (r) { toast(r && r.ok ? 'החיה ניתנה 🎁' : 'לא הצלחתי: ' + (r && r.error)); adminLoad(); if (r && r.ok) load(true); });
      };
      box.querySelectorAll('[data-edit]').forEach(function (sel) {
        sel.onchange = function () {
          var k = sel.dataset.edit, v = sel.value, body = { do: k, code: sel.dataset.c };
          body[k] = k === 'stage' ? +v : v; sel.disabled = true;
          adminReq(body).then(function (r) {
            if (r && r.ok) toast(k === 'stage' ? 'הגודל עודכן: ' + ART.stages[+v].he : k === 'skin' ? (v ? 'הסקין הוענק ולבוש: ' + ART.skinHe[v] : 'הסקין הוסר מהחיה') : 'החיה הוחלפה: ' + ART.info[v].he);
            else toast(r && r.error === 'BAD_ACTION' ? 'צריך קודם לעדכן את השרת (Worker) ב-Cloudflare' : 'לא הצלחתי: ' + ((r && r.error) || 'שגיאה'));
            adminLoad(); load(true); loadAqua();
          }).catch(function () { sel.disabled = false; toast('אין חיבור לשרת'); });
        };
      });
      box.querySelectorAll('[data-god]').forEach(function (b) {
        b.onclick = function () {
          var on = b.dataset.god === '1'; b.disabled = true;
          adminReq({ do: 'god', code: b.dataset.c, on: on }).then(function (r) {
            toast(r && r.ok ? (on ? '👑 מצב אלוהים הופעל' : 'מצב אלוהים כובה') : (r && r.error === 'BAD_ACTION' ? 'צריך קודם לעדכן את השרת (Worker) ב-Cloudflare' : 'לא הצלחתי: ' + ((r && r.error) || 'שגיאה')));
            adminLoad(); load(true); loadAqua();
          }).catch(function () { b.disabled = false; toast('אין חיבור לשרת'); });
        };
      });
      box.querySelectorAll('[data-do]').forEach(function (b) {
        b.onclick = function () {
          if (b.dataset.do === 'delete' && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'בטוח? לחץ שוב'; return; }
          adminReq({ do: b.dataset.do, code: b.dataset.c }).then(function (r) { toast(r && r.ok ? 'בוצע' : 'שגיאה'); adminLoad(); load(true); loadAqua(); });
        };
      });
    }).catch(function () { toast('אין חיבור לשרת'); });
  }
  window.addEventListener('hashchange', adminView);

  /* ── start ─────────────────────────────────────────────────────────── */
  function register(tries) {
    tries = tries || 0;
    return req('/api/register', { code: code, secret: secret }).then(function (d) {
      if (d && d.error === 'TAKEN' && tries < 3) { code = newCode(); secret = newSecret(); saveIds(); return register(tries + 1); }
    }).catch(function () {});
  }
  if (!API) { viewOffline(); return; }
  register().then(function () { load(); }); loadAqua(); adminView();
  setInterval(function () { if (!doc.hidden) loadAqua(); }, 60e3);
})();
