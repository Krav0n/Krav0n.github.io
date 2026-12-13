/* Skin wheel overlay for OBS. Polls the pets Worker; every skin purchase makes the wheel spin on screen and land on the prize the server already picked. */
(function () {
  'use strict';
  var CFG = window.KRAV0N_CONFIG || {}, API = String(CFG.petsApi || '').replace(/\/+$/, '');
  var A = window.KPetArt, qs = new URLSearchParams(location.search), DEMO = qs.has('demo');
  var DEFAULT = [['pink', 16], ['mint', 16], ['bubbles', 16], ['sparkle', 14], ['shadow', 12], ['fire', 10], ['gold', 8], ['rainbow', 5], ['galaxy', 3]];
  var COLORS = { pink: '#ff8fb8', mint: '#6fe3c1', bubbles: '#7cc8ff', sparkle: '#ffe27a', shadow: '#8c93b8', fire: '#ff8a3d', gold: '#f5c542', rainbow: '#c58bff', galaxy: '#8f78ff' };
  var $ = function (id) { return document.getElementById(id); };
  var slices = [], rot = 0, queue = [], busy = false, cursor = -1;

  function esc(t) { var d = document.createElement('div'); d.textContent = t == null ? '' : String(t); return d.innerHTML; }
  function pt(a, r) { var t = (a - 90) * Math.PI / 180; return [200 + r * Math.cos(t), 200 + r * Math.sin(t)]; }
  function rarity(w) { return w <= 3 ? 'אגדי' : w <= 5 ? 'אפי' : w <= 10 ? 'נדיר' : w <= 14 ? 'לא שכיח' : 'נפוץ'; }

  function build(list) {
    var wh = $('wh'), total = list.reduce(function (a, s) { return a + s[1]; }, 0), ang = 0, html = '';
    slices = list.map(function (s) {
      var span = s[1] / total * 360, a0 = ang, a1 = ang + span; ang = a1;
      var p0 = pt(a0, 190), p1 = pt(a1, 190);
      html += '<path d="M200 200 L' + p0[0].toFixed(1) + ' ' + p0[1].toFixed(1) + ' A190 190 0 ' + (span > 180 ? 1 : 0) + ' 1 ' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1) + 'Z" fill="' + (COLORS[s[0]] || '#8cf') + '" stroke="#10223f" stroke-width="2"/>';
      var mid = (a0 + a1) / 2, flip = mid > 180;                      // left half: turn the text so it never reads upside down
      if (span >= 9) html += '<text class="lbl" x="' + (flip ? 112 : 288) + '" y="200" text-anchor="middle" dominant-baseline="central" transform="rotate(' + (mid - 90 + (flip ? 180 : 0)).toFixed(1) + ' 200 200)">' + esc(A.skinHe[s[0]] || s[0]) + '</text>';
      return { id: s[0], w: s[1], a0: a0, a1: a1 };
    });
    wh.innerHTML = html;
  }

  function play(ev, done) {
    var sl = slices.filter(function (s) { return s.id === ev.skin; })[0] || slices[0];
    $('who').innerHTML = '<b>' + esc(ev.user) + '</b> סובב סקין!';
    $('wheelFace').classList.remove('done'); $('res').classList.remove('on');
    var wh = $('wh'); wh.style.transition = 'none'; wh.style.transform = 'rotate(' + (rot % 360) + 'deg)'; rot = rot % 360; void wh.getBoundingClientRect();
    $('stage').classList.add('on');
    setTimeout(function () {
      var inner = sl.a0 + (sl.a1 - sl.a0) * (0.2 + Math.random() * 0.6);
      rot = rot - (rot % 360) + 360 * 6 + (360 - inner);
      wh.style.transition = ''; wh.style.transform = 'rotate(' + rot + 'deg)';
    }, 700);
    setTimeout(function () {
      var art = A.svg(ev.species || 'whale', 5, 'happy', { skin: ev.skin });
      $('resArt').innerHTML = art;
      $('prize').textContent = 'קיבל: ' + (A.skinHe[ev.skin] || ev.skin);
      $('rar').textContent = rarity(sl.w);
      $('wheelFace').classList.add('done'); $('res').classList.add('on');
    }, 700 + 5800);
    setTimeout(function () { $('stage').classList.remove('on'); }, 700 + 5800 + 7500);
    setTimeout(done, 700 + 5800 + 7500 + 900);
  }

  function pump() {
    if (busy || !queue.length) return;
    busy = true; play(queue.shift(), function () { busy = false; pump(); });
  }

  function poll() {
    fetch(API + '/api/spins?after=' + (cursor < 0 ? 999999999 : cursor), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
      if (cursor < 0) { cursor = d.last || 0; return; }             // first call: remember where we are, don't replay old spins
      (d.spins || []).forEach(function (s) { queue.push(s); cursor = Math.max(cursor, s.id); });
      pump();
    }).catch(function () {});
  }

  build(DEFAULT);
  if (DEMO) {
    var sp = A.order, sk = A.skins;
    var demo = function () { queue.push({ user: 'צופה לדוגמה', species: sp[Math.floor(Math.random() * sp.length)], skin: sk[Math.floor(Math.random() * sk.length)] }); pump(); };
    setTimeout(demo, 600); setInterval(demo, 14000);
  } else if (API) {
    fetch(API + '/api/spins?after=999999999', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
      if (d && d.skins && d.skins.length) build(d.skins.map(function (s) { return [s.id, s.w]; }));
    }).catch(function () {}).then(function () { poll(); setInterval(poll, 2000); });
  }
})();
