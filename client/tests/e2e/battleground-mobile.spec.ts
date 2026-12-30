import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";

const api = process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000";
const endpoint = api + "/debug/pvp/";
const blue = {x:-1.32, y:52.60, z:320.42};
const red = {x:46.17, y:46.20, z:-303.49};

test.use({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true});

async function setup(page: Page, request: APIRequestContext) {
  const action = async (action: string, payload = {}) => {
    const response = await request.post(endpoint + "action", {data: {action, payload}});
    expect(response.ok()).toBe(true);
  };
  const state = async () => (await request.get(endpoint + "state")).json();
  await action("reset_match");
  await page.goto("/pvp?q=low");
  await page.getByTestId("pvp-mode-battleground").tap();
  const team = page.locator(".pvpMobileTeams [data-team=red]");
  await team.tap();
  await expect(team).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("pvp-class-mage").tap();
  await page.getByTestId("pvp-quick-build").tap();
  const start = async () => {
    await expect(page.locator("#renderCanvas")).toHaveAttribute("data-emberfall", "ready", {timeout:30000});
    await page.getByTestId("pvp-ready").tap();
    await expect(page.getByTestId("pvp-score")).toBeVisible({timeout:15000});
    await action("set_elapsed", {seconds:2});
    const {players} = await state();
    return Object.keys(players).find(id => players[id].team === "red" && !players[id].isBot)!;
  };
  return {start, action, state};
}

async function finger(control: Locator, id: number) {
  const box = (await control.boundingBox())!;
  return {id, x: box.x + box.width/2, y: box.y + box.height/2};
}

test("10v10 keeps touch controls clear on rotation and has selectable rosters, map and stats", async ({page,request,browserName}) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => localStorage.setItem("sunfall-settings", JSON.stringify({autoWalk:true})));
  const {start, state} = await setup(page, request);
  await page.getByTestId("pvp-fill-10").tap();
  const id = await start();
  const ally = page.locator("#party .partyFrame:not(.self)");
  const foes = page.getByTestId("pvp-enemy-frame");
  await expect(ally.first()).toBeHidden();
  await expect(foes.first()).toBeHidden();
  await page.getByTestId("bg-allies").tap();
  await expect(ally).toHaveCount(9);
  await ally.first().tap();
  await expect(page.locator("#target")).toHaveClass(/friendly/);
  await page.getByTestId("bg-foes").tap();
  await expect(ally.first()).toBeHidden();
  await expect(foes).toHaveCount(10);
  await foes.first().tap();
  await expect.poll(async () => (await state()).players[id].targetId).toBe(await foes.first().getAttribute("data-id"));
  await page.getByTestId("bg-foes").tap();
  for (const [width,height] of [[320,568],[568,320],[844,390],[1180,820]]) {
    await page.setViewportSize({width,height});
    await expect.poll(() => page.locator("#hud").evaluate(root => {
      const blocks = [".self.partyFrame","#bgScore","#target",".settingsButton","#bgLists","#moveStick","#mobileActions","#action","#pvpMap","#mount","#autoWalk"];
      const boxes = blocks.map(selector => root.querySelector(selector)!.getBoundingClientRect());
      return blocks.filter((_,i) => {
        const a = boxes[i];
        return !a.width || !a.height || a.x < 0 || a.y < 0 || a.right > innerWidth || a.bottom > innerHeight ||
          boxes.slice(i+1).some(b => a.right > b.x && b.right > a.x && a.bottom > b.y && b.bottom > a.y);
      });
    })).toEqual([]);
  }
  await page.setViewportSize({width:568,height:320});
  if (browserName === "chromium") {
    const session = await page.context().newCDPSession(page);
    await page.getByTestId("bg-allies").tap();
    const scroll = page.locator("#party");
    const box = (await scroll.boundingBox())!;
    const start = {id: 1, x: box.x + 30, y: box.y + box.height - 16};
    await session.send("Input.dispatchTouchEvent", {type:"touchStart",touchPoints:[start]});
    for (let dy=10; dy<box.height-20; dy+=10) {
      await session.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{...start,y:start.y-dy}]});
    }
    await session.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await expect.poll(() => scroll.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    expect((await state()).players[id].targetId).toBe(await foes.first().getAttribute("data-id"));
    await page.getByTestId("bg-allies").tap();
  }
  await page.locator("#pvpMap").tap();
  await expect(page.locator("#bgDetail-blue")).toContainText(/\d+ m/);
  await page.locator("#bgCloseMap").tap();
  await page.locator("#hud .settingsButton").tap();
  await page.locator("#bgDisplay summary").tap();
  await expect(page.locator("#bgPlayerStats .statRow").first()).toBeVisible();
  await page.locator("#bgAllyMeters").tap();
  await expect(page.locator("#bgAllyMeters")).toBeChecked();
  await page.getByRole("button",{name:"Close settings"}).tap();
  await expect(page.locator("#gameSettings")).toBeHidden();
});

test("a second finger takes a flag, moves and casts, then a confirmed drop cannot remove the lockout", async ({page, request, browserName}) => {
  test.skip(browserName !== "chromium", "Independent touch points use the Chromium input driver");
  test.setTimeout(120_000);
  const messages: string[] = [];
  page.on("websocket", ws => ws.on("framesent", ({payload}) => messages.push(JSON.parse(String(payload)).type)));
  const {start, action, state} = await setup(page, request);
  // Meteor is targeted. Put a ground spell on the bar for the placement test.
  await page.getByTestId("pvp-spell-mage_meteor").tap();
  await page.getByTestId("pvp-spell-mage_flamestrike").tap();
  await expect(page.getByTestId("pvp-spell-mage_flamestrike")).toHaveAttribute("aria-pressed","true");
  const opponent = new WebSocket(api.replace(/^http/,"ws") + "/ws/pvp");
  try {
    await new Promise(resolve => opponent.addEventListener("message",resolve,{once:true}));
    for (const message of [{type:"select_team",team:"blue"},{type:"select_class",classId:"priest"},{type:"quick_build"},{type:"ready",ready:true}])
      opponent.send(JSON.stringify(message));
    const playerId = await start();
    const place = (where: typeof red) => action("place_player",{playerId,...where});
    await place(blue);
    const prompt = page.getByTestId("pvp-flag-interact");
    await expect(prompt).toBeVisible();
    const session = await page.context().newCDPSession(page);
    const touch = (type:"touchStart"|"touchMove"|"touchEnd", ...touchPoints: {id:number; x:number; y:number}[]) =>
      session.send("Input.dispatchTouchEvent", {type,touchPoints});
    const stick = await finger(page.getByTestId("move-stick"),1);
    const take = await finger(prompt,2);
    const nova = await finger(page.getByTestId("ability-slot-3"),3);
    const moving = {...stick,y:stick.y+25};
    await touch("touchStart",stick);
    await touch("touchStart",stick,take);
    await touch("touchEnd",take);
    const effect = (name:string) => page.locator('#selfEffects [data-ability-id="emberfall_'+name+'"]');
    await expect(effect("flag_blue")).toBeVisible();
    await touch("touchMove",moving);
    await touch("touchStart",moving,nova);
    await touch("touchEnd",nova);
    await expect.poll(async () => (await state()).players[playerId].position.z).toBeLessThan(318);
    await touch("touchEnd");
    for (const event of ["interact_flag","cast_ability"]) expect(messages.filter(e => e === event)).toHaveLength(1);
    await effect("flag_blue").tap();
    await expect(page.getByRole("button",{name:"Drop flag"})).toBeVisible();
    expect((await state()).battleground.flags[0].carrierId).toBe(playerId);
    await page.getByRole("button",{name:"Drop flag"}).tap();
    await effect("recent_drop").tap();
    await expect(page.locator("#effectTooltip")).toContainText("Debuff");
    await expect(page.locator("#effectTooltip [data-cancel]")).toHaveCount(0);
    await page.locator("#effectTooltip button").tap();
    await expect(prompt).toBeVisible({timeout:8000});
    await prompt.tap();
    await expect(effect("flag_blue")).toBeVisible();
    await place(red);
    await expect.poll(async () => (await state()).battleground.scores.red).toBe(1);
    await page.setViewportSize({width:844,height:390});
    await place({x:18,y:15,z:92});
    // Let the client render the new position before picking a point on the terrain.
    await expect.poll(() => page.getByTestId("arena").evaluate(
      el => (el as any).scene.activeCamera.target.z,
    )).toBeCloseTo(92, 1);
    await page.locator('#action [data-ability-id="mage_flamestrike"]').tap();
    await expect(page.locator("#target")).toHaveClass(/aiming/);
    await page.touchscreen.tap(420,215);
    await expect.poll(() => messages.filter(e=>e==="cast_ability").length).toBe(2);
    await expect(page.locator("#target")).not.toHaveClass(/aiming/);
  } finally { opponent.close(); }
});
