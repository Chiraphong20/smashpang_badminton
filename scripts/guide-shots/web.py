"""คู่มือแบบรูปภาพ ขั้นที่ 3: ย่อรูปคู่มือ (จาก pages.mjs / features.mjs) ไปใช้บนหน้าเว็บ → public/guide/pages/
   python scripts/guide-shots/web.py social-ready/guide"""
import glob, os, sys
from PIL import Image

src, out = sys.argv[1], 'public/guide/pages'
os.makedirs(out, exist_ok=True)
def save(path, name, width, **kw):
    im = Image.open(path).convert('RGB')
    if im.width > width: im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(f'{out}/{name}', **kw)
for label, dev, width in (('มือถือ', 'mobile', 1080), ('iPad', 'tablet', 1280), ('คอม', 'desktop', 1920)):
    for f in sorted(glob.glob(f'{src}/{label}/*.png'))[1:]:  # ไม่เอาหน้าปก
        save(f, f'{dev}-{os.path.basename(f)[:2]}.webp', width, quality=84, method=6)
    save(f'{src}/รวมแผ่นเดียว-{label}.png', f'{dev}-all.jpg', 9999, quality=86, optimize=True, progressive=True)
save(f'{src}/ระบบทำอะไรได้บ้าง-แนวตั้ง.png', 'features-tall.webp', 1200, quality=86, method=6)
save(f'{src}/ระบบทำอะไรได้บ้าง-แนวนอน.png', 'features-wide.webp', 2200, quality=86, method=6)
