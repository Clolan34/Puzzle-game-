from pathlib import Path
from PIL import Image,ImageOps
import io,cairosvg,re
A=Path('public/art');hero=Image.open(A/'lagoon.webp');crest=Image.open(io.BytesIO(cairosvg.svg2png(url=str(A/'crest.svg'),output_width=600,output_height=255))).convert('RGBA')
def splash(w,h):
 im=ImageOps.fit(hero,(w,h),centering=(.62,.5));c=crest.copy();c.thumbnail((int(w*.77),int(h*.48)));im.paste(c,((w-c.width)//2,(h-c.height)//2),c);return im
for p in Path('android/app/src/main/res').glob('drawable*/splash.png'):
 w,h=Image.open(p).size;im=splash(w,h);im.thumbnail((720,960));im.save(p,optimize=True)
for p in Path('ios/App/App/Assets.xcassets/Splash.imageset').glob('*.png'):splash(768,768).save(p)
icon=Image.new('RGB',(1024,1024),'#14364b');mark=Image.open(io.BytesIO(cairosvg.svg2png(url=str(A/'compass.svg'),output_width=700,output_height=700))).convert('RGBA');icon.paste(mark,(162,162),mark)
for p in Path('android/app/src/main/res').glob('mipmap-*/*.png'):icon.resize(Image.open(p).size,Image.Resampling.LANCZOS).save(p)
icon.save('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')
