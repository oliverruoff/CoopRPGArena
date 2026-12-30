"""Original procedural landscape and server collision bake for Emberfall Vale.

python -m pip install numpy scipy numba
python scripts/bake_emberfall_nav.py

landscape() generates the render and collision surfaces in the same east, up,
north world space. Triangle winding is right-handed. The game server itself
requires only Python's standard library.
"""
from collections import defaultdict
import math
from math import cos, sin, hypot
from pathlib import Path
import struct
import zlib

import numpy as np

LEFT, SOUTH, WIDTH, DEPTH = -192, -352, 416, 720
EMPTY = -32768
HUTS = ((-70.85, 97.51, 13.23), (101.21, 100.09, 14.75),
        (126.34, -109.55, 16.52), (-80.29, -80.31, 6.84))
CEMETERIES = ((-74.79, 195.33, 43.16), (92.51, -190.86, 40.84))


def smooth(x, lo, hi):
    u = min(1., max(0., (x-lo)/(hi-lo)))
    return u*u*(3-2*u)


def mix(a, b, t):
    return a+(b-a)*t


def tunnel(z):
    north = z >= 0
    q = abs(z)
    mouth, shelf, base, end = (18, 42.65, 52, 264) if north else (15, 35.9, 45.6, 258)
    return (mix(mouth, shelf, min(1., max(0., (q-144)/60)))
            + (base-shelf)*min(1., max(0., (q-244)/(end-244))))


def ground(x, z):
    """Walking surface. Inside the aqueduct this returns the lower passage."""
    q = abs(z)
    r = abs(x-20)
    base = 52 if z >= 0 else 45.6
    end = 264 if z >= 0 else 258
    if 144 <= q < 244 and r < 16 or 244 <= q < end and r <= 10:
        return tunnel(z)
    # A saddle in the central grassland with wind-cut swales to either side.
    relief = (2.1*sin(x*.057+sin(z*.045)) + 1.65*cos(z*.062-x*.029)
              + 1.1*sin(z*.079+x*.071) + .42*cos(z*.23+x*.11))
    field = 7.5 + .023*z + 6.5*smooth(q, 45, 136) + relief
    field += 3.8*smooth(r, 54, 138)
    y = mix(field, base, smooth(q, 129+9*sin(x*.08), 253))
    if r < 46 and 112 < q < end:
        apron = (tunnel(z) + 13*smooth(q,144,177)) if q < 244 else mix(
            (42.65 if z>=0 else 35.9)+13, base, (q-244)/(end-244))
        y = mix(y, apron, (1-smooth(r,16,46))*smooth(q,112,144))
    for px, pz, py in HUTS+CEMETERIES:
        if abs(x-px) < 33 and abs(z-pz) < 33:
            y = mix(py, y, smooth(hypot(x-px,z-pz), 15, 32))
    # Craggy ridge lines preserve a high skyline even from the fort towers.
    rim = max(r + 8*sin(z*.047)+4*sin(z*.107), q-198 + 6*cos(x*.075))
    crest = (46 + 18*sin(x*.041+z*.051) + 13*cos(x*.077-z*.044)
             + 10*abs(sin(x*.123+z*.153)) + 8*abs(cos(x*.225-z*.1)))
    y += smooth(rim, 150, 195) * crest
    y += smooth(rim, 189, 262) * (67 + 31*sin(x*.04+z*.033) + 22*cos(x*.084-z*.072))
    return y


def top(x,z):
    return tunnel(z)+13 if abs(x-20) <= 16 and 144 <= abs(z) <= 244 else ground(x,z)


def batches(collision=False):
    out = defaultdict(list)

    def quad(key, a,b,c,d):
        out[key].extend(((a,b,c),(a,c,d)))

    def prism(key, lower, upper):
        # Both outlines run counterclockwise in the x/z plane.
        for i in range(len(lower)):
            quad(key, lower[i-1], upper[i-1], upper[i], lower[i])
        for i in range(2,len(lower)):
            out[key].extend(((lower[0], lower[i-1], lower[i]),
                             (upper[0], upper[i], upper[i-1])))

    def box(key, x,z, bottom, height, width, depth, taper=1):
        def loop(y,s):
            return [(x+u*width*s/2,y,z+v*depth*s/2) for u,v in ((-1,-1),(1,-1),(1,1),(-1,1))]
        prism(key, loop(bottom,1), loop(bottom+height,taper))

    def drum(key,x,z,bottom,height,r,r2=None,n=8):
        def loop(y,radius):
            return [(x+radius*cos(math.tau*(i+.5)/n),y,z+radius*sin(math.tau*(i+.5)/n)) for i in range(n)]
        prism(key, loop(bottom,r),loop(bottom+height,r if r2 is None else r2))

    def ramp(key, x0, x1, z0, z1, y0, y1, depth):
        # Sample the side faces in the same one-unit columns as the deck.
        # A face exactly at x.5 can otherwise block the floor beside it.
        if collision:
            x0, x1 = x0+.1, x1-.1
        def loop(offset):
            return [(x0,y0+offset,z0),(x1,y0+offset,z0),(x1,y1+offset,z1),(x0,y1+offset,z1)]
        a, b = loop(-depth), loop(0)
        prism(key, a if z1>z0 else a[::-1], b if z1>z0 else b[::-1])

    # Sample the valley densely in the playable part and simplify distant peaks.
    xs = [*range(-300,-180,6), *range(-180,220,2), *range(220,341,6)]
    zs = [*range(-450,-330,6), *range(-330,342,2), *range(342,451,6)]
    previous = None
    for z in zs:
        row = []
        for x in xs:
            # Give the meadow trail two shallow bends before the causeway.
            sway = (1-smooth(abs(z),54,130))*(1-smooth(abs(x-20),10,56))
            wx = x + sway*(7*sin(z*.037)-5*cos(z*.052)+.6*sin(z*.18+x*.27))
            row.append((wx,ground(wx,z),z))
        if previous is not None:
            for i in range(len(xs)-1):
                x = (xs[i]+xs[i+1])/2
                q = abs(z-1)
                r = abs(x-20)
                if q < 244 and q > 144 and r < 16:
                    continue
                if max(r, q-198) > 160:
                    key = "rock"
                elif q < 144 and r < 6:
                    key = "road"
                elif 244 < q < 270 and r < 10:
                    key = "blue_floor" if z>0 else "red_floor"
                else:
                    key = "grass" if z+6*sin(x*.057)+5*cos(x*.1) >= 0 else "sand"
                a,b,c,d = previous[i],row[i],row[i+1],previous[i+1]
                if (i+z//2)%2:
                    quad(key,a,b,c,d)
                else:
                    quad(key,b,c,d,a)
        previous = row

    for side in (-1, 1):
        blue = side == 1
        color = "blue" if blue else "red"
        floor, stone, roof = color+"_floor",color+"_stone",color+"_roof"
        base, cz = (52,298) if blue else (45.6,-286)
        mouth = 18 if blue else 15

        # Barrel-vaulted causeway. The wider bay in its upper third holds
        # the sprint rune. Its crown forms a second, independent high road.
        def span(key, x0, x1, a,b,lo,hi):
            def ring(y):
                return [(x0,tunnel(side*a)+y,side*a),(x1,tunnel(side*a)+y,side*a),
                        (x1,tunnel(side*b)+y,side*b),(x0,tunnel(side*b)+y,side*b)][::side]
            prism(key,ring(lo),ring(hi))

        for a,b in ((144,202),(202,204),(204,242),(242,244)):
            span(floor,4,36,a,b,-1,0)
            span(stone,4,36,a,b,11,13)
            width = 16 if 202 <= a < 242 else 10
            for sign in (-1,1):
                x0,x1 = sorted([20+sign*width,20+sign*(17 if width==16 else 16)])
                span(stone,x0,x1,a,b,-1,11)
                for j in range(3):
                    # Stepped voussoirs follow the grade of the floor.
                    u,v = sorted([20+sign*(width-j-1),20+sign*(width-j)])
                    span(stone,u,v,a,b,7.8+1.05*j,11)
                u,v = sorted([20+sign*width,20+sign*(width-.32)])
                span("darkstone",u,v,a,b,.05,.92)
                span("gold",u-.02,v+.02,a,b,.94,1.08)
        for q in (145,159,173,187,201,213,225,241):
            w = 16 if 202 <= q < 242 else 10
            y = tunnel(side*q)
            for sign in (-1,1):
                x = 20+sign*(w-.2)
                box("darkstone",x,side*q,y-.7,9.3,1.8,1.8)
                for h in (1,6.6):
                    box("gold",x,side*q,y+h,.29,2.1,2.1)
            box("timber",20,side*q,y+10.2,.8,w*2,1.55)
            box("gold",20,side*q,y+10.15,.12,w*2,1.62)
        # Fortified road above the arch, with low open parapets and piers.
        for sign in (-1,1):
            x = 20+sign*15
            span(stone,x-.65,x+.65,144,191,13,14)
            for q in range(146,191,5):
                box(stone,x,side*q,tunnel(side*q)+13.45,1.8,1.6,2.25)
            x = 20+sign*13
            drum(stone,x,side*144,mouth-.7,16,3.8,3.15)
            drum("gold",x,side*144,mouth+14.5,.4,3.45)
            drum(roof,x,side*144,mouth+15.3,5.2,3.95,.32)
            drum("gold",x,side*144,mouth+20.4,1.8,.4,.06)
        box("darkstone",20,side*145,mouth+11.5,1.25,28,2.2)
        box("gold",20,side*145,mouth+12.6,.33,28,2.35)
        # The open-air ramp meets the courtyard lip.
        for sign in (-1,1):
            x = 20+sign*10
            ramp("darkstone", x-.55,x+.55,244*side,side*(264 if blue else 258),
                 tunnel(244*side)+1.2,base+1.2,1.65)
            for q in (246,254):
                box("gold",x,q*side,tunnel(q*side)+1.2,.4,1.18,1.1)

        # Stronghold shell: east and west sally ports, an elevated gallery
        # over the main gates and two stairs reaching the gallery from below.
        front, back = cz-28*side, cz+28*side
        box(floor,20,cz,base-.68,.76,88,56)
        box(stone,20,back,base-.6,19.65,88,2)
        for direction in (-1,1):
            box(stone,20+27*direction,front,base-.6,19.65,34,2)
            x = 20+44*direction
            for sign in (-1,1):
                box(stone,x,cz+17*sign,base-.6,19.65,2,22)
                for h, thickness, key in ((0,1.55,"darkstone"),(1.55,.18,"gold"),(12,.6,"timber"),(17,.42,"gold")):
                    box(key,x,cz+17*sign,base+h,thickness,2.4,22)
                box("timber",x,cz+6.6*sign,base,12,2.65,1.55)
            box(stone,x,cz,base+10,9,2,12)
            box("darkstone",x,cz,base+9.6,.9,2.7,14)
            # Sloped access avoids small lips between vertical steps.
            x = 20+direction*37
            ramp(floor,x-3.5,x+3.5,cz+10*side,cz-16*side,base+.09,base+12.6,.68)
            # The shallow timber trim, like the gold treads, is decorative.
            if not collision:
                for dx in (-3.5,3.5):
                    ramp("timber",x+dx-.24,x+dx+.24,cz+10*side,cz-16*side,base+.42,base+12.9,.8)
            for j in range(1,13):
                box("gold",x,cz+side*(10-2*j),base+.088+12.51*j/13,.12,6.45,.18)
            for hx in (18,29,39):
                for wz in (front,back):
                    xx = 20+hx*direction
                    box(stone,xx,wz,base-.2,19.35,2.8,3.8,.72)
                    for h in (1.3,12.7,16.3):
                        box("gold",xx,wz,base+h,.3,2.99,4)
        box(stone,20,front,base+11,8.05,20,2)
        for j in range(4):
            for sign in (-1,1):
                box("darkstone",20+(9.5-j)*sign,front,base+7.5+j,3.6-j,1.05,2.65)
        box("timber",20,front,base+10.98,.9,22.4,3.3)
        box(floor,20,cz-side*21.35,base+11.95,.65,85,10.7)
        box("timber",20,cz-side*16.5,base+12.6,.68,66,.85)
        for x in range(-12,53,4):
            box(stone,x,cz-side*16.5,base+12.6,1.45,.82,.82)
        box("gold",20,cz-side*16.5,base+14.05,.15,65.2,.37)
        for z in (front,back):
            box("darkstone",20,z,base+17.1,1.9,90,3.4)
            box("gold",20,z,base+18.74,.35,91,3.55)
        # Recessed wood roof lining, projecting eaves and high ridgeline.
        for dz in (-21,-9,4,16):
            box("timber",20,cz+dz,base+17.4,1.25,87,1.5)
            for x in (4,36):
                box("gold",x,cz+dz,base+17.1,1.9,1.5,1.8)
        box("timber",20,cz,base+18.7,.58,94,62)
        box("gold",20,cz,base+19.28,.27,95,63)
        for tier in range(3):
            w = 96-tier*11
            d = 64-tier*19
            y = base+19.55+tier*4
            box(roof,20,cz,y,4.1,w,d,.72 if blue else .74)
            box("metal",20,cz,y,.31,w+.12,d+.12)
        box(roof,20,cz,base+31.65,4.35,55,20,.43)
        box("gold",20,cz,base+36,.76,25,9)
        for x in (-24,64):
            for z in (front,back):
                n = 10 if blue else 8
                radius = 8.8 if blue else 9.5
                drum("darkstone",x,z,base-1.6,4.2,radius+1.6,radius,n=n)
                drum(stone,x,z,base+2.6,21,radius,radius-.6,n=n)
                for h in (3,12,19):
                    drum("gold",x,z,base+h,.44,radius+.12,n=n)
                drum("darkstone",x,z,base+23.55,2,radius-.5,radius+1.1,n=n)
                drum("gold",x,z,base+25.55,.52,radius+1.1,n=n)
                drum("plaster",x,z,base+26,4.9,radius-.75,n=n)
                for j in range(n):
                    a = j*math.tau/n
                    xx,zz = x+(radius-.75)*cos(a),z+(radius-.75)*sin(a)
                    box("timber",xx,zz,base+25.8,5.25,.84,.84)
                drum(roof,x,z,base+30.8,5.3,radius+1.8,5.8,n=n)
                drum("gold",x,z,base+36.1,.35,6.4,n=n)
                drum(roof,x,z,base+36.45,10 if blue else 5.2,6.95,.76,n=n)
                drum("gold",x,z,base+(46.45 if blue else 41.65),3,.92,.07,n=n)

        # The return dais is a low, broad two-step disc.
        x,z = (-1.32,320.42) if blue else (46.17,-303.49)
        drum("darkstone",x,z,base+.08,.28,5.15,4.86,n=16)
        drum("gold",x,z,base+.36,.08,4.86,n=16)
        drum(floor,x,z,base+.44,.16,4.45,4.28,n=16)

        for x,z,h in HUTS:
            if z*side < 0:
                continue
            box(floor,x,z,h-.7,.8,20,20)
            box(stone,x,z+side*9.5,h,7.5,20,1)
            for sign in (-1,1):
                box(stone,x+9.5*sign,z,h,7.5,1,18)
                box(stone,x+7.25*sign,z-side*9.5,h,7.5,5.5,1)
                for dz in (-9.6,0,9.6):
                    box("timber",x+sign*9.6,z+dz,h-.28,8.15,1.4,1.4)
                    box("gold",x+sign*9.6,z+dz,h+1,.32,1.55,1.55)
                box("timber",x+sign*4.9,z-side*9.5,h,7.5,.9,1.8)
                for dz in (-4.65,4.65):
                    box("plaster",x+sign*9.5,z+dz,h+2.4,3.5,1.16,7.6)
            box("timber",x,z-side*9.5,h+6.5,1.14,19,1.84)
            box("gold",x,z-side*9.5,h+6.26,.24,10.8,1.72)
            box("timber",x,z,h+7.54,.56,22.3,22.3)
            box(roof,x,z,h+8.1,3.87,23.5,23.5,.54)
            box("gold",x,z,h+11.97,.25,13.3,13.3)
            box(roof,x,z,h+12.22,5.25,14.4,14.4,.15)
            drum("gold",x,z,h+17.47,2,.8,.08)
            for dx in (-5.45,5.45):
                box("timber",x+dx,z-side*12,h-.15,6.7,.88,.88)
                box("gold",x+dx,z-side*12,h+5.25,.28,1.08,1.08)
            box(roof,x,z-side*11.56,h+6.36,.63,13.6,5.3)

    return out


def landscape(collision=False):
    for key, tris in batches(collision).items():
        yield key, np.asarray(tris, dtype=np.float64)


def rasterize(tris, terrain_count):
    # Mark wall and ceiling triangles separately to avoid mistaking steep
    # scenery or the underside of a tunnel for walkable ground.
    candidates = np.full((DEPTH, WIDTH, 16), EMPTY, np.int16)
    slopes = np.full((DEPTH, WIDTH), EMPTY, np.int16)
    solid = np.zeros((DEPTH, WIDTH, 266), np.uint8)
    for index, tri in enumerate(tris):
        x, y, z = tri[0]
        u, v, w = tri[1] - tri[0]
        r, s, t = tri[2] - tri[0]
        nx, ny, nz = v*t-w*s, w*r-u*t, u*s-v*r
        steep = ny*ny < .80 * (nx*nx + nz*nz)
        if ny > .001 and (not steep or index < terrain_count):
            for iz in range(max(1, math.ceil(min(z, z+w, z+t))), min(DEPTH-2, math.floor(max(z, z+w, z+t)))+1):
                for ix in range(max(1, math.ceil(min(x, x+u, x+r))), min(WIDTH-2, math.floor(max(x, x+u, x+r)))+1):
                    a = ((iz-z) * r - (ix-x) * t) / ny
                    b = ((ix-x) * w - (iz-z) * u) / ny
                    if a >= -1e-6 and b >= -1e-6 and a+b <= 1.000001:
                        h = round((y + a*v + b*s) * 100)
                        if -1800 < h < 8500:
                            if steep:
                                slopes[iz, ix] = h
                                solid[iz, ix, round(h/50)+40] = 1
                                continue
                            for k in range(16):
                                old = candidates[iz, ix, k]
                                if old == EMPTY or abs(old-h) < 70:
                                    candidates[iz, ix, k] = max(old, h)
                                    break
        else:
            # Barycentric wall samples include vertical and zero-width edges.
            steps = 1 + math.ceil(max(abs(u), abs(v), abs(w), abs(r), abs(s), abs(t)) * 3)
            for i in range(steps+1):
                for j in range(steps-i+1):
                    ix = round(x + (i*u+j*r)/steps)
                    iz = round(z + (i*w+j*t)/steps)
                    iy = round(2*(y+(i*v+j*s)/steps)) + 40
                    if 0 <= ix < WIDTH and 0 <= iz < DEPTH and 0 <= iy < 266:
                        solid[iz, ix, iy] = 1
    for iz in range(DEPTH):
        for ix in range(WIDTH):
            for h in candidates[iz,ix]:
                if h != EMPTY:
                    solid[iz,ix,round(h/50)+40] = 1
            for k in range(16):
                h = candidates[iz, ix, k]
                if h == EMPTY:
                    break
                # Allow small steps, reject scenery at waist or head level.
                start = math.ceil(h/50 + 1.5) + 40
                if solid[iz,ix,start:start+3].any():
                    candidates[iz,ix,k] = EMPTY
    return candidates, solid, slopes


def graph(grid):
    from scipy.sparse import csr_matrix
    # Build edges between cardinally adjacent samples with climbable steps.
    # Layer index can change from one column to the next.
    z, x, k = np.where(grid != EMPTY)
    h = grid[z, x, k]
    ids = np.full(grid.shape, -1, np.int32)
    ids[z, x, k] = np.arange(len(h))
    rows, cols = [], []
    for dx, dz in ((1, 0), (0, 1)):
        a, b = np.where(np.abs(grid[z+dz, x+dx].astype(int) - h[:,None]) <= 125)
        rows.append(a)
        cols.append(ids[z[a]+dz, x[a]+dx, b])
    u, v = np.concatenate(rows), np.concatenate(cols)
    edge = csr_matrix((np.ones(len(u), np.uint8), (u, v)), shape=(len(h), len(h)))
    return edge + edge.T, x, z, k, h



def bridge_surface_seams(grid, solid):
    # A thin seam between two meshes can leave a grid centre on a steep
    # bevel (e.g. at the south tunnel entrance). Only bridge a one-cell
    # gap with matching approaches, occupied ground and clear headroom.
    for z in range(1, DEPTH-1):
        for x in range(1, WIDTH-1):
            if grid[z, x, 0] != EMPTY:
                continue
            for dx, dz in ((0, 1), (1, 0)):
                a = grid[z-dz, x-dx, 0]
                b = grid[z+dz, x+dx, 0]
                if a == EMPTY or b == EMPTY or abs(a-b) > 85:
                    continue
                floor = round((a+b)*.5)
                level = round(floor/50) + 40
                if solid[z, x, level-1:level+1].any() and not solid[z, x, level+1:level+6].any():
                    grid[z, x, 0] = floor
                    break


def add_descents(grid, solid, slopes):
    # Work uphill from reachable ground. Retain a steep triangle only if a
    # lower neighbour leads all the way out and the column has clear headroom.
    # Never use scenery, cliff walls or roofs as a substitute for terrain.
    floor = grid[:, :, 0]
    z, x = np.where((slopes != EMPTY) & (floor == EMPTY))
    for i in np.argsort(slopes[z, x]):
        v, u = z[i], x[i]
        h = int(slopes[v, u])
        start = math.ceil(h/50 + 1.5) + 40
        if solid[v, u, start:start+3].any():
            continue
        for a, b in ((v-1,u), (v+1,u), (v,u-1), (v,u+1)):
            lower = int(floor[a, b])
            if not h - 3200 <= lower < h:
                continue
            # Match Grid.step's clearance test all the way down to the landing.
            if h - lower > 125 and solid[a, b, math.ceil(lower/50 + 1.5)+40:(h+135)//50+41].any():
                continue
            floor[v, u] = h
            # A sight ray crossing a steep face can pass below the sampled
            # surface between columns. These slopes have no lower passage.
            solid[v, u, :round(h/50)+41] = 1
            break


def bake(grid, solid, slopes):
    from scipy.sparse.csgraph import connected_components, dijkstra
    from scipy.sparse import csr_matrix
    edges, x, z, k, h = graph(grid)
    _, labels = connected_components(edges)
    root = np.argmax(np.bincount(labels))
    grid[z[labels!=root], x[labels!=root], k[labels!=root]] = EMPTY
    grid = np.sort(grid, axis=2)[:,:,::-1]
    layers = (grid!=EMPTY).sum(axis=2).max()
    grid = grid[:,:,:layers].copy()
    bridge_surface_seams(grid, solid)
    print('Walkable cells', (grid != EMPTY).sum(), 'layers', layers)
    # Distances to the two stands are landmarks for the bot route heuristic.
    # Prefer paths through wider corridors over scraping the walls.
    edges, x, z, k, h = graph(grid)
    penalty = np.maximum(0, 4 - np.diff(edges.indptr))
    u, v = edges.nonzero()
    weights = 4 + penalty[u] + penalty[v]
    costs = csr_matrix((weights, (u, v)), shape=edges.shape)
    # Keep one-way descents out of the reversible path graph. Reserve 65535
    # in the landmark tables for these cells.
    empty = grid == EMPTY
    add_descents(grid, solid, slopes)
    downhill = empty & (grid != EMPTY)
    packed = np.packbits(solid, axis=2, bitorder='little')
    data = [struct.pack('<6h', LEFT, SOUTH, WIDTH, DEPTH, layers, packed.shape[2]),
            grid.astype('<i2').tobytes(), packed.tobytes()]
    for ox, oz, oy in ((-1,320,52), (46,-303,46)):
        idx = ((x+LEFT-ox)**2 + (z+SOUTH-oz)**2 + (h/100-oy)**2).argmin()
        dist = dijkstra(costs, indices=idx)
        assert np.isfinite(dist).all() and dist.max() < 65535
        landmark = np.zeros_like(grid, dtype='<u2')
        landmark[z,x,k] = dist
        landmark[downhill] = 65535
        data.append(landmark.tobytes())
    return zlib.compress(b''.join(data), 9)


if __name__ == '__main__':
    from numba import njit
    bridge_surface_seams = njit(cache=True)(bridge_surface_seams)
    rasterize = njit(cache=True)(rasterize)
    from emberfall_scenery import scenery
    land = dict(landscape(collision=True))
    meshes = [land.pop(key) for key in ('grass','sand','road')]
    terrain_count = sum(map(len, meshes))
    meshes.extend(t for key, t in land.items() if key not in ('gold', 'metal'))
    # Bake trunk, wagon, supply and masonry collisions from the same
    # deterministic props as the client. Gate movement uses the match timer.
    props, _ = scenery(ground)
    for (material, kind), pieces in props.items():
        if kind == 'prop' and material in {'timber', 'metal', 'rock', 'blue_stone', 'red_stone', 'plaster'}:
            meshes.append(np.vstack([vertices for vertices, _, _ in pieces]).reshape(-1, 3, 3))
    tris = np.concatenate(meshes)
    tris += np.array([-LEFT, 0, -SOUTH])
    target = Path(__file__).resolve().parents[1] / 'server/app/game_data/emberfall.nav'
    target.write_bytes(bake(*rasterize(tris, terrain_count)))
