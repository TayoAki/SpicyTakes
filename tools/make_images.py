import cairocffi as cairo, math, numpy as np
from PIL import Image, ImageDraw, ImageFont
OUT="images_v1/"  # v1 placeholder art; the shipping art is the illustrated pack in images/ (masters in art/)
import os; os.makedirs(OUT, exist_ok=True)
def rr(ctx,x,y,w,h,r):
    ctx.new_sub_path(); ctx.arc(x+w-r,y+r,r,-math.pi/2,0); ctx.arc(x+w-r,y+h-r,r,0,math.pi/2)
    ctx.arc(x+r,y+h-r,r,math.pi/2,math.pi); ctx.arc(x+r,y+r,r,math.pi,1.5*math.pi); ctx.close_path()
def ninepatch(name, r, stroke=0):
    size = 2*r+4                       # content size; 4px stretchable middle
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, size+2, size+2)
    c = cairo.Context(s); c.set_source_rgba(1,1,1,1)
    if stroke:
        rr(c,1+stroke/2,1+stroke/2,size-stroke,size-stroke,r-stroke/2); c.set_line_width(stroke); c.stroke()
    else:
        rr(c,1,1,size,size,r); c.fill()
    # 9-patch markers (black, opaque) on 1px border: top/left = stretch region
    c.set_source_rgba(0,0,0,1)
    c.rectangle(1+r,0,size-2*r,1); c.fill()
    c.rectangle(0,1+r,1,size-2*r); c.fill()
    s.write_to_png(OUT+name)
ninepatch("rr16.9.png",16); ninepatch("rr32.9.png",32); ninepatch("pill.9.png",40)
ninepatch("ring_pill.9.png",48,6); ninepatch("ring_card.9.png",40,6); ninepatch("ring_sel.9.png",32,6)
# circle + check
s=cairo.ImageSurface(cairo.FORMAT_ARGB32,256,256); c=cairo.Context(s); c.set_source_rgba(1,1,1,1); c.arc(128,128,127,0,2*math.pi); c.fill(); s.write_to_png(OUT+"circle.png")
s=cairo.ImageSurface(cairo.FORMAT_ARGB32,96,96); c=cairo.Context(s); c.set_source_rgba(1,1,1,1); c.set_line_width(12); c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_join(cairo.LINE_JOIN_ROUND)
c.move_to(22,50); c.line_to(41,68); c.line_to(75,30); c.stroke(); s.write_to_png(OUT+"check.png")
# arrows (chevrons) for steppers
for nm,flip in (("chev_left.png",True),("chev_right.png",False)):
    s=cairo.ImageSurface(cairo.FORMAT_ARGB32,64,64); c=cairo.Context(s); c.set_source_rgba(1,1,1,1); c.set_line_width(9); c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_join(cairo.LINE_JOIN_ROUND)
    pts=[(24,12),(44,32),(24,52)]
    if flip: pts=[(64-x,y) for x,y in pts]
    c.move_to(*pts[0]); [c.line_to(*p) for p in pts[1:]]; c.stroke(); s.write_to_png(OUT+nm)
# background: deep plum with two soft glows (computed once, small then upscaled)
def bg(w,h,path):
    sw,sh=w//4,h//4; y,x=np.mgrid[0:sh,0:sw].astype(np.float32)
    base=np.array([20,11,34],np.float32)
    g1=np.exp(-(((x-sw*0.85)/(sw*0.45))**2+((y-sh*0.1)/(sh*0.6))**2))[...,None]*np.array([90,30,60],np.float32)
    g2=np.exp(-(((x-sw*0.05)/(sw*0.4))**2+((y-sh*1.0)/(sh*0.55))**2))[...,None]*np.array([40,25,90],np.float32)
    img=np.clip(base+g1+g2,0,255).astype(np.uint8)
    Image.fromarray(img).resize((w,h),Image.BICUBIC).save(path,quality=90)
bg(1920,1080,OUT+"bg.jpg")
# channel art (poster icons + splash)
F="fonts/ArchivoBlack-Regular.ttf"; P="fonts/Poppins-Medium.ttf"
def art(w,h,path,splash=False):
    bg(w,h,"/tmp/_bg.jpg"); im=Image.open("/tmp/_bg.jpg").convert("RGB"); d=ImageDraw.Draw(im)
    big=ImageFont.truetype(F,int(h*(0.20 if splash else 0.24)))
    t1,t2="SPICY","TAKES"
    bw=max(d.textlength(t1,font=big),d.textlength(t2,font=big))
    x=(w-bw)/2; y=h*(0.26 if splash else 0.16)
    d.text((x,y),t1,font=big,fill=(255,90,54)); d.text((x,y+big.size*1.02),t2,font=big,fill=(255,255,255))
    sub=ImageFont.truetype(P,int(h*(0.035 if splash else 0.075)))
    msg="the party game where the unpopular opinion wins" if splash else "unpopular opinions party game"
    tw=d.textlength(msg,font=sub); d.text(((w-tw)/2,y+big.size*2.25),msg,font=sub,fill=(185,174,214))
    im.save(path, quality=92) if path.endswith(".jpg") else im.save(path)
art(540,405,OUT+"icon_fhd.png"); art(290,218,OUT+"icon_hd.png")
art(1920,1080,OUT+"splash_fhd.jpg",True); art(1280,720,OUT+"splash_hd.jpg",True)
print("ok")
