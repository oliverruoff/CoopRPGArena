import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const api = process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000";
const endpoint = api + "/debug/pvp/";

function browserErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", msg => {
    if (msg.type() === "error" || /WebGL.*(?:error|INVALID_|context lost)|GL_INVALID_|shader.*(?:failed|error)/i.test(msg.text())) {
      errors.push(msg.text());
    }
  });
  return errors;
}

async function idleOpponent() {
  const opponent = new WebSocket(api.replace(/^http/,"ws") + "/ws/pvp");
  await new Promise(resolve => opponent.addEventListener("message",resolve,{once:true}));
  for (const msg of [{type:"select_team",team:"blue"},{type:"select_class",classId:"priest"},{type:"quick_build"},{type:"ready",ready:true}])
    opponent.send(JSON.stringify(msg));
  return opponent;
}

async function setup(page: Page, request: APIRequestContext, arena: "emberfall" | "suncrest", mobile = false) {
  const action = async (action: string, payload = {}) => {
    const response = await request.post(endpoint + "action", {data: {action, payload}});
    expect(response.ok()).toBe(true);
  };
  const state = async () => (await request.get(endpoint + "state")).json();
  await action("reset_match");
  await page.goto("/pvp?q=low");
  await page.getByTestId("pvp-mode-battleground").click();
  await expect(page.getByTestId("pvp-choose-arena")).toHaveText("Emberfall Vale");
  if (arena === "suncrest") {
    await page.getByTestId("pvp-choose-arena").click();
    await page.getByTestId("pvp-arena-suncrest").click();
    await expect(page.getByTestId("pvp-choose-arena")).toHaveText("Suncrest Basin");
  }
  if (mobile) await page.locator(".pvpMobileTeams [data-team=red]").tap();
  else await page.getByTestId("team-red").click();
  await page.getByTestId("pvp-class-mage").click();
  await page.getByTestId("pvp-quick-build").click();
  const start = async () => {
    await expect(page.locator("#renderCanvas")).toHaveAttribute("data-" + arena, "ready", {timeout:30000});
    await page.getByTestId("pvp-ready").click();
    await expect(page.getByTestId("pvp-score")).toBeVisible({timeout:15000});
    await action("set_elapsed", {seconds:2});
    const {players} = await state();
    return Object.keys(players).find(id => players[id].team === "red" && !players[id].isBot)!;
  };
  return {start, action, state};
}

for (const arena of ["emberfall", "suncrest"] as const) {
  test(arena + " · M and Tab toggle the map and live results, including during a capture", async ({page,request}) => {
    test.setTimeout(120_000);
    const sent:string[] = [];
    const errors = browserErrors(page);
    page.on("websocket", ws => ws.on("framesent", ({payload}) => sent.push(JSON.parse(String(payload)).type)));
    const {start, action, state} = await setup(page,request,arena);
    // Keep an idle human opponent on the opposite side to isolate the timers.
    const opponent = await idleOpponent();
    try {
      const playerId = await start();
      const map = page.locator("#pvpMap");
      const live = page.getByTestId("pvp-battleground-live");
      await page.keyboard.press("m");
      await expect(map).toHaveAttribute("aria-expanded","true");
      await page.keyboard.press("m");
      await expect(map).toHaveAttribute("aria-expanded","false");
      await page.keyboard.down("Tab");
      await page.keyboard.down("Tab");
      await page.keyboard.up("Tab");
      await expect(live).toBeVisible();
      await expect(live.locator("tbody tr")).toHaveCount(2);
      await page.keyboard.press("Tab");
      await expect(live).toBeHidden();
      await page.keyboard.press("m");
      await page.keyboard.press("Tab");
      await expect(map).toHaveAttribute("aria-expanded","false");
      await expect(live).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(live).toBeHidden();
      expect(sent).not.toContain("cycle_target");
      expect(sent).not.toContain("cast_ability");
      await page.keyboard.press("g");
      await expect.poll(() => sent.includes("cycle_target")).toBe(true);
      if (arena === "suncrest") {
        const base = (await state()).battleground.bases.find((b:{id:string}) => b.id === "forge");
        const {x,y,z} = base;
        await action("place_player",{playerId,x:x+2,y,z});
        await expect(page.getByTestId("pvp-flag-interact")).toContainText("Assault Forge");
        await page.keyboard.press("t");
        await expect(page.getByTestId("cast-bar")).toContainText("Assault Forge");
        await page.keyboard.press("Tab");
        await expect(live.locator(".self td").nth(6)).toHaveText("0");
        await action("advance_basin",{seconds:11});
        await expect(live.locator(".self td").nth(6)).toHaveText("1");
        await expect(page.locator('#bgScore [data-base="forge"]')).toHaveAttribute("data-contested","");
        await page.keyboard.press("m");
        await expect(live).toBeHidden();
        await expect(page.locator("#bgBaseDetails")).toContainText(/ForgeRed · \d+s/);
        await action("advance_basin",{seconds:73});
        await expect(page.locator('#bgScore [data-resources="red"] strong')).toHaveText("10");
        await expect(page.locator('#bgScore [data-base="forge"]')).not.toHaveAttribute("data-contested","");
        await page.keyboard.press("Tab");
        await action("advance_basin",{seconds:2400});
        await expect(live).toBeHidden();
        const end = page.getByTestId("pvp-battleground-results");
        await expect(end.getByRole("button",{name:"Bases Assaulted"})).toBeVisible();
        await expect(page.locator("#pvpWinner")).toContainText("Team Red wins · Team Blue 0 – 2000 Team Red");
      } else {
        await action("place_player",{playerId,x:-1.32,y:52.60,z:320.42});
        await page.getByTestId("pvp-flag-interact").click();
        await page.keyboard.press("Tab");
        await expect(live.getByRole("button",{name:"Flag Captures"})).toBeVisible();
        await action("place_player",{playerId,x:46.17,y:46.20,z:-303.49});
        await expect(live.locator(".self td").nth(6)).toContainText("1");
        await live.getByRole("button",{name:"Flag Captures"}).click();
        await expect(live.locator("tbody tr").first()).toHaveClass(/self/);
      }
      expect(errors).toEqual([]);
    } finally { opponent.close(); }
  });
}

test("Suncrest shows both full rosters on a laptop without scrolling", async ({page,request}) => {
  test.setTimeout(90_000);
  const errors = browserErrors(page);
  await page.setViewportSize({width:1366,height:768});
  const {start} = await setup(page,request,"suncrest");
  await page.getByTestId("pvp-fill-15").click();
  await start();
  for (const selector of ["#party","#pvpOpponents"]) {
    const list = page.locator(selector);
    await expect(list.locator(":scope > *")).toHaveCount(15);
    await expect(list).toBeInViewport({ratio:1});
    expect(await list.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  }
  expect(errors).toEqual([]);
});

test.describe("touch tactics", () => {
  test.use({viewport:{width:390,height:844}, hasTouch:true, isMobile:true});
  test("riders dismount at a banner, moving interrupts the channel, and a second tap opens the base", async ({page,request}) => {
    test.setTimeout(90_000);
    const errors = browserErrors(page);
    const {start, action, state} = await setup(page,request,"suncrest",true);
    const opponent = await idleOpponent();
    try {
      const playerId = await start();
      const mount = page.getByTestId("mount-button");
      await mount.tap();
      await expect(mount).toHaveAttribute("aria-pressed","true");
      const {x,y,z} = (await state()).battleground.bases.find((b:{id:string}) => b.id === "farm");
      const place = () => action("place_player",{playerId,x:x+2,y,z});
      await place();
      const prompt = page.getByTestId("pvp-flag-interact");
      const cast = page.getByTestId("cast-bar");
      await expect(prompt).toContainText("Assault Farm");
      await prompt.tap();
      await expect(mount).toHaveAttribute("aria-pressed","false");
      await expect(cast).toContainText("Assault Farm");
      await expect(prompt).toBeHidden();
      await page.getByTestId("move-stick").tap({position:{x:40,y:65}});
      await expect.poll(async () => (await state()).players[playerId].casting).toBeNull();
      await page.setViewportSize({width:568,height:320});
      await place();
      await expect(prompt).toBeInViewport({ratio:1});
      await prompt.tap();
      await expect(cast).toContainText("Assault Farm");
      await action("advance_basin",{seconds:11});
      await expect(page.locator('#bgScore [data-base="farm"]')).toHaveAttribute("data-team","red");
      await page.locator("#bgStats").tap();
      await expect(page.locator("#bgLive .self td").nth(6)).toHaveText("1");
      expect(errors).toEqual([]);
    } finally { opponent.close(); }
  });

  test("15v15 map, compass and live statistics fit both orientations", async ({page, request}) => {
    test.setTimeout(120_000);
    const errors = browserErrors(page);
    const {start} = await setup(page,request,"suncrest",true);
    await page.getByTestId("pvp-fill-15").tap();
    await start();
    for (const [width,height] of [[320,568],[568,320],[844,390],[390,844]]) {
      await page.setViewportSize({width,height});
      await page.locator("#pvpMap").tap();
      await expect(page.locator("#bgBaseDetails > div")).toHaveCount(5);
      await expect(page.locator("#bgBaseDetails")).toContainText(/\d+ m/);
      await expect(page.locator("#bgCloseMap")).toBeInViewport({ratio:1});
      await expect(page.locator("#pvpMap")).toBeInViewport({ratio:1});
      await page.locator("#bgMapStats").tap();
      const live = page.getByTestId("pvp-battleground-live");
      await expect(live.locator("tbody tr")).toHaveCount(30);
      if (width <= 600) {
        await page.locator("#bgLive").getByRole("button",{name:"Damage & healing"}).tap();
        await expect(live).toHaveAttribute("data-view","output");
        await expect(live.getByRole("button",{name:"Damage Done"})).toBeVisible();
      }
      await expect(page.locator("#bgCloseStats")).toBeInViewport({ratio:1});
      await page.locator("#bgCloseStats").tap();
      await expect(live).toBeHidden();
    }
    await page.locator("#bgStats").tap();
    await expect(page.getByTestId("pvp-battleground-live")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
