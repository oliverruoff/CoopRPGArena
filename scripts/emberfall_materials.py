"""Source for the valley's tileable game materials. All coordinates in UV space."""
import math
from io import BytesIO

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import map_coordinates

N = 512
V, U = np.mgrid[0:N, 0:N] / N
rng = np.random.default_rng(8233)


def noise(n, m=None):
    m = m or n
    return map_coordinates(rng.normal(size=(n, m)), (V*n, U*m), order=3, mode='grid-wrap')


def rgb(hex_code):
    return np.array(tuple(bytes.fromhex(hex_code)), dtype=float)


def surface(tone, gain, hue=0):
    return Image.fromarray(np.clip(rgb(tone)*gain[..., None] + np.asarray(hue)[..., None]*[1,.32,-.8], 0, 255).astype('uint8'))


def masonry(tone, style):
    roof = style == 'roof'
    floor = style == 'floor'
    cols, rows = (8, 10) if roof else (4, 4) if floor else (3, 6)
    grit = noise(32)*.65 + noise(103)*.27 + noise(236)*.14
    u = U*cols + grit*.011 + noise(9)*.01
    v = V*rows + grit*.019 + noise(7)*.018
    # Stagger the joints, scallop the slate, chip each corner separately.
    row = np.floor(v)
    u += row*.5
    x = abs(u % 1-.5)
    if roof:
        v -= .61*x*x
        u += (np.floor(v)-row)*.5
        x = abs(u % 1-.5)
    y = v % 1
    d = np.minimum((.5-x)*rows/cols, .5-abs(y-.5))
    d -= np.maximum(0,(x*2+abs(y-.5)*2)-1.78)*.42
    block = rng.normal(size=(rows,cols))[np.floor(v).astype(int)%rows, np.floor(u).astype(int)%cols]
    value = 1.02+block*.067+noise(10)*.048+grit*.042
    value *= .56+.44*np.clip((d-.016)*24,0,1)
    value += (.23*(y>.48)-.07)*np.exp(-abs(d-.078)*26)
    value += (.24 if roof else .06)*(y-.52)
    if roof:
        value -= np.exp(-y*7)*.4
    return surface(tone, value, noise(6)*4+block*4)


def scatter(tone, grass):
    cover = noise(5)*.084 + noise(15)*.058 + noise(33)*.049 + noise(87)*.034 + noise(202)*.032
    img = surface(tone, cover+1, 5*noise(4)+noise(14)*3)
    draw = ImageDraw.Draw(img, 'RGBA')
    for _ in range(2600 if grass else 860):
        a,b = rng.integers(0,N,2)
        r = rng.uniform(1,5)
        strength = rng.uniform(.72,1.3)
        tint = tuple(np.clip(rgb(tone)*strength+[9,2,0],0,255).astype(int))+(160,)
        if grass:
            draw.polygon([(a-r,b+1),(a+r,b-1),(a+2*r,b-r),(a,b)],fill=tint)
        else:
            draw.ellipse((a-r,b-.5*r,a+r,b+.5*r),fill=tint)
            draw.line((a-.6*r,b-.4*r,a+.32*r,b-.6*r),fill=(255,214,129,85))
    return img


def fronds():
    img = Image.new("RGBA",(N,N),(127,142,58,0))
    draw = ImageDraw.Draw(img)
    for i in range(600):
        a = rng.uniform(-math.pi,math.pi)
        r = rng.random()**.68
        x = 256+194*r*math.cos(a)
        y = 257+179*r*math.sin(a)
        angle = rng.normal(a,.7)
        w,h = rng.uniform(18,54),rng.uniform(9,24)
        dx,dy = math.cos(angle),math.sin(angle)
        color = rng.uniform(.78,1.08)*(.82+.19*i/600+.18*(1-y/N))
        def leaf(s,t):
            return x+dx*w*s-dy*h*t, y+dy*w*s+dx*h*t
        for sign in (-1,1):
            tint=tuple(np.clip(rgb('b8d962')*color*(1+.08*sign),0,255).astype(int))
            draw.polygon([leaf(-.68,0),leaf(.2,sign),leaf(.6,.7*sign),leaf(1.11,0)],fill=tint)
    return img


def generate():
    for key,tone in [('blue_stone','909bb3'),('red_stone','c17c58'),('darkstone','615868'),
                     ('blue_floor','9394a2'),('red_floor','b8805d'),('blue_roof','2e66af'),('red_roof','9e3540')]:
        yield key,masonry(tone,key.split('_')[-1])
    yield 'grass',scatter('80a648',True)
    yield 'sand',scatter('cd8044',False)
    yield 'road',scatter('c69a68',False)
    yield 'leaf',fronds()
    grain = noise(8,41)*.072 + noise(14,122)*.10 + noise(32,222)*.048
    grain += .04*np.sin(170*U+8*noise(3))
    yield 'timber',surface('88523b',1.0+grain+noise(5)*.11)
    yield 'rock',surface('918886',1+.09*noise(5)+.048*noise(14)+.041*noise(34)+.031*noise(103)
                         -.09*(np.sin(93*V+1.66*noise(4))>.72),noise(7)*3)
    grain = noise(30)*.014+noise(127)*.017
    for name,color in [('plaster','ffdfac'),('metal','455167'),('gold','f3b04f'),('plain','ffffff')]:
        yield name,surface(color,1+grain+.038*noise(5))
    for name in ('blue','red'):
        ink = '#114795' if name=='blue' else '#ac1d36'
        img = Image.new('RGB',(N,N),ink)
        draw = ImageDraw.Draw(img)
        for width,margin in [(12,7),(4,29)]:
            draw.rectangle((margin,margin,511-margin,511-margin),outline='#fcd177',width=width)
        if name=='blue':
            draw.polygon([(256,54),(304,191),(436,254),(304,314),(256,458),(208,314),(76,254),(208,191)],fill='#fff9dc')
            draw.polygon([(256,178),(292,254),(256,334),(220,254)],fill=ink)
        else:
            for y in (98,239):
                draw.polygon([(93,y+100),(256,y),(419,y+100),(419,y+186),(256,y+86),(93,y+186)],fill='#fff8e4')
        yield name+'_cloth',img


def streams():
    for key,img in generate():
        out = BytesIO()
        img.save(out,'PNG' if img.mode=='RGBA' else 'JPEG',quality=94)
        yield key,out.getvalue()
