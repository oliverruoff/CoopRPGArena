import { expect, test } from "@playwright/test";
import { skipRaidIntro } from "./raid-intro";

const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug/raid";
const bosses = [12118,11982,12259,12057,12056,12264,12098,11988,12018,11502];

for (const touch of [false,true]) test.describe(touch ? "Touch" : "Desktop", () => {
  test.use({hasTouch:touch, isMobile:touch, viewport:touch ? {width:390,height:844} : {width:1440,height:900}});
  test("explore the Core, open the live atlas and render every lair", async ({request,page},info) => {
    test.setTimeout(155000);
    const debug = async (action:string,payload={}) => {
      const result = await request.post(api+"/action",{data:{action,payload}});
      expect(result.ok()).toBe(true);
      expect(await result.json()).toMatchObject({ok:true});
    };
    const view = async () => (await request.get(api+"/state")).json();
    const errors:string[] = [];
    page.on("pageerror",error=>errors.push(error.message));
    page.on("console",msg=>{ if(msg.type()==="error" && /shader|webgl/i.test(msg.text()))errors.push(msg.text()); });
    await debug("reset_match");
    await page.goto("/raid"+(touch ? "?q=low" : ""));
    const press = async (selector:string) => {
      const button=page.locator(selector);
      if(touch) await button.tap();
      else await button.click();
    };
    await press('[data-testid="class-hunter"]');
    await press('[data-testid="pvp-quick-build"]');
    await press('[data-testid="ready-button"]');
    await skipRaidIntro(page,touch);
    const canvas=page.getByTestId("arena");
    const radar=page.getByTestId("molten-minimap");
    await expect(radar).toBeVisible();
    const atStart=await view();
    expect(atStart.raid.dungeon).not.toHaveProperty("goal");
    const hero=Object.keys(atStart.players)[0];
    const pos=atStart.players[hero].position;
    const distance=async()=>{
      const next=(await view()).players[hero].position;
      return Math.hypot(pos.x-next.x,pos.z-next.z);
    };
    if(touch){
      const stick=await page.locator("#moveStick").boundingBox();
      const session=await page.context().newCDPSession(page);
      const x=stick!.x+stick!.width/2,y=stick!.y+stick!.height/2;
      await session.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
      await session.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y-30}]});
      await expect.poll(distance).toBeGreaterThan(1.5);
      await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      await radar.tap();
    }else{
      await page.keyboard.down("w");
      await expect.poll(distance).toBeGreaterThan(1.5);
      await page.keyboard.up("w");
      await page.keyboard.press("m");
    }
    await expect(page.locator("#raidMap .moltenMap svg").first()).toBeVisible();
    await expect(page.locator("#raidMap button[data-index]")).toHaveCount(10);
    await expect(page.locator("#raidMap .naxxKey span")).toHaveText(["You","Party","Enemy","Rune"]);
    await page.screenshot({path:info.outputPath("atlas.jpg")});
    await press('#raidGuide header button[aria-label]');
    await expect(page.locator("#raidGuide")).toBeHidden();
    for(const [index,boss] of bosses.entries()){
      const room=index+1;
      if(touch && room===6) await page.setViewportSize({width:844,height:390});
      await debug("raid_survey",{room});
      const s=await view();
      expect(s.raid.room).toBe(room);
      expect(s.raid.dungeon.defeated).toHaveLength(index);
      const foe:any=Object.values(s.enemies).find((u:any)=>u.type==="mc_"+boss && !u.distant);
      expect(foe?.boss).toBe(true);
      await expect.poll(()=>canvas.evaluate((el:any,id:string)=>{
        const scene=el.scene;
        const ring=scene.getMeshByName(id+"-ring");
        return !!ring?.isReady() && !!scene.getTransformNodeByName("mc-caverns")?.isEnabled()
          && scene.meshes.some((m:any)=>m.material?.name==="mc-shelf" && m.isReady())
          && scene.meshes.some((m:any)=>m.metadata?.entityId===id && m.isEnabled() && m.skeleton);
      },foe.id),{timeout:10000}).toBe(true);
      await expect(radar).toBeInViewport({ratio:.95});
      if(room===10) await expect.poll(()=>canvas.evaluate((el:any)=>el.scene.activeCamera.radius)).toBeGreaterThan(47);
      if([1,4,8,10].includes(room)) await page.screenshot({path:info.outputPath("room-"+room+".jpg")});
    }
    expect(errors).toEqual([]);
  });
});
