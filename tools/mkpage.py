# -*- coding: utf-8 -*-
"""試験用・目視用の複製ページを作る道具（つよくなるオセロ・v10＝ちえの もり の mkpage.py を写して直した）。

なぜ（しげ指示 2026-09-16・原文のまま）:
  「裏側でアプリをテストするときに効果音が鳴らないようにして。
    これに限らず、すべてのテストで同じようにして。」

考え方:
  鳴った音をあとで止めるのではなく、鳴らないページしか作れないようにする。
  CCがブラウザで開いてよいのは、この道具が作った複製だけ（index.html を直接開かない）。
  （build_app.py --silent も 無音の複製を作るが、塞ぐのは AudioContext だけ。
    こちらは 音の入口を ぜんぶ 塞ぐ＝撮影・1画面の検査・ふりかえりの検査は こちらを使う）

無音化のしくみ（index.html 本体には触らない）:
  アプリの音は必ず OKUI.ensureAudio() の中で AudioContext（古い iPad では webkitAudioContext）を作る。
  その入口を「使うと例外になる」形へ差し替える。ensureAudio は try で囲んでいるので、
  あそびは止まらず、音の しくみだけが作られない。
  Audio・HTMLMediaElement.play・speechSynthesis も同じように塞ぐ（今は使っていないが、あとで足しても鳴らない）。
  あわせて manifest（appcache）を外す＝試験の複製を 端末へ しまわない。

無音の確かめ方:
  window.__audioAsked＝音の入口を作ろうとした回数（0より大きい＝塞ぎが効いた証拠）。
  OKUI.ensureAudio() が null を返す＝音の しくみは作られていない。
  0回は素通りであって無音の証拠にならない（tools/fit_check.html が両方を見る）。

使い方:
  python3 tools/mkpage.py                 （logs/silent_index.html を作る）
  python3 tools/mkpage.py --out <パス>
  python3 tools/mkpage.py --selftest      （目印の無い複製が正しく落ちるか）

終了コード: 0=成功 / 1=失敗
"""
import argparse
import io
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
INDEX = os.path.join(REPO, 'index.html')
DEFAULT_OUT = os.path.join(REPO, 'logs', 'silent_index.html')
ANCHOR = u'<head>'
MARK = u'/* OTHELLO-TESTPAGE-SILENCE v1 */'

SILENCE = u"""<script>
""" + MARK + u"""
/* 無音化（試験用・目視用の複製だけ。公開物には入らない） */
window.__audioAsked = 0;
(function () {
  function blocked() {
    window.__audioAsked++;
    throw new Error('この複製では音を出せません（tools/mkpage.py の無音化）');
  }
  try { window.AudioContext = blocked; } catch (e) {}
  try { window.webkitAudioContext = blocked; } catch (e) {}
  try { window.OfflineAudioContext = blocked; } catch (e) {}
  try { window.Audio = blocked; } catch (e) {}
  try { window.HTMLMediaElement.prototype.play = blocked; } catch (e) {}
  try { Object.defineProperty(window, 'speechSynthesis', { value: { speak: blocked, cancel: function () {} }, configurable: true }); } catch (e) {}
})();
</script>
"""


def build(src_text):
    if src_text.count(ANCHOR) < 1:
        raise ValueError('index.html に <head> が無い＝無音化を入れる場所が無い')
    out = src_text.replace(u' manifest="offline.appcache"', u'', 1)
    out = out.replace(ANCHOR, ANCHOR + u'\n' + SILENCE, 1)
    return out


def check(text):
    """無音化の目印が、アプリの最初の <script> より前に入っているか"""
    i = text.find(MARK)
    if i < 0:
        return False
    first_app_script = text.find(u'<script', text.find(u'</script>', i))
    return (text.find(u'AudioContext = blocked', i) > i and text.find(u'HTMLMediaElement.prototype.play = blocked', i) > i
            and text.find(u"'speechSynthesis'", i) > i and (first_app_script < 0 or first_app_script > i)
            and text.find(u'manifest="offline.appcache"') < 0)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=DEFAULT_OUT)
    ap.add_argument('--selftest', action='store_true')
    a = ap.parse_args()
    with io.open(INDEX, encoding='utf-8') as f:
        src = f.read()
    if a.selftest:
        good = build(src)
        bad = src
        ok1 = check(good)
        ok2 = not check(bad)
        print(u'目印あり＝%s・目印なし＝%s' % (u'合格' if ok1 else u'不合格', u'落ちた' if ok2 else u'通ってしまった'))
        return 0 if (ok1 and ok2) else 1
    out = build(src)
    if not check(out):
        print(u'失敗: 無音化の目印が入っていないので書きません')
        return 1
    d = os.path.dirname(a.out)
    if d and not os.path.isdir(d):
        os.makedirs(d)
    with io.open(a.out, 'w', encoding='utf-8') as f:
        f.write(out)
    print(u'無音の複製を作りました＝%s' % a.out)
    return 0


if __name__ == '__main__':
    sys.exit(main())
