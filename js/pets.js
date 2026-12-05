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

  /* Same numbers as the server (worker/src/index.js) */
  var H = 3600e3;
  var RATE = { awake: { hunger: -4, fun: -4.5, energy: -3, clean: -2.5 }, asleep: { hunger: -1.5, fun: -1, energy: 15, clean: -1 } };
  var STAGES = [0, 24, 72, 168];
  var DIE_AFTER = 48 * H;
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
    hungry: ['אני רעב…', 'דג? רק דג אחד?', 'הבטן שלי מקרקרת'],
    dirty: ['אני קצת מלוכלך…', 'אפשר אמבטיה?', 'משהו פה מסריח… אולי זה אני'],
    tired: ['אני גמור…', 'מתי ישנים?', 'העיניים נסגרות לי'],
    sad: ['משעמם לי', 'שכחת ממני?', 'אף אחד לא משחק איתי'],
    sick: ['אני לא מרגיש טוב… תטפל בי', 'בבקשה, אל תעזוב אותי', 'אני חלש…']
  };
  var MSG = {
    ASLEEP: 'ששש… הוא ישן. תעירו אותו קודם', FULL: 'אני מפוצץ! אין מקום לעוד דג', TIRED: 'אין לי כוח לשחק, אני צריך לישון',
    COOLDOWN: 'רגע, אני עוד מתנשף מהמשחק הקודם', NOT_TIRED: 'אני לא עייף בכלל!', WOKE_ANGRY: 'היי! ישנתי!', SLOW_DOWN: 'לאט לאט 🙂'
  };

  /* ── views ─────────────────────────────────────────────────────────── */
  var status = 'loading', pet = null, owner = '', pollT = 0, tickT = 0;

  function codeChip(id) {
    return '<button type="button" class="pt-code" id="' + id + '" title="העתקת הקוד" dir="ltr">' + code + ' <i class="fa-solid fa-copy" aria-hidden="true"></i></button>';
  }
  function wireCopy(id) {
    var b = $(id); if (!b) return;
    b.addEventListener('click', function () { copy(code).then(function (ok) { toast(ok ? 'הקוד הועתק: ' + code : 'הקוד שלך: ' + code); }); });
  }
  function previewRow() {
    return '<div class="pt-parade" aria-hidden="true">' + ART.order.map(function (s, i) {
      return '<div class="pt-parade-item" style="--i:' + i + '">' + ART.svg(s, 1, 'happy') + '<span>' + ART.info[s].he + '</span></div>';
    }).join('') + '</div>';
  }
  function setView(html, cls) { app.className = 'pt-card ' + (cls || ''); app.innerHTML = html; if (window.krav0nIcons) window.krav0nIcons(app); }

  function viewOffline() {
    setView('<h2 class="pt-h2">🐙 חיות המחמד של הקהילה מגיעות בקרוב!</h2>' +
      '<p class="pt-help">בקרוב תוכלו לקנות כאן חיה מהאוקיינוס בנקודות של הערוץ בקיק, לבחור אותה, לטפל בה ולגדל אותה עד שהיא אגדית.</p>' + previewRow(), 'pt-offline');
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
      '<h2 class="pt-h2">🥚 הביצה שלך בקעה! איזו חיה תהיה?</h2>' +
      '<p class="pt-help">תודה על הקנייה' + (owner ? ', <b>' + esc(owner) + '</b>' : '') + '! בחרו חיה ותנו לה שם. <b>אי אפשר להחליף אחרי הבחירה.</b></p>' +
      '<div class="pt-pick" role="radiogroup" aria-label="בחירת חיה">' + ART.order.map(function (s) {
        return '<button type="button" class="pt-pick-item" role="radio" aria-checked="false" data-s="' + s + '">' + ART.svg(s, 1, 'happy') + '<span>' + ART.info[s].he + '</span></button>';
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
        evo.innerHTML = '<b>כך הוא יתפתח:</b><div class="pt-evo-row">' + ART.stages.map(function (st, i) {
          return '<div>' + ART.svg(chosen, i, 'happy') + '<span>' + st.he + '</span></div>';
        }).join('<i class="pt-evo-arrow" aria-hidden="true">←</i>') + '</div>';
      });
    });
    $('ptName').addEventListener('input', function () { delete this.dataset.auto; });
    $('ptAdopt').addEventListener('submit', function (e) {
      e.preventDefault(); if (!chosen) return;
      var btn = $('ptAdoptBtn'); btn.disabled = true; btn.textContent = 'בוקע…';
      req('/api/adopt', { code: code, secret: secret, species: chosen, name: $('ptName').value }).then(function (d) {
        if (d && d.ok) { status = 'alive'; pet = d.pet; owner = d.owner; viewPet(); loadAqua(); say('שלום! אני ' + pet.name + '!', 3500); burst('🫧'); }
        else { toast('משהו השתבש, נסו שוב'); load(); }
      }).catch(function () { btn.disabled = false; btn.textContent = 'נסו שוב'; toast('אין חיבור לשרת'); });
    });
  }

  function viewDead() {
    stopTick();
    var lived = (pet.died || pet.last) - pet.born;
    setView(
      '<div class="pt-grave">' + ART.svg(pet.species, pet.stage, 'dead') + '</div>' +
      '<h2 class="pt-h2">🕯️ ' + esc(pet.name) + ' נפטר</h2>' +
      '<p class="pt-help">ה' + esc(ART.info[pet.species].he) + ' חי ' + ageText(Math.max(0, lived)) + ', אכל ' + pet.fed + ' דגים ושיחק ' + pet.games + ' משחקים. הוא נשאר בלי טיפול יותר מדי זמן.</p>' +
      '<p class="pt-help">כדי לאמץ חיה חדשה, קנו שוב את <b>"' + esc(REWARD) + '"</b> בחנות הנקודות בקיק וכתבו את אותו הקוד: ' + codeChip('ptCode') + '</p>' +
      '<p class="pt-wait"><span class="pt-dot"></span> מחכים לקנייה…</p>', 'pt-dead');
    wireCopy('ptCode');
  }

  /* ── the living pet ────────────────────────────────────────────────── */
  var lastArt = '', moodOverride = '', moodT = 0, cleanMode = false, busy = false, sayT = 0, lastPetTap = 0;

  function viewPet() {
    lastArt = ''; cleanMode = false;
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
      '  <button class="pt-act" type="button" id="aFeed"><span>🐟</span>האכלה</button>' +
      '  <button class="pt-act" type="button" id="aPlay"><span>🫧</span>משחק</button>' +
      '  <button class="pt-act" type="button" id="aClean"><span>🧽</span>רחצה</button>' +
      '  <button class="pt-act" type="button" id="aSleep"><span>🌙</span>שינה</button>' +
      '</div>' +
      '<div class="pt-grow"><div class="pt-grow-top"><span id="pGrow"></span></div><div class="pt-bar"><i id="pGrowBar"></i></div>' +
      '  <div class="pt-evo-row pt-evo-row--sm" id="pEvo"></div></div>' +
      '<p class="pt-meta" id="pMeta"></p>' +
      '<details class="pt-other"><summary>איך מטפלים?</summary><ul class="pt-tips">' +
      '<li><b>🐟 האכלה:</b> כל דג מוסיף 20% שובע. כשהוא שבע לגמרי הוא לא אוכל.</li>' +
      '<li><b>🫧 משחק:</b> משחק בועות של 15 שניות. לוחצים על כמה שיותר בועות. בועה זהובה שווה 5 נקודות. מעלה את השמחה. בין משחק למשחק צריך לחכות 45 שניות.</li>' +
      '<li><b>🧽 רחצה:</b> לוחצים, ואז משפשפים עם האצבע או העכבר את הכתמים החומים שעל החיה.</li>' +
      '<li><b>🌙 שינה:</b> מכניסים אותו לישון כשהאנרגיה נמוכה. בזמן שינה האנרגיה מתמלאת והשאר כמעט לא יורד.</li>' +
      '<li><b>💙 ליטוף:</b> לוחצים על החיה עצמה.</li>' +
      '<li>מספיק להיכנס פעם-פעמיים ביום: להאכיל, לשחק ולרחוץ.</li>' +
      '<li>כשהאנרגיה נגמרת הוא נרדם לבד, ומתעורר כשהוא נח.</li>' +
      '<li>בכל שעה של טיפול טוב הוא מתקדם לשלב הבא: תינוק ← צעיר (יום) ← בוגר (3 ימים) ← אגדי עם כתר (שבוע).</li>' +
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
    var st = stageOf(pet), m = moodOverride || moodOf(pet), sp = ART.info[pet.species];
    var key = pet.species + st + m;
    if (key !== lastArt) { $('pPet').innerHTML = ART.svg(pet.species, st, m); lastArt = key; }
    $('pName').textContent = pet.name;
    $('pSub').textContent = sp.he + ' · ' + ART.stages[st].he + ' · בן ' + ageText(now() - pet.born);
    var L = [['hunger', 'שובע', '🐟'], ['fun', 'שמחה', '😊'], ['energy', 'אנרגיה', '⚡'], ['clean', 'ניקיון', '🧽']];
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
      $('pGrow').innerHTML = 'עוד <b>' + hoursText(next * H - pet.care) + '</b> של טיפול טוב עד שלב <b>' + ART.stages[st + 1].he + '</b>';
      $('pGrowBar').style.width = Math.min(100, (pet.care / H - from) / (next - from) * 100) + '%';
    } else { $('pGrow').innerHTML = '👑 הגיע לשלב הכי גבוה: <b>אגדי</b>'; $('pGrowBar').style.width = '100%'; }
    var evo = $('pEvo'), evoKey = pet.species + st;
    if (evo.dataset.k !== evoKey) {
      evo.dataset.k = evoKey;
      evo.innerHTML = ART.stages.map(function (s, i) {
        return '<div class="' + (i > st ? 'locked' : i === st ? 'now' : '') + '">' + ART.svg(pet.species, i, 'happy') + '<span>' + s.he + '</span></div>';
      }).join('');
    }
    $('pMeta').textContent = 'אכל ' + pet.fed + ' דגים · שיחק ' + pet.games + ' משחקים';
    renderDirt();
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
      if (d && d.msg && MSG[d.msg]) say(MSG[d.msg]);
      render(); return d;
    }).catch(function () { busy = false; app.classList.remove('busy'); toast('אין חיבור לשרת, נסו שוב'); return null; });
  }

  function feed() {
    cleanMode = false;
    if (pet.asleep) return say(MSG.ASLEEP);
    if (pet.hunger > 95) return say(MSG.FULL);
    var f = $('pTank'), fish = doc.createElement('div');
    fish.className = 'pt-fish'; fish.textContent = '🐟'; f.appendChild(fish);
    requestAnimationFrame(function () { fish.classList.add('go'); });
    flashMood('hungry', 900);
    act('feed').then(function (d) {
      setTimeout(function () { fish.remove(); }, 700);
      if (d && d.ok) { setTimeout(function () { flashMood('eat', 1100); burst('😋'); say(pick(['יאמי!', 'טעים טעים!', 'עוד אחד?', 'הדג הכי טוב שאכלתי'])); }, 600); }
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
      if (n % 11 === 0 && !busy && !cleanMode && !moodOverride && pet) {
        var m = moodOf(pet); if (m !== 'sleep' && Math.random() < .55) say(pick(LINES[m] || LINES.happy));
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
        return '<div class="pt-aqua-item' + (p.stage === 3 ? ' legend' : '') + '">' + ART.svg(p.species, p.stage, m) +
          '<b>' + esc(p.name) + '</b><span>' + esc(ART.info[p.species] ? ART.info[p.species].he : '') + ' · ' + ART.stages[p.stage].he + '</span><small>של ' + esc(p.owner) + '</small></div>';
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
      var names = { redeem: '🛒 קנייה', 'redeem-badcode': '⚠️ קנייה עם קוד שגוי', 'redeem-unknown': '⚠️ קנייה עם קוד לא קיים', 'redeem-haspet': '⚠️ קנייה כשכבר יש חיה', adopt: '🥚 אימוץ', died: '🕯️ מת', 'admin-give': '🎁 מתנה', 'admin-revive': '💖 החייאה', 'admin-fill': '💯 מילוי', 'admin-delete': '🗑️ מחיקה' };
      box.innerHTML = '<div class="pt-adm-head"><h2 class="pt-h2">🛠️ ניהול חיות</h2><button class="pt-btn pt-btn--ghost pt-btn--sm" type="button" id="admOut">יציאה</button></div>' +
        '<details class="pt-other" open><summary>הגדרת Streamer.bot</summary>' +
        '<p class="pt-help">ב-Kick צרו פרס <b>"' + esc(REWARD) + '"</b> ב-' + PRICE + ' נקודות, עם <b>בקשת טקסט מהצופה</b>. ב-Streamer.bot צרו פעולה (Action) עם טריגר <b>Kick → Channel Reward → Reward Redemption</b> לפרס הזה, ותת-פעולה <b>Core → Network → Fetch URL</b> עם הכתובת הזו, ושמירת התשובה במשתנה <b>petResult</b>:</p>' +
        '<span class="pt-url"><code id="admBot" dir="ltr">' + esc(d.botUrl) + '</code><button class="pt-btn pt-btn--ghost pt-btn--sm" type="button" id="admBotCopy">העתקה</button></span>' +
        '<p class="pt-help">אחרי Fetch URL הוסיפו <b>If/Else</b> על <b>petResult</b>:<br>• מכיל <b>BAD_CODE</b> → <b>Kick → Send Message</b>: <code dir="rtl">@%user% הקוד לא נכון. את הקוד שלך תמצא בדף krav0n.github.io/pets.html</code><br>• מכיל <b>HAS_PET</b> → <code dir="rtl">@%user% כבר יש לך חיה! הנקודות יוחזרו</code> (ואז מחזירים לו את הנקודות בקיק)<br>• מכיל <b>OK</b> → <code dir="rtl">@%user% הביצה שלך מחכה לך באתר 🥚</code></p></details>' +
        '<h3 class="pt-h3">🎁 חיה במתנה (בלי נקודות)</h3><form class="pt-row" id="admGive"><input class="pt-input" id="admGCode" placeholder="קוד" maxlength="8" dir="ltr"><input class="pt-input" id="admGUser" placeholder="שם בקיק" dir="ltr"><button class="pt-btn pt-btn--sm" type="submit">לתת</button></form>' +
        '<h3 class="pt-h3">🐾 כל החיות (' + d.pets.length + ')</h3><div class="pt-adm-list">' + (d.pets.map(function (p) {
          var stTxt = { alive: 'חי', egg: '🥚 מחכה לבחירה', dead: '🕯️ מת' }[p.status] || p.status;
          return '<div class="pt-adm-row"><div class="pt-adm-art">' + (p.species ? ART.svg(p.species, p.stage || 0, p.status === 'dead' ? 'dead' : 'happy') : '🥚') + '</div>' +
            '<div class="pt-adm-txt"><b>' + esc(p.name || '—') + '</b> · ' + esc(p.owner) + ' · <span dir="ltr">' + p.code + '</span><br><small>' + stTxt +
            (p.status === 'alive' ? ' · ' + ART.stages[p.stage].he + ' · 🐟' + Math.round(p.hunger) + ' 😊' + Math.round(p.fun) + ' ⚡' + Math.round(p.energy) + ' 🧽' + Math.round(p.clean) + (p.neglect > 0 ? ' · ⚠️ חולה' : '') : '') + '</small></div>' +
            '<div class="pt-adm-acts">' + (p.status !== 'egg' ? '<button class="pt-btn pt-btn--sm pt-btn--ok" data-do="' + (p.status === 'dead' ? 'revive' : 'fill') + '" data-c="' + p.code + '">' + (p.status === 'dead' ? 'החייאה' : 'מילוי') + '</button>' : '') +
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
