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
  test(arena + " · hold Ctrl+X for live results, including during a capture", async ({page,request}) => {
    test.setTimeout(120_000);
    const targets:boolean[] = [];
    let casts = 0;
    const errors = browserErrors(page);
    page.on("websocket", ws => ws.on("framesent", ({payload}) => {
      const message = JSON.parse(String(payload));
      if (message.type === "cycle_target") targets.push(message.ally);
      if (message.type === "cast_ability") casts++;
    }));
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
      await page.keyboard.down("Control");
      await page.keyboard.down("Tab");
      await expect(live).toBeHidden();
      await page.keyboard.up("Tab");
      await page.keyboard.down("x");
      await page.keyboard.down("x");
      await expect(live).toBeVisible();
      await expect(live.locator("tbody tr")).toHaveCount(2);
      for (const name of ["Last Hits", "Damage Taken", "Healing Received"]) {
        await expect(live.getByRole("button", {name})).toBeVisible();
      }
      await page.keyboard.up("Control");
      await expect(live).toBeHidden();
      await page.keyboard.up("x");
      await page.keyboard.press("m");
      await page.keyboard.down("l");
      await expect(map).toHaveAttribute("aria-expanded","false");
      await expect(live).toBeVisible();
      await page.keyboard.up("l");
      await expect(live).toBeHidden();
      expect(targets).toEqual([]);
      expect(casts).toBe(0);
      await page.keyboard.press("Shift+Tab");
      await expect.poll(() => targets).toEqual([true]);
      await expect(live).toBeHidden();
      await page.keyboard.press("Tab");
      await expect.poll(() => targets).toEqual([true, false]);
      if (arena === "suncrest") {
        const base = (await state()).battleground.bases.find((b:{id:string}) => b.id === "forge");
        const {x,y,z} = base;
        await action("place_player",{playerId,x:x+2,y,z});
        await expect(page.getByTestId("pvp-flag-interact")).toContainText("Assault Forge");
        await page.keyboard.press("t");
        await expect(page.getByTestId("cast-bar")).toContainText("Assault Forge");
        await page.keyboard.down("Control");
        await page.keyboard.down("x");
        await expect(live.locator(".self [data-key=flagCaptures]")).toHaveText("0");
        await action("advance_basin",{seconds:11});
        await expect(live.locator(".self [data-key=flagCaptures]")).toHaveText("1");
        await expect(page.locator('#bgScore [data-base="forge"]')).toHaveAttribute("data-contested","");
        await page.keyboard.up("x");
        await expect(live).toBeHidden();
        await page.keyboard.up("Control");
        await page.keyboard.press("m");
        await expect(page.locator("#bgBaseDetails")).toContainText(/ForgeRed · \d+s/);
        await action("advance_basin",{seconds:73});
        await expect(page.locator('#bgScore [data-resources="red"] strong')).toHaveText("10");
        await expect(page.locator('#bgScore [data-base="forge"]')).not.toHaveAttribute("data-contested","");
        await page.keyboard.down("Control");
        await page.keyboard.down("x");
        await expect(live).toBeVisible();
        await action("advance_basin",{seconds:2400});
        await expect(live).toBeHidden();
        await page.keyboard.up("x");
        await page.keyboard.up("Control");
        const end = page.getByTestId("pvp-battleground-results");
        await expect(end.getByRole("button",{name:"Bases Assaulted"})).toBeVisible();
        await expect(page.locator("#pvpWinner")).toContainText("Team Red wins · Team Blue 0 – 2000 Team Red");
      } else {
        await action("place_player",{playerId,x:-1.32,y:52.60,z:320.42});
        await page.getByTestId("pvp-flag-interact").click();
        await page.keyboard.down("Control");
        await page.keyboard.down("x");
        await expect(live.getByRole("button",{name:"Flag Captures"})).toBeVisible();
        await action("place_player",{playerId,x:46.17,y:46.20,z:-303.49});
        await expect(live.locator(".self [data-key=flagCaptures]")).toContainText("1");
        await live.getByRole("button",{name:"Flag Captures"}).click();
        await expect(live.locator("tbody tr").first()).toHaveClass(/self/);
        await page.keyboard.up("x");
        await page.keyboard.up("Control");
      }
      expect(errors).toEqual([]);
    } finally { opponent.close(); }
  });
}

for (const arena of ["emberfall","suncrest"] as const) {
  test(arena + " · mount, flag cursor and objective animations follow the match", async ({page,request}) => {
    test.setTimeout(90_000);
    const errors = browserErrors(page);
    const {start, action, state} = await setup(page,request,arena);
    const opponent = await idleOpponent();
    try {
      const playerId = await start();
      const canvas = page.locator("#renderCanvas");
      const pose = () => canvas.evaluate((el,id) => {
        const node = (el as any).scene.getTransformNodeByName(id);
        const {castId, rig, swimming} = node.metadata;
        return {
          castId, stowed:!!rig.stowed, swimming,
          reaching:rig.arms.some((a:any) => a.arm.rotation.x > .7),
          swimmingForward:rig.chest.rotation.x < -.75,
        };
      }, playerId);
      await page.keyboard.press("b");
      await expect.poll(pose).toMatchObject({castId:"emberfall_warhorse",stowed:true,reaching:true});
      await expect(page.getByTestId("mount-button")).toHaveAttribute("aria-pressed","true");
      await page.keyboard.press("b");
      await expect.poll(pose).toMatchObject({stowed:false});

      const basin = arena === "suncrest";
      const bg = (await state()).battleground;
      const {x,y,z} = basin ? bg.bases.find((b:{id:string}) => b.id==="forge") : bg.flags.find((f:{team:string}) => f.team==="blue");
      await action("place_player",{playerId,x:x+2,y,z});
      await expect(page.getByTestId("pvp-flag-interact")).toBeVisible();
      // Project the actual mast to hit the same pickable geometry players see.
      await expect(async () => {
        const mast = await canvas.evaluate((el,flag) => {
          const scene = (el as any).scene;
          const staff = scene.meshes.find((m:any)=>m.metadata?.flag===flag && !m.name.startsWith("silk-"));
          const center = staff.getBoundingInfo().boundingSphere.centerWorld;
          const clip = scene.getTransformMatrix();
          const viewport = scene.activeCamera.viewport.toGlobal(el.clientWidth,el.clientHeight);
          const point = center.constructor.Project(center,clip.constructor.Identity(),clip,viewport);
          return {x:point.x,y:point.y};
        }, basin ? "forge" : "blue");
        await page.mouse.move(mast.x,mast.y);
        await expect(canvas).toHaveCSS("cursor","pointer",{timeout:500});
      }).toPass({timeout:5000});
      await page.mouse.down();
      await page.mouse.up();
      await expect(canvas).not.toHaveCSS("cursor","pointer");
      if (basin) {
        await expect.poll(pose).toMatchObject({castId:"suncrest_capture",stowed:true,reaching:true});
        const neutralHalf = page.locator('#bgScore [data-base="forge"] .bgNeutralHalf');
        await action("advance_basin",{seconds:11});
        await expect(neutralHalf).toBeVisible();
        await action("advance_basin",{seconds:61});
        await expect(neutralHalf).toBeHidden();
        await action("place_player",{playerId,x:32,y:-1.15,z:72});
        await expect.poll(pose).toMatchObject({swimming:1,swimmingForward:false,stowed:true});
        await page.keyboard.down("w");
        await expect.poll(pose).toMatchObject({swimming:1,swimmingForward:true});
        await page.keyboard.up("w");
        await action("place_player",{playerId,x:x+2,y,z});
        await expect.poll(pose).toMatchObject({swimming:0,stowed:false});
      } else {
        await expect(page.locator('#selfEffects [data-ability-id="emberfall_flag_blue"]')).toBeVisible();
      }
      expect(errors).toEqual([]);
    } finally { opponent.close(); }
  });
}

for (const mobile of [false, true]) {
  test.describe(mobile ? "touch fall" : "desktop fall", () => {
    test.use(mobile ? {viewport:{width:390,height:844}, hasTouch:true, isMobile:true} : {});
    test("walking off Emberfall's high ramp causes a single visible landing hit", async ({page, request}) => {
      test.setTimeout(90_000);
      const errors = browserErrors(page);
      const {start, action, state} = await setup(page, request, "emberfall", mobile);
      const opponent = await idleOpponent();
      try {
        const playerId = await start();
        const hero = async () => (await state()).players[playerId];
        const full = (await hero()).maxHealth;
        await action("place_player", {playerId, x:-14, y:62.68, z:286});
        if (mobile) {
          const box = (await page.getByTestId("move-stick").boundingBox())!;
          const session = await page.context().newCDPSession(page);
          await session.send("Input.dispatchTouchEvent", {type:"touchStart", touchPoints:[
            {id:1, x:box.x + box.width*.84, y:box.y + box.height*.5}
          ]});
          await expect.poll(async () => (await hero()).jumping).toBe(true);
          await session.send("Input.dispatchTouchEvent", {type:"touchEnd", touchPoints:[]});
        } else {
          await page.keyboard.down("d");
          await expect.poll(async () => (await hero()).jumping).toBe(true);
          await page.keyboard.up("d");
        }
        const amount = full * .045 * (62.68 - 52.08 - 6) / (1 + (await hero()).stats.armor / 100);
        const impact = page.locator('[data-testid="floating-damage"][data-kind="incoming"][data-unit="' + playerId + '"]');
        await expect(impact).toHaveText(String(Math.round(amount)));
        const landed = await hero();
        expect(landed.jumping).toBe(false);
        expect(landed.position.y).toBeCloseTo(52.08);
        expect(landed.hp).toBeCloseTo(full - amount, 1);
        expect(errors).toEqual([]);
      } finally {
        opponent.close();
      }
    });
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
      await expect(page.locator("#bgLive .self [data-key=flagCaptures]")).toHaveText("1");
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
