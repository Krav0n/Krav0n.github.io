/* Login with Kick. The worker (krav0n-pets) does the Kick OAuth and sends the browser back with a signed token in #kt=…
   Only the Kick username is in that token (no email, no Kick token). It is kept in this browser's localStorage. */
(function () {
  'use strict';
  var KEY = 'krav0n-kick-token', CFG = window.KRAV0N_CONFIG || window.CFG || {};
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  var API = String(CFG.petsApi || '').replace(/\/+$/, '');
  var page = /canvas/i.test(location.pathname) ? 'canvas' : /pets/i.test(location.pathname) ? 'pets' : 'home';

  var h = location.hash || '', err = '';
  var mt = /[#&]kt=(k1\.[A-Za-z0-9_.-]+)/.exec(h), me = /[#&]kerr=([a-z]+)/.exec(h);
  if (mt) ls(KEY, mt[1]);
  if (me) err = me[1];
  if (mt || me) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }

  function parse(t) {
    try { var p = JSON.parse(atob(String(t).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return p && p.e > Date.now() ? p : null; } catch (e) { return null; }
  }
  function name() { var p = parse(ls(KEY)); return p ? String(p.u) : ''; }
  function token() { return name() ? ls(KEY) : ''; }
  function url() { return API + '/auth/kick/start?return=' + page; }

  var css = '.kauth-ov{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(2,10,24,.82);backdrop-filter:blur(6px)}' +
    '.kauth-box{max-width:380px;width:100%;text-align:center;background:#0b1c33;border:1px solid rgba(80,200,255,.35);border-radius:18px;padding:26px 22px;color:#e8f4ff;font:16px/1.5 system-ui,Arial,sans-serif;direction:rtl;box-shadow:0 20px 60px rgba(0,0,0,.5)}' +
    '.kauth-box h2{margin:0 0 8px;font-size:22px}.kauth-box p{margin:6px 0;opacity:.85;font-size:14.5px}' +
    '.kauth-btn{display:inline-block;margin-top:14px;padding:12px 22px;border-radius:12px;background:#53fc18;color:#06130a;font-weight:800;text-decoration:none;border:0;cursor:pointer;font-size:16px}' +
    '.kauth-ov--inline{position:absolute;z-index:60;min-height:320px;border-radius:16px;align-items:flex-start;padding-top:70px}' +
    '.kauth-link{display:block;margin:12px auto 0;background:none;border:0;color:#8fc9ff;cursor:pointer;font-size:13px;text-decoration:underline}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var shown = null;
  function prompt(reason, as) {
    if (shown) return;
    var ov = document.createElement('div'); ov.className = 'kauth-ov';
    var b = document.createElement('div'); b.className = 'kauth-box'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-modal', 'true'); b.setAttribute('aria-labelledby', 'kauthTitle'); ov.appendChild(b);
    function t(tag, txt) { var n = document.createElement(tag); n.textContent = txt; b.appendChild(n); return n; }
    var h2 = t('h2', reason === 'WRONG_USER' ? 'החיה הזו שייכת למשתמש אחר' : 'צריך להתחבר עם Kick');
    if (reason === 'WRONG_USER') t('p', 'את/ה מחובר/ת בתור ' + (as || name()) + '. כדי להשתמש בחיה צריך להתחבר עם החשבון שקנה אותה.');
    else t('p', 'ההתחברות נעשית דרך Kick עצמו. האתר לא מקבל סיסמה, אימייל או שום פרט אחר — רק את שם המשתמש.');
    if (err) t('p', err === 'denied' ? 'ההתחברות בוטלה, אפשר לנסות שוב.' : 'ההתחברות נכשלה, נסו שוב.');
    h2.id = 'kauthTitle';
    var a = t('a', 'התחברות עם Kick'); a.className = 'kauth-btn'; a.href = url();
    if (page === 'canvas' && reason !== 'WRONG_USER') { var pc = t('button', 'לקנבס האישי (בלי התחברות)'); pc.className = 'kauth-link'; pc.type = 'button'; pc.onclick = function () { hide(); var tb = document.querySelector('.cv-tab[data-view="personal"]'); if (tb) tb.click(); }; }
    if (page === 'pets') { var hm = t('a', 'חזרה לדף הראשי'); hm.className = 'kauth-link'; hm.href = './'; }
    if (reason === 'WRONG_USER') { var o = t('button', 'להתנתק'); o.className = 'kauth-link'; o.type = 'button'; o.onclick = function () { ls(KEY, null); location.reload(); }; }
    var gv = page === 'canvas' && document.getElementById('groupView');
    if (gv) { ov.classList.add('kauth-ov--inline'); gv.style.position = 'relative'; gv.appendChild(ov); } else document.body.appendChild(ov);
    shown = ov; try { a.focus(); } catch (e) {}
  }
  function hide() { if (shown) { shown.remove(); shown = null; } }
  /* A small login button in the top corner (only on pages that ask for it: <body data-kauth-btn>) */
  function mountButton() {
    if (!document.body.hasAttribute('data-kauth-btn') || !API) return;
    var c = document.createElement('style');
    c.textContent = '.kauth-pill{position:fixed;top:36px;right:44px;z-index:9000;display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;border:1px solid rgba(83,252,24,.5);background:rgba(6,19,10,.78);backdrop-filter:blur(8px);color:#e9ffe0;font:700 14px/1 system-ui,Arial,sans-serif;cursor:pointer;text-decoration:none;direction:rtl;transition:transform .2s,box-shadow .2s}' +
      '.kauth-pill:hover{transform:translateY(-1px);box-shadow:0 0 16px rgba(83,252,24,.35)}.kauth-pill b{color:#53fc18}' +
      '.kauth-pill .kdot{width:9px;height:9px;border-radius:50%;background:#53fc18;box-shadow:0 0 8px #53fc18}@media(max-width:520px){.kauth-pill{top:10px;right:14px;padding:7px 11px;font-size:13px}}';
    document.head.appendChild(c);
    var n = name(), el = document.createElement(n ? 'button' : 'a');
    el.className = 'kauth-pill'; el.setAttribute('aria-label', n ? 'מחובר כ-' + n + ', לחיצה להתנתקות' : 'התחברות עם Kick');
    if (n) {
      el.type = 'button'; el.title = 'לחיצה להתנתקות';
      el.innerHTML = '<span class="kdot"></span><span></span>'; el.lastChild.textContent = n;
      el.addEventListener('click', function () { if (confirm('להתנתק מ-Kick (' + n + ')?')) { ls(KEY, null); location.reload(); } });
    } else {
      el.href = url(); el.textContent = 'התחברות עם Kick';
    }
    var wrap = document.createElement('div'); wrap.setAttribute('role', 'region'); wrap.setAttribute('aria-label', 'חשבון Kick');
    wrap.appendChild(el); document.body.appendChild(wrap);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountButton); else mountButton();

  window.KAuth = { token: token, name: name, prompt: prompt, hide: hide, loginUrl: url, logout: function () { ls(KEY, null); }, error: err };
})();
