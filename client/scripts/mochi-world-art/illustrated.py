"""Original illustrated Winter Study Club assets. Run: python illustrated.py
Requires Pillow and CairoSVG; generated PNGs are committed, not a runtime dependency.
Logical positions remain those of the original server maps. Artwork is not collision geometry.
"""
from pathlib import Path
from io import BytesIO
import math, random
import cairosvg
from PIL import Image

OUT = Path(__file__).resolve().parents[2] / 'public' / 'mochi-world' / 'illustrated'
OUT.mkdir(parents=True, exist_ok=True)
INK='#594136'; DARK='#493329'; CREAM='#f7ebd4'; GOLD='#deb579'; PINE='#315a4e'; SAGE='#8da58b'; RED='#ad5550'
DEFS='''<defs>
<linearGradient id="wall" x2="0" y2="1"><stop stop-color="#e9d8b7"/><stop offset="1" stop-color="#cbb28a"/></linearGradient>
<linearGradient id="floor" x2="0" y2="1"><stop stop-color="#9e7150"/><stop offset=".48" stop-color="#bd936b"/><stop offset="1" stop-color="#d1ac83"/></linearGradient>
<linearGradient id="wood" x2="0" y2="1"><stop stop-color="#bc9368"/><stop offset=".48" stop-color="#9b6b47"/><stop offset="1" stop-color="#71462f"/></linearGradient>
<linearGradient id="woodtop" x2=".25" y2="1"><stop stop-color="#e4b888"/><stop offset=".7" stop-color="#c7935e"/><stop offset="1" stop-color="#ac784d"/></linearGradient>
<linearGradient id="wooddark" x2="0" y2="1"><stop stop-color="#926447"/><stop offset="1" stop-color="#604234"/></linearGradient>
<linearGradient id="cloth" x2="0" y2="1"><stop stop-color="#a9b6a0"/><stop offset=".5" stop-color="#7c967e"/><stop offset="1" stop-color="#4d7261"/></linearGradient>
<linearGradient id="cream" x2="0" y2="1"><stop stop-color="#fff6e5"/><stop offset="1" stop-color="#d8c3a0"/></linearGradient>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#668492"/><stop offset="1" stop-color="#e2e9df"/></linearGradient>
<radialGradient id="glow"><stop stop-color="#ffdf91" stop-opacity=".64"/><stop offset="1" stop-color="#ffdf91" stop-opacity="0"/></radialGradient>
<radialGradient id="shadow"><stop stop-color="#3d281c" stop-opacity=".28"/><stop offset="1" stop-color="#3d281c" stop-opacity="0"/></radialGradient>
<linearGradient id="glass" x2="1" y2="1"><stop stop-color="#f4faf5" stop-opacity=".45"/><stop offset="1" stop-color="#aac4ca" stop-opacity=".12"/></linearGradient>
</defs>'''

def f(v): return f'{v:.2f}' if isinstance(v,float) else str(v)
def rect(x,y,w,h,fill,rx=0,stroke=None,sw=1,extra=''):
    return f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" rx="{f(rx)}" fill="{fill}"'+(f' stroke="{stroke}" stroke-width="{sw}"' if stroke else '')+f' {extra}/>'
def ellipse(x,y,rx,ry,fill,stroke=None,sw=1,extra=''):
    return f'<ellipse cx="{f(x)}" cy="{f(y)}" rx="{f(rx)}" ry="{f(ry)}" fill="{fill}"'+(f' stroke="{stroke}" stroke-width="{sw}"' if stroke else '')+f' {extra}/>'
def circle(x,y,r,fill,stroke=None,sw=1,extra=''): return ellipse(x,y,r,r,fill,stroke,sw,extra)
def path(d,fill='none',stroke=None,sw=1,extra=''):
    return f'<path d="{d}" fill="{fill}"'+(f' stroke="{stroke}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"' if stroke else '')+f' {extra}/>'
def line(x,y,x2,y2,c,sw=1,extra=''): return path(f'M{f(x)} {f(y)}L{f(x2)} {f(y2)}','none',c,sw,extra)
def group(s, x=0, y=0, scale=1, extra=''): return f'<g transform="translate({x} {y}) scale({scale})" {extra}>{s}</g>'
def svg(w,h,body): return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{DEFS}{body}</svg>'
def raster(w,h,body,ow=None,oh=None): return Image.open(BytesIO(cairosvg.svg2png(bytestring=svg(w,h,body).encode(),output_width=ow or int(w),output_height=oh or int(h)))).convert('RGBA')
def save(name,w,h,body,ow=None,oh=None): raster(w,h,body,ow,oh).save(OUT/f'{name}.png',optimize=True)

def woodgrain(x,y,w,h,seed):
    r=random.Random(seed); s=''
    for _ in range(int(w*h/3800)+3):
        xx=x+r.uniform(5,max(6,w-8)); yy=y+r.uniform(5,max(6,h-5)); ll=min(w-(xx-x)-1,r.uniform(12,80))
        if ll>3:s+=path(f'M{xx:.1f} {yy:.1f}q{ll/2:.1f} -2 {ll:.1f} 0','none','#62422e',.8,extra='opacity=".12"')
    return s

def fir(x,y,s,fill='#47695b',snow=True):
    a=rect(-3,26,6,15,'#74604e',1)
    for i,(half,yy) in enumerate([(25,30),(20,17),(14,3)]):
        a+=path(f'M0 {yy-30} Q{-half*.38} {yy-9} {-half} {yy} Q0 {yy+10} {half} {yy} Q{half*.38} {yy-10} 0 {yy-30}Z',fill)
        if snow:a+=path(f'M0 {yy-30} Q{-half*.35} {yy-11} {-half*.65} {yy-5} Q{-half*.25} {yy-8} 0 {yy-2} Q{half*.35} {yy-10} {half*.65} {yy-5} Q{half*.3} {yy-15} 0 {yy-30}Z','#f1eee4')
    return group(a,x,y,s)

def star(x,y,r,fill=GOLD):
    points=' '.join(f'{x+math.cos(-math.pi/2+i*math.pi/5)*r*(1 if i%2==0 else .45):.1f},{y+math.sin(-math.pi/2+i*math.pi/5)*r*(1 if i%2==0 else .45):.1f}' for i in range(10))
    return f'<polygon points="{points}" fill="{fill}" stroke="#a67c43" stroke-width=".9"/>'

def winter_window(w,h,seed=1):
    r=random.Random(seed); x=0; y=0
    # Warm oak casing, layered snowy landscape behind glass.
    a=rect(-8,-8,w+16,h+16,'#8e6245',9,INK,3)+rect(0,0,w,h,'url(#sky)',5,'#49382f',3)
    clip=f'window-{seed}'
    a+=f'<clipPath id="{clip}"><rect width="{w}" height="{h}" rx="4"/></clipPath><g clip-path="url(#{clip})">'
    a+=circle(w*.73,h*.19,h*.095,'#f8eed2')
    a+=path(f'M0 {h*.65} Q{w*.18} {h*.37} {w*.39} {h*.63} Q{w*.65} {h*.30} {w} {h*.60} V{h}H0Z','#b0c7c4')
    a+=path(f'M0 {h*.76} Q{w*.28} {h*.58} {w*.55} {h*.79} Q{w*.80} {h*.57} {w} {h*.71}V{h}H0Z','#e2e9e0')
    for i in range(9):
        xx=w*(i+.15)/8; yy=h*r.uniform(.64,.89); sc=h*r.uniform(.0028,.0055)
        a+=fir(xx,yy,sc, r.choice(['#668a7b','#557a70','#76978a']))
    a+=path(f'M0 {h*.91} Q{w*.25} {h*.86} {w*.5} {h*.94}T{w} {h*.88} V{h}H0Z','#fff8ea')
    for i in range(45):a+=circle(r.uniform(1,w-1),r.uniform(1,h-1),r.uniform(.7,2.1),'#fff9ee',extra='opacity=".78"')
    a+=rect(0,0,w,h,'url(#glass)')+'</g>'
    for xx in [w/3,2*w/3]:a+=rect(xx-3,0,6,h,'#8b6044',1)+line(xx-2,2,xx-2,h-2,'#c19a75',1)
    a+=rect(0,h*.46,w,6,'#8b6044',1)+line(0,h*.46,w,h*.46,'#c7a481',1)
    a+=rect(-12,h+2,w+24,12,'url(#woodtop)',3,INK,2)
    # cloth curtain wings, only on the wall
    for flip in [False,True]:
        c=path(f'M-10 -8H{w*.19} Q{w*.09} {h*.24} {w*.12} {h*.61}L{w*.17} {h*.96}Q0 {h*1.02} -12 {h*.96}Z','url(#cloth)',PINE,1.8)
        for j in range(4):c+=path(f'M{j*w*.035-6} -6 Q{j*w*.018-3} {h*.45} {j*w*.026-6} {h*.94}','none','#d4dfbe',1.5,extra='opacity=".36"')
        c+=path(f'M-11 {h*.62} Q{w*.07} {h*.65} {w*.12} {h*.59}','none',GOLD,3)
        a+=f'<g transform="translate({w if flip else 0} 0) scale({-1 if flip else 1} 1)">{c}</g>'
    return a

def wreath(x,y,r):
    a=ellipse(0,2,r*.9,r*.95,'none','#254b3e',r*.30)
    for i in range(38):
        ang=i*math.tau/38; xx=math.cos(ang)*r*.88;yy=math.sin(ang)*r*.88
        a+=f'<ellipse cx="{xx:.2f}" cy="{yy:.2f}" rx="{r*.20}" ry="{r*.095}" fill="{["#5d7a58","#3b6651","#84a17a"][i%3]}" transform="rotate({i*360/38+35} {xx} {yy})"/>'
        if i%5==0:a+=circle(xx,yy,r*.065,RED)
    a+=path(f'M0 {-r*.81} Q{-r*.7} {-r*1.48} {-r*.52} {-r*.57}L0 {-r*.72}Q{r*.7} {-r*1.48} {r*.52} {-r*.57}Z',RED,INK,1)
    a+=path(f'M-2 {-r*.73}l{-r*.27} {r*.46}l{r*.15} -3l{r*.13} 7L3 {-r*.73}l{r*.25} {r*.48}l4 -9l8 2L4 {-r*.73}',RED)
    return group(a,x,y)

def garland(x,y,w):
    a=''; pts=[]
    for i in range(int(w/5)+1):
        xx=i*5; yy=10+14*math.sin(math.pi*xx/(w/3))**2; pts.append((xx,yy))
    a+=path('M'+'L'.join(f'{xx} {yy}' for xx,yy in pts),'none','#254f40',7)
    for i,(xx,yy) in enumerate(pts):
        a+=ellipse(xx,yy-3,7,2.5,['#547e58','#74956c','#3b6952'][i%3],extra=f'transform="rotate({35 if i%2 else -35} {xx} {yy-3})"')
        if i%6==1:a+=circle(xx,yy+6,12,'url(#glow)')+circle(xx,yy+6,3,'#ffe3a6')
        if i%9==4:a+=circle(xx-3,yy-3,2.8,RED)+circle(xx+2,yy-1,2.6,'#cc7770')
    return group(a,x,y)

def shelf(w,h,seed=1):
    r=random.Random(seed); a=rect(4,5,w-4,h-4,'#6b4a36',3,INK,2)+rect(11,11,w-18,h-18,'#463a30',3)
    for row in range(3):
        top=12+row*(h-22)/3; bottom=12+(row+1)*(h-22)/3; xx=15
        while xx<w-16:
            bw=r.randrange(8,17); bh=r.uniform((bottom-top)*.45,(bottom-top)*.83)
            bw=min(bw,w-14-xx)
            if bw<4:break
            co=r.choice(['#a7785b','#c9aa70','#6c8a7b','#81927a','#d4c5a5','#a86b62','#8a7b6d'])
            a+=rect(xx,bottom-bh-3,bw,bh,co,1,INK,.8)+line(xx+2,bottom-bh+3,xx+bw-2,bottom-bh+3,'#ead6a9',.8)+line(xx+2,bottom-8,xx+bw-2,bottom-8,'#ead6a9',.8)
            xx+=bw+2
        a+=rect(8,bottom-2,w-16,6,'url(#woodtop)',1)
    a+=rect(0,0,w,9,'url(#woodtop)',3,INK,2)+rect(0,h-5,w,8,'url(#wooddark)',2,INK,1.5)
    return a

def sconce(x,y):
    a=circle(0,0,60,'url(#glow)')+rect(-5,-20,10,8,'#70573e',2)+path('M0 -12V1Q-1 12 -13 12','none','#74593e',3)
    a+=path('M-17 -4H-5L4 15H-26Z','#ffe0a0','#917047',1.5)+ellipse(-11,15,15,3,'#f1cb85',INK,1.2)
    return group(a,x,y)

def gift(x,y,w,h,c):
    a=rect(0,0,w,h,c,3,INK,1.6)+rect(-2,-4,w+4,9,c,2,INK,1.5)+rect(w*.43,-4,w*.14,h+4,'#dfc595',1)+rect(0,h*.42,w,4,'#dfc595')
    a+=path(f'M{w*.5} -4q{-w*.42} -20 {-w*.24} -5q{w*.10} 5 {w*.24} 5q{w*.42} -20 {w*.24} -5q{-w*.1} 5 {-w*.24} 5','none','#e7cf9c',2.8)
    return group(a,x,y)

def tree(x,y,h):
    a=ellipse(0,h*.03,h*.27,h*.08,'url(#shadow)')+rect(-h*.08,-h*.06,h*.16,h*.10,'#80583e',4,INK,2)
    for i in range(5):
        bottom=-h*.04-i*h*.15; half=h*(.30-i*.048); top=bottom-h*.38
        a+=path(f'M0 {top} Q{-half*.42} {bottom-h*.12} {-half} {bottom} Q{-half*.5} {bottom+h*.07} 0 {bottom+h*.02}Q{half*.5} {bottom+h*.07} {half} {bottom}Q{half*.42} {bottom-h*.12} 0 {top}Z',['#385d46','#4d7456','#5c805e','#73926a','#8ba482'][i],INK,1.6)
        if i<4:
            a+=path(f'M{-half*.75} {bottom-h*.035} Q0 {bottom+h*.065} {half*.75} {bottom-h*.035}','none',GOLD,1.9)
            for j in range(4):
                xx=half*(-.72+j*.48); yy=bottom-h*.035+math.sin(j*math.pi/3)*h*.04
                a+=circle(xx,yy,h*.035,'url(#glow)')+circle(xx,yy,h*.014, '#fce3a0' if j%2==0 else RED)
    a+=star(0,-h*.98,h*.072)
    a+=gift(-h*.32,-h*.06,h*.17,h*.14,RED)+gift(h*.17,-h*.07,h*.16,h*.13,'#799078')
    return group(a,x,y)

def rug(w,h,colour='#71897a'):
    a=ellipse(w/2,h*.52,w*.51,h*.50,'url(#shadow)')+rect(4,4,w-8,h-8,colour,15,'#d8c39b',3)+rect(11,11,w-22,h-22,'none',10,'#e4d5b6',1.3)
    a+=rect(19,19,w-38,h-38,'none',9,'#d7bc89',1.5,extra='stroke-dasharray="3 4"')
    for xx in range(14,int(w-8),12):
        a+=line(xx,2,xx,7,'#d9c7a0',1.1)+line(xx,h-7,xx,h-2,'#d9c7a0',1.1)
    for xx in [28,w-28]:
        for yy in [28,h-28]:a+=path(f'M{xx} {yy-6}l6 6l-6 6l-6 -6Z','#e8d6b0')
    return a

def shell(name,cols,rows):
    w=cols*100;h=(rows+2)*100;floorY=295; r=random.Random(34 if name=='cafe' else 19)
    a=rect(0,0,w,h,'url(#floor)')
    # Continuous floor, not square repeating tiles; gentle irregular floor boards.
    for iy,yy in enumerate(range(floorY,h,43)):
        xx=-r.randint(50,220)
        while xx<w:
            length=r.randint(190,390); shade=r.choice(['#e3bf92','#ab7c57','#b18a60','#f1d1a3','#a87550'])
            a+=rect(xx,yy,length,43,shade,0,extra='opacity=".13"')+line(xx,yy+2,xx,yy+42,'#73533d',1.1,extra='opacity=".35"')
            a+=woodgrain(max(0,xx),yy,min(length,w-max(0,xx)),43,iy*1000+xx);xx+=length
        a+=line(0,yy,w,yy,'#79553d',1.2,extra='opacity=".28"')
    # Architectural wall and dado.
    a+=rect(0,0,w,300,'url(#wall)')+rect(0,0,w,16,'url(#wooddark)')+rect(0,14,w,4,'#cba57b')
    for xx in range(44,w,69):a+=line(xx,19,xx,236,'#957553',.8,extra='opacity=".13"')
    a+=rect(0,225,w,73,'#507568')+rect(0,226,w,6,'#91a28b')
    for xx in range(5,w,105):a+=rect(xx,239,95,47,'#5f8270',4,'#375b4f',2)+rect(xx+7,245,81,35,'none',3,'#8ea68e',1)
    a+=rect(0,288,w,14,'url(#wooddark)')+rect(0,288,w,3,'#b28e6b')+rect(0,300,w,12,'#493327',0,extra='opacity=".16"')
    if name=='cafe':
        for i,xx in enumerate([135,745,1355]):
            a+=group(winter_window(325,179,101+i),xx,28)
            a+=group(shelf(145,172,11+i),xx+365,112)
            a+=sconce(xx-60,153)
        # The sign, menu and winter dressing occupy only back wall tiles.
        a+=rect(18,38,100,75,'#533d30',8,'#b89b70',3)+rect(25,45,86,61,'#355548',4)
        a+='<text x="68" y="68" text-anchor="middle" font-family="Georgia,serif" font-size="16" fill="#f5dfb0">STUDY</text><text x="68" y="89" text-anchor="middle" font-family="Georgia,serif" font-size="17" fill="#f5dfb0">CAFÉ</text>'
        a+=wreath(650,84,31)+wreath(1255,84,31)+tree(1880,286,191)
        # Entry runner and table carpets are flat decorative floor artwork.
        a+=group(rug(230,118,'#8a8e77'),885, h-145)
        # Carpet islands are floor decoration only. No new blocked cells.
        for cx in [3,9,15]:
            for cy in [2,5]:
                a+=group(rug(268,277,'#829386' if cx!=9 else '#9b9878'),cx*100-134,(cy+2)*100-88)
    else:
        a+=group(winter_window(500,180,301),250,27)
        a+=group(shelf(145,194,31),63,89)+sconce(222,160)+wreath(804,98,28)+tree(897,286,190)
        # Built-in wall details only, not owned furniture. The floor stays open.
        a+=rect(271,218,456,22,'url(#woodtop)',5,INK,2)
        a+=ellipse(500,260,285,155,'url(#glow)',extra='opacity=".3"')
        # Decorative inlaid border and large warm pool of window light.
        a+=rect(106,327,w-212,h-455,'none',9,'#d7bc91',3,extra='opacity=".55"')
        a+=rect(119,340,w-238,h-481,'none',7,'#855f45',1,extra='opacity=".35"')
        a+=ellipse(w*.48,555,320,285,'url(#glow)',extra='opacity=".32"')
    a+=garland(0,8,w)
    # Side walls stay within the blocked outer columns; no new floor obstacles.
    for xx in [0,w-28]:a+=rect(xx,0,28,h,'url(#wooddark)')+rect(xx+3,18,3,h-31,'#b58b61')
    a+=rect(0,h-23,w,23,'url(#wooddark)')+rect(0,h-23,w,4,'#ba9773')
    # The entrance is at the original door/entrance coordinates.
    dx=400 if name=='home' else 900; dw=100 if name=='home' else 200
    a+=rect(dx,h-95,dw,95,'#a27d5b',3)+rect(dx+9,h-81,dw-18,65,'#6e8876',7,'#d9c39a',2)+rect(dx+14,h-76,dw-28,55,'none',5,'#d9c39a',1)
    a+=rect(dx,h-10,dw,10,'url(#woodtop)')
    save('scene-'+name,w,h,a,cols*128,(rows+2)*128)

# Small props, drawn in a consistent soft illustrated style.
def cup(x,y,s=1):
    a=ellipse(0,9,15,5,'#e5d6b6',INK,.8)+path('M-10 -11H9L7 6Q0 11 -7 6Z','url(#cream)',INK,1.2)+ellipse(0,-11,10,3,'#a47852',INK,1)+path('M9 -9Q20 -11 15 -1Q12 2 8 0','none',INK,1.7)
    return group(a,x,y,s)
def notebook(x,y,s=1):
    a=path('M-19 -10Q-7 -13 0 -6Q8 -13 19 -10L18 9Q8 6 0 12Q-8 6 -18 9Z','#f9edd2',INK,1.2)+line(0,-6,0,11,'#9b7d58',1)
    for i in range(4):a+=line(-15,-5+i*3,-4,-3+i*3,'#b6a17c',.8)+line(4,-3+i*3,15,-5+i*3,'#b6a17c',.8)
    return group(a,x,y,s)
def lamp(x,y,s=1):
    a=ellipse(0,-8,45,43,'url(#glow)')+ellipse(0,12,12,4,'#9e7449',INK,1)+line(0,8,0,-20,'#856447',3)+path('M-9 -26Q0 -31 9 -26L19 -4Q0 2 -19 -4Z','#f7d59b','#927047',1.2)+path('M-8 -24L-11 -5M8 -24L11 -5','none','#fff2cc',1.4)
    return group(a,x,y,s)
def plant(x,y,s=1):
    a=ellipse(0,15,19,5,'url(#shadow)')+path('M-16 -3H16L12 19Q0 25 -12 19Z','#c38f72',INK,1.5)+ellipse(0,-3,16,5,'#77614b',INK,1.2)
    for i in range(7):
        ang=-1.2+i*.4; xx=math.sin(ang)*27; yy=-17-math.cos(ang)*23
        a+=path(f'M0 0Q{xx*.1} {yy*.7} {xx} {yy}','none','#476b4f',1.4)+f'<ellipse cx="{xx:.2f}" cy="{yy:.2f}" rx="8" ry="16" fill="{["#719571","#537e5e","#91a987"][i%3]}" stroke="#47684e" stroke-width=".7" transform="rotate({ang*57.3} {xx} {yy})"/>'
    return group(a,x,y,s)
def table(w=200,h=126,kind='cafe'):
    a=ellipse(w/2,h-14,w*.49,18,'url(#shadow)')
    for xx in [18,w-27]:a+=rect(xx,h-48,9,36,'url(#wooddark)',3,INK,1.5)+rect(xx+2,h-46,2,30,'#b8946b')
    a+=rect(7,29,w-14,h-53,'url(#wooddark)',15,INK,2.4)+rect(7,22,w-14,h-53,'url(#woodtop)',15,INK,2.4)
    a+=rect(13,27,w-26,h-63,'none',11,'#eed1a5',1.1)+woodgrain(18,30,w-36,h-68,3)
    if kind=='cafe':a+=lamp(w*.5,48,.68)+notebook(w*.24,50,.65)+cup(w*.77,50,.72)
    else:
        a+=notebook(w*.33,47,.9)+lamp(w*.84,48,.72)+cup(w*.6,48,.65)
    return a

def chair(facing,c='#829885'):
    a=ellipse(50,88,40,11,'url(#shadow)')
    for xx in [20,73]:a+=rect(xx,68,7,24,'url(#wooddark)',2,INK,1.2)
    # Back/front seat orientations preserve a low foreground back so cats remain visible.
    if facing=='down':
        a+=rect(17,7,66,37,c,12,INK,2)+rect(22,12,56,24,'none',9,'#c1cbb0',1.4)
        a+=rect(13,38,74,44,'url(#wooddark)',12,INK,2)+rect(16,36,68,40,c,11,INK,1.8)
    elif facing=='up':
        a+=rect(13,38,74,41,'url(#wooddark)',12,INK,2)+rect(17,36,66,32,c,9,INK,1.5)
        a+=rect(15,67,70,23,c,9,INK,2)+rect(22,73,56,10,'none',5,'#c4cbb0',1.2)
    else:
        a+=rect(16,28,66,48,c,12,INK,2)+rect(14 if facing=='right' else 65,15,22,65,c,9,INK,2)
        a+=rect(24,34,53,34,'none',10,'#c4cbb0',1.3)
    a+=line(16,45,16,73,'#a68158',5)+line(84,45,84,73,'#a68158',5)
    return a

def counter():
    w=600;h=145
    a=ellipse(w/2,130,w*.49,14,'url(#shadow)')+rect(7,35,w-14,98,'url(#wooddark)',10,INK,3)
    for x in range(23,w-30,72):a+=rect(x,68,60,49,'#947052',5,'#5d4635',2)+rect(x+5,73,50,39,'none',4,'#b48b61',1)
    a+=rect(0,25,w,47,'url(#woodtop)',10,INK,2.5)+line(10,66,w-10,66,'#e5ba85',2)
    # Espresso machine and cups.
    a+=rect(32,7,73,52,'#697d76',6,INK,2)+rect(40,14,57,23,'#b9c3b5',4,INK,1.4)+circle(48,20,3,GOLD)+circle(58,20,3,RED)+rect(55,33,22,9,'#493f36',2)+cup(66,52,.65)
    a+=rect(145,5,110,55,'url(#glass)',5,INK,2)+rect(150,37,100,4,'#9c7855',1)
    for x in [168,191,215,237]:a+=ellipse(x,30,9,5,'#c49865',INK,1)+path(f'M{x-5} 28l10 3','none','#ead7ad',1)
    for x in [170,202,235]:a+=path(f'M{x-9} 52l2 -11h14l3 11Z','#c58768',INK,1)+ellipse(x,41,8,2,'#f0d3ad')
    a+=cup(298,48,1.0)+cup(329,48,.85)+plant(403,45,.65)
    a+=rect(474,12,64,44,'#56685e',5,INK,2)+rect(481,18,50,19,'#c3d4bf',2,INK,1)+rect(488,42,35,5,'#b8a78a',1)
    return a

# Furniture catalogue: new art in exactly the original footprint widths.
FURN={'desk-study':(2,1),'chair-cushion':(1,1),'plant-potted':(1,1),'bookshelf-tall':(1,1),'lamp-reading':(1,1),'rug-round':(2,2),'bed-cozy':(2,2),'cat-tree':(1,2)}
def furniture(id):
    if id=='desk-study':return 200,130,table(200,130,'desk')
    if id=='chair-cushion':return 100,100,chair('down')
    if id=='plant-potted':return 100,115,plant(50,85,1.5)
    if id=='bookshelf-tall':return 100,182,group(shelf(84,168,55),8,7)
    if id=='lamp-reading':return 100,158,group(ellipse(50,140,27,8,'url(#shadow)')+ellipse(50,139,23,7,'url(#woodtop)',INK,1.5)+line(50,135,50,43,'#8f6a47',5)+circle(50,40,46,'url(#glow)')+path('M31 23Q50 16 69 23L83 58Q50 65 17 58Z','#efd6a2',INK,2)+line(39,23,34,59,'#fff3d3',1.5)+line(61,23,66,59,'#fff3d3',1.5))
    if id=='rug-round':
        a=ellipse(100,100,96,84,'#819b89','#d8c8a2',4)+ellipse(100,100,85,73,'none','#e6d9bb',2)+ellipse(100,100,72,61,'none','#b9c9a8',1.8,extra='stroke-dasharray="4 5"')
        a+=path('M100 71L125 100L100 129L75 100Z','#cdd8bd')+path('M100 83L114 100L100 117L86 100Z','#7f9884')
        return 200,200,a
    if id=='bed-cozy':
        a=ellipse(100,186,89,12,'url(#shadow)')+rect(12,12,176,183,'url(#wooddark)',16,INK,2)+rect(18,24,164,160,'url(#cream)',13,INK,2)+rect(26,30,70,43,'#f5e6ca',11,INK,1.2)+rect(104,30,70,43,'#f5e6ca',11,INK,1.2)
        a+=rect(19,78,162,102,'url(#cloth)',12,INK,1.7)
        for x in range(35,180,24):a+=line(x,81,x,176,'#d2d6b8',2,extra='opacity=".45"')
        for y in range(94,177,23):a+=line(21,y,179,y,'#d2d6b8',2,extra='opacity=".45"')
        a+=rect(19,76,162,19,'url(#cream)',4,INK,1)+rect(9,178,182,12,'url(#woodtop)',4,INK,1.8)
        return 200,200,a
    if id=='cat-tree':
        a=ellipse(50,187,43,10,'url(#shadow)')+rect(10,177,80,16,'url(#cloth)',7,INK,1.7)+rect(44,56,12,124,'#c6a77c',5,INK,1.4)
        for y in range(62,176,6):a+=line(45,y,55,y,'#916f50',.8)
        a+=ellipse(50,55,34,13,'url(#cream)',INK,2)+ellipse(50,53,26,7,'#9eb39a',INK,1)+rect(13,111,52,40,'url(#cloth)',9,INK,1.7)+path('M27 151V131Q27 113 40 113Q53 113 53 131V151Z','#43594e',INK,1.3)+line(73,61,73,85,'#86684b',1.5)+circle(73,87,7,RED,INK,1.1)
        return 100,200,a
    raise ValueError(id)

def foods():
    a=ellipse(50,82,35,10,'url(#shadow)')+path('M13 49H87L78 78Q50 91 22 78Z','url(#cloth)',INK,2)+ellipse(50,49,37,13,'#f3dec0',INK,2)
    rng=random.Random(27)
    for _ in range(32):
        x=rng.uniform(22,78);y=rng.uniform(39,55)
        if ((x-50)/31)**2+((y-48)/10)**2<=1:a+=ellipse(x,y,4.5,3.2,rng.choice(['#b97f49','#d4a16b','#8d5939']),INK,.55)
    a+=circle(50,69,4,'#f6e4c7')+circle(43,64,2.3,'#f6e4c7')+circle(57,64,2.3,'#f6e4c7')
    save('food-kibble-crunchy',100,100,a,128,128)
    a=ellipse(50,76,36,8,'url(#shadow)')+path('M13 51Q39 17 67 48L88 31L85 66L66 56Q38 89 13 51Z','#87a9b0',INK,2.5)+path('M37 32L52 18L59 37','url(#cream)',INK,1.5)+path('M37 68L54 76L55 63','#6f9095',INK,1.2)+circle(25,49,3,DARK)+path('M36 40Q44 51 36 61M47 36Q57 51 47 65','none','#c4d8d4',1.8)
    save('food-fish-snack',100,100,a,128,128)
    a=ellipse(50,81,39,9,'url(#shadow)')+ellipse(50,77,40,8,'#b5c5af',INK,1.2)+path('M22 41H78V73Q50 83 22 73Z','#d2a16b',INK,1.8)+rect(23,54,54,7,'#efd3c0',1)+path('M22 39Q50 24 78 39V48Q70 56 62 49Q52 58 45 50Q33 57 22 48Z','#f9e5d1',INK,1.5)+path('M50 23Q31 10 36 32Q45 48 50 49Q55 48 64 32Q69 10 50 23Z',RED,INK,1.5)+path('M50 23l-7 -8l10 3l8 -5l-6 9','#648c68',INK,1)
    save('food-cake-strawberry',100,100,a,128,128)

# Cat sprites. Original vector drawing, four directions, eight frames, six coat
# patterns and four iris colors. Same order/layers/anchor semantics as existing code.
COATS={'ginger':('#dca06b','#f6d7a4','#b46f42'),'black':('#4b4d52','#828789','#303438'),'white':('#f1e9da','#fff9ec','#c0ae98'),'grey':('#9ba5a6','#dbe0d8','#65757a'),'calico':('#eee2c9','#fff1d7','#b98356'),'tabby':('#ab9276','#ead2ad','#77604a')}
EYES={'amber':'#a76e36','green':'#64845c','blue':'#5c8eaa','hazel':'#9a8b4e'}

def pose(row,col):
    facing=['down','left','right','up'][row]; sit=col>=6; walk=2<=col<=5
    bob=([0,-2,0,-2][col-2] if walk else (-1 if col==1 else 0))
    return facing,sit,walk,bob

def cat_body(coat,eyes,row,col):
    base,light,stripe=COATS[coat]; facing,sit,walk,bob=pose(row,col);side=facing in ('left','right'); back=facing=='up'
    # feet touch y=120; broad upright cat silhouette with expressive face.
    a=ellipse(64,119,37,7,'url(#shadow)')
    hx=64+(11 if side else 0);hy=62 if sit else 54; by=92 if sit else 90;hy+=bob;by+=bob
    tail=path(f'M{43 if side else 40} {by+12}Q10 {by+13} 15 {by-8}Q18 {by-26} 28 {by-18}Q33 {by-13} 25 {by-7}Q21 {by+2} 43 {by+3}Z',base,INK,2.2)
    if coat in ('ginger','tabby'):tail+=path(f'M17 {by-14}q5 0 9 4M19 {by-2}q4 -1 7 -4','none',stripe,3)
    a+=tail
    a+=ellipse(64,by,29 if sit else 25,25 if sit else 28,base,INK,2.5)
    if not back:a+=ellipse(66 if side else 64,by+5,17,20,light)
    for i,xx in enumerate([47,81]):
        off=([0,3,0,-3][col-2] if walk else 0)*(1 if i==0 else -1)
        a+=ellipse(xx,115+off*.45,12,5.2,light if not back else base,INK,1.6)
        a+=line(xx-3,117+off*.45,xx-3,119+off*.45,stripe,.85)
    if not back:
        for xx in [45,83]:a+=ellipse(xx,by+8,8,13,base,INK,1.4)
    # Head + ears with a softly rounded, rather than pixelated, contour.
    if side:
        a+=path(f'M{hx-29} {hy-15}L{hx-28} {hy-42}Q{hx-26} {hy-46} {hx-6} {hy-28}Q{hx+4} {hy-30} {hx+10} {hy-26}L{hx+24} {hy-44}Q{hx+31} {hy-45} {hx+28} {hy-9}Q{hx+43} {hy+2} {hx+33} {hy+21}Q{hx+11} {hy+35} {hx-19} {hy+22}Q{hx-37} {hy+16} {hx-29} {hy-15}Z',base,INK,2.5)
        a+=path(f'M{hx-25} {hy-35}l15 13l-14 4Z','#d69b8a')+path(f'M{hx+23} {hy-36}l-10 14l13 4Z','#d69b8a')
    else:
        a+=path(f'M{hx-32} {hy-15}L{hx-31} {hy-42}Q{hx-30} {hy-47} {hx-10} {hy-28}Q{hx} {hy-32} {hx+10} {hy-28}L{hx+30} {hy-45}Q{hx+34} {hy-46} {hx+32} {hy-15}Q{hx+42} {hy+4} {hx+28} {hy+19}Q{hx} {hy+35} {hx-28} {hy+19}Q{hx-42} {hy+4} {hx-32} {hy-15}Z',base,INK,2.5)
        a+=path(f'M{hx-27} {hy-36}l13 14l-14 4Z','#d69b8a')+path(f'M{hx+27} {hy-36}l-13 14l14 4Z','#d69b8a')
    # Fur patterns, no recolored pixel art.
    if coat in ('ginger','tabby'):
        for xx in [-12,0,12]:a+=path(f'M{hx+xx} {hy-26}q-2 9 0 12','none',stripe,3.7)
        for sign in [-1,1]:
            for yy in [-8,0]:a+=path(f'M{hx+sign*32} {hy+yy}l{-sign*8} 3','none',stripe,2.7)
    elif coat=='calico':
        a+=path(f'M{hx-30} {hy-16}l1 -23l19 16q15 11 -2 23q-10 8 -19 0Z','#c78a52')+path(f'M{hx+30} {hy-13}q9 15 -3 28q-7 9 -20 8q-11 -12 1 -24Z','#666e6a')
        a+=ellipse(50,by+9,8,11,'#c78a52')
    if back:
        a+=path(f'M{hx-18} {hy+19}Q{hx} {hy+24} {hx+18} {hy+19}','none',stripe,1.6)
    else:
        mx=hx+9 if side else hx
        a+=ellipse(mx,hy+12,22 if side else 26,16,light)
        eyeXs=[hx+10] if side else [hx-16,hx+16]
        blink=col==1 or col==7
        for ex in eyeXs:
            if blink:a+=path(f'M{ex-7} {hy-1}Q{ex} {hy+5} {ex+7} {hy-1}','none',INK,2.5)
            else:
                a+=ellipse(ex,hy-2,7.8,10.5,'#fff2d8',INK,1.3)+ellipse(ex+(2 if side else 0),hy-1,5.5,8,EYES[eyes])+ellipse(ex+(2 if side else 0),hy-1,2.9,7,DARK)+circle(ex-2,hy-5,2.4,'#fff9ec')
        a+=path(f'M{mx-3} {hy+9}Q{mx} {hy+6} {mx+3} {hy+9}L{mx} {hy+13}Z','#a26660',INK,.8)
        a+=path(f'M{mx} {hy+13}v3q-5 5 -9 0M{mx} {hy+16}q5 5 9 0','none',INK,1.4)
        for sign in [-1,1]:
            a+=ellipse(mx+sign*21,hy+10,6,3,'#d99c8b',extra='opacity=".65"')
            a+=path(f'M{mx+sign*22} {hy+12}l{sign*8} -2M{mx+sign*23} {hy+16}l{sign*8} 2','none',INK,.9)
    if facing=='left':a=f'<g transform="translate(128 0) scale(-1 1)">{a}</g>'
    return a

def accessory(id,row,col):
    facing,sit,walk,bob=pose(row,col); side=facing in ('left','right');back=facing=='up';hx=64+(11 if side else 0);hy=(62 if sit else 54)+bob; by=92+bob;a=''
    if id=='scarf-study':
        a=path(f'M{hx-24} {hy+22}Q{hx} {hy+32} {hx+24} {hy+22}L{hx+20} {hy+34}Q{hx} {hy+42} {hx-20} {hy+34}Z', '#6a8f79',INK,1.6)
        if not back:a+=rect(hx+4,hy+32,13,24,'#779984',3,INK,1.2)+line(hx+7,hy+51,hx+7,hy+56,'#e1ce9c',1)+line(hx+12,hy+51,hx+12,hy+56,'#e1ce9c',1)
        a+=path(f'M{hx-17} {hy+29}Q{hx} {hy+37} {hx+18} {hy+29}','none','#c9d3b2',2)
    elif id=='bow-ribbon':
        a=path(f'M{hx} {hy+30}q-20 -14 -21 0q0 16 21 2q20 14 21 -2q-1 -14 -21 0Z',RED,INK,1.6)+circle(hx,hy+31,5,'#ce8172',INK,1)
    elif id=='beanie-cozy':
        a=path(f'M{hx-29} {hy-17}Q{hx-33} {hy-45} {hx} {hy-47}Q{hx+32} {hy-45} {hx+29} {hy-17}Z','#648778',INK,2)+rect(hx-30,hy-24,60,10,'#90ab93',4,INK,1.5)+circle(hx,hy-48,8,'#e6d8b7',INK,1.4)
        for x in range(hx-24,hx+25,8):a+=line(x,hy-22,x,hy-16,'#d5d7b9',1)
    elif id=='glasses-round' and not back:
        if side:a+=circle(hx+10,hy-2,12,'none',INK,2.2)+line(hx-1,hy-3,hx-24,hy-7,INK,2)
        else:a+=circle(hx-16,hy-2,12,'none',INK,2.2)+circle(hx+16,hy-2,12,'none',INK,2.2)+path(f'M{hx-4} {hy-2}q4 -5 8 0','none',INK,2)
    elif id=='cap-graduation':
        a=rect(hx-20,hy-34,40,15,'#414a4a',4,INK,1.5)+path(f'M{hx-35} {hy-36}L{hx} {hy-53}L{hx+35} {hy-36}L{hx} {hy-22}Z','#58605c',INK,2)+path(f'M{hx} {hy-36}L{hx+27} {hy-29}v20','none',GOLD,2)+circle(hx+27,hy-8,3,GOLD)
    elif id=='backpack-mini':
        cx=64 if back else (44 if side else 64)
        a=rect(cx-23,by-13,46,40,'#a77d55',10,INK,2)+rect(cx-19,by-9,38,14,'#d0ad7c',5,INK,1.4)+rect(cx-13,by+9,26,12,'#c6a077',4,INK,1.1)+rect(cx-3,by+2,6,7,'#ddc290',1,INK,.7)
    if facing=='left':a=f'<g transform="translate(128 0) scale(-1 1)">{a}</g>'
    return a

def sheet(name,func):
    # Render each cell independently to prevent bleed between adjacent frames.
    frame=192
    img=Image.new('RGBA',(frame*8,frame*4))
    for row in range(4):
        for col in range(8):img.paste(raster(128,128,func(row,col),frame,frame),(col*frame,row*frame))
    img.save(OUT/f'{name}.png',optimize=True)

def main():
    shell('cafe',20,11);shell('home',10,8)
    save('table-2x1',200,126,table(),256,160)
    save('table',100,126,group(table(),0,0,.5),128,160)
    save('counter-wide',600,145,counter(),768,186)
    for color,fill in {'teal':'#83a291','mustard':'#b1a176','red':'#a97b72','blue':'#839fa4'}.items():
        for facing in ['down','up','left','right']:save(f'chair-{color}-{facing}',100,100,chair(facing,fill),128,128)
    for id,(w,h) in FURN.items():
        aw,ah,a=furniture(id); im=raster(aw,ah,a,w*128,round(ah/aw*w*128));im.save(OUT/f'furniture-{id}.png',optimize=True)
        # Rotated footprint, but upright art for 1x1 objects. For rectangular objects,
        # regenerate a fitted view instead of rotating the wall-facing perspective 90°.
        if w==h:rot=im
        elif id=='desk-study':
            rot=raster(100,200,group(table(200,130,'desk'),0,100,.5)+rect(17,74,66,100,'url(#woodtop)',11,INK,2)+notebook(50,108,.9)+lamp(49,144,.75),128,256)
        else:rot=raster(200,100,group(a,75,0,.5),256,128)
        rot.save(OUT/f'furniture-{id}-r90.png',optimize=True)
    foods()
    for coat in COATS:
        for eyes in EYES:sheet(f'cat-{coat}-{eyes}',lambda r,c:cat_body(coat,eyes,r,c))
    for id in ['beanie-cozy','glasses-round','cap-graduation','scarf-study','bow-ribbon','backpack-mini']:sheet(f'acc-{id}',lambda r,c:accessory(id,r,c))
    # A smooth winter illustration strip for the section header, not a pixel sprite.
    a=rect(0,0,800,140,'none')+path('M0 130Q100 80 220 117T460 100T800 105V140H0Z','#b6c7b9')+path('M0 138Q120 115 220 132T450 120T800 120V140H0Z','#e9e5d6')
    for i,(x,y,s) in enumerate([(85,115,1.5),(180,127,1.05),(300,121,1.6),(615,116,1.65),(730,122,1.3),(780,120,1.8)]):a+=fir(x,y,s,'#567b6b')
    a+=rect(388,61,170,69,'#c5aa85',3,INK,1.4)+path('M372 65L473 17L574 65Z','#a6bcb2',INK,1.5)+path('M371 65L473 17L574 65L558 64L473 27L388 64Z','#f6efe0')
    for x in [407,445,488,526]:a+=rect(x,81,17,27,'#f3dca5',2,INK,1)+line(x+8,82,x+8,107,'#8c7354',1)
    a+=rect(463,95,23,35,'#728977',3,INK,1.4)
    rng=random.Random(8)
    for _ in range(55):a+=circle(rng.randrange(800),rng.randrange(120),rng.choice([1,1.5,2]),'#f7f0de',extra='opacity=".7"')
    save('banner',800,140,a,1200,210)
    print(f'Generated {len(list(OUT.glob("*.png")))} illustrated PNGs in {OUT}')
if __name__=='__main__':main()
