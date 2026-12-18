/* つよくなるオセロ ── 画面と そうさ と おと
   2026-09-21 工程2。ES5のみ（2012年のiPad・Safari 10.1で動く書き方だけ）。
   core.js / ai.js / blunder.js / rules.js / text.js を先に load すること。

   この中の いちばん だいじな仕組み＝「ひとかたまり ずつ 読ませて、あいだに 息をつぐ」。
   相手の1手は最悪 約1.8秒、まけた わけの しらべ は最悪 約3.3秒かかる（実機の見込み）。
   まとめて走らせると そのあいだ画面が止まり、押しても なにも起きない。
   そこで ai.js の makeChooser と blunder.js の makeJudger（どちらも工程2で作った
   「途中で止められる形」）を setTimeout(0) で少しずつ進める＝判定述語P9の後半。 */

var OKUI = {};

(function () {
  'use strict';

  /* このファイルを直したら この数字を +1 する。version.txt にも同じ数字が書かれる
     （build_app.py が自動で書く）＝古いファイルを持っている端末が取り直せる。 */
  OKUI.APP_VERSION = 10;

  /* まけた わけの しらべ を、何ミリ秒ぶん まとめて 進めてから 息をつぐか。
     0 にすると かたまりは いちばん小さくなるが、60手ぶん 待ち時間が積み上がる。
     30 にすると、画面が止まる いちばん長い時間は
     「30ミリ秒＋その最後にはじめた1手ぶん」＝実機で約0.93秒（実測 chunk_check.js）。
     この最悪値を決めているのは「おわりの完全読み1回（150,000局面＝約0.90秒）」で、
     完全読みは途中でやめると完全でなくなるため、これ以上は小さくできない。 */
  OKUI.JUDGE_BATCH_MS = 30;

  var BLACK = 1, WHITE = 2, EMPTY = 0;

  /* ================= 小さな道具 ================= */
  function el(id) { return document.getElementById(id); }
  function mk(tag, cls) {
    var d = document.createElement(tag);
    if (cls) { d.className = cls; }
    return d;
  }
  function setText(node, s) {
    if (!node) { return; }
    while (node.firstChild) { node.removeChild(node.firstChild); }
    node.appendChild(document.createTextNode(s));
    icon(node);
  }
  /* 共通の 見た目（KIDUI・v10）が あるか。無くても あそべる（飾りだけ） */
  function ku(name) {
    try { return (window.KU && window.KU[name]) ? window.KU : null; } catch (e) { return null; }
  }
  /* ボタンの 絵（data-ic）＝字を 書きなおすと 絵も 消えるので、書いた あとに 前へ 入れなおす。字（textContent）は 変わらない */
  function icon(node) {
    var name, tmp;
    try {
      name = node.getAttribute ? node.getAttribute('data-ic') : null;
      if (!name || !ku('icon') || !window.KU.hasIcon(name)) { return; }
      tmp = document.createElement('span');
      tmp.innerHTML = window.KU.icon(name);
      if (tmp.firstChild) { node.insertBefore(tmp.firstChild, node.firstChild); }
      node.setAttribute('data-ic-on', '1');
    } catch (e) { /* 絵が 無くても 字で 分かる */ }
  }
  function show(node, on) { if (node) { node.style.display = on ? '' : 'none'; } }
  function addClass(node, c) {
    if ((' ' + node.className + ' ').indexOf(' ' + c + ' ') < 0) { node.className += ' ' + c; }
  }
  function delClass(node, c) {
    node.className = (' ' + node.className + ' ').split(' ' + c + ' ').join(' ')
      .replace(/^\s+|\s+$/g, '');
  }
  /* 見た目の計算をその場でやり直させる合図＝同じ動きをもう一度 走らせたいときに使う */
  function reflow(node) { var dummy; if (node) { dummy = node.offsetWidth; } return dummy; }
  /* 端末の中の保存箱。設定によっては さわるだけで つまずくので、ここで受けとめる
     （査読2026-09-21＝つまずくと 起動そのものが失敗していた） */
  function store() {
    try { return window.localStorage; } catch (e) { return null; }
  }

  /* ================= いまの ようす ================= */
  var S = {
    screen: 'mode',
    save: null,
    level: 1,
    childColor: BLACK,
    duo: false,        /* ふたりで あそぶ＝相手も人が打つ。記録にも れべるにも ひびかない */
    board: null,
    player: BLACK,
    moves: [],
    passedLast: false,
    busy: false,       /* 石がひっくり返っている・相手が考えている＝押しても効かない */
    missCount: 0,      /* この手番で はさめない所を押した回数＝イエローカードの まい数 */
    check: false,      /* たしかめ中＝おく所 → はさむ じぶんの いし の2だんで 置く */
    target: -1,        /* たしかめ中に えらんだ おく所（-1＝まだ） */
    ft: 0,             /* この局で はさめない所を1回も押さずに置けた手の数 */
    tn: 0,             /* この局で 置いた手の数（ひとりの ときの 子の手だけ） */
    chooser: null,
    judger: null,
    rnd: null,
    cells: [],
    stones: [],
    hoshi: [],         /* 盤の 4つの 点（飾り・指は とおす） */
    pressSq: -1,
    usedTouch: false,
    timers: []
  };
  OKUI.state = S;

  function later(fn, ms) {
    var t = setTimeout(fn, ms);
    S.timers.push(t);
    return t;
  }
  function clearTimers() {
    var i;
    for (i = 0; i < S.timers.length; i++) { clearTimeout(S.timers[i]); }
    S.timers = [];
  }

  /* ================= おと（合成・ファイルは持たない） =================
     設計書4.6章。webkitAudioContext の接頭辞つき。最初のタップで解錠する。
     すべての音は ensureAudio() を通る＝試験用の複製は ここを塞ぐだけで無音にできる。 */
  var actx = null;
  OKUI.ensureAudio = function () {
    if (!S.save || !S.save.sound) { return null; }
    if (actx) { return actx; }
    try {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) { return null; }
      actx = new C();
    } catch (e) { return null; }
    return actx;
  };

  function tone(freq, start, dur, type, vol) {
    var ctx = OKUI.ensureAudio();
    if (!ctx) { return; }
    try {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'triangle';
      o.frequency.value = freq;
      g.gain.value = 0;
      var t0 = ctx.currentTime + start;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol === undefined ? 0.18 : vol, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    } catch (e2) { /* 鳴らなくても あそべる */ }
  }

  /* 最初のタップで音の錠を外す（iOS の決まり） */
  function unlockAudio() {
    var ctx = OKUI.ensureAudio();
    if (!ctx) { return; }
    try {
      if (ctx.state === 'suspended' && ctx.resume) { ctx.resume(); }
      var o = ctx.createOscillator(), g = ctx.createGain();
      g.gain.value = 0;
      o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime);
      o.stop(ctx.currentTime + 0.01);
    } catch (e) { /* 通らなくても進む */ }
  }

  var SND = {
    /* 置いた＝短い前打音→4度上（コイン音の骨格）0.15秒 */
    place: function () { tone(784, 0, 0.05, 'triangle', 0.16); tone(1047, 0.045, 0.12, 'triangle', 0.16); },
    /* 置けない＝小さめ・丸い音・2度下がる「ポコッ」0.2秒。ブザーは使わない */
    deny: function () { tone(330, 0, 0.09, 'sine', 0.10); tone(294, 0.08, 0.12, 'sine', 0.09); },
    /* かち＝長調の駆け上がり＋きらきら 2〜3秒 */
    win: function () {
      var n = [523, 659, 784, 1047], i;
      for (i = 0; i < n.length; i++) { tone(n[i], i * 0.13, 0.35, 'triangle', 0.17); }
      var sp = [1568, 1319, 1760, 2093, 1568], j;
      for (j = 0; j < sp.length; j++) { tone(sp[j], 0.6 + j * 0.16, 0.3, 'sine', 0.08); }
    },
    /* まけ＝下がる・やわらかい音・こわくしない 1.5秒 */
    lose: function () {
      var n = [440, 392, 349, 294], i;
      for (i = 0; i < n.length; i++) { tone(n[i], i * 0.2, 0.45, 'sine', 0.12); }
    },
    /* ひきわけ＝まんなかの音 1つだけ */
    draw: function () { tone(392, 0, 0.5, 'sine', 0.12); tone(523, 0.18, 0.5, 'sine', 0.10); },
    /* ふりかえりで よい手を ためして みつけた＝上がる音 0.3秒（K3 正解の音） */
    good: function () { tone(659, 0, 0.12, 'triangle', 0.15); tone(988, 0.1, 0.2, 'triangle', 0.15); },
    /* れべるが ひらいた＝かち音の変奏＋ひとつ高い おわり 2秒 */
    unlock: function () {
      var n = [523, 659, 784, 1047, 1319], i;
      for (i = 0; i < n.length; i++) { tone(n[i], i * 0.12, 0.3, 'triangle', 0.16); }
      tone(1568, 0.7, 0.8, 'triangle', 0.15);
    }
  };
  OKUI.SND = SND;

  /* ================= 画面の 切りかえ ================= */
  var SCREENS = ['mode', 'map', 'game', 'result'];
  function showScreen(name) {
    var i;
    S.screen = name;
    for (i = 0; i < SCREENS.length; i++) {
      show(el('scr-' + SCREENS[i]), SCREENS[i] === name);
    }
    window.scrollTo(0, 0);
    reloadIfIdle();
  }

  /* ================= 大きさを その場で 決める =================
     CSS の新しい書き方（min() など）は古いSafariに無いので、JSで px を計算して入れる。 */
  /* 盤の 木の わくの 太さ（CSS の #board の border と 同じ）と、うえ・したに のこす すきま（わくの 下の かげ＋画面の ふち） */
  var FRAME = 7, VSPACE = 12;
  function layout() {
    var h = window.innerHeight || document.documentElement.clientHeight;
    var host = el('game-row'), wrap = el('board-wrap'), sideBox = el('side'), board = el('board');
    var cell, boardPx, outer, availW, sideW, gap = 16;
    if (!board) { return; }
    /* 使える横はば＝画面そのものではなく、まわりの余白を引いた中身の幅で測る
       （余白を数え落とすと、ばんと しらせが 横に並ばず 下へ落ちる） */
    availW = host.clientWidth || window.innerWidth || 600;
    /* よこ長のときは ばんを たての いっぱいまで 大きくして（v10＝盤が 主役）、ひだりの のこりに しらせ を置く。
       2012年のiPad（よこ向き 1024×640）で 1マス 77px。わくと すきまを 引いても 1がめんに おさまる */
    cell = Math.floor(Math.min(availW * 0.70, h - VSPACE - FRAME * 2) / 8);
    if (cell < 24) { cell = 24; }
    boardPx = cell * 8;
    outer = boardPx + FRAME * 2;
    sideW = availW - outer - gap;
    /* しらせの置き場が せますぎるときは、ばんの下へ まわす（たて長のとき） */
    if (sideW < 190) {
      cell = Math.floor(Math.min(availW - FRAME * 2, h * 0.60) / 8);
      if (cell < 24) { cell = 24; }
      boardPx = cell * 8;
      outer = boardPx + FRAME * 2;
      wrap.style.cssFloat = 'none';
      sideBox.style.cssFloat = 'none';
      sideBox.style.width = 'auto';
      wrap.style.marginLeft = '0';
    } else {
      wrap.style.cssFloat = 'right';
      sideBox.style.cssFloat = 'left';
      sideBox.style.width = sideW + 'px';
      wrap.style.marginLeft = gap + 'px';
    }
    /* box-sizing は border-box＝わくの 太さを 足した 大きさを 入れる（マスは わくの 内がわに ならぶ） */
    board.style.width = outer + 'px';
    board.style.height = outer + 'px';
    wrap.style.width = outer + 'px';
    wrap.style.height = outer + 'px';
    var i, c;
    for (i = 0; i < 64; i++) {
      c = S.cells[i];
      if (!c) { continue; }
      c.style.left = ((i & 7) * cell) + 'px';
      c.style.top = ((i >> 3) * cell) + 'px';
      c.style.width = cell + 'px';
      c.style.height = cell + 'px';
    }
    /* 盤の 4つの 点（まんなかの 4マスを かこむ 線の かど） */
    for (i = 0; i < S.hoshi.length; i++) {
      S.hoshi[i].style.left = ((i & 1 ? 6 : 2) * cell) + 'px';
      S.hoshi[i].style.top = ((i & 2 ? 6 : 2) * cell) + 'px';
    }
  }
  OKUI.layout = layout;

  /* ================= ばん を 作る ================= */
  function buildBoard() {
    var board = el('board'), i, c, st;
    while (board.firstChild) { board.removeChild(board.firstChild); }
    S.cells = [];
    S.stones = [];
    for (i = 0; i < 64; i++) {
      c = mk('div', 'cell');
      c.setAttribute('data-sq', String(i));
      st = mk('div', 'st');
      c.appendChild(st);
      board.appendChild(c);
      S.cells.push(c);
      S.stones.push(st);
    }
    S.hoshi = [];
    for (i = 0; i < 4; i++) {
      c = mk('span', 'hoshi');
      board.appendChild(c);
      S.hoshi.push(c);
    }
  }

  /* 盤の絵を いまの ようす に合わせる。置ける場所の印は ぜったいに つけない（P1） */
  function renderBoard() {
    var i, v;
    for (i = 0; i < 64; i++) {
      v = S.board[i];
      S.stones[i].className = 'st' + (v === BLACK ? ' b' : (v === WHITE ? ' w' : ''));
    }
  }

  /* いしの かず を 石の列＋小さい数字 で出す（しげ裁定Q4＝A案） */
  function renderCounts() {
    var nb = 0, nw = 0, i;
    for (i = 0; i < 64; i++) {
      if (S.board[i] === BLACK) { nb++; }
      else if (S.board[i] === WHITE) { nw++; }
    }
    if (S.duo) {
      /* ふたりのときは「きみ・あいて」が だれを指すか 決められない＝色だけで出す */
      drawCount(el('count-you'), nb, BLACK, '');
      drawCount(el('count-ai'), nw, WHITE, '');
      return;
    }
    drawCount(el('count-you'), S.childColor === BLACK ? nb : nw,
      S.childColor, OKT.game.you);
    drawCount(el('count-ai'), S.childColor === BLACK ? nw : nb,
      S.childColor === BLACK ? WHITE : BLACK, OKT.game.ai);
  }

  function drawCount(box, n, color, label) {
    var i, row, d;
    while (box.firstChild) { box.removeChild(box.firstChild); }
    d = mk('div', 'cnt-label');
    setText(d, (label ? label + ' ' : '')
      + (color === BLACK ? OKT.game.black : OKT.game.white));
    box.appendChild(d);
    /* v10＝数は みぎに 大きく、石の列は その下（ならびだけ かえた） */
    d = mk('div', 'cnt-num');
    setText(d, String(n));
    box.appendChild(d);
    row = mk('div', 'cnt-row');
    for (i = 0; i < n; i++) {
      row.appendChild(mk('span', 'dot ' + (color === BLACK ? 'b' : 'w')));
    }
    box.appendChild(row);
  }

  /* ================= しらせ＝盤の上の ふきだし（2026-09-24 しげ指示） =================
     「右の欄は たいきょく中 ほとんど 見ていない」（しげの観察）ので、しらせ・カード・
     ルールの絵を ぜんぶ 盤の上に かぶせて出す。
     sq＝押したマス。上半分を押したら 下に、下半分なら 上に出す＝見ている所を かくさない。
     指は とおす（CSS の pointer-events:none）＝ふきだしの下の マスも そのまま押せる。
     rule＝はさむ ルールの絵も出す。POP_MS で きえる（ずっと出すと 盤が 見えないため） */
  OKUI.POP_MS = 3000;
  var popTimer = null;
  function say(s, kind, sq, rule) {
    var p = el('pop'), low;
    if (popTimer) { clearTimeout(popTimer); popTimer = null; }
    drawCards();
    if (s === '') {
      show(p, false);
      stopRuleAnim();
      return;
    }
    low = (typeof sq === 'number' && sq >= 0 && (sq >> 3) < 4);
    p.className = 'pop' + (kind ? ' ' + kind : '') + (low ? ' low' : ' high');
    setText(el('pop-text'), s);
    show(el('rule-strip'), !!rule);
    if (rule) { startRuleAnim(); } else { stopRuleAnim(); }
    show(p, true);
    popTimer = setTimeout(function () {
      popTimer = null;
      show(p, false);
      stopRuleAnim();
    }, OKUI.POP_MS);
  }

  /* ================= はじめの がめん＝あそびかたを えらぶ ================= */
  /* あそびの タイルの 絵（v10・字が 読めなくても 絵で えらべる。白い 線の 絵）。
     ひとり＝こども 1人と いし／ふたり＝こども 2人と いし */
  var GS = 'fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"';
  var GF = 'fill="#fff"';
  var GICON = {
    solo: '<circle ' + GF + ' cx="15" cy="13" r="6"/><path ' + GF + ' d="M5 40c0-8 4.5-14 10-14s10 6 10 14z"/>'
      + '<circle ' + GS + ' cx="35" cy="30" r="9"/><path ' + GF + ' d="M35 21a9 9 0 0 1 0 18z"/>',
    duo: '<circle ' + GF + ' cx="11" cy="12" r="5"/><path ' + GF + ' d="M4 33c0-6 3-11 7-11s7 5 7 11z"/>'
      + '<circle ' + GF + ' cx="37" cy="12" r="5"/><path ' + GF + ' d="M30 33c0-6 3-11 7-11s7 5 7 11z"/>'
      + '<circle ' + GS + ' cx="24" cy="39" r="6"/><path ' + GF + ' d="M24 33a6 6 0 0 1 0 12z"/>'
  };
  /* タイル＝絵＋なまえ。字は なまえ だけ（textContent は なまえ と 同じ） */
  function fillTile(node, id, label) {
    var g, b;
    if (!node) { return; }
    while (node.firstChild) { node.removeChild(node.firstChild); }
    g = mk('span', 'gi');
    g.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true">' + (GICON[id] || '') + '</svg>';
    node.appendChild(g);
    b = mk('b', null);
    setText(b, label);
    node.appendChild(b);
  }

  function buildMode() {
    setText(el('mode-help'), OKT.mode.help);
    /* v10＝せつめいの 文（れべる 1から…・おなじ がめんで…）は 子の 画面から 外した＝絵＋なまえ の タイルだけ */
    fillTile(el('mode-solo'), 'solo', OKT.mode.solo);
    fillTile(el('mode-duo'), 'duo', OKT.mode.duo);
    setText(el('mode-enter-how'), OKT.entry.how);
    /* 版の目じるし（大人が見る・2026-09-24 しげ指示「トップ画面に出す」「v◯でよい」） */
    setText(el('mode-ver'), OKT.entry.ver + OKUI.APP_VERSION);
  }

  /* ================= れべるの ちず ================= */
  function buildMap() {
    var grid = el('map-grid'), i, cell, no, nm, marks, mb, mw, cfg, open, done;
    setText(el('map-back'), OKT.mode.back);
    setText(el('map-title'), OKT.map.title);
    setText(el('map-help'), OKT.map.help);
    setText(el('map-enter-how'), OKT.entry.how);
    while (grid.firstChild) { grid.removeChild(grid.firstChild); }
    for (i = 1; i <= OKR.LEVELS; i++) {
      cfg = OKAI.cfgOf(i);
      open = OKR.isOpen(S.save, i);
      done = OKR.isCleared(S.save, i);
      cell = mk('div', 'lv' + (open ? ' open ku-tap' : ' locked') + (done ? ' done' : ''));
      cell.setAttribute('data-lv', String(i));
      no = mk('div', 'lv-no');
      setText(no, String(i));
      cell.appendChild(no);
      nm = mk('div', 'lv-name');
      setText(nm, open ? cfg.name : OKT.map.locked);
      cell.appendChild(nm);
      marks = mk('div', 'lv-marks');
      mb = mk('span', 'm b' + (OKR.wonWith(S.save, i, BLACK) ? ' on' : ''));
      setText(mb, OKR.wonWith(S.save, i, BLACK) ? '✓' : '●');
      mw = mk('span', 'm w' + (OKR.wonWith(S.save, i, WHITE) ? ' on' : ''));
      setText(mw, OKR.wonWith(S.save, i, WHITE) ? '✓' : '○');
      marks.appendChild(mb);
      marks.appendChild(mw);
      cell.appendChild(marks);
      grid.appendChild(cell);
    }
    buildStamps();
    /* そだつ ぼう（v10）＝くろでも しろでも かった あいての 数 */
    if (ku('meter')) { window.KU.meter(el('map-meter'), clearedCount() / OKR.LEVELS, meterText()); }
  }
  function clearedCount() {
    var i, n = 0;
    for (i = 1; i <= OKR.LEVELS; i++) { if (OKR.isCleared(S.save, i)) { n++; } }
    return n;
  }
  function meterText() { return OKT.map.meter + ' ' + clearedCount() + '／' + OKR.LEVELS; }

  function buildStamps() {
    var box = el('map-stamps'), i, n, d, any = false, t;
    while (box.firstChild) { box.removeChild(box.firstChild); }
    t = mk('div', 'stamp-title');
    setText(t, OKT.map.stampTitle);
    box.appendChild(t);
    for (i = 0; i < OKR.STAMPS.length; i++) {
      n = S.save.stamps[OKR.STAMPS[i].key] || 0;
      if (n <= 0) { continue; }
      any = true;
      d = mk('span', 'stamp');
      setText(d, OKR.STAMPS[i].name + ' ' + n);
      box.appendChild(d);
    }
    if (!any) {
      d = mk('span', 'stamp none');
      setText(d, OKT.map.stampNone);
      box.appendChild(d);
    }
  }

  function addDisc(node) {
    if (node && node.insertBefore) { node.insertBefore(mk('span', 'disc'), node.firstChild); }
  }

  /* いろ を えらぶ まど */
  function askColor(level) {
    var box = el('pick');
    setText(el('pick-title'), OKT.map.pickTitle + '（' + OKT.map.levelWord + ' '
      + level + '・' + OKAI.cfgOf(level).name + '）');
    setText(el('pick-black'), OKT.map.pickBlack);
    setText(el('pick-white'), OKT.map.pickWhite);
    /* v10＝ボタンの 中に その いろの 大きな いし（字が 読めなくても わかる） */
    addDisc(el('pick-black'));
    addDisc(el('pick-white'));
    setText(el('pick-back'), OKT.map.pickBack);
    box.setAttribute('data-lv', String(level));
    show(box, true);
  }

  /* ================= たいきょく ================= */
  function startGame(level, color, duo) {
    clearTimers();
    S.duo = !!duo;
    S.level = level;
    S.childColor = color;
    S.board = OK.initBoard();
    S.player = BLACK;
    S.moves = [];
    S.passedLast = false;
    S.missCount = 0;
    S.check = false;
    S.target = -1;
    S.ft = 0;
    S.tn = 0;
    S.busy = false;
    S.chooser = null;
    if (S.judger) { S.judger.cancel(); S.judger = null; }
    /* 種＝いま の 時こく。同じ相手でも毎回ちがう将棋になる */
    S.rnd = OKAI.makeRnd(((new Date()).getTime() % 2147483000) + 7);
    /* 「ちずに もどる」は たいきょくちゅう ずっと 出しておく（しげ指示2026-09-22）。
       押すと すぐには もどらず、quit の ききかえし を はさむ */
    setText(el('give-up'), S.duo ? OKT.game.quitDuo : OKT.game.quit);
    show(el('give-up'), true);
    show(el('quit'), false);
    say('');
    showScreen('game');
    renderBoard();
    renderCounts();
    layout();
    turnLoop();
  }
  OKUI.startGame = startGame;

  function turnLabel() {
    var t = el('turn');
    /* v10＝いまの 手番の いしの いろ（b／w）を つける＝ふだの ひだりに その いろの いしが 出る */
    var col = S.player === BLACK ? ' b' : ' w';
    if (S.duo) {
      setText(t, (S.player === BLACK ? OKT.game.black : OKT.game.white)
        + OKT.game.turnSuffix);
      t.className = 'turn you' + col;
      return;
    }
    if (S.player === S.childColor) {
      setText(t, OKT.game.yourTurn + '（'
        + (S.childColor === BLACK ? OKT.game.black : OKT.game.white) + '）');
      t.className = 'turn you' + col;
    } else {
      setText(t, OKT.game.aiTurn);
      t.className = 'turn ai' + col;
    }
  }

  /* 手番を1つ進める。置ける所が無ければ自動でパス（設計書4.2章） */
  function turnLoop() {
    var legal = OK.legalMoves(S.board, S.player);
    turnLabel();
    if (legal.length === 0) {
      if (S.passedLast) { endGame(); return; }
      /* 相手も打てない＝ここで おしまい。終わりの場面で「パス！」（つづく合図）を
         出さない（査読2026-09-21）。盤が うまった ときも ここを通る */
      if (OK.legalMoves(S.board, OK.other(S.player)).length === 0) { endGame(); return; }
      S.passedLast = true;
      say(S.duo
        ? ((S.player === BLACK ? OKT.game.black : OKT.game.white) + OKT.game.passSuffix)
        : (S.player === S.childColor ? OKT.game.passYou : OKT.game.passAi), 'warn');
      S.busy = true;
      later(function () {
        S.busy = false;
        S.player = OK.other(S.player);
        turnLoop();
      }, 1500);
      return;
    }
    S.passedLast = false;
    /* ふたりのときは どちらの手番でも 人が押す＝相手の読みは走らせない */
    if (S.duo || S.player === S.childColor) { S.busy = false; return; }
    aiThink();
  }

  /* ---- 相手の1手＝ひとかたまりずつ読んで、あいだに息をつぐ（判定述語P5・P9） ---- */
  function aiThink() {
    var cfg = OKAI.cfgOf(S.level), t0 = (new Date()).getTime();
    S.busy = true;
    S.chooser = OKAI.makeChooser(S.board, S.player, cfg, S.rnd);
    function pump() {
      var done;
      if (S.screen !== 'game' || !S.chooser) { return; }
      done = S.chooser.step();
      if (!done) { later(pump, 0); return; }
      var sq = S.chooser.move, wait;
      S.chooser = null;
      if (sq < 0) { S.busy = false; turnLoop(); return; }
      /* はやすぎると「相手が打った」ことに気づけないので、すこし待つ */
      wait = 350 - ((new Date()).getTime() - t0);
      later(function () { doMove(sq); }, wait > 0 ? wait : 0);
    }
    later(pump, 0);
  }

  /* 石を置いて、1枚ずつ返す（0.4秒）。返し終わったら次の手番へ */
  function doMove(sq) {
    var p = S.player, flipped = OK.applyMove(S.board, sq, p);
    S.moves.push({ sq: sq, player: p });
    S.stones[sq].className = 'st ' + (p === BLACK ? 'b' : 'w') + ' put';
    SND.place();
    renderCounts();
    var i = 0, step = flipped.length > 0 ? Math.max(40, Math.floor(400 / flipped.length)) : 0;
    function flipOne() {
      if (i >= flipped.length) {
        delClass(S.stones[sq], 'put');
        S.player = OK.other(S.player);
        turnLoop();
        return;
      }
      /* いちど flip を外して 計算をやり直させてから 付け直す＝
         2回目に返る石でも ひっくり返る動きが もう一度 走る（査読2026-09-21） */
      var st = S.stones[flipped[i]], base = 'st ' + (p === BLACK ? 'b' : 'w');
      st.className = base;
      reflow(st);
      st.className = base + ' flip';
      i++;
      renderCounts();
      later(flipOne, step);
    }
    S.busy = true;
    later(flipOne, step);
  }

  /* ---- 子が ばん を 押したとき（設計書4.2章の表そのまま） ---- */
  function tapCell(sq) {
    if (S.busy || S.screen !== 'game') { return; }
    if (!S.duo && S.player !== S.childColor) { return; }
    var cell = S.board[sq];
    /* たしかめ中で おく所が きまっている＝じぶんの いしを押したら「はさむ いし」の こたえ */
    if (S.check && S.target >= 0 && cell === S.player) {
      if (OKR.anchorOk(S.board, S.target, S.player, sq)) {
        /* たしかめて ただしく おけた＝こたえた あとの 小さな 粒（KIDUI・K27） */
        if (ku('sparkle')) { window.KU.sparkle(S.cells[S.target]); }
        place(S.target);
        return;
      }
      shake(sq);
      SND.deny();
      S.missCount++;
      say(OKT.game.checkWrong, 'warn', sq);
      return;
    }
    /* 石のある所＝指の ずれ（うっかり）が多い。カードは ふやさない（評価の正本 第3章） */
    if (cell !== EMPTY) {
      shake(sq);
      SND.deny();
      say((S.check && S.target >= 0) ? OKT.game.checkOwn : OKT.game.occupied, 'warn', sq);
      return;
    }
    if (OK.countFlips(S.board, sq, S.player) === 0) {
      shake(sq);
      SND.deny();
      setTarget(-1);
      S.check = true;
      S.missCount++;
      say(OKT.game.noFlip, 'warn', sq, true);
      return;
    }
    /* たしかめ中は すぐ置かず、はさむ いしを 聞く */
    if (S.check) {
      setTarget(sq);
      say(OKT.game.checkAsk, 'warn', sq);
      return;
    }
    place(sq);
  }
  OKUI.tapCell = tapCell;

  function place(sq) {
    if (S.missCount === 0) { S.ft++; }
    S.tn++;
    S.missCount = 0;
    S.check = false;
    setTarget(-1);
    say('');      /* 出ていた ふきだしを、置けたところで下げる */
    doMove(sq);
  }

  /* たしかめ中に えらんだ おく所に しるしを つける（置ける場所を 示すのでは ない＝
     子が じぶんで えらんだ マス だけ） */
  function setTarget(sq) {
    if (S.target >= 0 && S.cells[S.target]) { delClass(S.cells[S.target], 'target'); }
    S.target = sq;
    if (sq >= 0 && S.cells[sq]) { addClass(S.cells[sq], 'target'); }
  }

  /* ---- イエローカード＝この手番の まちがいの 見える化。まけには しない（しげ裁定「Cで」）。
     ふきだしの中に出す。たしかめ中は 押す じゅんばんも そえる。
     どちらでも 置ける場所は ぜったいに 示さない（しげ裁定Q1＝A案） ---- */
  function drawCards() {
    var row = el('foul-cards'), i;
    while (row.firstChild) { row.removeChild(row.firstChild); }
    for (i = 0; i < S.missCount; i++) { row.appendChild(mk('span', 'ycard on')); }
    show(row, S.missCount > 0);
    setText(el('pop-how'), S.check ? OKT.game.checkHow : '');
  }

  /* ルールの絵＝よこ1れつで「くろ・しろ・あき」に置くと返る、小さな うごき */
  var ruleTimer = null, rulePhase = 0;
  function startRuleAnim() {
    var strip = el('rule-strip');
    if (ruleTimer) { return; }
    function draw() {
      var seq, i, d;
      rulePhase = (rulePhase + 1) % 4;
      /* 0,1＝くろ ○ ○ あき／2,3＝くろ くろ くろ くろ（はさんで返った形） */
      seq = (rulePhase < 2) ? ['b', 'w', 'w', 'e'] : ['b', 'b', 'b', 'b'];
      while (strip.firstChild) { strip.removeChild(strip.firstChild); }
      for (i = 0; i < seq.length; i++) {
        d = mk('span', 'rs ' + seq[i]);
        strip.appendChild(d);
      }
    }
    draw();
    ruleTimer = setInterval(draw, 900);
  }
  function stopRuleAnim() {
    if (ruleTimer) { clearInterval(ruleTimer); ruleTimer = null; }
  }

  function shake(sq) {
    var c = S.cells[sq];
    addClass(c, 'shake');
    later(function () { delClass(c, 'shake'); }, 400);
  }

  /* ================= 対局が おわった ================= */
  function endGame() {
    var nb = 0, nw = 0, i, mine, theirs, win, lose;
    stopRuleAnim();
    for (i = 0; i < 64; i++) {
      if (S.board[i] === BLACK) { nb++; }
      else if (S.board[i] === WHITE) { nw++; }
    }
    mine = S.childColor === BLACK ? nb : nw;
    theirs = S.childColor === BLACK ? nw : nb;
    win = mine > theirs;
    lose = mine < theirs;
    S.result = { nb: nb, nw: nw, mine: mine, theirs: theirs, win: win, lose: lose };
    showResultHead();
    showScreen('result');
    /* ふたりのときは まけた わけ を しらべない＝
       どちらの色で しらべるかを 決められないうえ、記録にも のこさないため */
    if (S.duo) {
      finishResult(null);
      if (nb === nw) { SND.draw(); } else { SND.win(); confetti(); }
      return;
    }
    if (lose) {
      SND.lose();
      startJudging();
    } else {
      finishResult(null);
      if (win) { /* かちの音は finishResult で れべる解放と ならべて鳴らす */ }
      else { SND.draw(); }
    }
  }

  function showResultHead() {
    var r = S.result, box, kachi;
    if (S.duo) {
      kachi = r.nb === r.nw ? null : (r.nb > r.nw ? BLACK : WHITE);
      setText(el('res-head'), kachi === null ? OKT.result.draw
        : ((kachi === BLACK ? OKT.game.black : OKT.game.white) + OKT.result.winSuffix));
      el('res-head').className = 'res-head ' + (kachi === null ? 'draw' : 'win');
    } else {
      setText(el('res-head'), r.win ? OKT.result.win : (r.lose ? OKT.result.lose : OKT.result.draw));
      el('res-head').className = 'res-head ' + (r.win ? 'win' : (r.lose ? 'lose' : 'draw'));
    }
    box = el('res-counts');
    while (box.firstChild) { box.removeChild(box.firstChild); }
    if (S.duo) {
      drawCount(box.appendChild(mk('div', 'cnt')), r.nb, BLACK, '');
      drawCount(box.appendChild(mk('div', 'cnt')), r.nw, WHITE, '');
    } else {
      drawCount(box.appendChild(mk('div', 'cnt')), r.mine, S.childColor, OKT.game.you);
      drawCount(box.appendChild(mk('div', 'cnt')), r.theirs,
        S.childColor === BLACK ? WHITE : BLACK, OKT.game.ai);
    }
    /* やり方の承認＝行動の事実を1つだけ（設計書4.5章）。
       ふたりのときは どちらの手を ほめるか 決められないので 出さない */
    var got = S.duo ? [] : OKR.stampsOf(S.moves, S.childColor), pick = 'last', i;
    for (i = 0; i < got.length; i++) {
      if (got[i] === 'corner') { pick = 'corner'; break; }
      if (got[i] === 'pass') { pick = 'pass'; }
      else if (got[i] === 'edge' && pick === 'last') { pick = 'edge'; }
    }
    S.gotStamps = got;
    setText(el('res-praise'), S.duo ? '' : OKT.result.praise[pick]);
    show(el('res-reason'), false);
    RV = null;
    show(el('res-judging'), false);
    setText(el('res-unlock'), '');
    setText(el('res-again'), OKT.result.again);
    setText(el('res-back'), S.duo ? OKT.result.backDuo : OKT.result.back);
    /* v10＝ならび。まけた とき（ひとり）は みぎに ふりかえり が 出る＝ひだりへ よせる。ほかは まんなか */
    el('scr-result').className = 'screen' + (!S.duo && r.lose ? ' rv' : '');
    show(el('res-stars'), !S.duo);
    show(el('res-meter'), !S.duo);
    drawResStars();
  }

  /* この あいてに くろで かった・しろで かった（v10・KU.stars で 1つずつ）。字は ★ か ・ */
  function drawResStars() {
    var b, w;
    if (S.duo) { return; }
    b = OKR.wonWith(S.save, S.level, BLACK) ? 1 : 0;
    w = OKR.wonWith(S.save, S.level, WHITE) ? 1 : 0;
    if (ku('stars')) {
      window.KU.stars(el('res-star-b'), b, b, 1);
      window.KU.stars(el('res-star-w'), w, w, 1);
    } else {
      setText(el('res-star-b'), b ? '★' : '・');
      setText(el('res-star-w'), w ? '★' : '・');
    }
    setText(el('res-star-bl'), OKT.game.black);
    setText(el('res-star-wl'), OKT.game.white);
    if (ku('meter')) { window.KU.meter(el('res-meter'), clearedCount() / OKR.LEVELS, meterText()); }
  }

  /* ---- まけた わけ を しらべる＝棋譜を1手ずつ。あいだに息をつぐ（判定述語P9） ---- */
  function startJudging() {
    var box = el('res-judging'), bar = el('judge-bar');
    setText(el('judge-text'), OKT.result.judging);
    show(box, true);
    bar.style.width = '0%';
    S.judger = OKB.makeJudger(S.moves, S.childColor);
    var t0 = (new Date()).getTime();
    function pump() {
      var done = false, tick = (new Date()).getTime();
      if (S.screen !== 'result' || !S.judger) { return; }
      /* 軽い手は まとめて 進める（1手ごとに息をつぐと 60回も待つことになるため）。
         重い手は1つで返ってくる＝いちばん重い1手でも上限150,000局面 */
      while (!done && ((new Date()).getTime() - tick) < OKUI.JUDGE_BATCH_MS) {
        done = S.judger.step();
      }
      bar.style.width = Math.round(S.judger.progress() * 100) + '%';
      if (!done) { later(pump, 0); return; }
      var res = S.judger.result();
      S.judgeMs = (new Date()).getTime() - t0;
      S.judger = null;
      show(box, false);
      finishResult(OKB.describe(res));
    }
    later(pump, 0);
  }

  /* けっか画面の のこり（理由・れべる解放・記録の書き込み） */
  function finishResult(reason) {
    var r = S.result, opened = 0, rec;
    if (reason && reason.hasReason) {
      setText(el('res-why'), reason.why);
      setText(el('res-next'), reason.next);
      setText(el('res-reason-title'), OKT.result.reasonTitle);
      setText(el('res-next-title'), OKT.result.nextTitle);
      el('res-reason').className = '';
      show(el('rv-boardcol'), true);
      startReview(reason);
      show(el('res-reason'), true);
    } else if (reason) {
      setText(el('res-why'), OKB.NO_BLUNDER_TEXT);
      setText(el('res-next'), '');
      setText(el('res-reason-title'), '');
      setText(el('res-next-title'), '');
      el('res-reason').className = 'plain';
      show(el('rv-boardcol'), false);
      setText(el('rv-step'), '');
      setText(el('rv-say'), '');
      show(el('rv-nav'), false);
      show(el('rv-acts'), false);
      show(el('res-reason'), true);
    }

    /* ふたりのときは 記録に のこさない＝自分どうしで かたせて
       れべるを ひらけてしまうと、梯子の意味が なくなるため */
    if (S.duo) {
      setText(el('res-saveng'), '');
      setText(el('res-unlock'), '');
      return;
    }

    if (r.win) { opened = OKR.markWin(S.save, S.level, S.childColor); }
    OKR.addStamps(S.save, S.gotStamps || []);
    rec = {
      t: (new Date()).getTime(),
      lv: S.level,
      color: S.childColor === BLACK ? 'b' : 'w',
      res: r.win ? 'w' : (r.lose ? 'l' : 'd'),
      mine: r.mine, theirs: r.theirs,
      reason: (reason && reason.hasReason) ? reason.type : '',
      ft: S.ft, tn: S.tn
    };
    OKR.addGame(S.save, rec);
    OKR.addFirstTry(S.save, rec.t, S.ft, S.tn);
    /* 保存できないことは 結果の画面に書く＝#msg は たいきょくの画面の中にあり、
       ここでは親ごと隠れていて見えないため（査読2026-09-21） */
    setText(el('res-saveng'), '');
    if (!OKR.save(store(), S.save)) { setText(el('res-saveng'), OKT.error.saveNg); }
    drawResStars();   /* v10＝かった いろの ほしと そだつ ぼうを 書きなおす */

    if (opened > 0) {
      setText(el('res-unlock'), OKT.result.unlocked);
      SND.unlock();
      confetti();
    } else if (r.win) {
      setText(el('res-unlock'),
        OKR.isCleared(S.save, S.level) ? '' : OKT.result.needOther);
      SND.win();
      confetti();
    } else if (!r.lose) {
      setText(el('res-unlock'), OKT.result.drawNote);
    }
    buildMap();
  }

  /* ================= ふりかえり（2026-12-14 しげ指示） =================
     外部の見立ての3点＝①なぜ そう なったかが 見えない ②つぎに どう考えるかが ばくぜん
     ③その手に もどって ためせない。を こう直した＝
       ①「おく まえ → いしが かえる → あいての て」の3だんを、つぎ／まえ で1だんずつ見せる
         （K13 うごきは 1かいずつ とまる）。かえった いしは ○で かこみ、くるっと まわして見せる
       ②つぎの ことばは「おく まえに なにを みるか」（blunder.js）。どこに おいても かどを
         あげる ばめんでは「どの かどなら いいか くらべよう」に かわる（forced）
       ③「ほかに おいて みる」で 悪手の まえの ばんに もどり、子が べつの マスに おける。
         あいての かえし手と、さっきの手との くらべ を 出す（採点と おなじ 読み・ものさし）。
         こたえ（いちばん いい ところ）は 1かい ためしてから 出す（K21＝まず じぶんで）
     読みは 1かいで 実機 約1秒まで（OKB.tryMove の上限）＝そのあいだ「しらべて いるよ」を出す */
  var RV = null;
  OKUI.review = function () { return RV; };

  var CORNERS = [0, 7, 56, 63];

  /* 1つの「て」の 3だん を 作る。reply＝あいての かえし手（-1＝なし） */
  function makeSeq(kind, b0, p, sq, reply) {
    var opp = p === BLACK ? WHITE : BLACK, b1, b2 = null, flips, rflips = [], opened = [], i, c, end;
    b1 = OK.copyBoard(b0);
    flips = OK.applyMove(b1, sq, p);
    for (i = 0; i < CORNERS.length; i++) {
      c = CORNERS[i];
      if (b1[c] === EMPTY && OK.countFlips(b1, c, opp) > 0 && OK.countFlips(b0, c, opp) <= 0) {
        opened.push(c);
      }
    }
    if (reply >= 0) {
      b2 = OK.copyBoard(b1);
      rflips = OK.applyMove(b2, reply, opp);
    }
    end = OK.legalMoves(b1, opp).length === 0 && OK.legalMoves(b1, p).length === 0;
    return { kind: kind, b0: b0, sq: sq, b1: b1, flips: flips, opened: opened,
             reply: reply, b2: b2, rflips: rflips, end: end, verdict: '' };
  }

  function isCorner(sq) { return sq === 0 || sq === 7 || sq === 56 || sq === 63; }

  function startReview(d) {
    RV = { d: d, p: S.childColor, step: 0, tries: 0, waiting: false, busy: false, cur: null };
    RV.cur = makeSeq('mine', d.board, S.childColor, d.sq, d.reply);
    setText(el('rv-prev'), OKT.result.rv.prev);
    setText(el('rv-next'), OKT.result.rv.next);
    setText(el('rv-mine'), OKT.result.rv.mine);
    setText(el('rv-try'), OKT.result.rv.tryBtn);
    setText(el('rv-answer'), OKT.result.rv.answer);
    show(el('rv-nav'), true);
    show(el('rv-acts'), true);
    drawStep();
  }

  /* 小さい ばん を 描く。marks＝{マス: 'しるしの くらす|もじ'}、turns＝くるっと まわす マス */
  function drawMiniBoard(board, marks, turns) {
    var box = el('res-mini'), i, d, c, m;
    while (box.firstChild) { box.removeChild(box.firstChild); }
    for (i = 0; i < 64; i++) {
      c = mk('div', 'mc');
      c.setAttribute('data-sq', String(i));
      if (board[i] === BLACK) { addClass(c, 'b'); }
      else if (board[i] === WHITE) { addClass(c, 'w'); }
      if (turns && turns[i]) { addClass(c, 'flip'); addClass(c, 'turn'); }
      m = marks[i];
      if (m) {
        addClass(c, m.cls);
        if (m.ch) {
          d = mk('span', 'bang');
          setText(d, m.ch);
          c.appendChild(d);
        }
      }
      box.appendChild(c);
    }
  }

  function mySign(kind) {
    if (kind === 'mine') { return { cls: 'mark', ch: '！' }; }
    if (kind === 'best') { return { cls: 'best', ch: '◎' }; }
    return { cls: 'mark', ch: '◎' };
  }

  function noteFor(kind, step) {
    var T = OKT.result.rv, base = kind === 'mine' ? T.noteMine : (kind === 'best' ? T.noteBest : T.noteTry);
    return step >= 2 ? base + '　' + T.noteReply : base;
  }

  function drawStep() {
    var T = OKT.result.rv, q = RV.cur, st = RV.step, marks = {}, turns = {}, i, say = '', stepName;
    RV.waiting = false;
    delClass(el('res-mini'), 'tap');
    if (st === 0) {
      marks[q.sq] = mySign(q.kind);
      drawMiniBoard(q.b0, marks, null);
      stepName = T.step1;
      say = q.kind === 'mine' ? T.mine1 : (q.kind === 'best' ? T.answerSay : T.tryPut);
    } else if (st === 1) {
      marks[q.sq] = mySign(q.kind);
      for (i = 0; i < q.flips.length; i++) { turns[q.flips[i]] = true; }
      for (i = 0; i < q.opened.length; i++) { marks[q.opened[i]] = { cls: 'taken', ch: '✕' }; }
      drawMiniBoard(q.b1, marks, turns);
      stepName = T.step2;
      say = q.flips.length + ' ' + T.flipped + (q.opened.length > 0 ? '。' + T.cornerOpen : '');
    } else {
      marks[q.sq] = mySign(q.kind);
      if (q.reply >= 0) {
        for (i = 0; i < q.rflips.length; i++) { turns[q.rflips[i]] = true; }
        marks[q.reply] = { cls: isCorner(q.reply) ? 'taken' : 'reply', ch: '✕' };
        drawMiniBoard(q.b2, marks, turns);
        say = isCorner(q.reply) ? T.replyCorner : T.reply;
      } else {
        drawMiniBoard(q.b1, marks, null);
        say = q.verdict === 'hard' ? '' : (q.end ? T.replyNone : T.replyPass);
      }
      stepName = T.step3;
      if (q.verdict) {
        say = (say ? say + '。' : '') + verdictText(q.verdict);
        if (q.verdict === 'best' && !q.sounded) {
          q.sounded = true; SND.good();
          /* ためして いちばん いい ところを みつけた＝こたえた あとの 小さな 粒（KIDUI・K27） */
          if (ku('sparkle')) { window.KU.sparkle(el('res-mini').childNodes[q.sq]); }
        }
      }
    }
    setText(el('rv-step'), stepName);
    setText(el('rv-say'), say);
    setText(el('res-mini-note'), noteFor(q.kind, st));
    show(el('rv-prev'), st > 0);
    show(el('rv-next'), st < 2);
    show(el('rv-mine'), q.kind !== 'mine');
    show(el('rv-try'), true);
    show(el('rv-answer'), RV.tries >= 1 && q.kind !== 'best');
  }

  function verdictText(v) {
    var T = OKT.result.rv;
    if (v === 'best') { return T.tryOk; }
    if (v === 'better') { return T.tryBetter; }
    if (v === 'hard') { return T.tryHard; }
    return T.tryOther;
  }

  /* 「ほかに おいて みる」＝悪手の まえの ばんに もどり、子が マスを えらぶのを まつ */
  function beginTry() {
    var T = OKT.result.rv, marks = {};
    if (!RV || RV.busy) { return; }
    RV.waiting = true;
    marks[RV.d.sq] = { cls: 'mark', ch: '！' };
    drawMiniBoard(RV.d.board, marks, null);
    addClass(el('res-mini'), 'tap');
    setText(el('rv-step'), T.step1);
    setText(el('rv-say'), RV.d.forced ? T.tryAskForced : T.tryAsk);
    setText(el('res-mini-note'), T.noteMine);
    show(el('rv-prev'), false);
    show(el('rv-next'), false);
    show(el('rv-mine'), true);
    show(el('rv-try'), false);
    show(el('rv-answer'), RV.tries >= 1);
  }

  /* 小さい ばんの マスを おした（ためす ときだけ 効く） */
  function tapMini(sq) {
    var T = OKT.result.rv;
    if (!RV || !RV.waiting || RV.busy || sq < 0) { return; }
    if (sq === RV.d.sq) { setText(el('rv-say'), T.tryMine); return; }
    if (RV.d.board[sq] !== EMPTY || OK.countFlips(RV.d.board, sq, RV.p) <= 0) {
      setText(el('rv-say'), T.tryNo);
      SND.deny();
      return;
    }
    SND.place();
    runTry('try', sq);
  }

  /* ためす・こたえ の 読み。画面に「しらべて いるよ」を 出してから 読む（息をつぐ） */
  function runTry(kind, sq) {
    var T = OKT.result.rv;
    RV.busy = true;
    RV.waiting = false;
    delClass(el('res-mini'), 'tap');
    setText(el('rv-say'), T.tryThinking);
    later(function () {
      var t, q;
      if (!RV) { return; }
      t = OKB.tryMove(RV.d.board, RV.p, sq);
      q = makeSeq(kind, RV.d.board, RV.p, sq, t ? t.reply : -1);
      if (kind === 'try') {
        RV.tries++;
        q.verdict = t ? OKB.compareTry(t.value, RV.d.best, RV.d.played, t.phase) : 'hard';
      } else if (!t) {
        q.verdict = 'hard';   /* こたえの 読みが 上限に 当たった＝あいての手を「パス」と うそを いわない */
      }
      RV.cur = q;
      RV.step = kind === 'try' ? 1 : 0;
      RV.busy = false;
      drawStep();
    }, 30);
  }

  function bindReview() {
    var box = el('res-mini');
    function sqOf(ev) {
      var t = ev.target || ev.srcElement, v;
      while (t && t !== box) {
        v = t.getAttribute ? t.getAttribute('data-sq') : null;
        if (v !== null && v !== undefined && v !== '') { return parseInt(v, 10); }
        t = t.parentNode;
      }
      return -1;
    }
    box.onclick = function (ev) { tapMini(sqOf(ev)); };
    box.ontouchstart = function (ev) {
      var t = ev.target;
      while (t && t !== box && (' ' + t.className + ' ').indexOf(' mc ') < 0) { t = t.parentNode; }
      if (RV && RV.waiting && t && t !== box) { addClass(t, 'press'); }
    };
    box.ontouchend = function () {
      var i, cs = box.childNodes;
      for (i = 0; i < cs.length; i++) { delClass(cs[i], 'press'); }
    };
    el('rv-prev').onclick = function () {
      if (!RV || RV.busy || RV.step <= 0) { return; }
      RV.step--; drawStep();
    };
    el('rv-next').onclick = function () {
      if (!RV || RV.busy || RV.step >= 2) { return; }
      RV.step++; drawStep();
    };
    el('rv-mine').onclick = function () {
      if (!RV || RV.busy) { return; }
      RV.cur = makeSeq('mine', RV.d.board, RV.p, RV.d.sq, RV.d.reply);
      RV.step = 0; drawStep();
    };
    el('rv-try').onclick = function () { beginTry(); };
    el('rv-answer').onclick = function () {
      if (!RV || RV.busy || RV.tries < 1) { return; }
      runTry('best', RV.d.bestSq);
    };
  }
  OKUI.tapMini = function (sq) { tapMini(sq); };

  /* かち の かみふぶき（2〜3秒・はですぎない） */
  function confetti() {
    var box = el('confetti'), i, d, cols = ['#0072B2', '#E69F00', '#CC79A7', '#56B4E9', '#F0E442'];
    /* v10＝共通の 見た目（KIDUI）の 紙ふぶき（2.4秒）を つかう。出す ときは これまでと 同じ（かち・つぎが ひらいた） */
    if (ku('confetti')) { window.KU.confetti(); return; }
    while (box.firstChild) { box.removeChild(box.firstChild); }
    show(box, true);
    for (i = 0; i < 24; i++) {
      d = mk('span', 'cf');
      d.style.left = Math.floor(Math.random() * 96) + '%';
      d.style.background = cols[i % cols.length];
      d.style.animationDelay = (Math.random() * 0.8) + 's';
      d.style.webkitAnimationDelay = d.style.animationDelay;
      box.appendChild(d);
    }
    later(function () { show(box, false); }, 2600);
  }

  /* ================= おうちのひと（大人むけ） =================
     3びょう 長おし だけで 開く（たしざんの かぎは 2026-09-24 しげ指示で やめた） */
  var pressTimer = null;

  function openGrown() {
    buildGrown();
    show(el('grown'), true);
  }

  function buildGrown() {
    var box = el('grown-body'), i, g, d, tbl, tr, counts, k, name, any, rows;
    setText(el('grown-title'), OKT.grown.title);
    setText(el('grown-close'), OKT.grown.close);
    setText(el('g-sound'), S.save.sound ? OKT.grown.soundOn : OKT.grown.soundOff);
    setText(el('g-openall'), S.save.openAll ? OKT.grown.openAllDone : OKT.grown.openAll);
    setText(el('g-openall-note'), S.save.openAll ? '' : OKT.grown.openAllNote);
    setText(el('g-wipe'), OKT.grown.wipe);
    while (box.firstChild) { box.removeChild(box.firstChild); }

    /* きょうの こえかけ＝いちばん あたらしい まけ の わけ から選ぶ */
    d = mk('h3', null);
    setText(d, OKT.grown.voiceTitle);
    box.appendChild(d);
    d = mk('p', 'voice');
    setText(d, pickVoice());
    box.appendChild(d);

    /* はじめの 1かいで おけた わりあい（しゅうごと）＝学習が 伸びたかの ものさし */
    d = mk('h3', null);
    setText(d, OKT.grown.firstTitle);
    box.appendChild(d);
    d = mk('p', null);
    setText(d, OKT.grown.firstNote);
    box.appendChild(d);
    rows = OKR.weekRows(S.save);
    if (rows.length === 0) {
      d = mk('p', null);
      setText(d, OKT.grown.firstNone);
      box.appendChild(d);
    } else {
      tbl = mk('table', 'gtbl');
      for (i = 0; i < rows.length; i++) {
        tr = mk('tr', null);
        appendCell(tr, 'th', rows[i].m + '/' + rows[i].d + ' ' + OKT.grown.firstWeek);
        appendCell(tr, 'td', rows[i].pct + '%');
        appendCell(tr, 'td', rows[i].tn + ' ' + OKT.grown.firstMoves);
        tbl.appendChild(tr);
      }
      box.appendChild(tbl);
    }

    /* まけた わけ の かいすう */
    d = mk('h3', null);
    setText(d, OKT.grown.reasonsTitle);
    box.appendChild(d);
    counts = OKR.reasonCounts(S.save);
    any = false;
    tbl = mk('table', 'gtbl');
    for (k in counts) {
      if (!counts.hasOwnProperty(k)) { continue; }
      any = true;
      tr = mk('tr', null);
      name = OKT.grown.reasonNames[k] || k;
      appendCell(tr, 'th', name);
      appendCell(tr, 'td', String(counts[k]));
      tbl.appendChild(tr);
    }
    if (any) { box.appendChild(tbl); } else {
      d = mk('p', null);
      setText(d, OKT.grown.reasonsNone);
      box.appendChild(d);
    }

    /* できた こと の かいすう */
    d = mk('h3', null);
    setText(d, OKT.grown.stampsTitle);
    box.appendChild(d);
    tbl = mk('table', 'gtbl');
    for (i = 0; i < OKR.STAMPS.length; i++) {
      tr = mk('tr', null);
      appendCell(tr, 'th', OKT.grown.stampNames[OKR.STAMPS[i].key] || OKR.STAMPS[i].name);
      appendCell(tr, 'td', String(S.save.stamps[OKR.STAMPS[i].key] || 0));
      tbl.appendChild(tr);
    }
    box.appendChild(tbl);

    /* あそんだ きろく */
    d = mk('h3', null);
    setText(d, OKT.grown.gamesTitle);
    box.appendChild(d);
    if (S.save.games.length === 0) {
      d = mk('p', null);
      setText(d, OKT.grown.gamesNone);
      box.appendChild(d);
    } else {
      tbl = mk('table', 'gtbl');
      for (i = 0; i < S.save.games.length; i++) {
        g = S.save.games[i];
        if (!g) { continue; }   /* 壊れた記録が混じっていても 落ちない（査読2026-09-21） */
        tr = mk('tr', null);
        appendCell(tr, 'td', OKT.grown.levelWord + ' ' + g.lv);
        appendCell(tr, 'td', g.color === 'b' ? OKT.grown.colBlack : OKT.grown.colWhite);
        appendCell(tr, 'td', g.res === 'w' ? OKT.grown.colWin
          : (g.res === 'l' ? OKT.grown.colLose : OKT.grown.colDraw));
        appendCell(tr, 'td', g.mine + ' - ' + g.theirs);
        /* 型の名前が無い「ここは そんを した」も、上の表と同じ言い方で出す
           （上の表は文、この表は空白、と食い違っていた＝査読2026-09-21） */
        appendCell(tr, 'td', g.reason ? (OKT.grown.reasonNames[g.reason] || '') : '');
        tbl.appendChild(tr);
      }
      box.appendChild(tbl);
    }

  }

  function appendCell(tr, tag, s) {
    var c = mk(tag, null);
    setText(c, s);
    tr.appendChild(c);
    return c;
  }

  function pickVoice() {
    var i, g;
    for (i = 0; i < S.save.games.length; i++) {
      g = S.save.games[i];
      if (!g) { continue; }   /* 壊れた記録が混じっていても 落ちない（査読2026-09-21） */
      if (g.res === 'l') {
        if (g.reason && OKT.grown.voice[g.reason]) { return OKT.grown.voice[g.reason]; }
        return OKT.grown.voice.none;
      }
    }
    return OKT.grown.voice.noLose;
  }

  /* ================= 版の 取りなおし（設計書4.10章・おかえりクエストと同型） ================= */
  var UPD_KEY = 'othelloKids_upd';
  function tidyUrl() {
    if (!window.history || !history.replaceState) { return; }
    if (location.search.indexOf('v=') < 0) { return; }
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* 見ためだけ */ }
  }
  function checkUpdate() {
    var x;
    if (!window.XMLHttpRequest) { return; }
    try { x = new XMLHttpRequest(); } catch (e) { return; }
    try { x.open('GET', 'version.txt?t=' + (new Date()).getTime(), true); } catch (e2) { return; }
    x.onreadystatechange = function () {
      if (x.readyState !== 4 || x.status !== 200) { return; }
      var v = parseInt(String(x.responseText).replace(/[^0-9]/g, ''), 10);
      var now = (new Date()).getTime(), last = null, part;
      if (!(v > OKUI.APP_VERSION)) { return; }
      try { last = sessionStorage.getItem(UPD_KEY); } catch (e3) { /* 無くても進む */ }
      if (last) {
        part = String(last).split(':');
        if (part[0] === String(v) && (now - parseInt(part[1], 10)) < 30000) { return; }
      }
      /* あそんでいる さいちゅうに 取り直すと 局が消えるので、ちずに いるときだけ
         取り直す（査読2026-09-21）。対局中なら 次に ちずへ もどった ときに 取り直す */
      if (S.screen !== 'map' && S.screen !== 'mode') { return; }
      try { sessionStorage.setItem(UPD_KEY, v + ':' + now); } catch (e4) { /* 無くても進む */ }
      location.replace('./?v=' + v);
    };
    try { x.send(null); } catch (e5) { /* 通信できない置き方でも あそべる */ }
  }

  /* ================= つうしんが なくても あそべる（はんすう5・2026-09-23 しげ指示） =================
     古いiPad（iOS 10）には 新しい しくみ（Service Worker）が無いので、Application Cache
     （offline.appcache に書いた ファイルを 端末に しまう しくみ）を使う。
     新しい版を しまい終えたら、ちず か はじめの画面に いるときだけ 入れかえる
     （たいきょく中に 入れかえると 局が消えるため＝checkUpdate と同じ きまり）。 */
  var cacheReady = false;
  function reloadIfIdle() {
    if (!cacheReady) { return; }
    if (S.screen !== 'map' && S.screen !== 'mode') { return; }
    cacheReady = false;
    location.reload();
  }
  function watchCache() {
    var ac = window.applicationCache;
    if (!ac || !ac.addEventListener) { return; }
    ac.addEventListener('updateready', function () {
      try { ac.swapCache(); } catch (e) { /* 入れかえは つぎに ひらいたときに おきる */ }
      cacheReady = true;
      reloadIfIdle();
    }, false);
  }

  /* ================= 押したときの 受けとり ================= */
  function sqFromEvent(ev) {
    var t = ev.target, n = 0;
    while (t && n < 4) {
      if (t.getAttribute && t.getAttribute('data-sq') !== null) {
        return parseInt(t.getAttribute('data-sq'), 10);
      }
      t = t.parentNode;
      n++;
    }
    return -1;
  }

  /* いまの指の位置にある マスを 取る（無ければ -1） */
  function sqFromTouch(ev) {
    var t = ev.touches && ev.touches[0], node;
    if (!t || !document.elementFromPoint) { return S.pressSq; }
    node = document.elementFromPoint(t.clientX, t.clientY);
    if (!node) { return -1; }
    return sqFromEvent({ target: node });
  }

  function bind() {
    var board = el('board'), grid = el('map-grid');
    bindReview();

    /* 「置く」＝同じマスの中で 触れて 離したとき だけ（設計書4.1章） */
    board.onmousedown = function (ev) {
      if (S.usedTouch) { return; }
      S.pressSq = sqFromEvent(ev);
      if (S.pressSq >= 0) { addClass(S.cells[S.pressSq], 'press'); }
    };
    board.onmouseup = function (ev) {
      if (S.usedTouch) { return; }
      var sq = sqFromEvent(ev);
      if (S.pressSq >= 0) { delClass(S.cells[S.pressSq], 'press'); }
      unlockAudio();
      if (sq >= 0 && sq === S.pressSq) { tapCell(sq); }
      S.pressSq = -1;
    };
    board.ontouchstart = function (ev) {
      S.usedTouch = true;
      S.pressSq = sqFromEvent(ev);
      if (S.pressSq >= 0) { addClass(S.cells[S.pressSq], 'press'); }
      if (ev.preventDefault) { ev.preventDefault(); }   /* 2回たたきの拡大を止める */
    };
    board.ontouchmove = function (ev) {
      /* 指で さわっているときの ev.target は 最初のマスのまま 変わらないので、
         いまの指の位置から マスを 取り直す（査読2026-09-21） */
      var sq = sqFromTouch(ev);
      if (S.pressSq >= 0 && sq !== S.pressSq) {
        delClass(S.cells[S.pressSq], 'press');
        S.pressSq = -1;   /* 指がマスの外へ動いた＝置かない */
      }
      if (ev.preventDefault) { ev.preventDefault(); }
    };
    board.ontouchend = function (ev) {
      var sq = S.pressSq;
      if (sq >= 0) { delClass(S.cells[sq], 'press'); }
      S.pressSq = -1;
      unlockAudio();
      if (sq >= 0) { tapCell(sq); }
      if (ev.preventDefault) { ev.preventDefault(); }
    };

    /* ちず＝レベルを えらぶ */
    grid.onclick = function (ev) {
      var t = ev.target, n = 0, lv = -1;
      unlockAudio();
      while (t && n < 4) {
        if (t.getAttribute && t.getAttribute('data-lv') !== null) {
          lv = parseInt(t.getAttribute('data-lv'), 10);
          break;
        }
        t = t.parentNode;
        n++;
      }
      if (lv < 1) { return; }
      if (!OKR.isOpen(S.save, lv)) { SND.deny(); return; }
      askColor(lv);
    };

    el('pick-black').onclick = function () {
      show(el('pick'), false);
      startGame(parseInt(el('pick').getAttribute('data-lv'), 10), BLACK);
    };
    el('pick-white').onclick = function () {
      show(el('pick'), false);
      startGame(parseInt(el('pick').getAttribute('data-lv'), 10), WHITE);
    };
    el('pick-back').onclick = function () { show(el('pick'), false); };

    /* 「ちずに もどる」＝まちがって 押したときの ために 1回 聞きかえす。
       押すと その局は すてる（記録に のこさない）ので、取り消せないため */
    el('give-up').onclick = function () {
      setText(el('quit-ask'), OKT.game.quitAsk);
      setText(el('quit-yes'), OKT.game.quitYes);
      setText(el('quit-no'), OKT.game.quitNo);
      show(el('quit'), true);
    };
    el('quit-no').onclick = function () { show(el('quit'), false); };
    el('quit-yes').onclick = function () {
      show(el('quit'), false);
      clearTimers();
      stopRuleAnim();
      showScreen(S.duo ? 'mode' : 'map');
    };
    el('res-again').onclick = function () {
      startGame(S.level, S.childColor, S.duo);
    };
    el('res-back').onclick = function () {
      clearTimers();
      if (S.judger) { S.judger.cancel(); S.judger = null; }
      showScreen(S.duo ? 'mode' : 'map');
    };

    /* ---- はじめの がめん＝あそびかたを えらぶ ---- */
    el('mode-solo').onclick = function () { showScreen('map'); };
    el('mode-duo').onclick = function () { startGame(S.level, BLACK, true); };
    el('map-back').onclick = function () { showScreen('mode'); };

    /* おうちのひと＝画面のすみを3秒 長おし → たしざん */
    function startPress() {
      if (pressTimer) { return; }
      pressTimer = setTimeout(function () { pressTimer = null; openGrown(); }, 3000);
    }
    function endPress() {
      if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
    }
    /* ちず と はじめの がめん の どちらからでも 入れるように、同じ仕掛けを2つに掛ける */
    function bindGrown(gb) {
      if (!gb) { return; }
      setText(gb, OKT.entry.btn);
      gb.onmousedown = startPress;
      gb.onmouseup = endPress;
      gb.onmouseout = endPress;
      gb.ontouchstart = function (ev) {
        startPress();
        if (ev.preventDefault) { ev.preventDefault(); }
      };
      gb.ontouchend = endPress;
      gb.ontouchcancel = endPress;
    }
    bindGrown(el('grown-btn'));
    bindGrown(el('mode-grown'));

    el('grown-close').onclick = function () { show(el('grown'), false); };

    el('g-sound').onclick = function () {
      S.save.sound = !S.save.sound;
      OKR.save(store(), S.save);
      setText(el('g-sound'), S.save.sound ? OKT.grown.soundOn : OKT.grown.soundOff);
      if (S.save.sound) { unlockAudio(); SND.place(); }
    };
    el('g-openall').onclick = function () {
      S.save.openAll = true;
      OKR.save(store(), S.save);
      setText(el('g-openall'), OKT.grown.openAllDone);
      setText(el('g-openall-note'), '');
      buildMap();
    };
    el('g-wipe').onclick = function () {
      setText(el('wipe-ask'), OKT.grown.wipeAsk);
      setText(el('wipe-yes'), OKT.grown.wipeYes);
      setText(el('wipe-no'), OKT.grown.wipeNo);
      show(el('wipe'), true);
    };
    el('wipe-yes').onclick = function () {
      /* 自分の鍵だけを消す＝clear() は使わない（同じ公開先の他のアプリを壊さない） */
      S.save = OKR.wipe(store());
      show(el('wipe'), false);
      buildMap();
      buildGrown();
      setText(el('g-openall'), OKT.grown.openAll);
      setText(el('g-openall-note'), OKT.grown.openAllNote);
    };
    el('wipe-no').onclick = function () { show(el('wipe'), false); };

    window.onresize = layout;
    window.onorientationchange = function () { later(layout, 200); };
  }

  /* ================= 押した 手ごたえ（v10・KIDUI の .press＝ふれた しゅんかんに 沈む）=================
     ボタンと 開いている れべるの ふだ（.ku-tap）だけ。盤の マスは これまでの しくみ（.cell.press）の まま */
  var pressed = null;
  function pressTarget(t) {
    var n = 0;
    while (t && n < 6) {
      if (t.tagName === 'BUTTON' || (typeof t.className === 'string' && (' ' + t.className + ' ').indexOf(' ku-tap ') >= 0)) { return t; }
      t = t.parentNode;
      n++;
    }
    return null;
  }
  function pressOn(ev) {
    var n = pressTarget(ev.target);
    if (pressed && pressed !== n) { delClass(pressed, 'press'); }
    pressed = n;
    if (n) { addClass(n, 'press'); }
  }
  function pressOff() { if (pressed) { delClass(pressed, 'press'); pressed = null; } }
  function bindPress() {
    var d = document;
    if (!d.addEventListener) { return; }
    d.addEventListener('touchstart', function (ev) { try { pressOn(ev); } catch (e) { /* 見た目だけ */ } }, false);
    d.addEventListener('touchend', function () { try { pressOff(); } catch (e) { /* 見た目だけ */ } }, false);
    d.addEventListener('touchcancel', function () { try { pressOff(); } catch (e) { /* 見た目だけ */ } }, false);
    d.addEventListener('click', function () { try { pressOff(); } catch (e) { /* 見た目だけ */ } }, true);
    /* ふた本の ゆびの 拡大を とめる（iOS 10 は user-scalable=no が 効かない） */
    d.addEventListener('gesturestart', function (ev) { if (ev.preventDefault) { ev.preventDefault(); } }, false);
  }

  /* ================= はじまり ================= */
  OKUI.start = function () {
    try {
      S.save = OKR.load(store());
      setText(el('app-name'), OKT.appName);
      setText(el('mode-name'), OKT.appName);
      buildMode();
      buildBoard();
      buildMap();
      bind();
      bindPress();
      if (ku('decorate')) { window.KU.decorate(); }   /* ボタンの 絵（data-ic）。字は 変えない */
      showScreen('mode');
      layout();
      tidyUrl();
      watchCache();
      checkUpdate();
      setInterval(checkUpdate, 300000);
    } catch (e) {
      var box = el('fatal');
      if (box) {
        setText(el('fatal-title'), OKT.error.title);
        /* つまずいた中身は画面に出さない＝そこに漢字が混ざると判定述語P7を破るため */
        setText(el('fatal-body'), OKT.error.body);
        show(box, true);
      }
    }
  };
})();
