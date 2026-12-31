import {expect, test, type APIRequestContext} from "@playwright/test";
import { skipRaidIntro } from "./raid-intro";
import { expectNoRaidRelics } from "./raid-relics";

const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug/raid/";
async function debug(request:APIRequestContext, action:string, payload={}) {
  const res = await request.post(api+"action?raid=naxx",{data:{action,payload}});
  expect(res.ok()).toBe(true);
}
const snapshot = async (request:APIRequestContext) => (await request.get(api+"state?raid=naxx")).json();
test.beforeEach(async({request})=>debug(request,"reset_match"));

test("the atrium leads into a populated wing on foot and M tracks the party",async({page,request},testInfo)=>{
  test.setTimeout(80000);
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{ if(m.type()==="error" && /shader/i.test(m.text())) errors.push(m.text()); });
  await page.goto("/raid?raid=naxx&q=low");
  await page.getByTestId("class-warrior").click();
  await page.getByTestId("pvp-quick-build").click();
  await expect(page.getByTestId("naxx-roles")).toBeVisible();
  await page.getByTestId("ready-button").click();
  await skipRaidIntro(page);
  const radar=page.getByTestId("naxx-minimap");
  await expect(radar).toBeVisible();
  await expect(page.locator("#raidCompass")).toHaveCount(0);
  const atrium=await snapshot(request);
  expect(atrium.raid.dungeon.choosing).toBe(true);
  expect(Object.keys(atrium.raid.dungeon.bosses)).toHaveLength(15);
  expect(atrium.raid.dungeon.defeated).toEqual([]);
  expect(Object.keys(atrium.enemies)).toHaveLength(0);
  await page.screenshot({path:testInfo.outputPath("atrium.jpg")});
  await page.keyboard.press("m");
  await expect(page.locator("#raidMap")).toBeVisible();
  await expect(page.locator(".naxxMap svg")).toBeVisible();
  await expect(page.locator("#raidMap .naxxKey span")).toHaveText(["You","Party","Enemy","Exit"]);
  await page.screenshot({path:testInfo.outputPath("map.jpg")});
  await page.keyboard.press("Escape");
  await page.keyboard.down("w");
  await page.keyboard.down("d");
  try {
    await expect.poll(async()=> (await snapshot(request)).raid.dungeon.choosing,{timeout:21000}).toBe(false);
    await expect.poll(async()=> Object.keys((await snapshot(request)).enemies).length,{timeout:10000}).toBeGreaterThan(0);
  } finally {
    await page.keyboard.up("w");
    await page.keyboard.up("d");
  }
  const wing=await snapshot(request);
  expect(wing.raid.room).toBe(1);
  expect(wing.raid.stage).toBe("trash");
  expect(wing.raid.dungeon).not.toHaveProperty("goal");
  const hero:any=Object.values(wing.players)[0];
  const [x,z]=wing.raid.dungeon.origin;
  expect(Math.hypot(x+hero.position.x,z+hero.position.z)).toBeGreaterThan(49);
  await expect(page.locator("#raidStatus")).toContainText("The Crypt");
  await page.screenshot({path:testInfo.outputPath("passage.jpg")});
  expect(errors).toEqual([]);
});

test("Naxxramas atlas, animated bestiary and separate party",async({page,request})=>{
  await request.post(api+"action",{data:{action:"reset_match"}});
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("response",r=>{if(r.status()>=400 && r.url().includes("naxx-faces")) errors.push(r.url());});
  await page.goto("/raid?q=low");
  await page.getByTestId("raid-mode").click();
  await page.getByTestId("select-naxx").click();
  await expect(page.locator(".lobbyBrand h1")).toHaveText("Naxxramas");
  await page.getByTestId("raid-guide").click();
  const guide=page.locator("#raidGuide");
  await expect(guide.locator("nav button")).toHaveCount(15);
  await expect(guide.locator("h3")).toHaveText("Anub'Rekhan");
  await expect(guide.locator(".raidFormation")).toContainText("Crypt Guard");
  await expect(page.getByTestId("raid-model-preview")).toHaveCSS("opacity","1");
  await guide.locator("#raidMapToggle").click();
  for(const [i,count] of [13,3,3,3,4,2].entries()) {
    await guide.locator(".naxxTabs button").nth(i).click();
    await expect(guide.locator(".naxxMap button")).toHaveCount(count);
  }
  await guide.locator(".naxxMap button").last().click();
  await expect(guide.locator("h3")).toHaveText("Kel'Thuzad");
  await expect(page.getByTestId("raid-model-preview")).toHaveAttribute("data-kind","nx_15990");
  await expect(page.getByTestId("raid-model-preview")).toHaveCSS("opacity","1");
  await guide.locator("nav button").nth(8).click();
  await expect(guide.locator("h3")).toHaveText("The Four Horsemen");
  await guide.locator('button[data-guard="nx_16063"]').click();
  await expect(guide.locator("#raidGuardName")).toContainText("Sir Zeliek");
  await expect(page.getByTestId("raid-model-preview")).toHaveAttribute("data-kind","nx_16063");
  await expect(page.getByTestId("raid-model-preview")).toHaveCSS("opacity","1");
  const s = await snapshot(request);
  expect(s.raidGuide).toHaveLength(15);
  expect(s.raidGuide.flatMap((c:any)=>[c.id,...c.guards.map((g:any)=>g.id)]).every((id:string)=>/^nx_\d+$/.test(id))).toBe(true);
  expect(errors).toEqual([]);
});

test("Naxxramas renders all fifteen encounters, seals, hit discs and the last two direct pulls",async({page,request})=>{
  test.setTimeout(110_000);
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error" && /shader/i.test(m.text())) errors.push(m.text());});
  await page.goto("/raid?raid=naxx&q=low");
  await page.getByTestId("class-warrior").click();
  await page.getByTestId("pvp-quick-build").click();
  await page.getByTestId("ready-button").click();
  await skipRaidIntro(page);
  const canvas=page.getByTestId("arena");
  const pullRadius=await canvas.evaluate((el:any)=>el.scene.activeCamera.radius);
  const ids=[15956,15953,15952,15954,15936,16011,16061,16060,16062,16028,15931,15932,15928,15989,15990];
  for(const [index,num] of ids.entries()) {
    const room=index+1;
    await debug(request,"raid_room",{room,stage:room>=14?"trash":"boss"});
    const s=await snapshot(request);
    expect(s.raid.stage).toBe("boss");
    const enemies:any[]=Object.values(s.enemies);
    const boss=enemies.find(e=>e.type==="nx_"+num);
    expect(boss?.hitRadius).toBeGreaterThan(1.9);
    expect(enemies.filter(e=>e.boss)).toHaveLength(room===9 ? 4 : 1);
    await expect.poll(()=>canvas.evaluate((el:any,{room,boss,pullRadius})=>{
      const scene=el.scene;
      const root=scene.getMeshByName(boss.id+"-ring")?.parent;
      return scene.meshes.filter((m:any)=>/^naxx-room-\d+-floor$/.test(m.name)).length===1
        && scene.getMeshByName("naxx-room-"+room+"-floor")?.isReady()
        && root?.metadata.hitRadius===boss.hitRadius
        && root.getChildMeshes().some((m:any)=>m.getTotalVertices()>50 && m.isPickable && m.isReady())
        && Math.abs(scene.activeCamera.radius-pullRadius)<.02;
    },{room,boss,pullRadius})).toBe(true);
    if([3,6,9,13].includes(room)) {
      await debug(request,"raid_clear");
      await expect(page.getByTestId("raid-quench")).toBeVisible();
      await page.getByTestId("raid-quench").click();
      await expect(page.getByTestId("raid-advance")).toBeVisible({timeout:7000});
      if(room===3) await expectNoRaidRelics(page);
    }
  }
  await debug(request,"raid_clear");
  await expect(page.locator("#endTitle")).toContainText("Naxxramas");
  expect(errors).toEqual([]);
});
