from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'appstore-assets'
PHONE = Image.open(OUT / 'iPhone/01-home.png').convert('RGB')
ICON = Image.open(OUT / 'Bindex-1024.png').convert('RGBA')
# Bindex light palette from apps/mobile/src/theme/tokens.ts.
PAPER=(247,248,245); INK=(25,45,38); ACCENT=(24,101,78)
DIM=(86,100,95); HERO=(232,239,235); SPROUT=(200,217,207); RULE=(222,223,217)
FONT='/System/Library/Fonts/Supplemental/Arial.ttf'
def font(size,bold=False):
    return ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf' if bold else FONT,size)
def fit(im,box):
    im=im.copy(); im.thumbnail(box,Image.Resampling.LANCZOS); return im
def artwork_icon(box):
    # Match the rounded background in bindex-mark.svg; retain the white logo.
    icon=ICON.copy()
    scale=4
    mask=Image.new('L',(icon.width*scale,icon.height*scale),0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0,0,mask.width-1,mask.height-1),
        radius=mask.width/4,fill=255,
    )
    mask=mask.resize(icon.size,Image.Resampling.LANCZOS)
    icon.putalpha(ImageChops.multiply(icon.getchannel('A'),mask))
    return fit(icon,box)
def phone_card(canvas,x,y,w,h):
    d=ImageDraw.Draw(canvas); d.rounded_rectangle((x,y,x+w,y+h),radius=90,fill=RULE,outline=DIM,width=7)
    screen=fit(PHONE,(w-44,h-44)); sx=x+(w-screen.width)//2; sy=y+(h-screen.height)//2
    mask=Image.new('L',screen.size); ImageDraw.Draw(mask).rounded_rectangle((0,0,*screen.size),radius=62,fill=255); canvas.paste(screen,(sx,sy),mask)
def render_header():
    w,h=5244,2950; im=Image.new('RGB',(w,h),PAPER); glow=Image.new('RGBA',(w,h)); ImageDraw.Draw(glow).ellipse((2400,-700,5800,2900),fill=HERO+(90,)); ImageDraw.Draw(glow).ellipse((3100,700,5500,3000),fill=SPROUT+(45,)); im=Image.alpha_composite(im.convert('RGBA'),glow.filter(ImageFilter.GaussianBlur(220))).convert('RGB'); d=ImageDraw.Draw(im)
    d.rounded_rectangle((310,260,375,325),radius=24,fill=ACCENT); d.text((420,235),'BINDEX',font=font(68,True),fill=INK)
    d.text((310,790),'Know what’s',font=font(230,True),fill=INK); d.text((310,1050),'in every bin.',font=font(230,True),fill=ACCENT)
    d.text((325,1470),'Your home inventory, organized by room.',font=font(88),fill=DIM); d.text((325,1630),'Find stored things fast with Bindex.',font=font(72),fill=DIM)
    im.paste(artwork_icon((570,570)),(325,1990),artwork_icon((570,570))); phone_card(im,3350,260,1132,2420); im.save(OUT/'Header.png')
def render_search():
    w,h=3840,2560; im=Image.new('RGB',(w,h),PAPER); glow=Image.new('RGBA',(w,h)); ImageDraw.Draw(glow).ellipse((1900,-500,4200,2300),fill=HERO+(70,)); ImageDraw.Draw(glow).ellipse((2700,850,4000,2600),fill=SPROUT+(40,)); im=Image.alpha_composite(im.convert('RGBA'),glow.filter(ImageFilter.GaussianBlur(180)).convert('RGBA')).convert('RGB'); d=ImageDraw.Draw(im); d.rounded_rectangle((210,170,265,225),radius=22,fill=ACCENT); d.text((300,148),'BINDEX',font=font(55,True),fill=INK)
    d.text((205,540),'Find it when',font=font(165,True),fill=INK); d.text((205,730),'you need it.',font=font(165,True),fill=ACCENT)
    d.text((215,1015),'Search across every room and container.',font=font(62),fill=DIM); d.text((215,1125),'Keep your home inventory close.',font=font(58),fill=DIM)
    im.paste(artwork_icon((300,300)),(205,1270),artwork_icon((300,300))); phone_card(im,2590,300,900,1880); im.save(OUT/'Search Results.png')
def export_rgb():
    im=Image.open(OUT/'iPhone/01-home.png').convert('RGB'); im.save(OUT/'iPhone-6.3-inch/01-home.png')
render_header(); render_search(); export_rgb()
