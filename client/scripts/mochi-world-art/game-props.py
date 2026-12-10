from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageFilter
import random
root=Path(__file__).resolve().parent.parent.parent/'public'/'mochi-world'/'illustrated'; W=256
font='/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'
def F(s): return ImageFont.truetype(font,s)
def paper(w,h):
 random.seed(13); im=Image.new('RGB',(w,h));p=im.load()
 for y in range(h):
  for x in range(w):
   n=random.randrange(-5,6);p[x,y]=(min(255,244+n),min(255,228+n),min(255,196+n))
 return im.convert('RGBA')
ink='#513525';pine='#315941';gold='#aa854e';cream='#f5e6c8';wood='#8a5736'
# actual painted wood sample used behind the playable games.
im=Image.open(root/'painted-home.webp').convert('RGB'); im.crop((int(im.width*.26),int(im.height*.77),int(im.width*.74),int(im.height*.99))).resize((700,320)).save(root/'games-wood.webp',quality=84)
# Newspaper, with decorative miniature columns and grid, not an answer or live board.
a=Image.new('RGBA',(W,W));p=paper(180,210);d=ImageDraw.Draw(p);d.rectangle((5,5,174,204),outline=gold,width=2);d.line((12,29,168,29),fill=ink,width=2);d.text((90,18),'WINTER STUDY CLUB',font=F(8),fill=ink,anchor='mm');d.text((90,46),'Daily Word',font=F(20),fill=ink,anchor='mm');d.line((15,60,165,60),fill=ink,width=1)
for r in range(6):
 for c in range(5):d.rectangle((56+c*14,70+r*14,68+c*14,82+r*14),fill=cream,outline=gold)
for y in (166,174,182,190):d.line((14,y,166,y),fill='#b39a76',width=1)
p=p.rotate(-7,expand=True,resample=Image.Resampling.BICUBIC); a.alpha_composite(p,((W-p.width)//2,(W-p.height)//2));a.save(root/'game-words.png')
# Deck of illustrated cat cards.
a=Image.new('RGBA',(W,W));
for coat,rot,x,y in [('grey',-16,22,32),('white',13,100,34),('ginger',-4,64,46)]:
 p=paper(115,170);d=ImageDraw.Draw(p);d.rounded_rectangle((3,3,111,166),radius=8,outline=pine,width=3);d.rounded_rectangle((9,9,105,160),radius=5,outline=gold,width=1);cat=Image.open(root/f'cat-{coat}-amber.png').crop((0,0,192,192));cat.thumbnail((105,105));p.alpha_composite(cat,((115-cat.width)//2,30));d.text((58,145),'✦',font=F(20),fill=pine,anchor='mm');p=p.rotate(rot,expand=True,resample=Image.Resampling.BICUBIC);a.alpha_composite(p,(x-15,y-14))
a.save(root/'game-memory.png')
# Wooden slide board with engraved numerals and a visible gap.
a=Image.new('RGBA',(W,W));d=ImageDraw.Draw(a);d.rounded_rectangle((20,20,236,236),radius=12,fill=wood,outline=ink,width=5);d.rounded_rectangle((32,32,224,224),radius=6,fill=ink,outline=gold,width=2)
for r in range(3):
 for c in range(3):
  i=r*3+c+1
  if i==9:continue
  x=38+c*62;y=38+r*62;d.rounded_rectangle((x,y,x+58,y+58),radius=5,fill=cream,outline=gold,width=2);d.line((x+5,y+5,x+52,y+5),fill='#fff1cf',width=2);d.text((x+29,y+31),str(i),font=F(30),fill=ink,anchor='mm')
a=a.rotate(5,expand=False,resample=Image.Resampling.BICUBIC);a.save(root/'game-puzzle.png')
