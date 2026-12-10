"""Authoring-only: build the existing 192px×192px 4-direction sprite contract.
Source is generated artwork, with original project accessory sheets as references.
Requires Pillow, numpy and scipy. No new runtime dependencies.
Run: python client/scripts/mochi-world-art/painted-companion.py
"""
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import label, binary_dilation, gaussian_filter
from colorsys import rgb_to_hsv, hsv_to_rgb

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / 'sources' / 'painted-companion'
OUT = ROOT.parent.parent / 'public' / 'mochi-world' / 'illustrated'
CELL = 192
COATS = ('ginger','black','white','grey','calico','tabby')
EYES = ('amber','green','blue','hazel')
# Source grid: front, left, right, back. Standing, walking A/B, sitting.
# Eight-frame engine: standing twice, stride A, stand, stride B, stand, sit twice.
ORDER = (0,0,1,0,2,0,3,3)
# Hand-measured from the aligned 192px cells. Eye iris centre(s), not the whole eye.
IRISES = [
 [[(93,75),(126,75)],[(94,75),(128,75)],[(98,75),(129,76)],[(91,75),(124,76)]],
 [[(35,74)],[(32,78)],[(32,77)],[(58,72)]],
 [[(155,76)],[(157,76)],[(156,78)],[(135,72)]],
 [[],[],[],[]],
]
# (head centre x, top y, neck centre x, neck y, backpack centre x/y)
ANCHORS = [
 [(108,24,108,109,66,128),(110,24,110,109,68,128),(113,24,113,109,70,128),(108,24,108,111,66,128)],
 [(53,24,64,103,100,122),(50,24,63,103,102,123),(51,24,63,103,101,123),(77,24,85,103,105,129)],
 [(139,24,128,103,91,122),(141,24,128,103,89,123),(140,24,128,103,90,123),(119,24,108,103,89,129)],
 [(96,24,96,104,96,125),(96,24,96,104,96,125),(96,24,96,104,96,125),(89,24,89,107,89,126)],
]
Y,X=np.mgrid[0:CELL,0:CELL]

def extract(im,r,c):
    crop=im.crop((round(c*im.width/4),round(r*im.height/4),round((c+1)*im.width/4),round((r+1)*im.height/4)))
    arr=np.array(crop); alpha=arr[:,:,3]
    groups,_=label(alpha>40); counts=np.bincount(groups.ravel()); counts[0]=0
    main=groups==counts.argmax(); keep=binary_dilation(main,iterations=2)
    arr[:,:,3]=np.where(keep,alpha,0); arr[arr[:,:,3]==0,:3]=0
    yy,xx=np.where(main)
    cut=Image.fromarray(arr).crop((max(0,xx.min()-3),max(0,yy.min()-3),min(crop.width,xx.max()+4),min(crop.height,yy.max()+4)))
    scale=min(156/cut.height,168/cut.width)
    cut=cut.resize((round(cut.width*scale),round(cut.height*scale)),Image.Resampling.LANCZOS)
    frame=Image.new('RGBA',(CELL,CELL)); frame.alpha_composite(cut,((CELL-cut.width)//2,180-cut.height))
    return frame

def ellipse(cx,cy,rx,ry):
    return np.clip((1-((X-cx)/rx)**2-((Y-cy)/ry)**2)*3,0,1)

def blend(a,b,mask):
    return a*(1-mask[:,:,None])+b*mask[:,:,None]

def variant(frame, r,c,coat,eyes):
    a=np.array(frame).astype(np.float32)/255
    rgb=a[:,:,:3]; alpha=a[:,:,3]; lum=np.sum(rgb*np.array([.299,.587,.114]),axis=2)
    iris=np.maximum.reduce([ellipse(ex,ey,7 if r==0 else 4.7,8.5) for ex,ey in IRISES[r][c]],axis=0) if IRISES[r][c] else np.zeros_like(lum)
    # Preserve natural pink ears and nose, eye whites, irises, pupils, and highlights.
    pink=np.clip((rgb[:,:,0]-rgb[:,:,1]-.075)*6,0,1)*np.clip((rgb[:,:,2]-rgb[:,:,1]+.025)*8,0,1)
    preserve=np.maximum(iris,pink*.8)
    g=lambda v,t: np.clip(v[:,:,None]*np.array(t)[None,None,:],0,1)
    if coat=='black':
        light=np.clip((lum-.25)*.78,0,1); col=g(light,[.93,.96,1.02]);
    elif coat=='white':
        col=g(np.clip(.53+lum*.48,0,1),[1.025,1,.955]);
    elif coat=='grey':
        col=g(np.clip(.05+lum*.83,0,1),[.96,1,1.045]);
    elif coat=='tabby':
        col=g(np.clip((lum-.18)*.93,0,1),[1.19,1,.8]);
    elif coat=='calico':
        hx,hy,nx,ny,bx,by=ANCHORS[r][c]
        cream=g(np.clip(.55+lum*.46,0,1),[1.02,1,.965]); charcoal=g(np.clip((lum-.23)*.78,0,1),[.93,.95,1.02])
        # Consistent head and flank patches, projected for each direction.
        orange=ellipse(hx+(22 if r in (0,2) else -18),55,29,38)
        orange=np.maximum(orange,ellipse(bx+24,143,35,28))
        dark=ellipse(hx+(-24 if r in (0,1,3) else 18),52,27,34)
        dark=np.maximum(dark,ellipse(bx-19,114,27,29))
        col=blend(blend(cream,rgb,gaussian_filter(orange,1.4)),charcoal,gaussian_filter(dark,1.4))
    else: col=rgb
    col=blend(col,rgb,preserve)
    if eyes!='amber':
        # Only recolour the chromatic iris ring. Do not paint over black pupils,
        # eyelashes or catchlights; use a feathered mask on the iris.
        sat=rgb.max(axis=2)-rgb.min(axis=2)
        weight=iris*np.clip((lum-.10)*5,0,1)*np.clip((.82-lum)*6,0,1)*np.clip((sat-.04)*5,0,1)
        tint={'blue':[.64,1.04,1.40],'green':[.69,1.14,.65],'hazel':[.92,1.12,.61]}[eyes]
        col=blend(col,g(np.clip(lum*1.06,0,1),tint),weight)
    a[:,:,:3]=np.clip(col,0,1); a[alpha==0,:3]=0
    return Image.fromarray(np.uint8(np.round(a*255)))

def sheet(frames):
    im=Image.new('RGBA',(CELL*8,CELL*4))
    for r in range(4):
        for c,i in enumerate(ORDER): im.alpha_composite(frames[r,i],(c*CELL,r*CELL))
    return im

def accessory_frame(old, ident,r,c):
    # Use the original direction-specific illustration. Reanchor to the new
    # silhouette instead of stretching the old sheet over the new anatomy.
    col=6 if c==3 else 0
    item=old.crop((col*CELL,r*CELL,(col+1)*CELL,(r+1)*CELL))
    box=item.getbbox(); out=Image.new('RGBA',(CELL,CELL))
    if not box:return out
    item=item.crop(box)
    hx,hy,nx,ny,bx,by=ANCHORS[r][c]
    if ident=='beanie-cozy': w=67; x=hx; y=hy+8
    elif ident=='cap-graduation': w=78; x=hx; y=hy+8
    elif ident=='glasses-round':
        if not IRISES[r][c]:return out
        iris=IRISES[r][c]; x=sum(p[0] for p in iris)/len(iris); y=sum(p[1] for p in iris)/len(iris); w=53 if r==0 else 24
        # Side glasses have their lens at an edge: align the lens to the iris.
        if r==1:x+=5
        if r==2:x-=5
    elif ident=='scarf-study':w=58 if r in (0,3) else 47; x=nx; y=ny+6
    elif ident=='bow-ribbon':w=37 if r in (0,3) else 28; x=nx; y=ny
    elif ident=='backpack-mini':w=48; x=bx; y=by
    else:return out
    h=max(1,round(w*item.height/item.width)); item=item.resize((w,h),Image.Resampling.LANCZOS)
    out.alpha_composite(item,(round(x-w/2),max(0,round(y-h/2))))
    return out

if __name__=='__main__':
    source=Image.open(SOURCE/'ginger-source.png').convert('RGBA')
    frames={(r,c):extract(source,r,c) for r in range(4) for c in range(4)}
    OUT.mkdir(parents=True,exist_ok=True)
    for coat in COATS:
        for eyes in EYES:
            sheet({(r,c):variant(f,r,c,coat,eyes) for (r,c),f in frames.items()}).save(OUT/f'cat-{coat}-{eyes}.png',optimize=True)
    for p in sorted(SOURCE.glob('acc-*.png')):
        ident=p.stem[4:]; old=Image.open(p).convert('RGBA')
        sheet({(r,c):accessory_frame(old,ident,r,c) for r in range(4) for c in range(4)}).save(OUT/p.name,optimize=True)
        # A full-size item-only collectible illustration, independent of the cat.
        row=3 if ident=='backpack-mini' else 0
        icon=old.crop((0,row*CELL,CELL,(row+1)*CELL)); bb=icon.getbbox()
        if bb:
            cut=icon.crop(bb); cut.thumbnail((180,180),Image.Resampling.LANCZOS)
            canvas=Image.new('RGBA',(192,192));canvas.alpha_composite(cut,((192-cut.width)//2,(192-cut.height)//2))
            canvas.save(OUT/f'reward-{ident}.png',optimize=True)
    print('Generated 24 coat/eye sprite sheets, 6 accessory sheets and 6 item icons.')
