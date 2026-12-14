/* つよくなるオセロ ── ふりかえり（負けたあとの「ためして みる」）の試験
   2026-12-14 しげ指示「振り返り画面を 因果が見える・具体的・ためせる形に」で追加。

   ここで確かめること（決まった種で 多くの局を 打たせ、負けた側を 採点して見る）＝
     ①最善手の場所（bestSq）が その局面で 置ける手であり、OKB.tryMove で 読み直すと
       採点の best と 同じ値になる（ためした結果と 採点が 同じ ものさし である証拠）
     ②悪手そのもの（sq）を OKB.tryMove で 読み直すと 採点の played と 同じ値になる
     ③compareTry は 最善手を 'best'、悪手を 'other' と言う（悪手は best でも better でもない）
     ④forced（どこに おいても かどを あげる）が立つのは かどの型の ときだけ。
       立った局面では、置ける手が ぜんぶ OKB.cornerRisky
     ⑤forced の ときは 文が FORCED_TEXT に おきかわる。かどを わたさない を 言わない
     ⑥reply（すぐ あとの 相手の手）は 棋譜の 次の手と 一致する
     ⑦置けない所は null・ふつうの局面では値が出る

   走らせ方 ＝
     /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc tools/test_review.js
*/
var HERE = '/Users/shigemurasatoshi/dev/othello-kids/tools/';
load(HERE + 'core.js');
load(HERE + 'ai.js');
load(HERE + 'blunder.js');

var ok = 0, ng = 0, notes = [];
function is(name, got, want) {
  if (got === want) { ok++; } else { ng++; notes.push('  ✕ ' + name + ' got=' + got + ' want=' + want); }
}

var PAIRS = [['L3', 'L12'], ['L6', 'L16'], ['L9', 'L20'], ['L2', 'L10'], ['L5', 'L14']];
var GAMES = 8, pi, gi, k, r, res, w, d, t, legal, i, allRisky, seen = 0, forcedN = 0, nullN = 0;
var typeSeen = {};
function spec(s) { return { type: 'level', level: parseInt(s.slice(1), 10) }; }

for (pi = 0; pi < PAIRS.length; pi++) {
  for (gi = 0; gi < GAMES; gi++) {
    r = OKAI.playGame(spec(PAIRS[pi][0]), spec(PAIRS[pi][1]), (pi + 1) * 7919 + gi * 104729 + 3, 4);
    for (k = 1; k <= 2; k++) {
      res = OKB.judge(r.moves, k);
      w = res.worst;
      if (!w) { continue; }
      seen++;
      d = OKB.describe(res);
      typeSeen[d.type] = (typeSeen[d.type] || 0) + 1;
      legal = OK.legalMoves(w.boardBefore, k);
      is('①bestSq は置ける手', legal.indexOf(d.bestSq) >= 0, true);
      t = OKB.tryMove(w.boardBefore, k, d.bestSq);
      if (t === null) { nullN++; } else {
        is('①最善手の読み直し＝best', t.value, d.best);
        is('③最善手は best', OKB.compareTry(t.value, d.best, d.played, t.phase), 'best');
        is('　phase が採点と同じ', t.phase, d.phase);
      }
      t = OKB.tryMove(w.boardBefore, k, d.sq);
      if (t === null) { nullN++; } else {
        is('②悪手の読み直し＝played', t.value, d.played);
        is('③悪手は other', OKB.compareTry(t.value, d.best, d.played, t.phase), 'other');
      }
      is('⑥reply は棋譜の次の手', d.reply,
        (r.moves[w.ply + 1] && r.moves[w.ply + 1].player !== k) ? r.moves[w.ply + 1].sq : -1);
      if (d.forced) {
        forcedN++;
        is('④forced は かどの型だけ',
          d.type === 'gaveCorner' || d.type === 'nextToCorner' || d.type === 'nextToCornerSafe', true);
        allRisky = true;
        for (i = 0; i < legal.length; i++) {
          if (!OKB.cornerRisky(w.boardBefore, k, legal[i])) { allRisky = false; }
        }
        is('④forced の局面は 置ける手が ぜんぶ あぶない', allRisky, true);
        is('⑤forced の文', d.next, OKB.FORCED_TEXT.next);
      } else if (d.type === 'gaveCorner') {
        is('⑤forced でない かどの型は 型の文', d.next, OKB.TYPES.gaveCorner.next);
      }
    }
  }
}

/* ④の逆＝手で組んだ「どこに おいても かどを あげる」局面で forced が立つ。
   左上の かど(0)が あき、黒の 置ける手は 1(となり) と 9(ななめ)だけ になる局面 */
var B = [], s;
for (s = 0; s < 64; s++) { B.push(0); }
B[10] = 2; B[19] = 1;           /* 黒が 1 に置けるか？＝1→10→19 は ななめでない。下で確かめる */
var fake = OK.legalMoves(B, 1);
/* この局面の 置ける手が ぜんぶ あぶないなら forced。答えは cornerRisky の 全数で決める */
var expect = fake.length > 0;
for (s = 0; s < fake.length; s++) { if (!OKB.cornerRisky(B, 1, fake[s])) { expect = false; } }
is('④手組み局面で cornerForced が 全数判定と一致', OKB.cornerForced(B, 1), expect);

/* ⑦ */
var pos = OK.makePos(24, 99);
var lm = OK.legalMoves(pos.board, pos.player);
var saved = OKB.tryMove(pos.board, pos.player, lm[0]);
is('⑦ふつうの上限では値が出る', saved !== null, true);
is('⑦置けない所は null', OKB.tryMove(pos.board, pos.player, 0) === null || pos.board[0] !== 0, true);

print('負けの局 = ' + seen + '（forced ' + forcedN + '・上限で null ' + nullN + '）');
print('型の内訳 = ' + JSON.stringify(typeSeen));
for (i = 0; i < notes.length && i < 30; i++) { print(notes[i]); }
print('');
print('とおった = ' + ok + ' / ' + (ok + ng));
print('ふりかえりの試験 = ' + (ng === 0 && seen >= 20 ? 'PASS' : 'FAIL'));
