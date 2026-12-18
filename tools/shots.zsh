# つよくなるオセロ ── 画面の撮影（CCが目で確かめる用・無音の複製で）。v10 で 足した（手本＝ちえの もり の shots.zsh）
#   使い方＝ zsh tools/shots.zsh [tag…]   tag＝fit_check.html の meas の名前
#   home / map / pick / play / pop / target / quit / result / mapafter / grown / wipe / duo / resultduo / homeafter / judging / lose
#   PRE＝ファイル名の頭（既定 shot。直す前は PRE=before）
#   ふりかえりの 10の段は tools/review_probe.zsh が logs/review_light_<段>.png に撮る
ROOT="/Users/shigemurasatoshi/dev/othello-kids"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
PRE="${PRE:-shot}"
[[ $# -ge 1 ]] || set -- home map pick play pop target quit result grown duo lose
mkdir -p "$ROOT/logs"
/usr/bin/python3 "$ROOT/tools/mkpage.py" > /dev/null || exit 1
for t in "$@"; do
  zsh /Users/shigemurasatoshi/dev/AI_Operating_Vault/50_tools/headless_run.zsh 240 "$CHROME" --headless=new --disable-gpu --no-sandbox --allow-file-access-from-files --virtual-time-budget=200000 --window-size=1024,640 --hide-scrollbars --blink-settings=preferredColorScheme=1 --mute-audio \
    --screenshot="$ROOT/logs/${PRE}_$t.png" "file://$ROOT/tools/fit_check.html#size=1024x640&shot=$t" > /dev/null 2>&1
  [[ -s "$ROOT/logs/${PRE}_$t.png" ]] && print "✓ $t → logs/${PRE}_$t.png" || print "✕ $t"
done
