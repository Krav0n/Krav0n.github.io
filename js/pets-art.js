/* ════════════════════════════════════════════════════════════════════════
   Krav0n Pets — the 16 sea animals (inline SVG, no images)
   KPetArt.svg(species, stage, mood, opts) → '<svg …>'
   stage: 0 start — how the species begins life in nature (ORIGIN):
            egg_water  roe floating in the water       egg_nest  cracked egg in sand / on ice
            egg_case   "mermaid's purse" egg case      polyp     jellyfish polyp on a rock
            pup        newborn sea mammal next to its mother (no egg)
          1 baby (big head + eyes, short fins, soft colours) · 2 young (base colours)
          3 teen (longer body, some markings) · 4 adult (full markings)
          5 veteran (light-blue halo + bubble trail) · 6 legendary (crown + gold glow)
          7 mythic (grand crown with two rows of points + mythic halo)
   mood:  happy · hungry · dirty · tired · sad · sick · sleep · eat · love · dead
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var INK = '#0b1f45';
  var OUT = 'stroke="#0b1f45" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
  function f(n) { return +(+n).toFixed(1); }
  function f3(n) { return +(+n).toFixed(3); }

  /* ── colour + geometry helpers ─────────────────────────────────────── */
  function rgb(h) { h = String(h).replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); var n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return '#' + x.map(function (v, i) { return ('0' + Math.round(v + (y[i] - v) * t).toString(16)).slice(-2); }).join(''); }
  /* every colour in the markup moves towards white (the dark outline stays) */
  function soften(m, t) { return t ? m.replace(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi, function (h) { return h.toLowerCase() === INK ? h : mix(h, '#ffffff', t); }) : m; }
  function nums(s) { return (String(s || '').match(/-?\d*\.?\d+/g) || []).map(Number); }
  function bbox(m) {
    var xs = [], ys = [];
    String(m).replace(/\sd="([^"]+)"/g, function (_, d) { var n = nums(d); for (var i = 0; i + 1 < n.length; i += 2) { xs.push(n[i]); ys.push(n[i + 1]); } return _; });
    if (!xs.length) return null;
    return [Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys)];
  }
  function around(ax, ay, kx, ky, inner) {
    if (kx === 1 && ky === 1) return inner;
    return '<g transform="translate(' + f(ax) + ' ' + f(ay) + ') scale(' + f3(kx) + ' ' + f3(ky) + ') translate(' + f(-ax) + ' ' + f(-ay) + ')">' + inner + '</g>';
  }
  /* fins / tails / arms / wings shrink towards the point where they join the body (k < 1 = short, baby fins) */
  function grow(body, k) {
    if (k === 1) return body;
    return body
      .replace(/<path class="pa-(?:fin|tail)"[^>]*?\/>/g, function (m) { var n = nums((/\sd="([^"]+)"/.exec(m) || [])[1]); return n.length > 1 ? around(n[0], n[1], k, k, m) : m; })
      .replace(/<g class="pa-arms"[^>]*>[\s\S]*?<\/g>/g, function (m) { var b = bbox(m); return b ? around((b[0] + b[2]) / 2, b[1], (1 + k) / 2, k, m) : m; })
      .replace(/<path class="pa-wings"[^>]*?\/>/g, function (m) { var b = bbox(m); return b ? around((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, .6 + .4 * k, 1, m) : m; });
  }
  /* "some of the markings": every second shape of the adult pattern */
  function partial(m) { var i = 0; return m.replace(/<(?:circle|ellipse|path|line)\b[^>]*\/>/g, function (x) { return i++ % 2 ? '' : x; }); }

  /* ── the animals ───────────────────────────────────────────────────────
     body (behind the face; a string, or a function of the growth g), adult markings, eyes [x,y,r], mouth [x,y,size],
     cheeks, crown [x,y,scale], ax = long axis (h / v / r = round), trail = where veteran bubbles come from,
     pup = newborn colours + marks (sea mammals only) */
  var A = {
    whale: {
      he: 'לווייתן', c1: '#3aa8ff', c2: '#1450c0', ax: 'h', trail: [178, 98],
      body:
        '<g transform="translate(2,18) scale(.64)">' +
        '<path d="M30 115 C30 60 95 38 160 44 C215 49 245 78 250 100 C262 92 272 72 292 60 C294 86 284 110 268 121 C285 130 294 150 291 168 C272 154 258 140 248 133 C236 162 198 178 140 178 C70 178 30 160 30 115 Z" fill="url(#G1)" ' + OUT + ' stroke-width="4.5"/>' +
        '<path d="M38 132 C58 162 108 172 152 170 C122 160 82 152 38 132 Z" fill="#cfefff" opacity=".9"/>' +
        '<path class="pa-fin" d="M118 150 C128 176 150 188 168 182 C157 170 146 160 140 148 Z" fill="#1450c0" ' + OUT + ' stroke-width="4"/>' +
        '</g>' +
        '<path class="pa-spout" d="M58 40 Q54 24 44 18 M58 40 Q60 22 68 14 M58 40 Q64 28 78 26" stroke="#9ee8ff" stroke-width="4" fill="none" stroke-linecap="round"/>',
      adult: '<g fill="#0d3a9e" opacity=".45"><path d="M104 66 q10 -4 20 2"/><path d="M110 76 q10 -4 20 2"/><path d="M116 86 q10 -4 20 2"/></g>' +
        '<g stroke="#0d3a9e" stroke-width="3" fill="none" opacity=".55" stroke-linecap="round"><path d="M104 64 q10 -5 20 1"/><path d="M110 74 q10 -5 20 1"/><path d="M116 84 q10 -5 20 1"/></g>',
      eyes: [[58, 78, 8]], mouth: [56, 96, 1], cheeks: [[44, 92]], crown: [62, 38, 1],
      pup: { c1: '#a9dcff', c2: '#5b9be8', marks: '<g stroke="#f4fbff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"><path d="M94 62 C90 78 90 96 94 112"/><path d="M108 60 C104 78 104 98 108 116"/><path d="M122 62 C118 80 118 98 122 114"/></g>' }
    },

    octopus: {
      he: 'תמנון', c1: '#c98bff', c2: '#7a3cd6', ax: 'v', trail: [156, 136],
      body:
        '<g class="pa-arms" fill="url(#G1)" ' + OUT + '>' +
        '<path d="M62 92 C50 112 38 120 30 138 C42 140 52 128 60 118 C64 112 70 104 74 98 Z"/>' +
        '<path d="M76 100 C72 120 64 134 66 152 C78 146 82 130 84 118 C86 112 88 106 88 102 Z"/>' +
        '<path d="M92 104 C94 124 92 140 100 154 C108 140 106 124 108 104 Z"/>' +
        '<path d="M112 102 C112 106 114 112 116 118 C118 130 122 146 134 152 C136 134 128 120 124 100 Z"/>' +
        '<path d="M126 98 C130 104 136 112 140 118 C148 128 158 140 170 138 C162 120 150 112 138 92 Z"/>' +
        '<circle cx="38" cy="132" r="2.6" fill="#f3d6ff" stroke="none" opacity=".9"/><circle cx="70" cy="140" r="2.6" fill="#f3d6ff" stroke="none" opacity=".9"/><circle cx="100" cy="142" r="2.6" fill="#f3d6ff" stroke="none" opacity=".9"/><circle cx="128" cy="140" r="2.6" fill="#f3d6ff" stroke="none" opacity=".9"/><circle cx="160" cy="132" r="2.6" fill="#f3d6ff" stroke="none" opacity=".9"/>' +
        '</g>' +
        '<ellipse cx="100" cy="66" rx="48" ry="44" fill="url(#G1)" ' + OUT + '/>' +
        '<ellipse cx="84" cy="40" rx="14" ry="8" fill="#fff" opacity=".35" transform="rotate(-25 84 40)"/>',
      adult: '<g fill="#5a22b0" opacity=".5"><circle cx="72" cy="48" r="5"/><circle cx="128" cy="46" r="6"/><circle cx="114" cy="30" r="4"/><circle cx="138" cy="66" r="4"/><circle cx="62" cy="68" r="3.5"/></g>',
      eyes: [[84, 70, 9], [116, 70, 9]], mouth: [100, 90, 1], cheeks: [[70, 86], [130, 86]], crown: [100, 22, 1]
    },

    turtle: {
      he: 'צב ים', c1: '#a7c96a', c2: '#5d8a3a', lid: '#6fbfa3', ax: 'h', trail: [182, 108],
      body:
        '<path d="M88 72 C98 56 110 42 128 32 C122 50 110 64 100 76 Z" fill="#6fbfa3" ' + OUT + '/>' +
        '<path class="pa-tail" d="M156 96 C166 100 178 108 186 118 C174 118 162 112 152 106 Z" fill="#8fd9c0" ' + OUT + '/>' +
        '<path d="M56 78 C60 84 62 94 58 100 L44 98 L42 80 Z" fill="#8fd9c0" ' + OUT + '/>' +
        '<ellipse cx="38" cy="86" rx="24" ry="17" fill="#8fd9c0" ' + OUT + '/>' +
        '<path d="M56 90 C56 64 88 48 124 50 C154 52 176 68 176 88 C176 102 152 110 118 110 C84 110 56 104 56 90 Z" fill="url(#G1)" ' + OUT + '/>' +
        '<path d="M60 96 C82 108 142 110 172 96" stroke="#f1e3a0" stroke-width="5" fill="none" stroke-linecap="round"/>' +
        '<path class="pa-fin" d="M74 100 C90 114 112 132 140 144 C128 128 112 112 96 100 Z" fill="#8fd9c0" ' + OUT + '/>',
      adult: '<g fill="none" stroke="#3f6b27" stroke-width="2.6" stroke-linejoin="round" opacity=".85">' +
        '<path d="M96 64 L112 58 L128 62 L132 78 L116 86 L100 80 Z"/><path d="M132 78 L150 72 L164 82"/><path d="M100 80 L82 84 L70 92"/><path d="M116 86 L118 104"/><path d="M128 62 L136 54"/><path d="M96 64 L86 58"/></g>' +
        '<g fill="#4fa385" opacity=".7"><circle cx="30" cy="78" r="2.4"/><circle cx="46" cy="94" r="2"/><circle cx="104" cy="116" r="2.4"/><circle cx="120" cy="128" r="2.2"/></g>',
      eyes: [[32, 82, 7]], mouth: [23, 94, .8], cheeks: [[42, 94]], crown: [38, 62, .8]
    },

    fish: {
      he: 'דג', c1: '#ffb347', c2: '#ff7a1a', ax: 'h', trail: [180, 86],
      body:
        '<path class="pa-tail" d="M142 86 C160 66 176 58 186 56 C180 74 180 98 186 116 C176 114 160 106 142 86 Z" fill="url(#G1)" ' + OUT + '/>' +
        '<path d="M86 50 C96 30 116 28 128 36 C120 40 112 46 108 52 Z" fill="#ff7a1a" ' + OUT + '/>' +
        '<ellipse cx="92" cy="86" rx="58" ry="40" fill="url(#G1)" ' + OUT + '/>' +
        '<path d="M70 48 C62 70 62 102 70 124 L84 126 C76 102 76 70 84 46 Z" fill="#fff" ' + OUT + ' stroke-width="2.5"/>' +
        '<path d="M112 48 C106 70 106 102 112 124 L124 120 C118 100 118 72 124 52 Z" fill="#fff" ' + OUT + ' stroke-width="2.5"/>' +
        '<path class="pa-fin" d="M90 110 C96 128 108 134 116 132 C112 124 106 116 104 108 Z" fill="#ff7a1a" ' + OUT + '/>',
      adult: '<g fill="none" stroke="#111" stroke-width="3.5" opacity=".85"><path d="M68 50 C60 70 60 102 68 122"/><path d="M86 48 C78 70 78 102 86 124"/><path d="M110 50 C104 70 104 102 110 122"/><path d="M126 54 C120 72 120 100 126 118"/></g>' +
        '<path d="M150 70 L170 62 M150 100 L170 110" stroke="#fff" stroke-width="3" opacity=".7" stroke-linecap="round"/>',
      eyes: [[52, 78, 9]], mouth: [40, 96, .8], cheeks: [[52, 96]], crown: [70, 38, .9]
    },

    shark: {
      he: 'כריש', c1: '#8fb4d8', c2: '#4f7aa8', ax: 'h', trail: [182, 86],
      body:
        '<path class="pa-tail" d="M156 84 C168 62 178 46 190 38 C188 62 186 76 180 90 C186 104 188 116 188 128 C176 118 166 104 156 96 Z" fill="url(#G1)" ' + OUT + '/>' +
        '<path d="M96 52 C100 30 112 18 124 14 C122 30 122 44 128 56 Z" fill="#6b93bd" ' + OUT + '/>' +
        '<path d="M18 90 C18 66 54 50 100 52 C136 54 160 70 166 90 C160 112 130 124 96 124 C52 124 18 112 18 90 Z" fill="url(#G1)" ' + OUT + '/>' +
        '<path d="M22 96 C36 112 66 120 98 120 C126 120 148 112 160 100 C130 108 70 110 22 96 Z" fill="#eef7ff"/>' +
        '<path class="pa-fin" d="M90 112 C88 128 94 140 106 146 C108 132 108 122 106 114 Z" fill="#6b93bd" ' + OUT + '/>',
      adult: '<g stroke="#2f5680" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"><path d="M86 74 q-4 8 0 16"/><path d="M94 72 q-4 9 0 18"/><path d="M102 72 q-4 9 0 18"/></g>' +
        '<path d="M112 58 C128 60 146 68 156 80" stroke="#2f5680" stroke-width="5" fill="none" opacity=".45" stroke-linecap="round"/>',
      eyes: [[50, 80, 7.5]], mouth: [46, 102, 1], cheeks: [[62, 98]], crown: [60, 50, .9]
    },

    crab: {
      he: 'סרטן', c1: '#ff7b6b', c2: '#d63a2f', ax: 'h', trail: [168, 136],
      /* the claws (arm + pincer) grow with the animal */
      body: function (g) {
        var k = g.fin;
        return '<g stroke="#a82a22" stroke-width="7" stroke-linecap="round" fill="none">' +
          '<path d="M62 112 L38 132"/><path d="M66 120 L48 144"/><path d="M138 112 L162 132"/><path d="M134 120 L152 144"/></g>' +
          around(58, 92, k, k, '<path class="pa-claw" d="M58 92 C42 88 30 74 30 60" stroke="#d63a2f" stroke-width="9" fill="none" stroke-linecap="round"/>' +
            '<path d="M14 52 C14 34 34 30 40 42 L30 50 L42 58 C36 72 14 70 14 52 Z" fill="url(#G1)" ' + OUT + '/>') +
          around(142, 92, k, k, '<path class="pa-claw2" d="M142 92 C158 88 170 74 170 60" stroke="#d63a2f" stroke-width="9" fill="none" stroke-linecap="round"/>' +
            '<path d="M186 52 C186 34 166 30 160 42 L170 50 L158 58 C164 72 186 70 186 52 Z" fill="url(#G1)" ' + OUT + '/>') +
          '<path d="M86 72 L80 42 M114 72 L120 42" stroke="#d63a2f" stroke-width="6" stroke-linecap="round"/>' +
          '<ellipse cx="100" cy="98" rx="54" ry="34" fill="url(#G1)" ' + OUT + '/>' +
          '<circle cx="80" cy="40" r="13" fill="#fff" ' + OUT + '/><circle cx="120" cy="40" r="13" fill="#fff" ' + OUT + '/>';
      },
      adult: '<g fill="#a82a22" opacity=".55"><circle cx="72" cy="88" r="4"/><circle cx="128" cy="88" r="4"/><circle cx="100" cy="76" r="4.5"/><circle cx="86" cy="80" r="3"/><circle cx="114" cy="80" r="3"/></g>' +
        '<path d="M58 80 L50 72 M142 80 L150 72" stroke="#0b1f45" stroke-width="3" stroke-linecap="round"/>',
      eyes: [[80, 40, 8], [120, 40, 8]], mouth: [100, 106, 1], cheeks: [[70, 104], [130, 104]], crown: [100, 14, .9], noWhite: true
    },

    dolphin: {
      he: 'דולפין', c1: '#7fd0ff', c2: '#3a8fd6', ax: 'h', trail: [184, 80],
      body:
        '<path class="pa-tail" d="M150 74 C164 70 176 60 186 46 C188 58 184 68 176 76 C186 84 192 94 190 104 C178 96 166 88 150 88 Z" fill="url(#G1)" ' + OUT + '/>' +
        '<path d="M98 50 C102 34 114 24 128 20 C124 34 124 44 126 54 Z" fill="#3a8fd6" ' + OUT + '/>' +
        '<path d="M10 92 C10 86 22 84 34 82 C48 62 80 50 112 54 C140 58 158 70 160 82 C154 102 120 116 82 114 C58 112 40 104 32 98 C22 100 10 98 10 92 Z" fill="url(#G1)" ' + OUT + '/>' +
        '<path d="M14 94 C26 96 36 96 44 100 C62 110 100 114 132 104 C110 108 70 104 40 92 C30 92 20 92 14 94 Z" fill="#e6f7ff"/>' +
        '<path class="pa-fin" d="M80 106 C78 122 84 132 96 136 C98 124 96 114 94 108 Z" fill="#3a8fd6" ' + OUT + '/>',
      adult: '<path d="M60 70 C80 62 110 62 140 72" stroke="#1d6bb0" stroke-width="6" fill="none" opacity=".4" stroke-linecap="round"/>' +
        '<g fill="#fff" opacity=".8"><circle cx="70" cy="64" r="2"/><circle cx="96" cy="60" r="2.5"/><circle cx="122" cy="64" r="2"/></g>',
      eyes: [[48, 80, 7]], mouth: [28, 94, .8], cheeks: [[46, 96]], crown: [56, 56, .85],
      pup: { c1: '#b2e4ff', c2: '#6aa8dd', marks: '<g stroke="#f4fbff" stroke-width="2.6" fill="none" stroke-linecap="round" opacity=".85"><path d="M74 62 C71 76 71 92 74 106"/><path d="M88 60 C85 76 85 94 88 110"/><path d="M102 60 C99 76 99 94 102 110"/><path d="M116 62 C113 76 113 92 116 106"/></g>' }
    },

    seal: {
      he: 'כלב ים', c1: '#c9d4e2', c2: '#8a9bb3', ax: 'h', trail: [186, 118],
      body:
        '<path class="pa-tail" d="M160 116 C172 110 184 110 192 116 C186 120 186 128 192 134 C182 138 170 132 160 126 Z" fill="#8a9bb3" ' + OUT + '/>' +
        '<path d="M40 96 C40 70 70 58 110 62 C146 66 168 90 166 116 C164 132 140 138 100 138 C60 138 40 124 40 96 Z" fill="url(#G1)" ' + OUT + '/>' +
        '<path class="pa-fin" d="M76 126 C70 138 62 144 54 146 C56 136 62 128 70 122 Z" fill="#8a9bb3" ' + OUT + '/>' +
        '<circle cx="60" cy="76" r="36" fill="url(#G1)" ' + OUT + '/>' +
        '<ellipse cx="60" cy="90" rx="16" ry="11" fill="#eef3f9"/>' +
        '<ellipse cx="60" cy="84" rx="6" ry="4" fill="#0b1f45"/>' +
        '<g stroke="#0b1f45" stroke-width="1.8" stroke-linecap="round"><path d="M48 90 L30 86"/><path d="M48 94 L30 96"/><path d="M72 90 L90 86"/><path d="M72 94 L90 96"/></g>',
      adult: '<g fill="#6f819c" opacity=".6"><ellipse cx="116" cy="86" rx="6" ry="4"/><ellipse cx="136" cy="98" rx="5" ry="3.5"/><ellipse cx="104" cy="106" rx="4" ry="3"/><ellipse cx="146" cy="116" rx="4.5" ry="3"/><ellipse cx="84" cy="54" rx="3.5" ry="2.5"/></g>',
      eyes: [[46, 70, 7.5], [74, 70, 7.5]], mouth: [60, 98, .7], cheeks: [[36, 86], [84, 86]], crown: [60, 36, .95],
      /* newborn seals wear a white fluffy coat */
      pup: { c1: '#ffffff', c2: '#dde6f1', marks: '<g stroke="#b9c7da" stroke-width="2.2" fill="none" stroke-linecap="round"><path d="M46 44 q4 -7 8 0 q4 -7 8 0 q4 -7 8 0"/><path d="M98 66 q4 -6 8 0 q4 -6 8 0 q4 -6 8 0"/><path d="M130 82 q3 -5 6 0 q3 -5 6 0"/></g>' }
    },

    jelly: {
      he: 'מדוזה', c1: '#ff9ad5', c2: '#a46bff', ax: 'v', trail: [150, 136],
      body:
        '<g class="pa-arms" fill="none" stroke-linecap="round">' +
        '<path d="M64 92 C58 108 70 120 62 136 C56 146 62 152 66 154" stroke="#ff9ad5" stroke-width="5"/>' +
        '<path d="M84 96 C80 114 92 126 84 142" stroke="#c99bff" stroke-width="5"/>' +
        '<path d="M100 96 C104 116 94 130 102 150" stroke="#ff9ad5" stroke-width="5"/>' +
        '<path d="M116 96 C120 114 108 126 116 142" stroke="#c99bff" stroke-width="5"/>' +
        '<path d="M136 92 C142 108 130 120 138 136 C144 146 138 152 134 154" stroke="#ff9ad5" stroke-width="5"/>' +
        '<path d="M92 96 C86 108 98 114 92 124 M108 96 C114 108 102 114 108 124" stroke="#fff" stroke-width="3" opacity=".6"/>' +
        '</g>' +
        '<path d="M48 88 C48 48 72 26 100 26 C128 26 152 48 152 88 C144 94 138 88 130 94 C122 88 116 96 108 92 C100 98 92 92 84 96 C76 90 70 96 62 92 C56 96 52 92 48 88 Z" fill="url(#G1)" fill-opacity=".92" ' + OUT + '/>' +
        '<ellipse cx="80" cy="44" rx="16" ry="8" fill="#fff" opacity=".4" transform="rotate(-20 80 44)"/>',
      adult: '<g fill="none" stroke="#fff" stroke-width="2.5" opacity=".55"><path d="M70 82 C70 60 84 44 100 44 C116 44 130 60 130 82"/></g>' +
        '<g fill="#fff6" ><circle cx="100" cy="36" r="3"/><circle cx="124" cy="52" r="2.5"/><circle cx="76" cy="58" r="2.5"/></g>',
      eyes: [[84, 64, 8], [116, 64, 8]], mouth: [100, 80, .9], cheeks: [[70, 76], [130, 76]], crown: [100, 18, .9]
    },

    urchin: {
      he: 'קיפוד ים', c1: '#b48cff', c2: '#5b2fb0', ax: 'r', trail: [158, 138],
      /* the spines get longer as it grows */
      body: function (g) {
        var s = '<g class="pa-spines" stroke="#4a2391" stroke-width="5" stroke-linecap="round">';
        for (var i = 0; i < 22; i++) {
          var a = i / 22 * Math.PI * 2, r1 = 38, r2 = 38 + ((i % 2 ? 58 : 64) - 38) * g.fin;
          s += '<line x1="' + f(100 + Math.cos(a) * r1) + '" y1="' + f(88 + Math.sin(a) * r1) + '" x2="' + f(100 + Math.cos(a) * r2) + '" y2="' + f(88 + Math.sin(a) * r2) + '"/>';
        }
        return s + '</g><circle cx="100" cy="88" r="44" fill="url(#G1)" ' + OUT + '/>' +
          '<ellipse cx="84" cy="66" rx="12" ry="7" fill="#fff" opacity=".35" transform="rotate(-30 84 66)"/>';
      },
      adult: function (g) {
        var s = '<g fill="#ffe27a">', r = 38 + 26 * g.fin;
        for (var i = 0; i < 22; i += 2) { var a = i / 22 * Math.PI * 2; s += '<circle cx="' + f(100 + Math.cos(a) * r) + '" cy="' + f(88 + Math.sin(a) * r) + '" r="3.6"/>'; }
        return s + '</g><g fill="#4a2391" opacity=".45"><circle cx="70" cy="96" r="3"/><circle cx="130" cy="96" r="3"/><circle cx="100" cy="120" r="3"/><circle cx="118" cy="114" r="2.4"/><circle cx="82" cy="114" r="2.4"/></g>';
      },
      eyes: [[86, 84, 8.5], [114, 84, 8.5]], mouth: [100, 104, 1], cheeks: [[74, 100], [126, 100]], crown: [100, 30, .95]
    },

    seahorse: {
      he: 'סוסון ים', c1: '#ffd34d', c2: '#f29a1d', ax: 'v', trail: [146, 128],
      body:
        '<path class="pa-fin" d="M128 70 C146 66 154 80 150 96 C144 92 136 86 128 84 Z" fill="#ffe9a3" ' + OUT + '/>' +
        '<path d="M100 22 C122 18 138 32 134 54 C130 72 116 80 118 98 C120 116 136 120 134 138 C132 152 112 156 104 146 C98 138 108 130 114 136 C118 128 104 120 100 106 C96 88 104 76 102 62 C98 64 88 64 78 62 L50 60 C46 56 46 50 50 46 L78 44 C82 30 90 24 100 22 Z" fill="url(#G1)" ' + OUT + '/>' +
        '<path d="M104 70 C112 70 116 74 116 78 M104 84 C112 84 114 88 114 92 M108 100 C114 100 118 104 118 108" stroke="#c97a10" stroke-width="2.5" fill="none" stroke-linecap="round"/>' +
        '<path d="M100 22 L104 10 L110 20 L116 10 L118 24" fill="#f29a1d" ' + OUT + ' stroke-width="2.5"/>',
      adult: '<g fill="#c97a10" opacity=".55"><circle cx="120" cy="40" r="3"/><circle cx="126" cy="54" r="3"/><circle cx="112" cy="116" r="2.6"/><circle cx="126" cy="128" r="2.6"/></g>' +
        '<path d="M134 40 L146 34 M132 56 L146 54 M122 76 L136 78" stroke="#f29a1d" stroke-width="3.5" stroke-linecap="round"/>',
      eyes: [[100, 40, 7.5]], mouth: [56, 54, .7], cheeks: [[98, 56]], crown: [106, 4, .8]
    }
  };

  A.puffer = {
    he: 'דג נופח', c1: '#ffe066', c2: '#f5a623', lid: '#e0951a', ax: 'r', trail: [176, 92],
    /* the spikes get longer as it grows */
    body: function (g) {
      var s = '<g fill="#e0951a" ' + OUT + ' stroke-width="2">', R = 46 + 14 * g.fin;
      for (var i = 0; i < 16; i++) {
        var a = i / 16 * Math.PI * 2, c = Math.cos(a), n = Math.sin(a);
        s += '<path d="M' + f(96 + c * 46 - n * 6) + ' ' + f(88 + n * 46 + c * 6) + ' L' + f(96 + c * R) + ' ' + f(88 + n * R) + ' L' + f(96 + c * 46 + n * 6) + ' ' + f(88 + n * 46 - c * 6) + ' Z"/>';
      }
      return s + '</g>' +
        '<path class="pa-tail" d="M146 88 C158 76 170 70 180 70 C176 82 176 94 180 106 C170 106 158 100 146 88 Z" fill="#f5a623" ' + OUT + '/>' +
        '<circle cx="96" cy="88" r="50" fill="url(#G1)" ' + OUT + '/>' +
        '<path d="M58 104 C70 128 120 130 136 108 C120 120 76 120 58 104 Z" fill="#fff7d1" opacity=".9"/>' +
        '<path class="pa-fin" d="M130 96 C142 102 146 114 142 120 C134 116 128 108 126 100 Z" fill="#f5a623" ' + OUT + '/>' +
        '<ellipse cx="78" cy="56" rx="13" ry="7" fill="#fff" opacity=".4" transform="rotate(-25 78 56)"/>';
    },
    adult: '<g fill="#b8740f" opacity=".55"><circle cx="104" cy="52" r="4"/><circle cx="122" cy="62" r="3.5"/><circle cx="128" cy="80" r="3"/><circle cx="66" cy="64" r="3"/><circle cx="118" cy="46" r="2.5"/></g>',
    eyes: [[80, 80, 9], [110, 80, 9]], mouth: [95, 102, .8], cheeks: [[68, 96], [122, 96]], crown: [96, 30, .95]
  };

  A.star = {
    he: 'כוכב ים', c1: '#ff9a76', c2: '#e8553b', lid: '#d9482f', ax: 'r', trail: [164, 138],
    /* the arms get longer as it grows */
    body: function (g) {
      var p = '', R = 34 + 32 * g.fin;
      for (var i = 0; i < 10; i++) {
        var a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 30 : R;
        p += (i ? ' L' : 'M') + f(100 + Math.cos(a) * r) + ' ' + f(92 + Math.sin(a) * r);
      }
      return '<path class="pa-star" d="' + p + ' Z" fill="url(#G1)" ' + OUT + ' stroke-width="5" stroke-linejoin="round"/>' +
        '<ellipse cx="88" cy="70" rx="10" ry="5" fill="#fff" opacity=".35" transform="rotate(-20 88 70)"/>';
    },
    adult: function (g) {
      var s = '<g fill="#fff3e0" opacity=".85">', k = (34 + 32 * g.fin) / 66;
      for (var i = 0; i < 5; i++) {
        var a = -Math.PI / 2 + i * Math.PI * 2 / 5;
        [36, 48].forEach(function (r) { s += '<circle cx="' + f(100 + Math.cos(a) * r * k) + '" cy="' + f(92 + Math.sin(a) * r * k) + '" r="3"/>'; });
      }
      return s + '</g>';
    },
    eyes: [[89, 86, 8], [111, 86, 8]], mouth: [100, 104, .8], cheeks: [[78, 100], [122, 100]], crown: [100, 24, .8]
  };

  A.penguin = {
    he: 'פינגווין', c1: '#3b4a6e', c2: '#151b2e', lid: '#26304a', ax: 'v', trail: [150, 140],
    body:
      '<g fill="#ffa62b" ' + OUT + ' stroke-width="2.5"><path d="M78 146 C70 150 70 156 80 156 C88 156 94 152 92 146 Z"/><path d="M122 146 C130 150 130 156 120 156 C112 156 106 152 108 146 Z"/></g>' +
      '<path class="pa-fin" d="M58 84 C40 96 34 116 40 124 C50 118 58 106 62 96 Z" fill="#26304a" ' + OUT + '/>' +
      '<path class="pa-fin" d="M142 84 C160 96 166 116 160 124 C150 118 142 106 138 96 Z" fill="#26304a" ' + OUT + '/>' +
      '<ellipse cx="100" cy="94" rx="46" ry="60" fill="url(#G1)" ' + OUT + '/>' +
      '<path d="M100 150 C76 150 64 132 64 108 C64 90 72 80 84 76 C90 74 96 78 100 82 C104 78 110 74 116 76 C128 80 136 90 136 108 C136 132 124 150 100 150 Z" fill="#f4f8ff"/>' +
      '<path d="M66 70 C72 52 88 46 100 54 C112 46 128 52 134 70 C126 76 112 74 100 84 C88 74 74 76 66 70 Z" fill="#f4f8ff"/>' +
      '<path d="M92 80 L108 80 L100 92 Z" fill="#ffa62b" ' + OUT + ' stroke-width="2.5"/>',
    adult: '<g fill="#ffcf3f" opacity=".9"><path d="M66 84 C60 92 60 102 64 108 C68 100 72 92 74 86 Z"/><path d="M134 84 C140 92 140 102 136 108 C132 100 128 92 126 86 Z"/></g>' +
      '<path d="M84 110 L100 118 L116 110 L116 124 L100 116 L84 124 Z" fill="#e8344e" stroke="#0b1f45" stroke-width="2" stroke-linejoin="round"/>',
    eyes: [[86, 68, 7.5], [114, 68, 7.5]], mouth: [100, 98, .6], cheeks: [[76, 82], [124, 82]], crown: [100, 30, .9]
  };

  A.otter = {
    he: 'לוטרת ים', c1: '#b07a4f', c2: '#7a4e2d', lid: '#7a4e2d', ax: 'v', trail: [172, 118],
    body:
      '<path class="pa-tail" d="M138 132 C156 136 172 130 180 118 C170 140 152 150 134 146 Z" fill="#7a4e2d" ' + OUT + '/>' +
      '<ellipse cx="100" cy="112" rx="46" ry="42" fill="url(#G1)" ' + OUT + '/>' +
      '<ellipse cx="100" cy="118" rx="28" ry="26" fill="#d9b38c"/>' +
      '<circle cx="70" cy="40" r="8" fill="#7a4e2d" ' + OUT + '/><circle cx="130" cy="40" r="8" fill="#7a4e2d" ' + OUT + '/>' +
      '<circle cx="100" cy="64" r="38" fill="url(#G1)" ' + OUT + '/>' +
      '<ellipse cx="100" cy="76" rx="22" ry="15" fill="#efd9bf"/>' +
      '<ellipse cx="100" cy="70" rx="7" ry="5" fill="#2a1a10"/>' +
      '<g stroke="#2a1a10" stroke-width="1.6" stroke-linecap="round"><path d="M86 76 L68 72"/><path d="M86 80 L68 82"/><path d="M114 76 L132 72"/><path d="M114 80 L132 82"/></g>' +
      '<g fill="#7a4e2d" ' + OUT + ' stroke-width="2.5"><ellipse cx="86" cy="108" rx="10" ry="8"/><ellipse cx="114" cy="108" rx="10" ry="8"/></g>',
    adult: '<path d="M100 100 C110 100 116 108 112 116 L88 116 C84 108 90 100 100 100 Z" fill="#ff9fb5" stroke="#0b1f45" stroke-width="2"/>' +
      '<path d="M94 104 L96 115 M100 102 L100 115 M106 104 L104 115" stroke="#c9677f" stroke-width="1.6"/>' +
      '<g fill="#efd9bf" opacity=".7"><path d="M72 46 C80 34 92 30 100 32 C92 36 84 42 78 52 Z"/><path d="M128 46 C120 34 108 30 100 32 C108 36 116 42 122 52 Z"/></g>',
    eyes: [[86, 58, 7], [114, 58, 7]], mouth: [100, 82, .7], cheeks: [[74, 74], [126, 74]], crown: [100, 24, .9],
    /* newborn sea otters have fluffy light "natal" fur */
    pup: { c1: '#ecd0aa', c2: '#bb8f62', marks: '<g stroke="#8a5a35" stroke-width="2.2" fill="none" stroke-linecap="round"><path d="M86 30 q4 -7 8 0 q4 -7 8 0 q4 -7 8 0"/><path d="M68 96 q3 -5 6 0 q3 -5 6 0"/><path d="M120 96 q3 -5 6 0 q3 -5 6 0"/></g>' }
  };

  A.manta = {
    he: 'מנטה ריי', c1: '#9cc2f5', c2: '#4a72b8', lid: '#4a72b8', ax: 'h', trail: [124, 150],
    body:
      '<path d="M100 116 C102 132 106 146 116 162" stroke="#4a72b8" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      '<path class="pa-wings" d="M100 50 C122 50 140 62 156 76 C168 86 180 92 192 92 C176 104 154 110 134 112 C122 114 110 118 100 122 C90 118 78 114 66 112 C46 110 24 104 8 92 C20 92 32 86 44 76 C60 62 78 50 100 50 Z" fill="url(#G1)" ' + OUT + '/>' +
      '<path d="M84 52 C80 44 80 38 84 34 C88 40 90 46 92 50 Z" fill="#4a72b8" ' + OUT + ' stroke-width="2.5"/>' +
      '<path d="M116 52 C120 44 120 38 116 34 C112 40 110 46 108 50 Z" fill="#4a72b8" ' + OUT + ' stroke-width="2.5"/>' +
      '<path d="M60 96 C80 104 120 104 140 96" stroke="#e6f0ff" stroke-width="2" fill="none" opacity=".6"/>',
    adult: '<g fill="#e6f0ff" opacity=".7"><circle cx="64" cy="84" r="4"/><circle cx="136" cy="84" r="4"/><circle cx="48" cy="92" r="2.8"/><circle cx="152" cy="92" r="2.8"/><circle cx="76" cy="72" r="2.6"/><circle cx="124" cy="72" r="2.6"/></g>',
    eyes: [[86, 70, 7], [114, 70, 7]], mouth: [100, 88, .8], cheeks: [[76, 84], [124, 84]], crown: [100, 28, .85]
  };

  var ORDER = ['whale', 'octopus', 'turtle', 'fish', 'shark', 'crab', 'dolphin', 'seal', 'jelly', 'urchin', 'seahorse', 'puffer', 'star', 'penguin', 'otter', 'manta'];

  /* How each species starts life — same table as the server (pets-worker/src/index.js) */
  var ORIGIN = {
    fish: 'egg_water', puffer: 'egg_water', seahorse: 'egg_water', octopus: 'egg_water', crab: 'egg_water', urchin: 'egg_water', star: 'egg_water',
    turtle: 'egg_nest', penguin: 'egg_nest', shark: 'egg_case', manta: 'egg_case', jelly: 'polyp',
    whale: 'pup', dolphin: 'pup', seal: 'pup', otter: 'pup'
  };
  var ORIGIN_HE = { egg_water: 'ביצה במים', egg_nest: 'ביצה בקן', egg_case: 'נרתיק ביצה', polyp: 'פוליפ', pup: 'גור שנולד עכשיו' };
  function origin(species) { return ORIGIN[species] || null; }
  function originHe(species) {
    if (species === 'turtle') return 'ביצה בחול';
    if (species === 'penguin') return 'ביצה על הקרח';
    return ORIGIN_HE[ORIGIN[species]] || '';
  }

  var STAGE = [{ he: 'התחלה' }, { he: 'תינוק' }, { he: 'צעיר' }, { he: 'מתבגר' }, { he: 'בוגר' }, { he: 'ותיק' }, { he: 'אגדי' }, { he: 'מיתולוגי' }];
  /* What really changes from stage to stage:
     s size · len stretch along the long axis (< 1 stubby, > 1 lanky) · fin length of fins / tail / arms / spines
     eye eye size · soft colours (towards white) · pat markings (0 none, .5 some, 1 all) · cy where it floats */
  var GROW = [
    null,
    { s: .66, len: .82, fin: .55, eye: 1.42, soft: .4, pat: 0, cy: 96, cheeks: true },   // 1 baby: big head + eyes, short fins, soft colours
    { s: .76, len: .92, fin: .8, eye: 1.2, soft: 0, pat: 0, cy: 93 },                    // 2 young: base colours
    { s: .84, len: 1.08, fin: .95, eye: 1.08, soft: 0, pat: .5, cy: 90 },                // 3 teen: longer body, some markings
    { s: .92, len: 1, fin: 1, eye: 1, soft: 0, pat: 1, cy: 88 },                         // 4 adult: all markings
    { s: .93, len: 1, fin: 1, eye: 1, soft: 0, pat: 1, cy: 88 },                         // 5 veteran: + light-blue halo + bubble trail
    { s: .92, len: 1, fin: 1, eye: 1, soft: 0, pat: 1, cy: 94 },                         // 6 legendary: + crown + gold glow
    { s: .92, len: 1, fin: 1, eye: 1, soft: 0, pat: 1, cy: 94 }                          // 7 mythic: + grand two-row crown + mythic halo
  ];
  var PUP = { s: .58, len: .8, fin: .45, eye: 1.5, soft: 0, pat: 0, cy: 98, cheeks: true };

  /* ── face ──────────────────────────────────────────────────────────── */
  function eye(x, y, r, mood, sp) {
    var ink = INK, w = sp.noWhite ? '' : '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(r) + '" fill="#fff" stroke="' + ink + '" stroke-width="2"/>';
    var pr = r * .58;
    x = f(x); y = f(y); r = f(r);
    switch (mood) {
      case 'sleep': return '<path d="M' + f(x - r) + ' ' + y + ' Q' + x + ' ' + f(y + r * .8) + ' ' + f(x + r) + ' ' + y + '" stroke="' + ink + '" stroke-width="3" fill="none" stroke-linecap="round"/>';
      case 'eat': case 'love': return '<path d="M' + f(x - r) + ' ' + f(y + 2) + ' Q' + x + ' ' + f(y - r * 1.1) + ' ' + f(x + r) + ' ' + f(y + 2) + '" stroke="' + ink + '" stroke-width="3.2" fill="none" stroke-linecap="round"/>';
      case 'dead': return '<path d="M' + f(x - r * .7) + ' ' + f(y - r * .7) + ' L' + f(x + r * .7) + ' ' + f(y + r * .7) + ' M' + f(x + r * .7) + ' ' + f(y - r * .7) + ' L' + f(x - r * .7) + ' ' + f(y + r * .7) + '" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/>';
      case 'tired':
        return w + '<circle cx="' + x + '" cy="' + f(y + r * .2) + '" r="' + f(pr) + '" fill="' + ink + '"/>' +
          '<path d="M' + f(x - r - 1) + ' ' + f(y - r - 1) + ' H' + f(x + r + 1) + ' V' + f(y + 1) + ' Q' + x + ' ' + f(y + 3) + ' ' + f(x - r - 1) + ' ' + f(y + 1) + ' Z" fill="' + (sp.lid || sp.c2) + '" stroke="' + ink + '" stroke-width="2"/>';
      case 'sad': case 'sick': case 'dirty':
        return w + '<circle cx="' + x + '" cy="' + f(y + r * .25) + '" r="' + f(pr) + '" fill="' + ink + '"/><circle cx="' + f(x - pr * .35) + '" cy="' + f(y + r * .05) + '" r="' + f(pr * .35) + '" fill="#fff"/>' +
          '<path d="M' + f(x - r) + ' ' + f(y - r - 3) + ' L' + f(x + r) + ' ' + f(y - r - 7) + '" stroke="' + ink + '" stroke-width="2.6" stroke-linecap="round"' + (x < 100 ? '' : ' transform="scale(-1 1) translate(' + f(-2 * x) + ' 0)"') + '/>' +
          (mood === 'sad' || mood === 'sick' ? '<path d="M' + f(x + r * .4) + ' ' + f(y + r + 2) + ' q-3 6 0 8 q3 -2 0 -8" fill="#7fd6ff"/>' : '');
      case 'hungry':
        return w + '<circle cx="' + x + '" cy="' + f(y - r * .2) + '" r="' + f(pr * 1.1) + '" fill="' + ink + '"/><circle cx="' + f(x - pr * .4) + '" cy="' + f(y - r * .45) + '" r="' + f(pr * .4) + '" fill="#fff"/><circle cx="' + f(x + pr * .3) + '" cy="' + f(y + r * .05) + '" r="' + f(pr * .18) + '" fill="#fff"/>';
      default:
        return w + '<circle cx="' + f(x - r * .1) + '" cy="' + f(y + r * .08) + '" r="' + f(pr) + '" fill="' + ink + '"/><circle cx="' + f(x - r * .32) + '" cy="' + f(y - r * .18) + '" r="' + f(pr * .38) + '" fill="#fff"/>';
    }
  }

  function mouth(x, y, k, mood) {
    var ink = INK, s = 9 * k;
    x = f(x); y = f(y);
    switch (mood) {
      case 'happy': case 'love': return '<path d="M' + f(x - s) + ' ' + y + ' Q' + x + ' ' + f(y + s * 1.1) + ' ' + f(x + s) + ' ' + y + '" stroke="' + ink + '" stroke-width="3" fill="none" stroke-linecap="round"/>';
      case 'eat': case 'hungry': return '<ellipse cx="' + x + '" cy="' + f(y + 2) + '" rx="' + f(s * .6) + '" ry="' + f(s * .75) + '" fill="#7a1f3d" stroke="' + ink + '" stroke-width="2.5"/>';
      case 'sad': case 'sick': case 'dead': return '<path d="M' + f(x - s) + ' ' + f(y + s * .7) + ' Q' + x + ' ' + f(y - s * .3) + ' ' + f(x + s) + ' ' + f(y + s * .7) + '" stroke="' + ink + '" stroke-width="3" fill="none" stroke-linecap="round"/>';
      case 'sleep': return '<circle cx="' + x + '" cy="' + f(y + 2) + '" r="' + f(s * .32) + '" fill="none" stroke="' + ink + '" stroke-width="2.5"/>';
      default: return '<path d="M' + f(x - s * .7) + ' ' + f(y + 2) + ' L' + f(x + s * .7) + ' ' + f(y + 2) + '" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/>';
    }
  }
  function cheek(x, y, k) { k = k || 1; return '<ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="' + f(7 * k) + '" ry="' + f(4 * k) + '" fill="#ff7fa8" opacity=".5"/>'; }
  function smudges(x, y) { return '<g fill="#5c4a22" opacity=".55"><ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="9" ry="6"/><ellipse cx="' + f(x + 20) + '" cy="' + f(y - 22) + '" rx="6" ry="4"/></g>'; }

  /* ── crowns + effects ──────────────────────────────────────────────── */
  var CROWN = 'M-24 10 L-28 -14 L-12 -2 L0 -20 L12 -2 L28 -14 L24 10 Z';
  function crown(x, y, k, id, gems) {
    gems = gems || ['#ff5c8a', '#3fd0ff'];
    return '<g transform="translate(' + f(x) + ' ' + f(y) + ') scale(' + f3(k) + ')"><path d="' + CROWN + '" fill="url(#' + id + 'G)" stroke="#8a5a00" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<circle cx="0" cy="-2" r="4" fill="' + gems[0] + '"/><circle cx="-15" cy="3" r="2.6" fill="' + gems[1] + '"/><circle cx="15" cy="3" r="2.6" fill="' + gems[1] + '"/></g>';
  }
  /* mythic: one grand crown with two rows of points — violet points rise behind the gold ones, one jewelled band */
  var CROWN_BACK = 'M-26 8 L-22 -20 L-12 -8 L-6 -27 L0 -12 L6 -27 L12 -8 L22 -20 L26 8 Z';
  function crownMythic(x, y, k, id) {
    return '<g transform="translate(' + f(x) + ' ' + f(y) + ') scale(' + f3(k * 1.08) + ')">' +
      '<path d="' + CROWN_BACK + '" fill="url(#' + id + 'V)" stroke="#5b2a9e" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<g fill="#fff6c2"><circle cx="-22" cy="-20" r="2.2"/><circle cx="-6" cy="-27" r="2.4"/><circle cx="6" cy="-27" r="2.4"/><circle cx="22" cy="-20" r="2.2"/></g>' +
      '<path d="' + CROWN + '" fill="url(#' + id + 'G)" stroke="#8a5a00" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<rect x="-25" y="3" width="50" height="7" rx="2.5" fill="#ffcf4d" stroke="#8a5a00" stroke-width="2"/>' +
      '<circle cx="0" cy="-6" r="4.2" fill="#c56bff" stroke="#5b2a9e" stroke-width="1.2"/>' +
      '<circle cx="-15" cy="6.5" r="2.3" fill="#3fd0ff"/><circle cx="0" cy="6.5" r="2.5" fill="#ff5c8a"/><circle cx="15" cy="6.5" r="2.3" fill="#3fd0ff"/></g>';
  }
  function star4(x, y, r) { return '<path d="M' + f(x) + ' ' + f(y - r) + ' L' + f(x + r * .28) + ' ' + f(y - r * .28) + ' L' + f(x + r) + ' ' + f(y) + ' L' + f(x + r * .28) + ' ' + f(y + r * .28) + ' L' + f(x) + ' ' + f(y + r) + ' L' + f(x - r * .28) + ' ' + f(y + r * .28) + ' L' + f(x - r) + ' ' + f(y) + ' L' + f(x - r * .28) + ' ' + f(y - r * .28) + ' Z"/>'; }

  function halo(id) {             // 5 veteran: light-blue halo
    return '<g class="pa-halo"><circle cx="100" cy="84" r="98" fill="url(#' + id + 'h)"/>' +
      '<circle cx="100" cy="84" r="86" fill="none" stroke="#9eefff" stroke-width="2.2" stroke-dasharray="2 10" stroke-linecap="round" opacity=".7"/></g>';
  }
  function trail(x, y, color) {    // bubbles left behind the tail
    var B = [[0, 0, 5.5], [8, -13, 4.6], [3, -26, 3.8], [11, -38, 3.2], [5, -50, 2.6], [12, -61, 2.1]];
    return '<g class="pa-trail" fill="' + color + '" fill-opacity=".22" stroke="' + color + '" stroke-width="1.6">' + B.map(function (b, i) {
      return '<circle cx="' + f(x + b[0]) + '" cy="' + f(y + b[1]) + '" r="' + b[2] + '" style="animation-delay:' + (-i * .4).toFixed(1) + 's"/>';
    }).join('') + '</g>';
  }
  function mythic(id) {             // 7 mythic: violet glow, turning rays, a golden ring with stars going round
    var rays = '';
    for (var i = 0; i < 24; i++) {
      var a = i / 24 * Math.PI * 2, r1 = 72, r2 = i % 2 ? 88 : 97;
      rays += '<line x1="' + f(100 + Math.cos(a) * r1) + '" y1="' + f(84 + Math.sin(a) * r1) + '" x2="' + f(100 + Math.cos(a) * r2) + '" y2="' + f(84 + Math.sin(a) * r2) + '" stroke="' + (i % 2 ? '#d9a6ff' : '#ffd76b') + '"/>';
    }
    return '<circle class="pa-aura" cx="100" cy="84" r="100" fill="url(#' + id + 'y)"/>' +
      '<g class="pa-rays" stroke-width="3" stroke-linecap="round" opacity=".75">' + rays + '</g>' +
      '<g class="pa-orbit"><circle cx="100" cy="84" r="80" fill="none" stroke="#ffe27a" stroke-width="1.8" stroke-dasharray="1 7" stroke-linecap="round" opacity=".8"/>' +
      '<g fill="#fff6c2">' + star4(180, 84, 7) + star4(60, 153.3, 5.5) + star4(60, 14.7, 6) + '</g></g>';
  }
  var SPARK = '<g class="pa-sparkles" fill="#fff2a8"><path d="M14 20 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z"/><path d="M182 30 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2z"/><path d="M176 140 l2.5 7 7 2.5 -7 2.5 -2.5 7 -2.5 -7 -7 -2.5 7 -2.5z"/></g>';
  var SPARK2 = '<g class="pa-sparkles pa-sparkles--2" fill="#e3c4ff"><path d="M24 128 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2z"/><path d="M168 6 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z"/></g>';
  var ZZZ = '<g class="pa-zzz" fill="#cfeaff" font-family="Rubik,sans-serif" font-weight="800"><text x="150" y="30" font-size="20">z</text><text x="166" y="14" font-size="14">z</text></g>';

  /* ── one animal at a growth stage ──────────────────────────────────── */
  function bodyOf(sp, g) { return grow(typeof sp.body === 'function' ? sp.body(g) : sp.body, g.fin); }
  function animal(sp, g, mood, id, opt) {
    opt = opt || {};
    var cx = g.cx || 100, cy = g.cy;
    var sx = g.s * (sp.ax === 'h' ? g.len : 1), sy = g.s * (sp.ax === 'v' ? g.len : 1);
    var rx = sx / g.s, ry = sy / g.s;                      // the face stays round: its points move with the stretched body
    var P = function (x, y) { return [100 + (x - 100) * rx, 84 + (y - 84) * ry]; };
    var body = bodyOf(sp, g).replace(/url\(#G1\)/g, 'url(#' + id + 'a)');
    body = soften(body, opt.soft != null ? opt.soft : g.soft);
    var out = '<g transform="translate(' + f(cx) + ' ' + f(cy) + ') scale(' + f3(sx) + ' ' + f3(sy) + ') translate(-100 -84)">' + body;
    if (g.pat) {
      var ad = typeof sp.adult === 'function' ? sp.adult(g) : sp.adult;
      out += g.pat < 1 ? '<g opacity=".8">' + partial(ad) + '</g>' : ad;
    }
    if (opt.marks) out += opt.marks;
    out += '</g>';
    /* face: eyes are bigger in the young stages, but never bump into each other */
    var E = sp.eyes.map(function (e) { var p = P(e[0], e[1]); return [p[0], p[1], e[2] * g.eye]; });
    if (E.length > 1) { var d = Math.abs(E[1][0] - E[0][0]) * g.s; E.forEach(function (e) { e[2] = Math.min(e[2], d / g.s * .47); }); }
    out += '<g transform="translate(' + f(cx) + ' ' + f(cy) + ') scale(' + f3(g.s) + ') translate(-100 -84)">';
    E.forEach(function (e) { out += eye(e[0], e[1], e[2], mood, sp); });
    if (g.cheeks || mood === 'happy' || mood === 'love' || mood === 'eat') sp.cheeks.forEach(function (c) { var p = P(c[0], c[1]); out += cheek(p[0], p[1]); });
    var m = P(sp.mouth[0], sp.mouth[1]); out += mouth(m[0], m[1], sp.mouth[2], mood);
    if (mood === 'dirty') out += smudges(E[0][0] + 34, E[0][1] + 26);
    if (opt.crown) { var c = P(sp.crown[0], sp.crown[1]); out += (opt.crown === 2 ? crownMythic : crown)(c[0], c[1], sp.crown[2], id); }
    out += '</g>';
    return out;
  }

  /* ── stage 0: the natural start of every species ───────────────────── */
  var EYE0 = { lid: '#6f7fa8' };
  var HOLE = 'M82 84 L90 72 L98 82 L106 68 L114 80 L120 76 L120 96 L106 106 L86 102 Z';   // the crack the baby peeks through
  function eggWater(sp, mood, id) {
    var e = 'url(#' + id + 'e)', s = '';
    [[46, 118, 19], [156, 112, 22], [62, 50, 13], [142, 50, 11], [124, 148, 12], [78, 150, 9]].forEach(function (b, i) {
      s += '<g class="pa-roe" style="animation-delay:' + (-i * .6).toFixed(1) + 's"><circle cx="' + b[0] + '" cy="' + b[1] + '" r="' + b[2] + '" fill="' + e + '" stroke="' + INK + '" stroke-width="2" stroke-opacity=".6"/>' +
        '<circle cx="' + f(b[0] + b[2] * .22) + '" cy="' + f(b[1] + b[2] * .18) + '" r="' + f(b[2] * .34) + '" fill="#ffcf4d" opacity=".85"/>' +
        '<circle cx="' + f(b[0] - b[2] * .24) + '" cy="' + f(b[1] - b[2] * .12) + '" r="' + f(Math.max(1.6, b[2] * .15)) + '" fill="' + INK + '"/></g>';
    });
    var curl = 'M84 86 C78 110 100 126 120 122 C134 119 140 106 136 94';
    return s + '<g class="pa-bubs" fill="none" stroke="#bfefff" stroke-width="2"><circle cx="148" cy="22" r="5"/><circle cx="160" cy="6" r="3.4"/><circle cx="36" cy="22" r="4"/></g>' +
      '<g class="pa-wobble">' +
      '<circle cx="100" cy="90" r="46" fill="' + e + '" stroke="' + INK + '" stroke-width="3"/>' +
      '<circle cx="100" cy="90" r="39" fill="none" stroke="#fff" stroke-width="2" opacity=".35"/>' +
      '<circle cx="113" cy="103" r="14" fill="#ffcf4d" stroke="#e0a020" stroke-width="2"/>' +
      '<path d="' + curl + '" fill="none" stroke="' + sp.c2 + '" stroke-width="16" stroke-linecap="round"/>' +
      '<path d="' + curl + '" fill="none" stroke="' + sp.c1 + '" stroke-width="10" stroke-linecap="round"/>' +
      '<circle cx="86" cy="80" r="17" fill="' + sp.c1 + '" stroke="' + INK + '" stroke-width="2.4"/>' +
      eye(83, 77, 7.5, mood, EYE0) + mouth(88, 89, .42, mood) + cheek(96, 86, .75) +
      '<ellipse cx="80" cy="58" rx="14" ry="6" fill="#fff" opacity=".55" transform="rotate(-28 80 58)"/></g>' +
      (mood === 'dirty' ? smudges(116, 72) : '');
  }

  function eggNest(sp, mood, id, species) {
    var ice = species === 'penguin', s = '', n = 'url(#' + id + 'n)';
    var skin = ice ? '#9aa3b8' : sp.c1, skin2 = ice ? '#6c7690' : sp.c2;
    if (ice) {
      s += '<path d="M2 150 L18 130 L62 124 L146 124 L186 132 L206 150 L190 166 L16 166 Z" fill="url(#' + id + 'i)" stroke="#8fd3ef" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<path d="M22 132 L62 127 L146 127 L182 134" fill="none" stroke="#fff" stroke-width="3" opacity=".85" stroke-linecap="round"/>' +
        '<path d="M40 150 L58 144 M150 152 L170 146" stroke="#bfeaff" stroke-width="2" stroke-linecap="round"/>' +
        '<g fill="#fff">' + star4(30, 104, 6) + star4(178, 96, 5) + star4(160, 22, 4) + '</g>';
    } else {
      s += '<ellipse cx="100" cy="150" rx="98" ry="22" fill="url(#' + id + 's)"/>' +
        '<circle cx="50" cy="124" r="17" fill="' + n + '" stroke="' + INK + '" stroke-width="2.4"/>' +
        '<circle cx="152" cy="126" r="15" fill="' + n + '" stroke="' + INK + '" stroke-width="2.4"/>';
    }
    var egg = ice ? 'M100 30 C128 30 148 72 148 102 C148 132 128 150 100 150 C72 150 52 132 52 102 C52 72 72 30 100 30 Z'
      : 'M100 44 C128 44 144 68 144 98 C144 128 126 146 100 146 C74 146 56 128 56 98 C56 68 72 44 100 44 Z';
    var hole = HOLE;
    s += '<g class="pa-wobble">' +
      '<path d="' + egg + '" fill="' + n + '" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="' + hole + '" fill="' + skin2 + '"/>' +
      '<circle cx="101" cy="92" r="14" fill="' + skin + '" clip-path="url(#' + id + 'o)"/>' +
      (ice ? '<path d="M110 96 L118 98 L110 101 Z" fill="#ffa62b" stroke="' + INK + '" stroke-width="1.4" stroke-linejoin="round"/>' : '') +
      eye(99, 90, 7, mood, EYE0) +
      '<path d="' + hole + '" fill="none" stroke="' + INK + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<path d="M82 84 L72 80 L64 88 M120 86 L130 80 L136 88 M96 104 L98 116 L92 124" fill="none" stroke="' + INK + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<ellipse cx="80" cy="' + (ice ? 58 : 66) + '" rx="10" ry="6" fill="#fff" opacity=".75" transform="rotate(-30 80 ' + (ice ? 58 : 66) + ')"/>' +
      (mood === 'dirty' ? smudges(112, 124) : '') +
      '</g>';
    if (!ice) {
      s += '<path d="M2 150 C40 132 160 132 198 150 C160 170 40 170 2 150 Z" fill="url(#' + id + 's)"/>' +
        '<g fill="#b98f4a" opacity=".7"><circle cx="40" cy="152" r="2.4"/><circle cx="70" cy="158" r="1.8"/><circle cx="136" cy="156" r="2.2"/><circle cx="164" cy="150" r="1.8"/></g>' +
        '<path d="M150 146 C150 140 160 138 162 144 Z" fill="#ffd9e6" stroke="' + INK + '" stroke-width="1.6"/>';
    }
    /* bits of shell next to the egg */
    s += '<g fill="#fffaf0" stroke="' + INK + '" stroke-width="1.8" stroke-linejoin="round"><path d="M44 146 L52 138 L56 146 L62 140 L64 150 Z"/><path d="M146 152 L152 144 L158 150 L164 146 L162 156 Z"/></g>';
    return s;
  }

  function eggCase(sp, mood, id, species) {
    /* a leathery pouch with a horn on every corner; light shines through it so the embryo shows */
    var pouch = 'M56 60 C80 54 120 54 144 60 C137 78 137 102 144 120 C120 126 80 126 56 120 C63 102 63 78 56 60 Z';
    var s = '<path class="pa-kelp" d="M30 170 C22 142 40 120 30 94 C22 72 38 48 30 18" fill="none" stroke="#1f9e7f" stroke-width="7" stroke-linecap="round"/>' +
      '<path d="M30 124 C42 116 50 118 56 122 M32 68 C20 60 12 62 6 66" fill="none" stroke="#25b892" stroke-width="5" stroke-linecap="round"/>';
    var embryo = species === 'manta'
      ? '<path d="M100 104 C101 110 104 114 108 118" fill="none" stroke="' + sp.c2 + '" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M100 70 C108 76 120 82 132 88 C120 94 108 98 100 104 C92 98 80 94 68 88 C80 82 92 76 100 70 Z" fill="' + sp.c1 + '" stroke="' + INK + '" stroke-width="2"/>' +
        '<circle cx="120" cy="106" r="8" fill="#ffcf4d" stroke="#d99a1c" stroke-width="1.6"/><path d="M110 100 L114 103" stroke="#d99a1c" stroke-width="2"/>' +
        eye(93, 84, 4.6, mood, EYE0) + eye(107, 84, 4.6, mood, EYE0)
      : '<path d="M72 90 C80 78 102 76 118 84 C124 80 129 76 133 74 C132 82 132 90 133 98 C128 95 123 92 118 90 C104 100 82 100 72 90 Z" fill="' + sp.c1 + '" stroke="' + INK + '" stroke-width="2"/>' +
        '<path d="M94 80 C96 73 100 70 105 69 C104 74 104 77 106 81 Z" fill="' + sp.c2 + '" stroke="' + INK + '" stroke-width="1.6"/>' +
        '<circle cx="98" cy="108" r="9" fill="#ffcf4d" stroke="#d99a1c" stroke-width="1.6"/><path d="M97 96 L97 99" stroke="#d99a1c" stroke-width="2.4" stroke-linecap="round"/>' +
        eye(82, 87, 5, mood, EYE0);
    return s + '<g class="pa-sway"><g transform="rotate(-9 100 90)">' +
      '<g fill="none" stroke="#5a3d16" stroke-width="4" stroke-linecap="round">' +
      '<path d="M56 60 C46 48 40 40 30 38 C22 38 22 48 30 48"/>' +
      '<path d="M144 60 C156 46 166 38 176 40 C186 44 182 56 172 52"/>' +
      '<path d="M56 120 C46 130 38 136 30 134"/>' +
      '<path d="M144 120 C154 134 166 142 178 140 C188 136 184 126 174 130"/></g>' +
      '<path d="' + pouch + '" fill="url(#' + id + 'c)"/>' +
      '<ellipse cx="100" cy="90" rx="36" ry="27" fill="url(#' + id + 'l)"/>' +
      embryo +
      '<path d="' + pouch + '" fill="none" stroke="#4a3212" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M64 66 C66 82 66 98 64 114 M136 66 C134 82 134 98 136 114" fill="none" stroke="#8a6326" stroke-width="2" opacity=".7" stroke-linecap="round"/>' +
      '<path d="M66 64 C84 59 106 58 124 60" fill="none" stroke="#fff" stroke-width="3" opacity=".45" stroke-linecap="round"/>' +
      (mood === 'dirty' ? smudges(118, 100) : '') +
      '</g></g>';
  }

  function polyp(sp, mood, id) {
    var g1 = 'url(#' + id + 'a)';
    function disc(y, rx) { return '<ellipse cx="100" cy="' + y + '" rx="' + rx + '" ry="' + f(rx * .3) + '" fill="' + g1 + '" stroke="' + INK + '" stroke-width="2"/>'; }
    var eph = '';
    for (var i = 0; i < 16; i++) { var a = i / 16 * Math.PI * 2, r = i % 2 ? 7 : 13; eph += (i ? ' L' : 'M') + f(158 + Math.cos(a) * r) + ' ' + f(40 + Math.sin(a) * r); }
    return '<path d="M24 168 C28 142 60 132 100 134 C142 132 172 144 176 168 Z" fill="url(#' + id + 'k)" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<g fill="#8fa3c8" opacity=".6"><circle cx="60" cy="152" r="4"/><circle cx="136" cy="150" r="5"/><circle cx="104" cy="160" r="3"/></g>' +
      '<g class="pa-stalk">' +
      '<path d="M93 138 C95 126 93 114 95 100 L105 100 C107 114 105 126 107 138 Z" fill="' + g1 + '" stroke="' + INK + '" stroke-width="2.5"/>' +
      disc(126, 16) + disc(115, 19) + disc(104, 22) +
      '<g class="pa-tent" fill="none" stroke="' + sp.c1 + '" stroke-width="3.4" stroke-linecap="round">' +
      '<path d="M80 70 C70 58 68 48 72 40"/><path d="M89 63 C84 52 86 42 90 35"/><path d="M100 61 C100 50 98 40 100 32"/><path d="M111 63 C116 52 114 42 110 35"/><path d="M120 70 C130 58 132 48 128 40"/></g>' +
      '<path d="M76 74 C76 62 88 58 100 58 C112 58 124 62 124 74 C124 86 112 94 100 94 C88 94 76 86 76 74 Z" fill="' + g1 + '" stroke="' + INK + '" stroke-width="3"/>' +
      eye(91, 74, 6, mood, EYE0) + eye(109, 74, 6, mood, EYE0) + mouth(100, 83, .45, mood) + cheek(84, 82, .6) + cheek(116, 82, .6) +
      (mood === 'dirty' ? smudges(108, 112) : '') +
      '</g>' +
      /* a tiny baby jellyfish (ephyra) already swimming away */
      '<g class="pa-float"><path d="' + eph + ' Z" fill="' + sp.c1 + '" fill-opacity=".9" stroke="' + INK + '" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<circle cx="154.5" cy="39" r="1.7" fill="' + INK + '"/><circle cx="161.5" cy="39" r="1.7" fill="' + INK + '"/></g>';
  }

  /* a newborn sea mammal — no egg: tiny, round, with its newborn coat / folds */
  function pup(sp, mood, id) { return animal(sp, PUP, mood, id, { soft: .3, marks: sp.pup.marks }); }

  /* ── the SVG ───────────────────────────────────────────────────────── */
  var uid = 0;
  function svg(species, stage, mood, opts) {
    var sp = A[species] || A.whale; opts = opts || {};
    species = A[species] ? species : 'whale';
    stage = Math.max(0, Math.min(7, stage | 0));
    mood = mood || 'happy';
    var id = 'kp' + (++uid), dead = mood === 'dead', o = origin(species);
    var skin = !dead && opts.skin && SKINFX[opts.skin] ? opts.skin : '';
    var c1 = sp.c1, c2 = sp.c2;
    if (stage === 0 && o === 'pup') { c1 = sp.pup.c1; c2 = sp.pup.c2; }
    else if (stage === 1 || (stage === 0 && o === 'polyp')) { c1 = mix(c1, '#ffffff', .4); c2 = mix(c2, '#ffffff', .4); }

    var defs = '<linearGradient id="' + id + 'a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient>';
    var back = '', art = '', front = '';
    if (stage === 0) {
      if (o === 'egg_water') {
        defs += '<radialGradient id="' + id + 'e" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".55" stop-color="' + mix(sp.c1, '#ffffff', .55) + '" stop-opacity=".72"/><stop offset="1" stop-color="' + sp.c1 + '" stop-opacity=".8"/></radialGradient>';
        art = eggWater(sp, mood, id);
      } else if (o === 'egg_nest') {
        defs += '<radialGradient id="' + id + 'n" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#fbf3df"/><stop offset="1" stop-color="#e6d3a6"/></radialGradient>' +
          '<clipPath id="' + id + 'o"><path d="' + HOLE + '"/></clipPath>' +
          (species === 'penguin'
            ? '<linearGradient id="' + id + 'i" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4fcff"/><stop offset="1" stop-color="#a9dcf2"/></linearGradient>'
            : '<linearGradient id="' + id + 's" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6dea4"/><stop offset="1" stop-color="#c99f58"/></linearGradient>');
        art = eggNest(sp, mood, id, species);
      } else if (o === 'egg_case') {
        defs += '<linearGradient id="' + id + 'c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b88a3a"/><stop offset="1" stop-color="#5e3f15"/></linearGradient>' +
          '<radialGradient id="' + id + 'l"><stop offset="0" stop-color="#fff1c4" stop-opacity=".95"/><stop offset=".65" stop-color="#ffd780" stop-opacity=".6"/><stop offset="1" stop-color="#ffd780" stop-opacity="0"/></radialGradient>';
        art = eggCase(sp, mood, id, species);
      } else if (o === 'polyp') {
        defs += '<linearGradient id="' + id + 'k" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6f81a8"/><stop offset="1" stop-color="#34446a"/></linearGradient>';
        art = polyp(sp, mood, id);
      } else {
        art = pup(sp, mood, id);
      }
    } else {
      var g = GROW[stage];
      if (stage >= 6) defs += '<linearGradient id="' + id + 'G" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2a8"/><stop offset="1" stop-color="#ffb020"/></linearGradient>';
      if (stage === 7) defs += '<linearGradient id="' + id + 'V" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3e6ff"/><stop offset="1" stop-color="#a66bff"/></linearGradient>';
      if (!dead) {
        if (stage === 5) {
          defs += '<radialGradient id="' + id + 'h"><stop offset=".4" stop-color="#7fe3ff" stop-opacity="0"/><stop offset=".78" stop-color="#7fe3ff" stop-opacity=".34"/><stop offset="1" stop-color="#7fe3ff" stop-opacity="0"/></radialGradient>';
          back += halo(id);
        } else if (stage === 6) {
          defs += '<radialGradient id="' + id + 'g"><stop offset="0" stop-color="#ffd76b" stop-opacity=".55"/><stop offset="1" stop-color="#ffd76b" stop-opacity="0"/></radialGradient>';
          back += '<circle class="pa-aura" cx="100" cy="84" r="98" fill="url(#' + id + 'g)"/>';
          front += SPARK;
        } else if (stage === 7) {
          defs += '<radialGradient id="' + id + 'y"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".5"/><stop offset=".55" stop-color="#c77dff" stop-opacity=".34"/><stop offset="1" stop-color="#7a3cd6" stop-opacity="0"/></radialGradient>';
          back += mythic(id);
          front += SPARK + SPARK2;
        }
        if (stage >= 5) {
          var sxT = g.s * (sp.ax === 'h' ? g.len : 1), syT = g.s * (sp.ax === 'v' ? g.len : 1);
          back += trail(100 + (sp.trail[0] - 100) * sxT, g.cy + (sp.trail[1] - 84) * syT, stage === 5 ? '#bff6ff' : stage === 6 ? '#ffe9a0' : '#e8ccff');
        }
      }
      art = animal(sp, g, mood, id, { crown: stage === 7 ? 2 : stage === 6 ? 1 : 0 });
    }
    if (mood === 'sleep') front += ZZZ;
    var label = sp.he + ' · ' + (stage === 0 ? originHe(species) : STAGE[stage].he);
    return '<svg class="kpet kpet--' + species + ' kpet--s' + stage + ' kpet--' + mood + (stage === 0 ? ' kpet--o-' + o : '') + (skin ? ' kskin kskin--' + skin : '') + '" viewBox="-10 -14 220 184" role="img" aria-label="' + label + '">' +
      '<defs>' + defs + '</defs>' + (skin ? '<g class="ks-body">' : '') + back +
      (dead ? '<g opacity=".55" filter="grayscale(1)">' + art + '</g>' : art) + front + (skin ? '</g><g class="ks-fx" aria-hidden="true">' + SKINFX[skin]() + '</g>' : '') + '</svg>';
  }


  /* ── Skins: look-changing effects that work on every animal (colour filter on the body + floating bits around it) ── */
  var SKIN_HE = { pink: 'ורוד', mint: 'מנטה', bubbles: 'בועות', sparkle: 'ניצוצות', shadow: 'צל', fire: 'אש', gold: 'זהב', rainbow: 'קשת', galaxy: 'גלקסיה' };
  var SKIN_ORDER = ['pink', 'mint', 'bubbles', 'sparkle', 'shadow', 'fire', 'gold', 'rainbow', 'galaxy'];
  function star4(x, y, sc, fill, i, cls) { return '<path class="' + cls + '" style="animation-delay:-' + ((i * 0.37) % 1.8).toFixed(2) + 's" transform="translate(' + x + ' ' + y + ') scale(' + sc + ')" fill="' + fill + '" d="M0-6 L1.7-1.7 L6 0 L1.7 1.7 L0 6 L-1.7 1.7 L-6 0 L-1.7-1.7Z"/>'; }
  function rise(list, mk, cls, dur) { return list.map(function (a, i) { return '<g class="' + cls + '" style="animation-delay:-' + ((i * 0.83) % dur).toFixed(2) + 's;animation-duration:' + (dur + (i % 3) * 0.6).toFixed(1) + 's">' + mk(a, i) + '</g>'; }).join(''); }
  var STARS6 = [[22, 36], [180, 30], [30, 126], [172, 134], [100, 2], [152, 74]];
  var SKINFX = {
    sparkle: function () { return STARS6.map(function (a, i) { return star4(a[0], a[1], 0.9 + (i % 3) * 0.25, '#fff6b8', i, 'ks-tw'); }).join(''); },
    gold: function () { return [[24, 40], [178, 36], [36, 122], [168, 128]].map(function (a, i) { return star4(a[0], a[1], 0.9 + (i % 2) * 0.3, '#ffe38a', i, 'ks-tw'); }).join(''); },
    rainbow: function () { var c = ['#ff6b6b', '#ffd23f', '#5be3b0', '#6cc6ff', '#c58bff']; return [[22, 36], [182, 40], [30, 128], [172, 130], [100, 2]].map(function (a, i) { return star4(a[0], a[1], 1, c[i], i, 'ks-tw'); }).join(''); },
    mint: function () { return [[26, 44], [176, 120], [40, 134]].map(function (a, i) { return star4(a[0], a[1], 0.9, '#9ff5d1', i, 'ks-tw'); }).join(''); },
    bubbles: function () { return rise([34, 62, 92, 124, 150, 176, 48], function (x, i) { var r = 2.4 + (i % 3) * 1.3; return '<circle cx="' + x + '" cy="' + (150 - (i % 2) * 8) + '" r="' + r + '" fill="rgba(255,255,255,.2)" stroke="#d6f3ff" stroke-width="1"/>'; }, 'ks-rise', 4.5); },
    pink: function () { return rise([40, 90, 140, 170], function (x, i) { return '<path transform="translate(' + x + ' ' + (140 - (i % 2) * 10) + ') scale(' + (0.9 + (i % 2) * 0.3) + ')" fill="#ff8fb8" d="M0 3 C-6 -2 -3 -6 0 -2 C3 -6 6 -2 0 3Z"/>'; }, 'ks-rise', 5); },
    shadow: function () { return rise([44, 82, 120, 158], function (x, i) { return '<circle cx="' + x + '" cy="' + (146 - (i % 2) * 6) + '" r="' + (5 + (i % 2) * 2) + '" fill="rgba(90,70,150,.4)"/>'; }, 'ks-rise', 5); },
    fire: function () { return rise([46, 74, 100, 126, 154, 90], function (x, i) { var y = 142 - (i % 3) * 6; return '<path transform="translate(' + x + ' ' + y + ')" d="M0 -9 C4 -3 5 2 0 5 C-5 2 -4 -3 0 -9Z" fill="#ffae2e" stroke="#ff6a00" stroke-width=".8"/><path transform="translate(' + x + ' ' + (y + 1.5) + ') scale(.5)" d="M0 -9 C4 -3 5 2 0 5 C-5 2 -4 -3 0 -9Z" fill="#fff3a6"/>'; }, 'ks-flame', 2.4); },
    galaxy: function () { var d = [[20, 20], [60, 6], [150, 12], [188, 52], [14, 90], [196, 100], [40, 150], [120, 160], [176, 150], [86, 28], [136, 40], [24, 60]]; return d.map(function (a, i) { return '<circle class="ks-tw" style="animation-delay:-' + ((i * 0.41) % 1.8).toFixed(2) + 's" cx="' + a[0] + '" cy="' + a[1] + '" r="' + (1 + (i % 3) * 0.6).toFixed(1) + '" fill="' + (i % 3 ? '#ffffff' : '#d3b8ff') + '"/>'; }).join('') + star4(172, 24, 1.1, '#e8d8ff', 1, 'ks-tw') + star4(26, 112, 0.9, '#cbb0ff', 3, 'ks-tw'); }
  };

  window.KPetArt = { svg: svg, skins: SKIN_ORDER, skinHe: SKIN_HE, order: ORDER, info: A, stages: STAGE, origin: origin, originHe: originHe };
})();
