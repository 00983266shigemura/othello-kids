// 無音の複製の末尾に足して、Chrome の画面なし起動で動かす。#shot=<段> まで進めて止まる。
(function () {
  var want = (location.hash.match(/shot=([a-z0-9_]+)/) || [])[1] || 's0';
  var seed = parseInt((location.hash.match(/seed=(\d+)/) || [])[1] || '0', 10);
  var log = [];
  var out = document.createElement('pre');
  out.id = 'probe-out';
  out.style.cssText = 'position:fixed;left:-9999px;top:0;';
  document.body.appendChild(out);
  /* はみだしは iPad よこおきの たて 640 で 測る（v10）。
     Chrome の 画面なし起動の --dump-dom では、--window-size=1024,640 でも 中の たて（innerHeight）が 497 に なる（実測 2026-12-18）。
     けっかの 画面の ならびは たての 長さに よらないので、たては 640 と くらべる（よこは これまでどおり 中の はば と くらべる） */
  var IPAD_H = 640;
  function done(extra) {
    var de = document.documentElement;
    var R = OKUI.review();
    var res = {
      shot: want, log: log, extra: extra || null,
      overY: Math.max(0, de.scrollHeight - Math.max(innerHeight, IPAD_H)), overX: de.scrollWidth - innerWidth,
      inner: innerWidth + 'x' + innerHeight,
      step: (document.getElementById('rv-step') || {}).textContent,
      say: (document.getElementById('rv-say') || {}).textContent,
      note: (document.getElementById('res-mini-note') || {}).textContent,
      why: (document.getElementById('res-why') || {}).textContent,
      next: (document.getElementById('res-next') || {}).textContent,
      ans: !!(document.getElementById('rv-answer') && document.getElementById('rv-answer').offsetParent),
      rv: R ? { type: R.d.type, forced: R.d.forced, sq: R.d.sq, best: R.d.bestSq, reply: R.d.reply,
        tries: R.tries, kind: R.cur && R.cur.kind, verdict: R.cur && R.cur.verdict } : null,
      errs: window.__errs || []
    };
    out.textContent = 'PROBE' + JSON.stringify(res) + 'PROBE';
  }
  window.__errs = [];
  window.addEventListener('error', function (e) { window.__errs.push(String(e.message)); });
  var bad = [1, 8, 9, 6, 14, 15, 48, 49, 57, 54, 55, 62];
  var n = 0;
  function play() {
    var S = OKUI.state;
    if (S.screen === 'result') { return waitJudge(); }
    if (++n > 3000) { return done('timeout-play'); }
    if (!S.busy && S.player === S.childColor) {
      var legal = OK.legalMoves(S.board, S.childColor);
      if (legal.length) {
        var pick = legal[(seed + n) % legal.length];
        for (var i = 0; i < legal.length; i++) { if (bad.indexOf(legal[i]) >= 0) { pick = legal[i]; break; } }
        OKUI.tapCell(pick);
      }
    }
    setTimeout(play, 50);
  }
  var w = 0;
  function waitJudge() {
    if (OKUI.review()) { return steps(); }
    if (OKUI.state.result && !OKUI.state.result.lose) { return done('not-lose'); }
    if (++w > 600) { return done('timeout-judge'); }
    setTimeout(waitJudge, 50);
  }
  function click(id) { document.getElementById(id).click(); log.push(id); }
  function tapSq(sq) {
    var c = document.querySelector('#res-mini .mc[data-sq="' + sq + '"]');
    c.click(); log.push('sq' + sq);
  }
  var plan = {
    s0: [], s1: ['n'], s2: ['n', 'n'],
    trywait: ['t'], tryno: ['t', 'occ'], trys1: ['t', 'alt'], trys2: ['t', 'alt', 'n'],
    best0: ['t', 'alt', 'a'], best2: ['t', 'alt', 'a', 'n', 'n'], mine: ['t', 'alt', 'm']
  };
  function steps() {
    var list = (plan[want] || []).slice();
    function next() {
      if (!list.length) { return setTimeout(function () { done(); }, 600); }
      var a = list.shift(), R = OKUI.review();
      if (a === 'n') { click('rv-next'); }
      else if (a === 't') { click('rv-try'); }
      else if (a === 'a') { click('rv-answer'); }
      else if (a === 'm') { click('rv-mine'); }
      else if (a === 'occ') { for (var i = 0; i < 64; i++) { if (R.d.board[i]) { tapSq(i); break; } } }
      else if (a === 'alt') {
        var l = OK.legalMoves(R.d.board, R.p).filter(function (m) { return m !== R.d.sq; });
        if (!l.length) { return done('no-alt'); }
        tapSq(l[seed % l.length]);
      }
      setTimeout(next, 400);
    }
    next();
  }
  setTimeout(function () { OKUI.startGame(20, 1, false); setTimeout(play, 100); }, 200);
})();
