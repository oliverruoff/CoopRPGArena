import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { skipRaidIntro } from "./raid-intro";
import { expectNoRaidRelics } from "./raid-relics";

const api = (process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000") + "/debug/raid";
async function debug(request: APIRequestContext, action: string, payload = {}) {
  const response = await request.post(api + "/action?raid=spire", { data: { action, payload } });
  expect(response.ok()).toBe(true);
}
const state = async (request: APIRequestContext) => (await request.get(api + "/state?raid=spire")).json();

async function enter(page: Page, hero = "paladin") {
  await page.getByTestId("class-" + hero).click();
  await page.getByTestId("pvp-quick-build").click();
  await expect(page.locator("#pvpSpellCount")).toHaveText("6/6");
  await page.getByTestId("ready-button").click();
  await skipRaidIntro(page);
}

test.beforeEach(async ({request}) => {
  await request.post(api + "/action", {data: {action:"reset_match"}});
  await debug(request, "reset_match");
});


test("Hollow Spire guide, all encounters, seals, checkpoint and victory", async ({request,page}) => {
  test.setTimeout(140_000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error" && /shader/i.test(m.text())) errors.push(m.text()); });
  await page.goto("/raid");
  await page.getByTestId("raid-mode").click();
  await page.getByTestId("select-spire").click();
  await expect(page.locator(".lobbyBrand h1")).toHaveText("Hollow Spire");
  await page.getByTestId("raid-guide").click();
  const guide = page.locator("#raidGuide");
  const chapters = guide.locator("nav button");
  await expect(chapters).toHaveCount(15);
  const bosses: string[] = [];
  for (let i=0; i<15; i++) {
    await chapters.nth(i).click();
    bosses.push(await guide.locator("h3").innerText());
    await expect(guide.locator("figure div")).toHaveCSS("background-image",/hollow-spire/);
  }
  expect(new Set(bosses).size).toBe(15);
  await expect(guide.locator("h3")).toContainText("Vael");
  await guide.locator("button[data-guard=spire_lamp]").click();
  await expect(guide.locator("#raidGuardInfo")).toContainText("Soul Wick");
  await page.keyboard.press("Escape");
  await enter(page);
  const canvas = page.getByTestId("arena");
  const status = page.locator("#raidStatus");
  await expect(status).toContainText("Jade Landing");
  await expect(page.locator("#raidCompass")).toHaveCount(0);
  const playerId = Object.keys((await state(request)).players)[0];
  await debug(request, "kill_player", {playerId});
  await page.getByTestId("raid-retry").click();
  await expect(status).toBeVisible();
  await expect(page.locator("#raid-cinematic")).toHaveCount(0);
  for (let room=1; room<=15; room++) {
    const {packs} = (await state(request)).raid;
    for(let i=0; i<packs; i++) await debug(request,"raid_clear");
    await expect(page.locator("#bossFrame")).toContainText(bosses[room-1]);
    await expect(page.locator("#bossFrame small")).toHaveCount(0);
    await expect(status).toHaveAttribute("title", "Open raid guide");
    const id = Object.keys((await state(request)).enemies)[0];
    await expect.poll(() => canvas.evaluate((el: any, {room,id}) => {
      const scene = el.scene;
      return scene.meshes.filter((m:any) => /^raid-room-\d+-floor$/.test(m.name)).length === 1
        && scene.getMeshByName(`raid-room-${room}-floor`)?.isReady()
        && scene.getTransformNodeByName(id)?.getChildMeshes().length >= 3;
    }, {room,id})).toBe(true);
    await debug(request, "raid_clear");
    if (room===15) break;
    const advance = page.getByTestId("raid-advance");
    if (room===1) {
      await expect(advance).toBeVisible();
      await expectNoRaidRelics(page);
    }
    if ([3,6,10,13].includes(room)) {
      await expect(advance).toBeHidden();
      await page.getByTestId("raid-quench").click();
    }
    await advance.click({timeout: 7500});
    await expect.poll(async () => (await state(request)).raid.room).toBe(room+1);
  }
  await expect(page.locator("#endTitle")).toHaveText("Hollow Spire cleared");
  await expect(page.locator("#legacySummary")).toHaveText("15 / 15 bosses defeated");
  await page.getByTestId("restart-button").click();
  await expect(page.getByTestId("lobby")).toBeVisible();
  expect(errors).toEqual([]);
});

test("mobile raid picker and guard guide fit small screens", async ({page}) => {
  await page.setViewportSize({width:320,height:568});
  await page.goto("/raid?q=low");
  await page.getByTestId("raid-mode").click();
  await expect(page.getByTestId("select-spire")).toBeInViewport();
  await page.getByTestId("select-spire").click();
  await expect(page).toHaveURL(/raid=spire.*q=low/);
  await page.getByTestId("raid-guide").click();
  const guide = page.locator("#raidGuide");
  await guide.locator("nav button").last().click();
  await expect(guide.locator("h3")).toContainText("Vael");
  await guide.locator("button[data-guard=spire_lamp]").click();
  await expect(guide.locator("#raidGuardInfo")).toBeInViewport();
  expect(await guide.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.setViewportSize({width:568,height:320});
  await guide.locator(".chooseRaid").click();
  await page.getByTestId("select-core").click();
  await expect(page).toHaveURL(/\/raid\?q=low/);
});

test("parallel raid groups, reconnection and independent checkpoints", async ({page,context,request}) => {
  const second = await context.newPage();
  await Promise.all([page.goto("/raid?q=low"),second.goto("/raid?raid=spire&q=low")]);
  await Promise.all([enter(page),enter(second,"priest")]);
  await debug(request, "raid_room", {room:14,stage:"boss"});
  await expect(second.locator("#bossFrame")).toContainText("Iska");
  const roster = Object.keys((await state(request)).players);
  expect(roster).toHaveLength(1);
  await second.reload();
  await expect(second.locator("#bossFrame")).toContainText("Iska");
  await expect(second.getByTestId("ability-slot-1")).toBeVisible();
  expect(Object.keys((await state(request)).players)).toEqual(roster);
  await expect(page.locator("#raidStatus")).toContainText("Reach Lucifron");
  const core = await (await request.get(api + "/state")).json();
  expect(core.raid.room).toBe(1);
  expect(Object.keys(core.players)).toHaveLength(1);
});

test.describe("touch combat", () => {
  test.use({hasTouch:true, isMobile:true, viewport:{width:568,height:320}});
  test("boss, raid guide, party and target stay separate in both orientations", async ({page,request}) => {
    await page.goto("/raid?raid=spire&q=low");
    await enter(page);
    await debug(request,"raid_room",{room:15,stage:"boss"});
    await expect(page.locator("#bossFrame")).toContainText("Vael");
    const snapshot = await state(request);
    for (const targeted of [false,true]) {
      if (targeted) {
        await debug(request,"set_enemy_target",{
          playerId:Object.keys(snapshot.players)[0], targetId:Object.keys(snapshot.enemies)[0],
        });
        await expect(page.locator("#bossFrame")).toHaveClass(/targetedBoss/);
      }
      for (const [width,height] of [[568,320],[320,568],[844,390],[390,844]]) {
        await page.setViewportSize({width,height});
        await expect.poll(() => page.evaluate(() => {
          const rects = ["#party .self","#raidStatus","#target","#bossFrame","#damageMeter"]
            .map(selector => document.querySelector(selector)!.getBoundingClientRect())
            .filter(r => r.width > 0);
          return rects.every((a,i) => a.x >= 0 && a.right <= innerWidth+1 &&
            rects.every((b,j) => i===j || a.right<=b.left || b.right<=a.left ||
              a.bottom<=b.top || b.bottom<=a.top));
        })).toBe(true);
      }
    }
  });
});
