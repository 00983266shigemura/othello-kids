# つよくなるオセロ ── 検査を まとめて 回す（CCが使う。v10 で 足した。しげ用の 公開の 台本は push.zsh）
#   1 組み立て  2 古い書き方  3 画面の ことば（漢字・絵文字）  4 記録ときまり・負け理由・ふりかえり・画面とそうさ（jsc）
#   5 無音の複製  6 iPad よこおきで 1がめん（ぜんぶの 画面・無音の複製で）  7 ふりかえり画面（あかるい・くらい）
#   （chunk_check.js＝画面が 止まる 時間は 読みの 速さの 検査で、見た目は かかわらないので ここには 入れない）
# 終了コード 0=全部PASS / 1=どれか不合格
ROOT="/Users/shigemurasatoshi/dev/othello-kids"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
JSC="/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc"
KIT="/Users/shigemurasatoshi/dev/AI_Operating_Vault/30_generated/governance/cc_harness/kid_app/ui_kit"
LOG="$ROOT/logs/check_$(date +%Y%m%d_%H%M%S).log"
FAILFILE="$ROOT/logs/.check_fail"
mkdir -p "$ROOT/logs"
rm -f "$FAILFILE"
cd "$ROOT" || exit 1
{
print "== 1/7 組み立て（無音化の 検査の 自己試験・本番の index.html） =="
/usr/bin/python3 "$ROOT/tools/build_app.py" --selftest || touch "$FAILFILE"
/usr/bin/python3 "$ROOT/tools/build_app.py" || touch "$FAILFILE"
print "== 2/7 古い書き方だけか・共通の 見た目（KIDUI）が 正本と 同じか =="
ES5=("$ROOT/tools/core.js" "$ROOT/tools/ai.js" "$ROOT/tools/blunder.js" "$ROOT/tools/rules.js" "$ROOT/tools/text.js" "$ROOT/tools/ui.js")
[[ -e "$ROOT/tools/kidui.js" ]] && ES5+=("$ROOT/tools/kidui.js")
/usr/bin/python3 "$ROOT/tools/check_es5.py" "${ES5[@]}" || touch "$FAILFILE"
if [[ -e "$ROOT/tools/kidui.css" || -e "$ROOT/tools/kidui.js" ]]; then
  for KF in kidui.css kidui.js; do
    KM=$(md5 -q "$ROOT/tools/$KF" 2>/dev/null); KO=$(md5 -q "$KIT/$KF" 2>/dev/null)
    if [[ -n "$KM" && "$KM" == "$KO" ]]; then print "✓ $KF は 正本と 同じ（$KM）"; else print "✕ $KF が 正本と ちがう（$KM・$KO）"; touch "$FAILFILE"; fi
  done
fi
print "== 3/7 画面の ことば（漢字ゼロ・絵文字は 許した 世代だけ） =="
/usr/bin/python3 "$ROOT/tools/check_text.py" || touch "$FAILFILE"
print "== 4/7 jsc の 試験（記録ときまり・負け理由・ふりかえり・画面とそうさ） =="
for T in test_rules test_blunder test_review test_ui_duo; do
  OUT=$("$JSC" "tools/$T.js" 2>&1); RC=$?
  print -r -- "$OUT" | grep -E '= (PASS|FAIL)|^NG|とおった|一致 =' | sed "s/^/  [$T] /"
  if [[ $RC -ne 0 ]] || ! print -r -- "$OUT" | grep -qE '= PASS'; then print "✕ $T"; touch "$FAILFILE"; fi
done
print "== 5/7 無音の複製（目印の 自己試験・作る） =="
/usr/bin/python3 "$ROOT/tools/mkpage.py" --selftest || touch "$FAILFILE"
/usr/bin/python3 "$ROOT/tools/mkpage.py" || touch "$FAILFILE"
print "== 6/7 iPad よこおきで 1がめんに おさまるか（1024×640・ぜんぶの 画面と まど・無音の複製で） =="
FIT=$(zsh /Users/shigemurasatoshi/dev/AI_Operating_Vault/50_tools/headless_run.zsh 300 "$CHROME" --headless=new --disable-gpu --no-sandbox --allow-file-access-from-files --virtual-time-budget=200000 --window-size=1040,700 --mute-audio \
  --dump-dom "file://$ROOT/tools/fit_check.html#size=1024x640" 2>/dev/null | sed -n '/<pre id="out">/,/<\/pre>/p' | sed -e 's/<pre id="out">//' -e 's/<\/pre>//')
print -r -- "$FIT"
# 合格は「FIT=PASS」だけの行（検査ページの中の文字には一致させない）
print -r -- "$FIT" | grep -qx 'FIT=PASS' || touch "$FAILFILE"
print "== 7/7 ふりかえり画面（10の段・あかるい／くらい・無音の複製で） =="
zsh "$ROOT/tools/review_probe.zsh" light || touch "$FAILFILE"
zsh "$ROOT/tools/review_probe.zsh" dark || touch "$FAILFILE"
if [[ -e "$FAILFILE" ]]; then print "== けっか: FAIL =="; else print "== けっか: PASS =="; fi
} 2>&1 | tee "$LOG"
if [[ -e "$FAILFILE" ]]; then rm -f "$FAILFILE"; exit 1; fi
exit 0
