"""Makes public/fonts/ui.woff2: Pretendard with only the letters this app uses.

One small file from our own host instead of dozens from a CDN that a school
firewall may block. A letter that is missing falls back to the device's font,
so nothing breaks; run this again after adding many new Korean texts:

  pip install fonttools brotli && npm pack pretendard@1.3.9 && tar xzf pretendard-1.3.9.tgz
  python3 scripts/font.py package/dist/public/variable/PretendardVariable.ttf
"""
import pathlib, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

root = pathlib.Path(__file__).resolve().parent.parent
text = ''.join(p.read_text() for d in ('src', 'functions/src') for p in (root / d).rglob('*.ts*') if 'ipdata' not in p.name)
letters = {c for c in text if '가' <= c <= '힣'}
# Syllables common in Korean given and family names.
letters |= set('김이박최정강조윤장임한오서신권황안송류전홍고문양손배백허유남심노하곽성차주우구민진지나현엄채원천방공'
               '준도건시은예연수아윤율린빈영호석철희경태환동규훈찬혁승재상기범용욱웅일형선미애숙자란혜다소라가온솔별봄결람슬샘담산')
letters |= {chr(c) for c in range(0x20, 0x17F)} | set('…·“”‘’–—→←•×')
font = instancer.instantiateVariableFont(TTFont(sys.argv[1]), {'wght': (400, 800)})
o = subset.Options()
o.flavor, o.layout_features, o.name_IDs, o.notdef_outline = 'woff2', ['kern', 'tnum', 'calt'], [], True
s = subset.Subsetter(o)
s.populate(text=''.join(letters))
s.subset(font)
out = root / 'public/fonts/ui.woff2'
subset.save_font(font, str(out), o)
print(len(letters), 'letters,', out.stat().st_size // 1024, 'KB')
