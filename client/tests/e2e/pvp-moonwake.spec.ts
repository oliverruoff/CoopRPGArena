import { expect, test } from "@playwright/test";

const api=(process.env.ARENA_BACKEND || "http://127.0.0.1:8000")+"/debug/pvp";

for(const mobile of [false,true]) test.describe("Moonwake Temple",()=>{
  test.use({hasTouch:mobile,isMobile:mobile,viewport:mobile?{width:320,height:568}:{width:1366,height:768}});
  test(mobile ? "select the temple and switch wards on a phone" : "aim and move across the raised terrace",async({page,request})=>{
    const action=(action:string,payload={})=>request.post(api+"/action",{data:{action,payload}});
    const state=async()=> (await request.get(api+"/state")).json();
    const errors:string[]=[];
    page.on("pageerror",error=>errors.push(error.message));
    page.on("console",m=>{ if(m.type()==="error" && /shader|Effect|WebGL/.test(m.text())) errors.push(m.text()); });
    await action("reset_match");
    await page.goto(mobile?"/pvp?q=low":"/pvp");
    const use=(id:string)=>mobile?page.getByTestId("pvp-"+id).tap():page.getByTestId("pvp-"+id).click();
    if(mobile)await use("mode-ffa");
    await use("choose-arena");
    const temple=page.getByTestId("pvp-arena-moonwake");
    await expect(temple).toBeInViewport({ratio:1});
    await use("arena-moonwake");
    await expect(page.getByTestId("pvp-choose-arena")).toHaveText("Moonwake Temple");
    expect(await page.locator("#lobby").evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
    if(!mobile)await page.getByTestId("team-blue").click();
    await use(mobile ? "class-mage" : "class-hunter");
    await use("quick-build");
    await expect(page.locator("#pvpPointsUsed")).toHaveText("10");
    for(let i=0;i<(mobile?5:1);i++)await action("add_bot",{team:"red",classId:"priest",ready:true});
    await action("start_match");
    const ward=page.locator("#pvpWard");
    await expect(ward).toContainText("N ward");
    const arena=page.getByTestId("arena");
    await expect.poll(()=>arena.evaluate((el:any)=>{
      const s=el.scene;
      return ["floor","pillars","temple","waterfalls","sea","lanterns"].every(id=>{
        const mesh=s.getMeshByName("moonwake-"+id);
        return mesh?.isEnabled() && mesh.material.isReady(mesh);
      }) && !s.getMeshByName("lower-arena").isEnabled();
    })).toBe(true);
    const snapshot=await state();
    expect(snapshot.arena.id).toBe("moonwake");
    const {id:playerId}=Object.values<any>(snapshot.players).find(p=>!p.isBot);
    await action("place_player",{playerId,x:0,z:8});
    await expect(ward).toHaveClass(/protected/);
    expect((await state()).players[playerId].position.y).toBeCloseTo(snapshot.arena.terraces.height,2);
    await action("set_elapsed",{seconds:13});
    await expect(ward).toContainText("S ward");
    if(mobile){
      const frames=page.getByTestId("pvp-enemy-frame");
      await expect(frames).toHaveCount(5);
      for (const [width,height] of [[320,568],[568,320]]) {
        await page.setViewportSize({width,height});
        await expect(ward).toBeInViewport({ratio:1});
        await expect.poll(()=>page.locator("#pvpOpponents").evaluate(el=>
          el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight)).toBe(true);
        const target=width===320 ? frames.first() : frames.last();
        await target.tap();
        await expect(target).toHaveAttribute("aria-pressed","true");
      }
    }else{
      await page.keyboard.down("s");
      await expect.poll(async()=> (await state()).players[playerId].position.y).toBeLessThan(1.7);
      await page.keyboard.up("s");
      await page.locator('#action [data-ability-id="hunter_arrow_barrage"]').click();
      await expect.poll(()=>arena.evaluate((el:any)=>{
        const mesh=el.scene.getMeshByName("ground-placement");
        return mesh?.isEnabled() && mesh.material.isReady(mesh) && mesh.getBoundingInfo().boundingBox.maximum.y>2;
      })).toBe(true);
      // Aim at the crest in screen space. A flat-floor ray would land behind it.
      const point=await arena.evaluate((el:any)=>{
        const scene=el.scene, x=Math.round(el.clientWidth*.55);
        for(let y=85;y<el.clientHeight-85;y+=3){
          const ray=scene.createPickingRay(x,y,null,scene.activeCamera);
          const hit=ray.origin.add(ray.direction.scale((2.4-ray.origin.y)/ray.direction.y));
          if(Math.abs(hit.z-7.5)<.2)return {x,y};
        }
        throw Error("Terrace top outside the camera view");
      });
      await arena.click({position:point});
      await expect.poll(async()=> (await state()).groundEffects.find((e:any)=>e.type==="volley")?.y).toBe(2.4);
    }
    expect(errors).toEqual([]);
  });
});
