# -*- coding: utf-8 -*-
import sys
src, drv, out = sys.argv[1], sys.argv[2], sys.argv[3]
s = open(src, encoding='utf-8').read()
d = open(drv, encoding='utf-8').read()
s = s.replace('manifest="offline.appcache"', '')
i = s.rindex('</body>')
s = s[:i] + '<script>\n' + d + '\n</script>\n' + s[i:]
open(out, 'w', encoding='utf-8').write(s)
