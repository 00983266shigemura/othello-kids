/* ===== KIDUI 1＝息子向けアプリ 共通の 見た目の 部品（正本＝vault 30_generated/governance/cc_harness/kid_app/ui_kit/kidui.js）=====
   古い Safari（iOS 10.3.3）で 動く 書き方だけ（var と function）。音は 出さない（音は 各アプリの しくみ）。
   全部を try で かこむ＝飾りが 出せなくても あそびは 止まらない。
   KU.decorate()            data-ic="なまえ" の ボタンへ 絵を 入れる（字は 変えない）
   KU.dots(node, n, idx)    すすみぐあいの 玉（おわった＝ぬり・いま＝大きい わ）
   KU.meter(node, r, text)  そだつ ぼう（0〜1）
   KU.stars(node, a, b, n)  ほし（a＝1回で せいかい・b＝せいかい・n＝ぜんぶ）を 1つずつ 出す。字（★☆・）は そのまま
   KU.sparkle(node)         こたえの 所に 粒 10個（0.6秒）
   KU.float(node, text)     その場から 字が 浮かんで 消える
   KU.confetti()            大きな 達成 だけ（紙ふぶき 2.4秒）
   KU.icon(name)            絵（SVG の 文字列） */
(function (global) {
  'use strict';
  var doc = global.document, KU = {};
  var P = 'fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
  var IC = {
    back: '<path ' + P + ' d="M14 5l-8 7 8 7M6 12h13"/>',
    next: '<path ' + P + ' d="M10 5l8 7-8 7M18 12H5"/>',
    home: '<path ' + P + ' d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>',
    again: '<path ' + P + ' d="M19 12a7 7 0 1 1-2.2-5.1M19 4v4h-4"/>',
    sound: '<path ' + P + ' d="M4 10v4h3l5 4V6l-5 4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
    book: '<path ' + P + ' d="M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13c-3-.5-6 0-8 1.5zM12 6v13"/>',
    star: '<path fill="currentColor" d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.100 20.5l1.2-6.5L2.500 9.400l6.6-.9z"/>',
    check: '<path ' + P + ' stroke-width="4" d="M4 12.500l5 5L20 6.500"/>',
    bang: '<path ' + P + ' stroke-width="4" d="M12 4v10M12 19.500v.5"/>',
    hint: '<path ' + P + ' d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.6.5 1 1.300 1 2.100h5c0-.8.4-1.600 1-2.100A6 6 0 0 0 12 3z"/>',
    gear: '<circle ' + P + ' cx="12" cy="12" r="3"/><path ' + P + ' d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100"/>',
    leaf: '<path ' + P + ' d="M5 19c0-9 5-14 14-14 0 9-5 14-14 14zM5 19l8-8"/>',
    play: '<path fill="currentColor" d="M8 5l11 7-11 7z"/>',
    stop: '<path ' + P + ' d="M6 6l12 12M18 6L6 18"/>',
    pen: '<path ' + P + ' d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
    undo: '<path ' + P + ' d="M8 5L4 9l4 4M4 9h9a6 6 0 0 1 0 12h-3"/>',
    trash: '<path ' + P + ' d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
    ok: '<circle ' + P + ' cx="12" cy="12" r="8.500"/>'
  };
  KU.icon = function (name, only) {
    if (!IC[name]) { return ''; }
    return '<span class="ku-ic' + (only ? ' only' : '') + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + IC[name] + '</svg></span>';
  };
  KU.hasIcon = function (name) { return !!IC[name]; };

  /* data-ic の ついた ボタンへ 絵を 前に 入れる。字（textContent）は 変わらない。2回 よんでも 1つだけ */
  KU.decorate = function (root) {
    var list, i, n, name, tmp;
    try {
      list = (root || doc).querySelectorAll('[data-ic]');
      for (i = 0; i < list.length; i++) {
        n = list[i]; name = n.getAttribute('data-ic');
        if (!IC[name] || n.getAttribute('data-ic-on') === '1') { continue; }
        tmp = doc.createElement('span'); tmp.innerHTML = KU.icon(name);
        n.insertBefore(tmp.firstChild, n.firstChild);
        n.setAttribute('data-ic-on', '1');
      }
    } catch (e) { /* 絵が 無くても 字で 分かる */ }
  };

  KU.dots = function (node, total, idx) {
    var s = '', i;
    try {
      if (!node) { return; }
      for (i = 0; i < total; i++) { s += '<i class="' + (i < idx ? 'done' : (i === idx ? 'now' : '')) + '"></i>'; }
      node.className = 'ku-dots' + (total > 10 ? ' many' : '');
      node.innerHTML = s;
    } catch (e) { /* なくても 数字で 分かる */ }
  };

  KU.meter = function (node, ratio, text) {
    var r = Math.max(0, Math.min(1, ratio || 0)), b, sp;
    try {
      if (!node) { return; }
      b = node.getElementsByTagName('b')[0]; sp = node.getElementsByTagName('span')[0];
      if (!b) {
        node.className = (node.className ? node.className + ' ' : '') + 'ku-meter';
        node.innerHTML = '<b></b><span></span>';
        b = node.getElementsByTagName('b')[0]; sp = node.getElementsByTagName('span')[0];
      }
      b.style.width = Math.round(r * 100) + '%';
      sp.textContent = text || '';
    } catch (e) { /* なくても 文で 分かる */ }
  };

  /* ほし＝字は 今までの ★☆・ の まま（文として 読める）。1つずつ 間を あけて 出す */
  KU.stars = function (node, first, ok, total) {
    var s = '', i, ch;
    try {
      if (!node) { return; }
      for (i = 0; i < total; i++) {
        ch = (i < first) ? '★' : (i < ok ? '☆' : '・');
        s += '<span class="ku-star' + (i < ok ? '' : ' off') + '" style="-webkit-animation-delay:' + (i * 0.12) + 's; animation-delay:' + (i * 0.12) + 's">' + ch + '</span>';
      }
      node.innerHTML = s;
    } catch (e) { /* なくても */ }
  };

  function layer() {
    var l = doc.getElementById('ku-fx');
    if (!l) { l = doc.createElement('div'); l.id = 'ku-fx'; doc.body.appendChild(l); }
    return l;
  }
  function center(node) {
    var r = node.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  function later(n, ms) { global.setTimeout(function () { try { if (n.parentNode) { n.parentNode.removeChild(n); } } catch (e) { /* もう ない */ } }, ms); }
  /* 粒を 置いてから 少し あとに 行き先を 入れる＝CSS の transition で 動く */
  function fly(p, tf, ms) {
    global.setTimeout(function () { try { p.style.webkitTransform = tf; p.style.transform = tf; p.style.opacity = '0'; } catch (e) { /* 飾りだけ */ } }, ms);
  }
  var COLS = ['#ffd33d', '#2e86de', '#f2668f', '#34b36a', '#ff9f1a', '#9b6ce3'];

  KU.sparkle = function (node) {
    var l, c, i, p, a, d;
    try {
      if (!node) { return; }
      l = layer(); c = center(node);
      for (i = 0; i < 10; i++) {
        a = (Math.PI * 2 * i) / 10 + 0.3; d = 70 + (i % 3) * 22;
        p = doc.createElement('i'); p.className = 'ku-p';
        p.style.left = c.x + 'px'; p.style.top = c.y + 'px'; p.style.background = COLS[i % COLS.length];
        l.appendChild(p);
        fly(p, 'translate(' + Math.round(Math.cos(a) * d) + 'px,' + Math.round(Math.sin(a) * d) + 'px) scale(1.1)', 30);
        later(p, 750);
      }
    } catch (e) { /* 飾りだけ */ }
  };

  KU.float = function (node, text) {
    var l, c, f;
    try {
      if (!node) { return; }
      l = layer(); c = center(node);
      f = doc.createElement('div'); f.className = 'ku-f'; f.textContent = text;
      f.style.left = c.x + 'px'; f.style.top = Math.max(60, c.y - 30) + 'px';
      l.appendChild(f); later(f, 1000);
    } catch (e) { /* 飾りだけ */ }
  };

  KU.confetti = function () {
    var l, i, p, w;
    try {
      l = layer(); w = global.innerWidth || 1024;
      for (i = 0; i < 36; i++) {
        p = doc.createElement('i'); p.className = 'ku-c';
        p.style.left = Math.round((i + 0.5) * w / 36) + 'px'; p.style.background = COLS[i % COLS.length];
        l.appendChild(p);
        fly(p, 'translate(' + (((i * 37) % 120) - 60) + 'px,' + ((global.innerHeight || 700) + 60) + 'px) rotate(' + (((i * 53) % 540) + 180) + 'deg)', 30 + ((i * 7) % 10) * 50);
        later(p, 3300);
      }
    } catch (e) { /* 飾りだけ */ }
  };

  global.KU = KU;
})(window);

/* ===== KUBOOT＝新しい 版への 入れかえを 1回で すませる（2026-12-20・D12／12/21 KUBOOT 3）=====
   しくみ＝端末は しまった 版を すぐ 出す（通信なしでも 開ける ため）。新しい 版が あるかは 問い合わせて はじめて 分かる。
   12/20 は 毎回 おおいで 隠して 問い合わせを 待った（最長 3秒）。12/21 から ふだんは 隠さず すぐ 遊べる。
   新しい 版と 分かった ときだけ 紙と 同じ 色の おおい（id="ku-boot"・body の 最初に 置く）を かけ、しまい終わりを 待つ。
     KU.bootOk()        版は 新しい（または 通信が ない）＝おおいを 外す
     KU.bootGo(v, key)  新しい 版 v が ある＝おおいの まま 入れかえる。しまう しくみ（appcache）が
                        とちゅう なら 終わるのを 待って 同じ アドレスで 開きなおす（とちゅうで よそへ 移ると
                        しまいなおしが 止まり、次も 古い 版が 出る）。それ以外は ./?v=v へ 移る。
                        30秒 以内に 同じ v で 2回 目なら くりかえさずに 外す（key＝記録の 名前）。
   新しい 版の 日だけ、問い合わせの 答えが 来るまでの 一瞬は しまった 版が 見える（入れかえは その 1回だけ）。
   KUBOOT 4（12/21）＝取りなおし中は おおわない（裏で 取りなおし、今の 版で 遊ぶ・はじめの 画面で 入れかえ）。
   おおうのは、取りなおしが 終わっている（4）か、しまう しくみが 動いていない ときの 短い 開きなおしだけ。
   古い 書き方だけ（var と function）・全部 try で かこむ＝失敗しても 遊びは 止まらない。
   KIDUI を 使わない アプリ（おかえりクエスト・つよくなるオセロ）は この かたまりを そのまま 写す。 */
(function (global) {
  'use strict';
  var doc = global.document, KU = global.KU || (global.KU = {});
  var st = { going: 0, t: null, tGo: null, tMsg: null };
  function byId(id) { try { return doc.getElementById(id); } catch (e) { return null; } }
  function msg(s) { var m = byId('ku-boot-msg'); if (m) { m.textContent = s; } }
  function fill(p) { var f = byId('ku-boot-fill'); if (f) { f.style.width = Math.max(4, Math.min(100, Math.round(p * 100))) + '%'; } }
  function hide() {
    var c = byId('ku-boot');
    if (st.t) { global.clearTimeout(st.t); st.t = null; }
    if (c) { c.style.display = 'none'; }
  }
  function showUpd() {
    var c = byId('ku-boot');
    if (!c) { return; }
    c.className = 'ku-boot ku-boot-upd'; c.style.display = '';
    msg('あたらしく なるよ'); fill(0);
  }
  function jump(v) {
    try { global.location.replace('./?v=' + v); } catch (e) { st.going = 0; hide(); }
  }
  function acStatus() { try { return global.applicationCache ? global.applicationCache.status : -1; } catch (e) { return -1; } }
  KU.bootOk = function () { if (st.going) { return; } hide(); };
  KU.bootGo = function (v, key) {
    var now = (new Date()).getTime(), last = null, part, s;
    try {
      if (st.going) { return; }
      try { last = global.sessionStorage.getItem(key); } catch (e1) { last = null; }
      if (last) { part = String(last).split(':'); if (part[0] === String(v) && (now - parseInt(part[1], 10)) < 30000) { hide(); return; } }
      try { global.sessionStorage.setItem(key, v + ':' + now); } catch (e2) { /* 無くても 進む */ }
      s = acStatus();
      /* KUBOOT 4（12/21 しげ「バックグラウンドで読み込みながら、今のバージョンで遊ぶようにできる？」）＝
         しまう しくみが たしかめ中・取りなおし中（2・3）なら おおわずに 今の 版で 遊ばせる。取りなおしが 終わると
         アプリの updateready → reloadIfIdle が はじめの 画面で 1回 入れかえる（遊んでいる とちゅうは 入れかえない） */
      if (s === 2 || s === 3) { hide(); return; }
      st.going = v; showUpd();
      if (s === 4) { try { global.applicationCache.swapCache(); } catch (e3) { /* つぎに */ } global.location.reload(); return; }
      jump(v);
    } catch (e) { st.going = 0; hide(); }
  };
  KU.bootState = function () { return { going: st.going, shown: !!(byId('ku-boot') && byId('ku-boot').style.display !== 'none') }; };
  try {
    /* KUBOOT 3（12/21 しげ「待ち時間が長いことが問題」）＝ふだんの 起動では おおいを 出さない（CSS で はじめから 隠す）。
       新しい 版と 分かった ときだけ bootGo が おおって「あたらしく なるよ」と 進みぐあいを 出し、しまい終わりを 待って 入れかえる */
    if (global.applicationCache && global.applicationCache.addEventListener) {
      var ac = global.applicationCache;
      var fallback = function () { if (st.going) { if (st.tGo) { global.clearTimeout(st.tGo); } jump(st.going); } };
      /* 進みぐあいは 棒と 数で 出す（12/21 しげ「かなり時間がかかる」＝どこまで 進んだか 見える ように） */
      ac.addEventListener('progress', function (ev) { if (st.going && ev && ev.total) { fill(ev.loaded / ev.total); msg('あたらしく なるよ ' + ev.loaded + '／' + ev.total); } }, false);
      ac.addEventListener('updateready', function () { if (!st.going) { return; } try { ac.swapCache(); } catch (e) { /* 2回目 */ } global.location.reload(); }, false);
      ac.addEventListener('noupdate', fallback, false);
      ac.addEventListener('cached', fallback, false);
      ac.addEventListener('error', fallback, false);
      ac.addEventListener('obsolete', fallback, false);
    }
  } catch (e) { hide(); }
})(window);
