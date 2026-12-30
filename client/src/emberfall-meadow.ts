import { Mesh, ShaderMaterial, VertexData, type Scene, type TransformNode } from "@babylonjs/core";

// Sample the triangles themselves, not a second height map. Each patch has a
// common wind phase, with the bottom two vertices of every blade pinned.
export function meadow(scene:Scene,parent:TransformNode) {
  let seed=489;
  function random() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  const positions:number[]=[], indices:number[]=[], uv:number[]=[];
  function sow(p:Float32Array,triangles:Uint32Array) {
    for(let i=0;i<triangles.length;i+=3) {
      const a=3*triangles[i],b=3*triangles[i+1],c=3*triangles[i+2];
      if(p[a+2]<-111 || p[a+2]>145 || p[a]<-135 || p[a]>146 || p[a+1]>31) continue;
      if(Math.abs(p[b+1]-p[a+1])+Math.abs(p[c+1]-p[a+1])>2.3) continue;
      const u=random(),v=(1-u)*random();
      const sample=(k:number)=>p[a+k]*(1-u-v)+p[b+k]*u+p[c+k]*v;
      const x=sample(0),y=sample(1),z=sample(2);
      if(Math.abs(x-18)<6 || Math.abs(z-98)<20 && (Math.abs(x+73)<20 || Math.abs(x-100)<21)
        || Math.abs(z+97)<26 && (Math.abs(x+80)<17 || Math.abs(x-126)<18)) continue;
      const north=Math.max(0,Math.min(1,(z+24)/85));
      if(random()>.11+.32*north+.18*Math.sin(.28*x+.44*Math.cos(.4*z))*Math.sin(z*.39)) continue;
      const hue=random();
      for(let j=0;j<7;j++) {
        const angle=random()*6.283,dx=Math.sin(angle),dz=Math.cos(angle);
        const width=.016+random()*.036,h=(.15+.28*random())*(.7+north*.37),lean=.04+random()*.15;
        const index=positions.length/3,px=x+dx*.13,pz=z+dz*.13;
        positions.push(px-dz*width,y-.06,pz+dx*width,px+dz*width,y-.06,pz-dx*width,px+lean*dx,y+h,pz+lean*dz);
        uv.push(0,hue,0,hue,1,hue);
        indices.push(index,index+1,index+2);
      }
    }
  }
  function finish() {
    const mesh=new Mesh("emberfall-meadow",scene);
    mesh.parent=parent;
    mesh.isPickable=false;
    const data=new VertexData();
    data.positions=new Float32Array(positions);
    data.indices=new Uint32Array(indices);
    data.uvs=new Float32Array(uv);
    data.applyToMesh(mesh);
    mesh.freezeWorldMatrix();
    const wind=new ShaderMaterial("vale-wind",scene,{
      vertexSource:`
        precision highp float;
        attribute vec3 position;
        attribute vec2 uv;
        uniform mat4 worldViewProjection;
        uniform float time;
        uniform vec3 cameraPosition;
        varying vec3 color;
        void main(){
          vec3 p=position;
          float gust=sin(.61*p.x+.52*p.z+2.7*time)+.24*sin(5.*time+2.*p.x);
          float fade=smoothstep(18.,52.,distance(p,cameraPosition));
          p.x+=uv.x*(.048+.073*gust);
          p.y-=uv.x*fade*.65;
          float north=smoothstep(-20.,62.,p.z+.64*sin(p.x*3.));
          vec3 straw=mix(vec3(.60,.33,.13),vec3(.99,.78,.39),uv.y);
          vec3 grass=mix(vec3(.215,.335,.106),vec3(.6,.76,.19),uv.y);
          color=mix(straw,grass,north)*(.76+.51*uv.x+.04*gust);
          gl_Position=worldViewProjection*vec4(p,1.);
        }`,
      fragmentSource:`precision highp float;
        varying vec3 color;
        void main(){gl_FragColor=vec4(color,1.);}`
    },{attributes:["position","uv"],uniforms:["worldViewProjection","time","cameraPosition"]});
    mesh.material=wind;
    wind.backFaceCulling=false;
    return (time:number,reduced:boolean)=>{
      const show=!reduced && Math.abs(scene.activeCamera!.position.z)<195;
      if(mesh.isEnabled(false)!==show) mesh.setEnabled(show);
      wind.setFloat("time",time);
    };
  }
  return {sow,finish};
}
