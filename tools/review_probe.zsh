# つよくなるオセロ ── ふりかえり画面の試験（Chrome の画面なし起動・無音の複製だけを開く）
# 2026-12-14 しげ指示「振り返り画面を 因果が見える・具体的・ためせる形に」で追加。
#
# れべる20と 1局うって わざと まけ、ふりかえりの 10の段（3だん・ためす・ことわり・こたえ・きみの て）を
# 1つずつ ひらき、①はみ出し0（1024×640）②エラー0 ③段ごとの ことば が出ているか を見る。
# 撮った画面は logs/review_<色>_<段>.png（gitに載せない）。
# 使い方＝ zsh /Users/shigemurasatoshi/dev/othello-kids/tools/review_probe.zsh [light|dark]
# 終了コード＝0（合格）／1（不合格）
APP=/Users/shigemurasatoshi/dev/othello-kids
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
SCHEME=${1:-light}
mkdir -p "$APP/logs"
# v10＝無音の複製は tools/mkpage.py で作る（音の入口を ぜんぶ 塞ぐ）。ブラウザは 時間上限つきの headless_run.zsh で 開く
/usr/bin/python3 "$APP/tools/mkpage.py" > /dev/null || { print "✕ 無音の複製を作れない"; exit 1; }
PAGE="$APP/logs/review_probe.html"
/usr/bin/python3 "$APP/tools/review_probe_inject.py" "$APP/logs/silent_index.html" "$APP/tools/review_probe_driver.js" "$PAGE" || exit 1
FLAG="--blink-settings=preferredColorScheme=1"
[[ "$SCHEME" == dark ]] && FLAG="--blink-settings=preferredColorScheme=0"
ng=0
typeset -A WANT
WANT=(s0 'おく まえ' s1 'おいた あと' s2 'あいての て' trywait 'おいて みよう' tryno 'おけないよ'
      trys1 'ひっくりかえった' trys2 'あいての て' best0 'いちばん いい' best2 'あいての て' mine 'おく まえ')
for t in s0 s1 s2 trywait tryno trys1 trys2 best0 best2 mine; do
  zsh /Users/shigemurasatoshi/dev/AI_Operating_Vault/50_tools/headless_run.zsh 180 "$CHROME" --headless=new --disable-gpu --no-sandbox --allow-file-access-from-files --virtual-time-budget=60000 \
    --window-size=1024,640 --hide-scrollbars $FLAG --mute-audio \
    --screenshot="$APP/logs/review_${SCHEME}_$t.png" "file://$PAGE#shot=$t" > /dev/null 2>&1
  j=$(zsh /Users/shigemurasatoshi/dev/AI_Operating_Vault/50_tools/headless_run.zsh 180 "$CHROME" --headless=new --disable-gpu --no-sandbox --allow-file-access-from-files --virtual-time-budget=60000 \
    --window-size=1024,640 --hide-scrollbars $FLAG --mute-audio \
    --dump-dom "file://$PAGE#shot=$t" 2>/dev/null | grep -o 'PROBE{.*}PROBE')
  if [[ "$j" == *'"overY":0,"overX":0'* && "$j" == *'"errs":[]'* && "$j" == *"${WANT[$t]}"* && "$j" == *'"extra":null'* ]]; then
    print "✓ $t"
  else
    print "✕ $t  $j" | cut -c1-400; ng=$((ng+1))
  fi
done
[[ $ng -eq 0 ]] && { print "ふりかえり画面の試験（$SCHEME）= PASS"; exit 0; }
print "ふりかえり画面の試験（$SCHEME）= FAIL（$ng 段）"; exit 1
