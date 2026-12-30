"""Compile original materials, architecture, landscape and lighting to the browser scene.
Run with Python, numpy, Pillow, scipy and embreex. No external asset input.
"""
from pathlib import Path
import json
import gzip
import struct
import numpy as np
from embreex import rtcore_scene
from embreex.mesh_construction import TriangleMesh
from scipy.spatial import cKDTree

from bake_emberfall_nav import landscape, ground
from emberfall_materials import streams
from emberfall_scenery import scenery

target = Path(__file__).resolve().parents[1] / "client/public/emberfall"
target.mkdir(exist_ok=True)
blob = bytearray()


def pack(data):
    while len(blob)%4:
        blob.append(0)
    offset = len(blob)
    blob.extend(data)
    return offset


def normals(p):
    t = p.reshape(-1,3,3)
    v = np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])
    return np.repeat(v/np.maximum(np.linalg.norm(v,axis=1)[:,None],1e-8),3,axis=0)


def project(p,n,mat):
    k = np.argmax(abs(n),axis=1)
    x,y,z = p.T
    scale = {'sand':9,'grass':9,'road':10,'rock':14,'timber':4,'darkstone':7}.get(mat,8)
    return np.column_stack([np.where(k==0,z,x),np.where(k==1,z,-y)])/scale


def group():
    parts,lights = scenery(ground)
    for mat,t in landscape():
        p = t.reshape(-1,3)
        kind = 'ground' if mat in ('sand','grass','road','rock') else 'stone'
        parts[mat,kind].append((p,np.ones_like(p),None))
    groups=[]
    for (mat,kind),items in parts.items():
        p,col,tex = zip(*items)
        p = np.vstack(p).astype('f')
        col = np.vstack(col).astype('f')
        n = normals(p)
        if kind=='ground':
            x,y,z = p.T
            if mat=='rock':
                cool = np.clip((z+72)/145,0,1)[:,None]
                col *= [1.32,.81,.56] + cool*[-.41,.2,.47]
            else:
                col *= (1+.075*np.cos(x*.19+np.sin(z*.29))+.06*np.sin(x*.056+z*.148))[:,None]
            # Share normals across the smooth hillside but keep the cliffs faceted.
            _,rev = np.unique(p,axis=0,return_inverse=True)
            avg=np.column_stack([np.bincount(rev,weights=w) for w in n.T])[rev]
            n = avg/np.maximum(.001,np.linalg.norm(avg,axis=1)[:,None])
        uv = np.vstack(tex) if tex[0] is not None else project(p,n,mat)
        if kind=='leaves':
            n[:,1]=.9
        # Spatially partition geometry so engines can cull distant groves.
        centers=p.reshape(-1,3,3).mean(axis=1)
        if len(centers)>6000:
            bins=np.floor((centers[:,2]+63)/126)
            if len(centers)>30000:
                bins+=32*np.floor((centers[:,0]+64)/128)
        else:
            bins=np.zeros(len(centers))
        for cell in np.unique(bins):
            i = np.repeat(bins==cell,3)
            groups.append((mat,kind,p[i],n[i],uv[i],col[i]))
    return groups,lights


def depth_map(scene):
    width,height = 2048,3072
    texels = np.empty((height,width),np.uint16)
    for start in range(0,height,128):
        v,u = np.mgrid[start:start+128,:width].reshape(2,-1)
        rays = np.column_stack(((u+.5)*640/width-288-200*.65, np.full(len(u),200),
                                (v+.5)*960/height-460-200*.52)).astype('f')
        distances = scene.run(rays,np.tile(np.array([.65,-1,.52],'f'),(len(u),1)),query='DISTANCE')
        texels[start:start+128] = np.clip((224-np.minimum(distances,224))*256,0,65535).reshape(-1,width)
    return pack(texels.tobytes())


def build():
    groups,lights=group()
    print(len(groups),'draws',sum(len(g[2])//3 for g in groups),'triangles',flush=True)
    scene = rtcore_scene.EmbreeScene()
    geometry = TriangleMesh(scene,np.vstack([p for mat,kind,p,*_ in groups
        if kind not in ('gate','flame')]).reshape(-1,3,3))
    lamps=cKDTree(lights)
    manifest = dict(lamps=lights,shadow=depth_map(scene),draws=[],textures=[])
    print('Shadow map baked',flush=True)
    textures={}
    for name,stream in streams():
        textures[name]=len(textures)
        manifest['textures'].append([pack(stream),len(stream)])
    manifest['materials']=textures
    for mat,kind,p,n,uv,col in groups:
        # Weld vertices with shared attributes before lighting and encoding.
        verts=np.round(np.hstack((p,n,uv,col)),5).astype('f')
        vertices,idx=np.unique(verts,axis=0,return_inverse=True)
        p,n,uv,col=np.split(vertices,[3,6,8],axis=1)
        if kind in ('ground','stone','prop') and mat!='plain':
            shade = np.zeros(len(p))
            origin = (p+n*.048).astype('f')
            for i in range(10):
                y=(i+.5)/5-1
                r=(1-y*y)**.5
                direction=n+np.array([np.sin(i*2.4)*r,y,np.cos(i*2.4)*r],'f')
                direction/=np.maximum(1e-6,np.linalg.norm(direction,axis=1,keepdims=True))
                d=scene.run(origin,direction,query='DISTANCE')
                shade+=np.exp(-np.minimum(d,40)/3.2)
            col *= (1-.52*shade/10)[:,None]
            strength=np.maximum(0,1-lamps.query(p)[0]/12)**2
            col+=strength[:,None]*np.where((p[:,2]>0)[:,None],[.05,.27,.68],[.78,.26,.04])
        manifest['draws'].append(dict(key='gates' if kind=='gate' else '',kind=kind,
            texture=textures[mat],mat=mat,n=len(p),count=idx.size,positions=pack(p.tobytes()),
            normals=pack(n.tobytes()),uv=pack(uv.tobytes()),colors=pack(np.clip(col*132,0,255).astype('B').tobytes()),
            indices=pack(idx.astype('<u4').tobytes())))
    header=json.dumps(manifest,separators=(',',':')).encode()
    header+=b' '*(-len(header)%4)
    output=target/'vale.bin'
    with output.open('wb') as f:
        with gzip.GzipFile(fileobj=f,mode='wb',mtime=0,compresslevel=5) as stream:
            stream.write(struct.pack('<I',len(header)))
            stream.write(header)
            stream.write(blob)
    print(output,output.stat().st_size,flush=True)


if __name__=='__main__':
    build()
