"""Hand-authored scenery kit and placement rules for Emberfall Vale."""
import math
import random
from collections import defaultdict

import numpy as np

rng = random.Random(38921)
rand = rng.uniform
PI = math.pi
s, c = math.sin, math.cos
parts = defaultdict(list)
lights = []
white = (1,1,1)
bright = (1.3,1.2,1.05)
up = np.array([0.,1.,0.])
quad = [0,1,2,0,2,3]
root = np.zeros(3)
basis = np.eye(3)


def frame(x,y,z,angle=0):
    global root,basis
    root = np.array([x,y,z])
    basis = np.array([[c(angle),0,s(angle)],[0,1,0],[-s(angle),0,c(angle)]])


def place(mat, points, tint=white, uv=None, kind='prop'):
    points = np.reshape(points,(-1,3)) @ basis + root
    parts[mat,kind].append((points, np.broadcast_to(tint, points.shape), uv))


def box(mat,x,y,z,w,h,d,tint=white,kind='prop'):
    p = np.array([[-1,-1,-1],[-1,-1,1],[1,-1,1],[1,-1,-1],[-1,1,-1],[-1,1,1],[1,1,1],[1,1,-1]])*[w/2,h/2,d/2]+[x,y,z]
    sides=np.array([[0,3,2,1],[4,5,6,7],[0,4,7,3],[2,6,5,1],[3,7,6,2],[1,5,4,0]])
    place(mat,p[sides[:,quad]],tint,kind=kind)


def tube(mat,a,b,r1,r2=None,tint=white,n=8,kind='prop'):
    if r2 is None:
        r2=r1
    a,b=np.array(a),np.array(b)
    axis=b-a
    axis=axis/max(.0001,np.linalg.norm(axis))
    side=np.array([axis[2],0,-axis[0]]) if abs(axis[1])<.98 else np.array([1.,0,0])
    side=side/np.linalg.norm(side)
    v=np.cross(axis,side)
    theta=(np.arange(n)+.5)*2*PI/n
    ring=side*np.cos(theta[:,None])+v*np.sin(theta[:,None])
    low,high=a+ring*r1,b+ring*r2
    low2,high2=np.roll(low,-1,axis=0),np.roll(high,-1,axis=0)
    faces=np.stack([low,low2,high2, low,high2,high, low2,low,np.broadcast_to(a,low.shape),
                    high,high2,np.broadcast_to(b,low.shape)],axis=1)
    place(mat,faces,tint,kind=kind)


def pillar(mat,x,y,z,h,r,tip=None,tint=white,n=8,kind='prop'):
    tube(mat,[x,y,z],[x,y+h,z],r,tip,tint,n,kind)


def card(mat,p,h,v,tint=white,kind='prop'):
    pts=np.array([np.subtract(p,h)+v,np.add(p,h)+v,np.add(p,h)-v,np.subtract(p,h)-v])
    place(mat,pts[quad],tint,np.array([[0,0],[1,0],[1,1],[0,1]])[quad],kind)


def banner(team,x,y,z,w,h):
    tube('gold',[x-w*.65,y,z],[x+w*.65,y,z],.085)
    for dx in [-.65*w,.65*w]:
        pillar('gold',x+dx,y-.19,z,.38,.19,.09)
    card(team+'_cloth',[x,y-h*.5,z],[w*.5,0,0],[0,h*.5,0],bright)
    for dx in [-.46*w,.46*w]:
        pillar('gold',x+dx,y-h-.69,z,.7,.04,.16)


def lamp(x,y,z,blue=False,scale=1):
    for k,h,r,t,m in [(0,.3,.85,.67,'darkstone'),(.3,.22,.52,.45,'gold'),(.52,1.5,.42,.29,'metal'),
                      (2,.21,.65,.64,'gold'),(2.21,.57,.49,.95,'metal'),(2.77,.16,1,1,'gold')]:
        pillar(m,x,y+k*scale,z,h*scale,r*scale,t*scale)
    tint=(.34,1.25,1.8) if blue else (1.85,.64,.12)
    for i in range(5):
        a=2*PI*i/5
        tube('plain',[x+.42*scale*c(a),y+2.9*scale,z+.42*scale*s(a)],
             [x+.6*scale*c(a),y+rand(3.55,4.35)*scale,z+.6*scale*s(a)],.36*scale,.012,tint,5,'flame')
    pillar('plain',x,y+2.87*scale,z,1.9*scale,.62*scale,.02,(1.,1.4,1.8) if blue else (1.8,1.24,.32),6,'flame')
    lights.append((np.array([x,y+3.46*scale,z])@basis+root).tolist())


def column(x,y,z,h,team,scale=1):
    for k,d,a,b,m in [(0,.085,1.3,1.28,'darkstone'),(.084,.06,1.32,.93,team+'_stone'),
                      (.14,.024,.98,.98,'gold'),(.161,.646,.90,.70,'plaster' if team=='blue' else 'timber'),
                      (.8,.03,.87,.9,'gold'),(.83,.11,.86,1.3,team+'_stone'),(.94,.06,1.42,1.44,'metal')]:
        pillar(m,x,y+k*h,z,d*h,a*scale,b*scale,n=8)


def arch(team,y,z,width,height,radius,depth):
    # Faceted vaulted stonework with a brass keystone.
    for i in range(13):
        a,b=i*PI/13+.004,(i+1)*PI/13-.004
        points=[]
        for level in [z-depth,z]:
            for t,r in [(a,0),(b,0),(b,radius),(a,radius)]:
                points.append([(width+r)*c(t),y+(height+r)*s(t),level])
        sides=np.array([[0,1,2,3],[7,6,5,4],[0,4,5,1],[2,6,7,3],[3,7,4,0],[1,5,6,2]])
        mat='gold' if i in (0,6,12) else team+'_stone'
        place(mat,np.array(points)[sides[:,quad]],bright if i%2==0 else white)


def entrance(team,base,z,outer):
    h=10.4 if outer else 11
    for side in (-1,1):
        column(side*10.8,base,z,h,team,2)
        banner(team,side*(13 if outer else 14.2),base+h+.45,z-(3.93 if outer else 1.6),4.6,7.9)
        lamp(side*9.15,base,z-3.1,team=='blue',1.22)
        box('metal',side*13.4,base+11.5,z,8,1.1,3.8)
        box('gold',side*13.4,base+11.08,z,8.3,.24,4)
        if outer:
            for k in range(3):
                box(team+'_stone',side*(10.3+3*k),base+12.93,z,1.7,2,2.4)
    arch(team,base+7.86,z+1,9.3,3.64,1.25,2.1)
    box('metal',0,base+13.04,z,21,.58,2.6)
    box('gold',0,base+13.42,z,22,.24,2.75)
    if not outer:
        for i in range(-8,9):
            box('metal',i*1.13,base+5.9,z+.35,.25,11,.4,kind='gate')
            pillar('gold',i*1.13,base+.14,z+.35,1.13,.03,.27,kind='gate')
        for k in (1.3,6.6,10.65):
            box('gold',0,base+k,z+.35,19.5,.26,.54,kind='gate')


def sanctum(team,x,y,z):
    blue=team=='blue'
    frame(x,y,z,0 if blue else PI)
    # Radiating stone inlay, low enough to cross in either direction.
    for i,(r,h,m) in enumerate([(6.4,.046,'metal'),(6.13,.068,'gold'),(5.89,.083,team+'_stone'),(4.32,.10,'gold'),
                                 (4.11,.124,'metal'),(3.54,.145,team+'_floor'),(2.28,.157,'gold'),(2.12,.17,'darkstone')]):
        pillar(m,0,.526 if r<4.4 else .06,0,h,r,n=24)
    for i in range(12):
        a=i*PI/6
        pillar('gold',5.45*c(a),.17,5.45*s(a),.032,.26,n=4)
    for side in [-1,1]:
        column(side*6.7,0,2.2,13,team,1.6)
        lamp(side*5.7,0,-1.7,blue,1.07)
        banner(team,side*9.55,10.8,3.8,3.9,7.6)
        box('gold',side*7.2,13.3,2.26,6,.45,3)
    arch(team,9.3,3.67,6.3,3.64,1.32,2.1)
    # Layered spines behind the banner recess.
    for i in range(-4,5):
        h=10-abs(i)*.88
        box('metal',i*1.21,h*.5,4.8,1.15,h,1)
        pillar('gold',i*1.21,h,4.8,1.2,.72,.01,n=4)
        box('gold',i*1.21,h*.5,4.21,.15,h*.96,.14)
    banner(team,0,11.38,4,3.8,6.65)


def boulder(x,y,z,r,h,tint=white):
    n=7
    a=np.arange(n)*2*PI/n
    radius=np.array([rand(.75,1.2)*r for i in a])
    ring=np.column_stack([np.cos(a)*radius,np.array([rand(-.08,.08)*h for i in a]),np.sin(a)*radius])
    prev=ring+[x,y-.45*h,z]
    for dx,dy,dz,k in [(.05,.46,0,.91),(-.08,.87,.03,.67),(.03,1,-.03,.22),(.04,1.01,0,0)]:
        layer=ring*k+[x+dx*r,y+h*dy,z+dz*r]
        place('rock',np.stack([prev,layer,np.roll(layer,-1,axis=0),np.roll(prev,-1,axis=0)],axis=1)[:,quad],tint)
        prev=layer


def crown(p,r,h,tint):
    x,y,z=p
    for i in range(10):
        a=i*2.4
        dx,dz=c(a),s(a)
        k=.67 if i<7 else .24
        center=(x+r*k*dx,y+h*rand(-.22,.44),z+r*k*dz)
        card('leaf',center,[r*.78*dz,0,-r*.78*dx],[r*.23*dx,h*rand(.62,.95),r*.23*dz],tint,'leaves')
    for i in [-1,1]:
        card('leaf',p,[r*1.35,0,0],[0,h*.56*i,r*1.29],tint,'leaves')


def tree(x,y,z,h,arid):
    frame(x,y,z,rand(0,6.28))
    trunk=(.78,.71,.67)
    top=.61 if arid else .58
    a,b=rand(-.08,.08),rand(-.08,.08)
    knee=np.array([a,.33,b])*h
    fork=np.array([a-.05,top,b+.033])*h
    tube('timber',[0,-.18*h,0],knee,h*.104,h*.057,trunk,7)
    tube('timber',knee,fork,h*.06,h*.031,trunk,7)
    for i in range(5):
        d=i*1.256
        tube('timber',[0,h*.13,0],[h*.18*c(d),-.032*h,h*.18*s(d)],h*.054,.06,trunk,5)
    tint=rng.choice([(.37,.65,.89),(.5,.75,.9),(.45,.83,.68),(.62,.86,.98),(.96,.75,.59)]) if not arid else (1.25,.78,.42)
    for j in range(4 if arid else 5):
        a=j*2.4
        end=fork+h*np.array([(.29 if arid else .21)*c(a),rand(.02,.2),(.29 if arid else .21)*s(a)])
        elbow=(fork+end)*.5-[0,h*.076,0]
        tube('timber',fork if j%2 else knee,elbow,h*.034,h*.024,trunk,6)
        tube('timber',elbow,end,h*.026,h*.009,trunk,6)
        if not arid or j%3:
            crown(end,h*rand(.18,.26),h*(.084 if arid else .18),np.multiply(tint,rand(.82,1.12)))
    if not arid:
        crown(fork+[0,h*.28,0],h*.29,h*.21,np.multiply(tint,1.19))


def wagon(x,z,angle,ground):
    # Align the axle plane with the four wheel contacts on the rolling hills.
    frame(x,ground(x,z)-.13,z,angle)
    sample=np.array([[a,0,b] for a in (-2.6,2.6) for b in (-2.06,2.06)])
    heights=np.array([ground(p[0],p[2]) for p in (sample@basis+root)])
    basis[0,1]=np.mean(heights*sample[:,0])/2.6**2
    basis[2,1]=np.mean(heights*sample[:,2])/2.06**2
    root[1]=heights.mean()-.12
    for side in (-1,1):
        for dz in (-2.06,2.06):
            for i in range(12):
                a,b=i*PI/6,(i+1)*PI/6
                def rim(t):
                    return [side*2.6,1.71+1.67*c(t),dz+1.67*s(t)]
                tube('metal',rim(a),rim(b),.21,n=6)
                if i%2==0:
                    tube('timber',[side*2.6,1.71,dz],rim(a),.12)
            tube('gold',[side*2.26,1.71,dz],[side*2.94,1.71,dz],.48,.41)
            tube('metal',[side*2.1,1.71,dz],[0,1.71,dz],.25)
        box('timber',side*1.65,2.5,0,.62,1.26,6.63)
        for k in [-2,0,2]:
            box('gold',side*1.65,2.5,k,.68,1.33,.23)
    box('timber',0,1.95,0,4,.65,6)
    # Tapered bombards with a recessed dark bore and brass reinforcing hoops.
    def barrel(t):
        return [0,3.79+.24*t,t]
    tube('metal',barrel(-2.87),barrel(4.7),1.31,.86,n=12)
    for t in [-2.9,-2.14,-.6,1.6,4.4]:
        tube('gold',barrel(t),barrel(t+.36),1.31-.056*t,n=12)
    tube('plain',barrel(4.73),barrel(4.81),.73,.69,(.08,.06,.09),n=12)
    tube('metal',barrel(-3.23),barrel(-2.87),.62,.87,n=10)
    for sign in (-1,1):
        tube('gold',[sign*1.78,3.8,0],[sign*1.29,3.62,0],.36,.52)
        box('timber',sign*1.67,3.19,0,.6,.83,1.56)


def supplies(x,y,z,angle):
    frame(x,y,z,angle)
    for dx,dz,h in [(0,0,0),(2.35,.2,0),(1.15,0,2.19)]:
        box('timber',dx,h+1.03,dz,2,2,2)
        for a in [-.94,.94]:
            for b in [-.94,.94]:
                box('metal',dx+a,h+1.06,dz+b,.22,2.16,.22)
                box('timber',dx,h+1.08+a,dz+b,2.25,.21,.26,bright)
            tube('timber',[dx-.9,h+.19,dz+1.05*a],[dx+.9,h+1.88,dz+1.05*a],.154,tint=bright,n=4)


def scenery(ground):
    # Mirror the orientation of the two ends of the valley, varying architecture.
    for team,k,y,z in [('blue',1,52,270),('red',-1,45.6,258)]:
        blue=k==1
        frame(20,y,z*k,0 if blue else PI)
        entrance(team,0,0,False)
        for side in (-1,1):
            for i in (19,29,36):
                column(side*i,0,-.5,15,team,1.42)
            banner(team,side*25,14.4,-1.26,5.4,10.5)
            lamp(side*24,0,-3.3,blue,1.04)
        frame(20,18 if blue else 15,144*k,0 if blue else PI)
        entrance(team,0,0,True)
        for j in range(8):
            d=155+11.8*j
            if 200<d<235:
                continue
            floor=(18 if blue else 15)+min(1,(d-144)/60)*(24.65 if blue else 20.9)
            frame(20,floor,k*d,0 if blue else PI)
            for dx in (-9.3,9.3):
                column(dx,0,0,10.8,team,.8)
                lamp(dx*.908,0,-1,blue,.83)
            arch(team,7.36,0,9.13,3.2,.67,.67)
        for j in [209,236]:
            frame(20,42.65 if blue else 35.9,j*k,0 if blue else PI)
            for side in (-1,1):
                lamp(side*14,0,0,blue,.95)
                banner(team,side*15.3,8.16,1.5,2.34,4.46)
        for side in (-1,1):
            u,v=20+27*side,(z+6)*k
            supplies(u,y,v,0 if blue else PI)
            supplies(20+34*side,y,(z+45)*k,side*.44)
        for x,v in [(-116,213),(146,255)]:
            v*=k
            frame(x,ground(x,v)-4,v)
            pillar(team+'_stone',0,0,0,30,7.8,6.4,n=10)
            pillar('gold',0,28,0,1,7.7,n=10)
            pillar('darkstone',0,29,0,3.6,8,n=10)
            pillar(team+'_roof',0,32.5,0,15,10,.5,n=10)
            pillar('gold',0,47,0,3,.75,.02)
    sanctum('blue',-1.32,52,320.42)
    sanctum('red',46.17,45.6,-303.49)
    for x,y,z in [(-70.85,13.23,97.51),(101.21,14.75,100.09),(-80.29,6.84,-80.31),(126.34,16.52,-109.55)]:
        blue=z>0
        frame(x,y,z,0 if blue else PI)
        for side in (-1,1):
            column(5*side,0,-10,7.7,'blue' if blue else 'red',1.07)
            lamp(7*side,0,-11,blue,.7)
        box('metal',0,7.72,-10,13,.44,2.4)
        box('gold',0,7.95,-10,13.4,.18,2.5)
        supplies(x-6,y,z+3,.22)

    for x,z,d in [(-33,74,3.46),(61,42,2.72),(100,70,3.45),(-49,-54,-.58),(58,-66,.34),(110,-75,-.38)]:
        wagon(x,z,d,ground)
        supplies(x+5,ground(x+5,z+4)-.2,z+4,d+.34)
    for i in range(230):
        x,z=rand(-146,183),rand(-293,306)
        if abs(x-20)<(70 if abs(z)>126 else 38) or any(abs(x-u)<17 and abs(z-v)<19 for u,v in
            [(-71,98),(101,100),(-80,-80),(126,-110),(-75,195),(93,-191)]):
            continue
        tree(x,ground(x,z),z,rand(10,31) if z>0 else rand(6,16),z<0)
    for x,z in [(-19,18),(45,81),(-7,106),(72,22),(-49,53),(-56,44),(51,-27),(-19,-18),(32,-98)]:
        tree(x,ground(x,z),z,rand(12,21),z<0)
    for i in range(500):
        x,z=rand(-172,206),rand(-318,334)
        frame(0,0,0)
        if abs(x-20)<(76 if abs(z)>125 else 32):
            continue
        r=rand(3,10) if abs(x-20)>138 else rand(.42,1.41)
        boulder(x,ground(x,z)-r*.19,z,r,r*rand(.53,1.4),(.89,.92,.89) if z>0 else (1.28,.77,.48))
    for j in range(270):
        x,z=rand(-127,147),rand(-112,128)
        if abs(x-20)<12:
            continue
        frame(x,ground(x,z),z,rand(0,6.28))
        if z>0:
            crown([0,.6,0],rand(.65,1.45),.8,(.52,.83,.52))
        else:
            for i in range(10):
                t=i*2.4
                place('plain',[[.19*s(t),0,-.19*c(t)],[-.19*s(t),0,.19*c(t)],[c(t)*.77,rand(.49,1.47),s(t)*.77]],
                      rng.choice([(.63,.61,.27),(.51,.58,.23),(.86,.64,.27)]))
    return parts,lights
