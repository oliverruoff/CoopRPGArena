"""Bake Suncrest's original terrain and chart. Run with numpy, scipy and Pillow.
The server and client read exactly the same centimetre height samples. Buildings
are footprints, so neither simulation nor camera collision needs render meshes.
"""
from pathlib import Path
import gzip
import json

import numpy as np
from scipy import ndimage as ndi
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "client/public/suncrest"
OUT.mkdir(exist_ok=True)
DATA = ROOT / "server/app/game_data"
RNG = np.random.default_rng(4137)
bases = [
    dict(id="stables", name="Stables", x=-130, z=205, grave=[-99, 220], pickup=[-150, 185]),
    dict(id="farm", name="Farm", x=130, z=-205, grave=[99, -220], pickup=[150, -226]),
    dict(id="mill", name="Sawmill", x=-258, z=-48, grave=[-252, -16], pickup=[-278, -71]),
    dict(id="mine", name="Gold Mine", x=258, z=48, grave=[252, 16], pickup=[278, 25]),
    dict(id="forge", name="Forge", x=0, z=0, grave=[-20, 20], pickup=[-20, -16]),
]
bridges = [[0, 76*s, 14, 56, 4] for s in (-1, 1)]
boxes = []
for b in bases:
    x, z = b["x"], b["z"]
    bx = x + (24 if x == 0 else np.sign(x).item()*26)
    boxes += [[bx, z, 18, 26, 13], [bx, z + (25 if x else -23), 12, 12, 8]]
for side in [-1, 1]:
    x = -165*side
    boxes.append([x, 382*side, 48, 4, 12])
    for s in (-1, 1):
        boxes += [[x+s*22, 361*side, 4, 42, 10], [x+s*16, 342*side, 16, 5, 11],
                  [x+s*12, 342*side, 8, 10, 17], [x+s*21, 379*side, 10, 10, 16],
                  [x+s*21, 342*side, 10, 10, 16]]

roads = [
    [[-165,362],[-165,315],[-151,289],[-125,272],[-117,253],[-130,205]],
    [[-130,205],[-108,182],[-76,177],[-38,141],[-10,131],[0,116],[0,0]],
    [[-151,289],[-206,261],[-218,208],[-207,173],[-225,122],[-267,78],[-239,20],[-258,-48]],
    [[-130,205],[-139,189],[-168,189],[-177,181],[-207,173]],
    [[-117,253],[-79,238],[-20,220],[66,226],[157,188],[203,125],[258,48]],
    [[-38,141],[15,153],[74,148],[125,122],[149,92],[215,70],[258,48]],
    [[-258,-48],[-232,-39],[-210,-8],[-172,36],[-159,73],[-130,118],[-76,177]],
]
roads += [[[-x,-z] for x,z in path] for path in roads]
layout = dict(starts=dict(blue=[-165,362],red=[165,-362]), bases=bases, boxes=boxes,
              bridges=bridges, roads=roads)

def blend(a,b,t):
    return a+(b-a)*t

def smooth(a,b,t):
    k = np.clip((t-a)/(b-a),0,1)
    return k*k*(3-2*k)

def noise(n, shape=(481,481)):
    a = RNG.standard_normal((n,n))
    return ndi.zoom(a, np.array(shape)/n, order=3)

z,x=np.mgrid[-480:481:2,-480:481:2]
d = np.hypot
r = d(x,z)
peaks = noise(10)*9 + noise(20)*4 + noise(40)*1.5 + noise(75)*.6
h = 20 + peaks*.66 + .7*noise(100)
# Sandstone escarpments, a high forest shelf with a steep inner bluff,
# then a pair of rolling passes and a quarry cut into the east ridge.
rim = d(x*1.13,z) + 10*noise(12) + 5*noise(30)
h += smooth(356,475,rim)*(119 + 2.4*peaks + 5*noise(65))
h += 53*smooth(180,82,d((x+267)*1.05, z+48)+peaks*.44)
h -= 16*smooth(150,65,d(x-255,z-45)+peaks*.45)
h = np.maximum(3,h)
cliff = smooth(-224,-185,x+peaks*.51)*smooth(-135,-167,x)*smooth(103,36,abs(z+53))
h -= cliff*29
h += smooth(58,33,d(x-334, (z-55)*.56)+peaks*.36)*51
for s in (-1,1):
    h += smooth(73,24,d((x-77*s)*.56,z-278*s)+peaks)*27
    h=blend(h,37,smooth(94,41,d(x+165*s,z-361*s)))
    h=blend(h,22,smooth(91,47,d(x+130*s,z-205*s)))
h=blend(h,68,smooth(92,47,d(x+258,z+48)))
h=blend(h,5,smooth(90,47,d(x-258,z-48)))
# Island and an asymmetric lake with two fords and a tidal inlet.
shore = d(x*.72,z) + noise(18)*5 + noise(50)*1.6
shore=np.minimum(shore,85+d((x-146)*.43,z+14+9*np.sin(x*.038))*.54)
h=blend(-5+noise(43), h, smooth(88,144,shore))
h=blend(h,4,smooth(66,46,d(x*.91,z)+noise(53)*1.8))
h=blend(h,4,smooth(27,11,abs(x))*smooth(21,8,abs(abs(z)-106)))
for s in [-1,1]:
    h=blend(h,4,smooth(20,7,d(x*1.35,z-48*s)))
# Shape a continuous rideable grade down each pass, even across steep shelves.
tracks=Image.new("L",(481,481))
pen=ImageDraw.Draw(tracks)
for path in roads:
    pen.line([(int(240+x/2),int(240+z/2)) for x,z in path],fill=1)
dist=ndi.distance_transform_edt(1-np.asarray(tracks))*2
grade=ndi.gaussian_filter(h,6)
h=blend(h,grade,smooth(22,5,dist)*smooth(107,138,r)*smooth(46,66,d(x+258,z+48)))
# Ensure a smooth ridge climb along each designated pass.
for path in roads:
    pts=[]
    for a,b in zip(np.array(path)[:-1], np.array(path)[1:]):
        pts.extend(np.linspace(a,b,int(np.linalg.norm(a-b))+1,endpoint=False))
    px,pz=np.array(pts).T
    py=ndi.map_coordinates(h,[240+pz/2,240+px/2],order=1)
    if py.max()<=40:
        continue
    heights=ndi.gaussian_filter1d(py,13,mode="nearest")
    for i in range(0,len(px),3):
        if px[i]>-125 or abs(pz[i])>170:
            continue
        a,b = round(px[i]/2)+240,round(pz[i]/2)+240
        sl = np.s_[b-10:b+11,a-10:a+11]
        h[sl] = blend(h[sl],heights[i],smooth(19,3,d(x[sl]-px[i],z[sl]-pz[i]))*.33)
h=blend(h,68,smooth(64,47,d(x+258,z+48)))
h=blend(h,5,smooth(76,47,d(x-258,z-48)))
h=blend(h,22,smooth(66,47,d(x+130,z-205)))
h=blend(h,22,smooth(66,47,d(x-130,z+205)))
h=blend(h,37,smooth(57,41,d(abs(x)-165,abs(z)-361))*(x*z<0))
h=blend(h,4,smooth(63,47,r))
h=blend(h,4,smooth(20,8,abs(x))*smooth(15,4,abs(abs(z)-104)))
h=blend(h,4,smooth(15,8,abs(x))*smooth(10,4,abs(abs(z)-48)))
# Ease the entire exit lane onto both shores. Moving straight off the
# deck in either direction must not require a detour around a steep lip.
approach=4+np.where(z>0,15,20)*smooth(104,158,abs(z))
h=blend(h,approach,smooth(29,10,abs(x))*smooth(96,102,abs(z))*smooth(190,154,abs(z)))
# The two paths east of the lake cross a shallow, rideable ford.
h=blend(h,np.maximum(-.28,h),smooth(18,6,dist)*smooth(138,162,x))
h=np.round(h,2)
raw=(h*100).round().astype("<i2").tobytes()
(DATA / "suncrest.bin").write_bytes(raw)

# Small islands of solid rock form cover beside the roads. Decorative flora
# is deliberately soft so a hidden branch cannot trap a moving rider.
dz,dx = np.gradient(h,2)
grade = d(dx,dz)
clear = np.full_like(h,500)
for b in bases:
    clear=np.minimum(clear,d(x-b["x"],z-b["z"])-40)
for s in (-1,1):
    clear=np.minimum(clear,d(x+165*s,z-361*s)-46)
rocks=[]
for i,j in RNG.integers(30,450,(3500,2)):
    if h[i,j]<4 or h[i,j]>77 or clear[i,j]<4 or grade[i,j]>.48 or not 11<dist[i,j]<32:
        continue
    bx,bz=int(x[i,j]),int(z[i,j])
    if any(d(bx-a,bz-b)<29 for a,b,*_ in rocks):
        continue
    rocks.append([bx,bz,*map(int,RNG.integers([4,4,3],[10,10,7]))])
    if len(rocks)==56: break
boxes.extend(rocks)
(DATA / "suncrest.json").write_text(json.dumps(layout, separators=(",", ":"))+"\n")

# Cast elliptical crowns onto the turf in the sun's direction. Using the
# same samples as the tree instances keeps shadow placement deterministic.
forest=noise(18)+noise(68)*.48
shade=Image.new("L",(961,961))
brush=ImageDraw.Draw(shade)
trees=[]
for i,j in RNG.integers(7,474,(13500,2)):
    if (h[i,j]<1.4 or h[i,j]>120 or dist[i,j]<10 or grade[i,j]>.88 or clear[i,j]<-3
            or forest[i,j]<.34-RNG.random()*.32 and rim[i,j]<355):
        continue
    px,pz=int(x[i,j]),int(z[i,j])
    size=round(RNG.uniform(7,17),1)
    if clear[i,j]<14: size*=.76
    pine=bool(h[i,j]>42 or RNG.random()<.30)
    trees.append([px,pz,round(size,1),int(pine),int(RNG.integers(0,100))])
    u,v=px+480,pz+480
    a=size*(.18 if pine else .31)
    brush.line([(u,v),(u+size*.46,v-size*.31)],fill=124,width=2)
    for k in (.35,.5):
        cx,cz=u+k*size,v-k*.71*size
        brush.ellipse((cx-a,cz-a,cx+a,cz+a),fill=int(RNG.integers(154,246)))
    clear[i-2:i+3,j-2:j+3]=-100
for bx,bz,w,l,alt in boxes:
    for t in np.arange(0,alt,1):
        cx,cz=480+bx+t*.59,480+bz-t*.42
        brush.rectangle((cx-w/2,cz-l/2,cx+w/2,cz+l/2),fill=235)
for b in bases:
    u,v=b["x"]+480,b["z"]+480
    brush.ellipse((u-2,v-2,u+2,v+2),fill=225)
    brush.line([(u,v),(u+6,v-3)],fill=200,width=2)
    u,v=np.array(b["grave"])+480
    brush.ellipse((u-4,v-4,u+4,v+4),fill=165)
layout["rocks"]=rocks
layout["trees"]=trees
(OUT/"basin.bin").write_bytes(gzip.compress(raw+json.dumps(layout,separators=(",",":")).encode(),mtime=0))

# Multi-scale turf and erosion, painted onto world coordinates for the shader.
shape=(961,961)
zoom=lambda v: ndi.zoom(v,np.array(shape)/481,order=1)
fine=lambda n:noise(n,shape)
alt=zoom(h)
veins=fine(90)+fine(250)*.56
gravel=fine(460)
heat=np.clip(.44+fine(12)*.21+veins*.066-zoom(z)*.00067,0,1)
def mix(a,b,f):
    return blend(np.asarray(a),np.asarray(b),f[...,None])
grass=mix([64,118,66],[190,169,66],heat)
grass=mix(grass,[43,85,58],smooth(.45,2,zoom(forest))*.55)
stone=mix([99,86,83],[180,164,132],np.clip(.5+fine(49)*.13+veins*.13,0,1))
grass=mix(grass,stone,smooth(.4,.96,zoom(grade)+veins*.065))
grass=mix(grass,[206,184,127],smooth(4,-.8,alt+veins*.38))
grass=mix(grass,[232,227,202],smooth(95,154,alt+veins*3))
path=zoom(dist)+veins*.56+gravel*.28
churn=1-smooth(3,8.5,path)
for b in bases:
    churn=np.maximum(churn,smooth(15,4,zoom(d(x-b["x"],z-b["z"]))+veins*.92))
for s in [-1,1]:
    churn=np.maximum(churn,smooth(20,14,zoom(abs(x+s*165))+veins*.4)*smooth(22,16,zoom(abs(z-s*361))))
soil=mix([169,123,78],[210,168,113],np.clip(.63+veins*.14+gravel*.11,0,1))
soil*=1-.14*smooth(1.7,.0,abs(zoom(dist)-2.5)+gravel*.2)[...,None]
turf=mix(grass,soil,churn)
shade=ndi.gaussian_filter(np.asarray(shade).astype(float),.8)/255
turf*=1+(veins*.038+gravel*.035+fine(840)*.028)[...,None]
turf*=1-shade[...,None]*np.array([.63,.51,.28])
# Terrain normal lighting is applied in the renderer; the map gets relief here.
def raster(c):
    return Image.fromarray(np.uint8(np.clip(c,0,255)))
raster(turf).save(OUT/"albedo.webp",quality=89)
depth=np.uint8(np.clip(alt*16+128,0,255))
Image.fromarray(depth).save(OUT/"water.png")
relief=np.clip((.8+.55*dx-.34*dz)/(1+grade**2)**.5,0,1)
chart=turf*(.54+.54*zoom(relief)[...,None])
chart=mix(chart,[47,149,163],smooth(1,-.35,alt))
chart=mix(chart,[21,72,104],smooth(0,-6,alt))
chart=mix(chart,[255,224,153],(1-smooth(2,5,path))*(alt>0)*.62)
chart=mix(chart,[31,39,44],zoom(smooth(350,523,rim))*.69)
im=raster(chart[::-1])
brush=ImageDraw.Draw(im,"RGBA")
for px,pz,size,pine,k in sorted(trees,key=lambda a:-a[1]):
    u,v=480+px,480-pz
    a=size*.27
    brush.polygon([(u-a,v+1),(u,v-2*a),(u+a,v+1)],fill=(24,59,48,147))
    brush.line([(u-a,v),(u,v-2*a)],fill=(218,222,127,99))
for bx,bz,w,l,alt in boxes[:-len(rocks)]+bridges:
    u,v=bx+480,480-bz
    brush.rectangle((u-w/2,v-l/2,u+w/2,v+l/2),fill="#8c6240" if alt<7 else "#533832",outline="#d5aa72")
    brush.line([(u,v-l/2),(u,v+l/2)],fill="#eece87")
im.resize((960,960)).save(OUT/"chart.webp",quality=91)
print(f"{len(trees)} trees, {len(rocks)} rock outcrops")
