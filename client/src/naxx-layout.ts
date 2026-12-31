// World geometry travels with the static raid guide. Actors and warning
// shapes are relative to the current hall, including while exploring.
export type XZ = [number, number];
export type NaxxFloor = {
  rings: XZ[][];
  triangles: [XZ, XZ, XZ][];
  entry: XZ;
  halls: { center: XZ; spawn?: XZ; radius: number; room: number }[];
};
export type NaxxLayout = {
  floor: NaxxFloor;
  origin: XZ;
  exit: XZ;
  goal: XZ;
  seals: number[];
  defeated: number[];
  locked?: number[];
  bosses: Record<number, XZ>;
  choosing: boolean;
};

// A wall is the finite segment from (x,z) to (x,z) + wall. Keep its exact
// slope, including diagonal doors and the inside rim of each courtyard.
type Wall = { x:number; z:number; wall:XZ };
export type NaxxSurface = Pick<NaxxLayout,"floor"|"origin"> & {
  nearby(x:number,z:number,reach:number):Wall[];
};
const surfaces = new WeakMap<NaxxFloor,NaxxSurface>();
const cell = (n:number)=>Math.floor(n/16);

// Enemy fans and the placement guide share one local index. Snapshot origins
// are new arrays every tick, but their values change only at hall boundaries.
export function naxxSurface(floors?:NaxxFloor[], raid?:{room:number; dungeon?:{origin:XZ}}) {
  const floor = raid && floors?.[raid.room<14 ? 0 : 1];
  if (!floor || !raid?.dungeon) return;
  const {origin}=raid.dungeon;
  const [ox,oz]=origin;
  const previous=surfaces.get(floor);
  if (previous && previous.origin[0]===ox && previous.origin[1]===oz) return previous;
  const bins=new Map<string,Wall[]>();
  const queries=new Map<string,Wall[]>();
  for (const ring of floor.rings) {
    let a=ring[ring.length-1];
    for (const b of ring) {
      const segment:Wall={x:a[0]-ox,z:a[1]-oz,wall:[b[0]-a[0],b[1]-a[1]]};
      const x1=cell(Math.min(a[0],b[0])-ox), x2=cell(Math.max(a[0],b[0])-ox);
      const z1=cell(Math.min(a[1],b[1])-oz), z2=cell(Math.max(a[1],b[1])-oz);
      for (let x=x1;x<=x2;x++) for (let z=z1;z<=z2;z++) {
        const key=x+","+z;
        const bucket=bins.get(key);
        if (bucket) bucket.push(segment);
        else bins.set(key,[segment]);
      }
      a=b;
    }
  }
  const surface:NaxxSurface={floor,origin,nearby(x,z,reach) {
    const cx=cell(x), cz=cell(z), pad=Math.ceil(reach/16);
    const key=cx+","+cz+","+pad;
    const cached=queries.get(key);
    if (cached) return cached;
    const unique=new Set<Wall>();
    for (let i=cx-pad;i<=cx+pad;i++) for (let j=cz-pad;j<=cz+pad;j++) {
      const bucket=bins.get(i+","+j);
      if (bucket) for (const segment of bucket) unique.add(segment);
    }
    const hits=Array.from(unique);
    queries.set(key,hits);
    return hits;
  }};
  surfaces.set(floor,surface);
  return surface;
}
