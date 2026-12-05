/* ════════════════════════════════════════════════════════════════════════
   Krav0n Pets — the 11 sea animals (inline SVG, no images)
   KPetArt.svg(species, stage, mood, opts) → '<svg …>'
   stage: 0 baby · 1 young · 2 adult (markings) · 3 legendary (crown + gold)
   mood:  happy · hungry · dirty · tired · sad · sick · sleep · eat · love · dead
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var OUT = 'stroke="#0b1f45" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';

  /* Every animal: body (behind the face), adult markings, eyes [x,y,r], mouth [x,y,size], cheeks, crown [x,y,scale] */
  var A = {
    whale: {
      he: 'לווייתן', c1: '#3aa8ff', c2: '#1450c0',
      body:
        '<g transform="translate(2,18) scale(.64)">' +
        '<path d="M30 115 C30 60 95 38 160 44 C215 49 245 78 250 100 C262 92 272 72 292 60 C294 86 284 110 268 121 C285 130 294 150 291 168 C272 154 258 140 248 133 C236 162 198 178 140 178 C70 178 30 160 30 115 Z" fill="url(#G1)" ' + OUT + ' stroke-width="4.5"/>' +
        '<path d="M38 132 C58 162 108 172 152 170 C122 160 82 152 38 132 Z" fill="#cfefff" opacity=".9"/>' +
        '<path class="pa-fin" d="M118 150 C128 176 150 188 168 182 C157 170 146 160 140 148 Z" fill="#1450c0" ' + OUT + ' stroke-width="4"/>' +
        '</g>' +
        '<path class="pa-spout" d="M58 40 Q54 24 44 18 M58 40 Q60 22 68 14 M58 40 Q64 28 78 26" stroke="#9ee8ff" stroke-width="4" fill="none" stroke-linecap="round"/>',
      adult: '<g fill="#0d3a9e" opacity=".45"><path d="M104 66 q10 -4 20 2"/><path d="M110 76 q10 -4 20 2"/><path d="M116 86 q10 -4 20 2"/></g>' +
        '<g stroke="#0d3a9e" stroke-width="3" fill="none" opacity=".55" stroke-linecap="round"><path d="M104 64 q10 -5 20 1"/><path d="M110 74 q10 -5 20 1"/><path d="M116 84 q10 -5 20 1"/></g>',
      eyes: [[58, 78, 8]], mouth: [56, 96, 1], cheeks: [[44, 92]], crown: [62, 38, 1]
    },

    octopus: {
      he: 'תמנון', c1: '#c98bff', c2: '#7a3cd6',
      body:
        '<g class="pa-arms" fill="url(#G1)" ' + OUT + '>' +
        '<path d="M62 92 C50 112 38 120 30 138 C42 140 52 128 60 118 C64 112 70 104 74 98 Z"/>' +
        '<path d="M76 100 C72 120 64 134 66 152 C78 146 82 130 84 118 C86 112 88 106 88 102 Z"/>' +
        '<path d="M92 104 C94 124 92 140 100 154 C108 140 106 124 108 104 Z"/>' +
        '<path d="M112 102 C112 106 114 112 116 118 C118 130 122 146 134 152 C136 134 128 120 124 100 Z"/>' +
        '<path d="M126 98 C130 104 136 112 140 118 C148 128 158 140 170 138 C162 120 150 112 138 92 Z"/>' +
        '</g>' +
        '<g fill="#f3d6ff" opacity=".9"><circle cx="38" cy="132" r="2.6"/><circle cx="70" cy="140" r="2.6"/><circle cx="100" cy="142" r="2.6"/><circle cx="128" cy="140" r="2.6"/><circle cx="160" cy="132" r="2.6"/></g>' +
        '<ellipse cx="100" cy="66" rx="48" ry="44" fill="url(#G1)" ' + OUT + '/>' +
        '<ellipse cx="84" cy="40" rx="14" ry="8" fill="#fff" opacity=".35" transform="rotate(-25 84 40)"/>',
      adult: '<g fill="#5a22b0" opacity=".5"><circle cx="72" cy="48" r="5"/><circle cx="128" cy="46" r="6"/><circle cx="114" cy="30" r="4"/><circle cx="138" cy="66" r="4"/><circle cx="62" cy="68" r="3.5"/></g>',
      eyes: [[84, 70, 9], [116, 70, 9]], mouth: [100, 90, 1], cheeks: [[70, 86], [130, 86]], crown: [100, 22, 1]
    },

    turtle: {
      he: 'צב ים', c1: '#a7c96a', c2: '#5d8a3a', lid: '#6fbfa3',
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
      he: 'דג', c1: '#ffb347', c2: '#ff7a1a',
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
      he: 'כריש', c1: '#8fb4d8', c2: '#4f7aa8',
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
      he: 'סרטן', c1: '#ff7b6b', c2: '#d63a2f',
      body:
        '<g stroke="#a82a22" stroke-width="7" stroke-linecap="round" fill="none">' +
        '<path d="M62 112 L38 132"/><path d="M66 120 L48 144"/><path d="M138 112 L162 132"/><path d="M134 120 L152 144"/></g>' +
        '<path class="pa-claw" d="M58 92 C42 88 30 74 30 60" stroke="#d63a2f" stroke-width="9" fill="none" stroke-linecap="round"/>' +
        '<path class="pa-claw2" d="M142 92 C158 88 170 74 170 60" stroke="#d63a2f" stroke-width="9" fill="none" stroke-linecap="round"/>' +
        '<path d="M14 52 C14 34 34 30 40 42 L30 50 L42 58 C36 72 14 70 14 52 Z" fill="url(#G1)" ' + OUT + '/>' +
        '<path d="M186 52 C186 34 166 30 160 42 L170 50 L158 58 C164 72 186 70 186 52 Z" fill="url(#G1)" ' + OUT + '/>' +
        '<path d="M86 72 L80 42 M114 72 L120 42" stroke="#d63a2f" stroke-width="6" stroke-linecap="round"/>' +
        '<ellipse cx="100" cy="98" rx="54" ry="34" fill="url(#G1)" ' + OUT + '/>' +
        '<circle cx="80" cy="40" r="13" fill="#fff" ' + OUT + '/><circle cx="120" cy="40" r="13" fill="#fff" ' + OUT + '/>',
      adult: '<g fill="#a82a22" opacity=".55"><circle cx="72" cy="88" r="4"/><circle cx="128" cy="88" r="4"/><circle cx="100" cy="76" r="4.5"/><circle cx="86" cy="80" r="3"/><circle cx="114" cy="80" r="3"/></g>' +
        '<path d="M58 80 L50 72 M142 80 L150 72" stroke="#0b1f45" stroke-width="3" stroke-linecap="round"/>',
      eyes: [[80, 40, 8], [120, 40, 8]], mouth: [100, 106, 1], cheeks: [[70, 104], [130, 104]], crown: [100, 14, .9], noWhite: true
    },

    dolphin: {
      he: 'דולפין', c1: '#7fd0ff', c2: '#3a8fd6',
      body:
        '<path class="pa-tail" d="M150 74 C164 70 176 60 186 46 C188 58 184 68 176 76 C186 84 192 94 190 104 C178 96 166 88 150 88 Z" fill="url(#G1)" ' + OUT + '/>' +
        '<path d="M98 50 C102 34 114 24 128 20 C124 34 124 44 126 54 Z" fill="#3a8fd6" ' + OUT + '/>' +
        '<path d="M10 92 C10 86 22 84 34 82 C48 62 80 50 112 54 C140 58 158 70 160 82 C154 102 120 116 82 114 C58 112 40 104 32 98 C22 100 10 98 10 92 Z" fill="url(#G1)" ' + OUT + '/>' +
        '<path d="M14 94 C26 96 36 96 44 100 C62 110 100 114 132 104 C110 108 70 104 40 92 C30 92 20 92 14 94 Z" fill="#e6f7ff"/>' +
        '<path class="pa-fin" d="M80 106 C78 122 84 132 96 136 C98 124 96 114 94 108 Z" fill="#3a8fd6" ' + OUT + '/>',
      adult: '<path d="M60 70 C80 62 110 62 140 72" stroke="#1d6bb0" stroke-width="6" fill="none" opacity=".4" stroke-linecap="round"/>' +
        '<g fill="#fff" opacity=".8"><circle cx="70" cy="64" r="2"/><circle cx="96" cy="60" r="2.5"/><circle cx="122" cy="64" r="2"/></g>',
      eyes: [[48, 80, 7]], mouth: [28, 94, .8], cheeks: [[46, 96]], crown: [56, 56, .85]
    },

    seal: {
      he: 'כלב ים', c1: '#c9d4e2', c2: '#8a9bb3',
      body:
        '<path class="pa-tail" d="M160 116 C172 110 184 110 192 116 C186 120 186 128 192 134 C182 138 170 132 160 126 Z" fill="#8a9bb3" ' + OUT + '/>' +
        '<path d="M40 96 C40 70 70 58 110 62 C146 66 168 90 166 116 C164 132 140 138 100 138 C60 138 40 124 40 96 Z" fill="url(#G1)" ' + OUT + '/>' +
        '<path class="pa-fin" d="M76 126 C70 138 62 144 54 146 C56 136 62 128 70 122 Z" fill="#8a9bb3" ' + OUT + '/>' +
        '<circle cx="60" cy="76" r="36" fill="url(#G1)" ' + OUT + '/>' +
        '<ellipse cx="60" cy="90" rx="16" ry="11" fill="#eef3f9"/>' +
        '<ellipse cx="60" cy="84" rx="6" ry="4" fill="#0b1f45"/>' +
        '<g stroke="#0b1f45" stroke-width="1.8" stroke-linecap="round"><path d="M48 90 L30 86"/><path d="M48 94 L30 96"/><path d="M72 90 L90 86"/><path d="M72 94 L90 96"/></g>',
      adult: '<g fill="#6f819c" opacity=".6"><ellipse cx="116" cy="86" rx="6" ry="4"/><ellipse cx="136" cy="98" rx="5" ry="3.5"/><ellipse cx="104" cy="106" rx="4" ry="3"/><ellipse cx="146" cy="116" rx="4.5" ry="3"/><ellipse cx="84" cy="54" rx="3.5" ry="2.5"/></g>',
      eyes: [[46, 70, 7.5], [74, 70, 7.5]], mouth: [60, 98, .7], cheeks: [[36, 86], [84, 86]], crown: [60, 36, .95], dark: true
    },

    jelly: {
      he: 'מדוזה', c1: '#ff9ad5', c2: '#a46bff',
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
      he: 'קיפוד ים', c1: '#b48cff', c2: '#5b2fb0',
      body: (function () {
        var s = '<g class="pa-spines" stroke="#4a2391" stroke-width="5" stroke-linecap="round">';
        for (var i = 0; i < 22; i++) {
          var a = i / 22 * Math.PI * 2, r1 = 38, r2 = (i % 2 ? 58 : 64);
          s += '<line x1="' + (100 + Math.cos(a) * r1).toFixed(1) + '" y1="' + (88 + Math.sin(a) * r1).toFixed(1) + '" x2="' + (100 + Math.cos(a) * r2).toFixed(1) + '" y2="' + (88 + Math.sin(a) * r2).toFixed(1) + '"/>';
        }
        return s + '</g><circle cx="100" cy="88" r="44" fill="url(#G1)" ' + OUT + '/>' +
          '<ellipse cx="84" cy="66" rx="12" ry="7" fill="#fff" opacity=".35" transform="rotate(-30 84 66)"/>';
      })(),
      adult: (function () {
        var s = '<g fill="#ffe27a">';
        for (var i = 0; i < 22; i += 2) { var a = i / 22 * Math.PI * 2; s += '<circle cx="' + (100 + Math.cos(a) * 64).toFixed(1) + '" cy="' + (88 + Math.sin(a) * 64).toFixed(1) + '" r="3.6"/>'; }
        return s + '</g><g fill="#4a2391" opacity=".45"><circle cx="70" cy="96" r="3"/><circle cx="130" cy="96" r="3"/><circle cx="100" cy="120" r="3"/><circle cx="118" cy="114" r="2.4"/><circle cx="82" cy="114" r="2.4"/></g>';
      })(),
      eyes: [[86, 84, 8.5], [114, 84, 8.5]], mouth: [100, 104, 1], cheeks: [[74, 100], [126, 100]], crown: [100, 30, .95]
    },

    seahorse: {
      he: 'סוסון ים', c1: '#ffd34d', c2: '#f29a1d',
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
    he: 'דג נופח', c1: '#ffe066', c2: '#f5a623', lid: '#e0951a',
    body: (function () {
      var s = '<g fill="#e0951a" ' + OUT + ' stroke-width="2">';
      for (var i = 0; i < 16; i++) {
        var a = i / 16 * Math.PI * 2, c = Math.cos(a), n = Math.sin(a);
        s += '<path d="M' + (96 + c * 46 - n * 6).toFixed(1) + ' ' + (88 + n * 46 + c * 6).toFixed(1) + ' L' + (96 + c * 60).toFixed(1) + ' ' + (88 + n * 60).toFixed(1) + ' L' + (96 + c * 46 + n * 6).toFixed(1) + ' ' + (88 + n * 46 - c * 6).toFixed(1) + ' Z"/>';
      }
      return s + '</g>' +
        '<path class="pa-tail" d="M146 88 C158 76 170 70 180 70 C176 82 176 94 180 106 C170 106 158 100 146 88 Z" fill="#f5a623" ' + OUT + '/>' +
        '<circle cx="96" cy="88" r="50" fill="url(#G1)" ' + OUT + '/>' +
        '<path d="M58 104 C70 128 120 130 136 108 C120 120 76 120 58 104 Z" fill="#fff7d1" opacity=".9"/>' +
        '<path class="pa-fin" d="M130 96 C142 102 146 114 142 120 C134 116 128 108 126 100 Z" fill="#f5a623" ' + OUT + '/>' +
        '<ellipse cx="78" cy="56" rx="13" ry="7" fill="#fff" opacity=".4" transform="rotate(-25 78 56)"/>';
    })(),
    adult: '<g fill="#b8740f" opacity=".55"><circle cx="104" cy="52" r="4"/><circle cx="122" cy="62" r="3.5"/><circle cx="128" cy="80" r="3"/><circle cx="66" cy="64" r="3"/><circle cx="118" cy="46" r="2.5"/></g>',
    eyes: [[80, 80, 9], [110, 80, 9]], mouth: [95, 102, .8], cheeks: [[68, 96], [122, 96]], crown: [96, 30, .95]
  };

  A.star = {
    he: 'כוכב ים', c1: '#ff9a76', c2: '#e8553b', lid: '#d9482f',
    body: (function () {
      var p = '';
      for (var i = 0; i < 10; i++) {
        var a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 30 : 66;
        p += (i ? ' L' : 'M') + (100 + Math.cos(a) * r).toFixed(1) + ' ' + (92 + Math.sin(a) * r).toFixed(1);
      }
      return '<path class="pa-star" d="' + p + ' Z" fill="url(#G1)" ' + OUT + ' stroke-width="5" stroke-linejoin="round"/>' +
        '<path d="' + p + ' Z" fill="none" stroke="url(#G1)" stroke-width="1" opacity="0"/>' +
        '<ellipse cx="88" cy="70" rx="10" ry="5" fill="#fff" opacity=".35" transform="rotate(-20 88 70)"/>';
    })(),
    adult: (function () {
      var s = '<g fill="#fff3e0" opacity=".85">';
      for (var i = 0; i < 5; i++) {
        var a = -Math.PI / 2 + i * Math.PI * 2 / 5;
        [36, 48].forEach(function (r) { s += '<circle cx="' + (100 + Math.cos(a) * r).toFixed(1) + '" cy="' + (92 + Math.sin(a) * r).toFixed(1) + '" r="3"/>'; });
      }
      return s + '</g>';
    })(),
    eyes: [[89, 86, 8], [111, 86, 8]], mouth: [100, 104, .8], cheeks: [[78, 100], [122, 100]], crown: [100, 24, .8]
  };

  A.penguin = {
    he: 'פינגווין', c1: '#3b4a6e', c2: '#151b2e', lid: '#26304a',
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
    he: 'לוטרת ים', c1: '#b07a4f', c2: '#7a4e2d', lid: '#7a4e2d',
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
    eyes: [[86, 58, 7], [114, 58, 7]], mouth: [100, 82, .7], cheeks: [[74, 74], [126, 74]], crown: [100, 24, .9]
  };

  A.manta = {
    he: 'טורף מנטה', c1: '#9cc2f5', c2: '#4a72b8', lid: '#4a72b8',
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
  var STAGE = [{ he: 'תינוק', s: .72 }, { he: 'צעיר', s: .86 }, { he: 'בוגר', s: 1 }, { he: 'אגדי', s: 1.06 }];

  function eye(x, y, r, mood, sp) {
    var ink = '#0b1f45', w = sp.noWhite ? '' : '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#fff" stroke="' + ink + '" stroke-width="2"/>';
    var pr = r * .58;
    switch (mood) {
      case 'sleep': return '<path d="M' + (x - r) + ' ' + y + ' Q' + x + ' ' + (y + r * .8) + ' ' + (x + r) + ' ' + y + '" stroke="' + ink + '" stroke-width="3" fill="none" stroke-linecap="round"/>';
      case 'eat': case 'love': return '<path d="M' + (x - r) + ' ' + (y + 2) + ' Q' + x + ' ' + (y - r * 1.1) + ' ' + (x + r) + ' ' + (y + 2) + '" stroke="' + ink + '" stroke-width="3.2" fill="none" stroke-linecap="round"/>';
      case 'dead': return '<path d="M' + (x - r * .7) + ' ' + (y - r * .7) + ' L' + (x + r * .7) + ' ' + (y + r * .7) + ' M' + (x + r * .7) + ' ' + (y - r * .7) + ' L' + (x - r * .7) + ' ' + (y + r * .7) + '" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/>';
      case 'tired':
        return w + '<circle cx="' + x + '" cy="' + (y + r * .2) + '" r="' + pr + '" fill="' + ink + '"/>' +
          '<path d="M' + (x - r - 1) + ' ' + (y - r - 1) + ' H' + (x + r + 1) + ' V' + (y + 1) + ' Q' + x + ' ' + (y + 3) + ' ' + (x - r - 1) + ' ' + (y + 1) + ' Z" fill="' + (sp.lid || sp.c2) + '" stroke="' + ink + '" stroke-width="2"/>';
      case 'sad': case 'sick': case 'dirty':
        return w + '<circle cx="' + x + '" cy="' + (y + r * .25) + '" r="' + pr + '" fill="' + ink + '"/><circle cx="' + (x - pr * .35) + '" cy="' + (y + r * .05) + '" r="' + pr * .35 + '" fill="#fff"/>' +
          '<path d="M' + (x - r) + ' ' + (y - r - 3) + ' L' + (x + r) + ' ' + (y - r - 7) + '" stroke="' + ink + '" stroke-width="2.6" stroke-linecap="round" transform="' + (x < 100 ? '' : 'scale(-1 1) translate(' + (-2 * x) + ' 0)') + '"/>' +
          (mood === 'sad' || mood === 'sick' ? '<path d="M' + (x + r * .4) + ' ' + (y + r + 2) + ' q-3 6 0 8 q3 -2 0 -8" fill="#7fd6ff"/>' : '');
      case 'hungry':
        return w + '<circle cx="' + x + '" cy="' + (y - r * .2) + '" r="' + pr * 1.1 + '" fill="' + ink + '"/><circle cx="' + (x - pr * .4) + '" cy="' + (y - r * .45) + '" r="' + pr * .4 + '" fill="#fff"/><circle cx="' + (x + pr * .3) + '" cy="' + (y + r * .05) + '" r="' + pr * .18 + '" fill="#fff"/>';
      default:
        return w + '<circle cx="' + (x - r * .1) + '" cy="' + (y + r * .08) + '" r="' + pr + '" fill="' + ink + '"/><circle cx="' + (x - r * .32) + '" cy="' + (y - r * .18) + '" r="' + pr * .38 + '" fill="#fff"/>';
    }
  }

  function mouth(x, y, k, mood) {
    var ink = '#0b1f45', s = 9 * k;
    switch (mood) {
      case 'happy': case 'love': return '<path d="M' + (x - s) + ' ' + y + ' Q' + x + ' ' + (y + s * 1.1) + ' ' + (x + s) + ' ' + y + '" stroke="' + ink + '" stroke-width="3" fill="none" stroke-linecap="round"/>';
      case 'eat': case 'hungry': return '<ellipse cx="' + x + '" cy="' + (y + 2) + '" rx="' + s * .6 + '" ry="' + s * .75 + '" fill="#7a1f3d" stroke="' + ink + '" stroke-width="2.5"/>';
      case 'sad': case 'sick': case 'dead': return '<path d="M' + (x - s) + ' ' + (y + s * .7) + ' Q' + x + ' ' + (y - s * .3) + ' ' + (x + s) + ' ' + (y + s * .7) + '" stroke="' + ink + '" stroke-width="3" fill="none" stroke-linecap="round"/>';
      case 'sleep': return '<circle cx="' + x + '" cy="' + (y + 2) + '" r="' + s * .32 + '" fill="none" stroke="' + ink + '" stroke-width="2.5"/>';
      default: return '<path d="M' + (x - s * .7) + ' ' + (y + 2) + ' L' + (x + s * .7) + ' ' + (y + 2) + '" stroke="' + ink + '" stroke-width="3" stroke-linecap="round"/>';
    }
  }

  function crown(x, y, k) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')"><path d="M-24 10 L-28 -14 L-12 -2 L0 -20 L12 -2 L28 -14 L24 10 Z" fill="url(#GG)" stroke="#8a5a00" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<circle cx="0" cy="-2" r="4" fill="#ff5c8a"/><circle cx="-15" cy="3" r="2.6" fill="#3fd0ff"/><circle cx="15" cy="3" r="2.6" fill="#3fd0ff"/></g>';
  }

  var uid = 0;
  function svg(species, stage, mood, opts) {
    var sp = A[species] || A.whale; opts = opts || {};
    stage = Math.max(0, Math.min(3, stage | 0));
    var id = 'kp' + (++uid), body = sp.body.replace(/url\(#G1\)/g, 'url(#' + id + 'a)');
    var dirty = mood === 'dirty' || opts.dirt;
    var out = '<svg class="kpet kpet--' + species + ' kpet--s' + stage + ' kpet--' + mood + '" viewBox="-10 -14 220 184" role="img" aria-label="' + sp.he + '">' +
      '<defs><linearGradient id="' + id + 'a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + sp.c1 + '"/><stop offset="1" stop-color="' + sp.c2 + '"/></linearGradient>' +
      '<linearGradient id="GG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2a8"/><stop offset="1" stop-color="#ffb020"/></linearGradient>' +
      '<radialGradient id="' + id + 'g"><stop offset="0" stop-color="#ffd76b" stop-opacity=".55"/><stop offset="1" stop-color="#ffd76b" stop-opacity="0"/></radialGradient></defs>';
    if (stage === 3) out += '<circle class="pa-aura" cx="100" cy="84" r="98" fill="url(#' + id + 'g)"/>';
    var s = STAGE[stage].s;
    out += '<g transform="translate(100 ' + (stage === 0 ? 96 : 88) + ') scale(' + s + ') translate(-100 -84)"' + (mood === 'dead' ? ' opacity=".55" filter="grayscale(1)"' : '') + '>';
    out += body;
    if (stage >= 2) out += sp.adult;
    var bigEye = stage === 0 ? 1.22 : stage === 1 ? 1.1 : 1;
    sp.eyes.forEach(function (e) { out += eye(e[0], e[1], +(e[2] * bigEye).toFixed(1), mood, sp); });
    if (mood === 'happy' || mood === 'love' || mood === 'eat' || stage === 0) sp.cheeks.forEach(function (c) { out += '<ellipse cx="' + c[0] + '" cy="' + c[1] + '" rx="7" ry="4" fill="#ff7fa8" opacity=".5"/>'; });
    out += mouth(sp.mouth[0], sp.mouth[1], sp.mouth[2], mood);
    if (dirty) out += '<g fill="#5c4a22" opacity=".55"><ellipse cx="' + (sp.eyes[0][0] + 34) + '" cy="' + (sp.eyes[0][1] + 26) + '" rx="9" ry="6"/><ellipse cx="' + (sp.eyes[0][0] + 56) + '" cy="' + (sp.eyes[0][1] + 4) + '" rx="6" ry="4"/></g>';
    if (stage === 3) out += crown(sp.crown[0], sp.crown[1], sp.crown[2]);
    out += '</g>';
    if (stage === 3) out += '<g class="pa-sparkles" fill="#fff2a8"><path d="M14 20 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z"/><path d="M182 30 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2z"/><path d="M176 140 l2.5 7 7 2.5 -7 2.5 -2.5 7 -2.5 -7 -7 -2.5 7 -2.5z"/></g>';
    if (mood === 'sleep') out += '<g class="pa-zzz" fill="#cfeaff" font-family="Rubik,sans-serif" font-weight="800"><text x="150" y="30" font-size="20">z</text><text x="166" y="14" font-size="14">z</text></g>';
    return out + '</svg>';
  }

  window.KPetArt = { svg: svg, order: ORDER, info: A, stages: STAGE };
})();
