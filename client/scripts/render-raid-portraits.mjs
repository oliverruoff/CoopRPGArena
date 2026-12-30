// Run from client/ with node scripts/render-raid-portraits.mjs molten|naxx.
// Renders the game's actual animated rigs with a deterministic portrait camera.
import { createServer, normalizePath } from "vite";
import { chromium } from "@playwright/test";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const mode = process.argv[2];
if (!["molten","naxx"].includes(mode)) throw new Error("Choose molten or naxx");
const out = path.resolve("public/art",mode+"-faces");
const source = mode === "molten" ? "raid-foes" : "naxx-foes";
const entry = normalizePath(path.resolve("src/portrait-entry.ts"));
const server = await createServer({
  cacheDir: ".playwright/portraits/cache",
  server:{host:"127.0.0.1",port:5386,strictPort:true,hmr:false},
  plugins:[{
    name:"portrait-studio", enforce:"pre",
    resolveId(id){if(id==="/src/portrait-entry.ts") return entry;},
    load(id) {if(id===entry) return `
      export * from "./${source}";
      export {Camera,Color4,Engine,FreeCamera,Scene,TransformNode,Vector3} from "@babylonjs/core";`;},
  }],
});
let browser;
try {
  await mkdir(out,{recursive:true});
  await server.listen();
  browser=await chromium.launch(process.env.PORTRAIT_CHROME ? {channel:"chrome"} : {});
  const page=await browser.newPage();
  const errors=[];
  page.on("pageerror",err=>errors.push(err.message));
  page.on("console",m=>{ if(m.type()==="error") errors.push(m.text().slice(0,250)); });
  page.on("response",r=>{if(r.status()>=400)console.log(r.status(),r.url());});
  await page.route("**/studio",route=>route.fulfill({contentType:"text/html",body:'<canvas width="256" height="256"></canvas>'}));
  await page.goto("http://127.0.0.1:5386/studio");
  const ids=await page.evaluate(async mode=>{
    const mod=await import("/src/portrait-entry.ts");
    const {Camera,Color4,Engine,FreeCamera,Scene,TransformNode,Vector3}=mod;
    const canvas=document.querySelector("canvas");
    const engine=new Engine(canvas,true,{alpha:true,preserveDrawingBuffer:true,stencil:false});
    const scene=new Scene(engine);
    scene.clearColor=new Color4(0,0,0,0);
    const camera=new FreeCamera("portrait",new Vector3(0,1.9,-10),scene);
    camera.mode=Camera.ORTHOGRAPHIC_CAMERA;
    const molten=mode==="molten";
    const ids=molten ? [...mod.moltenRigs.keys()] : mod.naxxKinds;
    window.paint=async kind=>{
      const actor=new TransformNode("studio",scene);
      actor.metadata={raidPhase:1};
      const mesh=(molten ? mod.sculptRaidEnemy : mod.sculptNaxxEnemy)(actor,kind,2.4,false);
      actor.scaling.setAll(1/mesh.scaling.y);
      actor.rotation.y=.27;
      const rig=mod.moltenRigs?.get(kind);
      const hound=rig==="hound";
      const r=molten ? (hound ? .48 : rig==="rock" || rig==="giant" ? .51 : .409) : mod.naxxFrame(kind)*.65;
      camera.orthoLeft=camera.orthoBottom=-r;
      camera.orthoTop=camera.orthoRight=r;
      camera.setTarget(new Vector3(hound ? -.13 : 0, hound ? .61 : rig==="rock" ? .68 : .71,0));
      await scene.whenReadyAsync();
      scene.render();
      scene.render();
      if(!mesh.getTotalVertices() || !mesh.getVerticesData("position").every(Number.isFinite)) throw Error(kind);
      const result=canvas.toDataURL("image/webp",.92);
      actor.dispose(false,true);
      return result;
    };
    return ids;
  },mode);
  for (const id of ids) {
    if (!/^(mc|nx)_\d+$/.test(id)) throw Error("Unexpected id "+id);
    const data=await page.evaluate(kind=>window.paint(kind),id);
    if(errors.length) throw Error(errors.slice(0,4).join("\n"));
    const bytes=Buffer.from(data.split(",")[1],"base64");
    if (bytes.length<900) throw Error("Empty portrait "+id);
    await writeFile(path.join(out,id.slice(3)+".webp"),bytes);
  }
  console.log(ids.length+" portraits rendered.");
} finally {
  await browser?.close();
  await server.close();
}
