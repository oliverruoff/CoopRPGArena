import { expect, test } from "@playwright/test";

const api = process.env.ARENA_TEST_API ?? "http://127.0.0.1:8000";
const endpoint = api + "/debug/pvp/";
const blue = {x:-1.32,y:52.60,z:320.42}, red = {x:46.17,y:46.20,z:-303.49};

test("a runner can drop and recapture a flag, score three times and inspect the results", async ({page,request}) => {
  test.setTimeout(120_000);
  const action = async (action:string,payload={}) => {
    const response=await request.post(endpoint+"action",{data:{action,payload}});
    expect(response.ok()).toBe(true);
  };
  const state=async()=> (await request.get(endpoint+"state")).json();
  const errors:string[]=[];
  page.on("pageerror",err=>errors.push(err.message));
  page.on("console",msg=>{ if(msg.type()==="error") errors.push(msg.text()); });
  await action("reset_match");
  await page.goto("/pvp?q=low");
  for (const id of ["pvp-mode-battleground","team-red","pvp-class-mage","pvp-quick-build"])
    await page.getByTestId(id).click();

  // A second human client holds position so no AI can interfere with the test.
  const opponent=new WebSocket(api.replace(/^http/,"ws")+"/ws/pvp");
  try {
    await new Promise(resolve=>opponent.addEventListener("message",resolve,{once:true}));
    for (const message of [{type:"select_team",team:"blue"},{type:"select_class",classId:"priest"},{type:"quick_build"},{type:"ready",ready:true}])
      opponent.send(JSON.stringify(message));
    await expect(page.locator("#renderCanvas")).toHaveAttribute("data-emberfall","ready",{timeout:30000});
    await page.getByTestId("pvp-ready").click();
    await expect(page.getByTestId("pvp-score")).toBeVisible({timeout:15000});
    const {players}=await state();
    const playerId=Object.keys(players).find(id=>players[id].team==="red")!;
    const place = (where:typeof red)=>action("place_player",{playerId,...where});
    await action("set_elapsed",{seconds:2});
    const mount = page.getByTestId("mount-button");
    const rider = () => page.getByTestId("arena").evaluate((el, id) => {
      const rig = (el as any).scene.getTransformNodeByName(id).metadata.warhorse;
      return rig?.isEnabled() ? rig.metadata.legs.length : 0;
    }, playerId);
    await page.keyboard.press("b");
    await expect(page.getByTestId("cast-bar")).toContainText("Warhorse");
    await expect.poll(rider).toBe(4);
    await expect(mount).toHaveAttribute("aria-pressed", "true");
    await mount.click();
    await expect.poll(rider).toBe(0);
    const effect = (id:string)=>page.locator('#selfEffects [data-ability-id="emberfall_'+id+'"]');
    await place({x:32.05,y:35.9,z:-214.83});
    await expect(effect("speed")).toBeVisible();
    await effect("speed").click({button:"right"});
    await expect(effect("speed")).toHaveCount(0);
    const flag=effect("flag_blue");
    const prompt=page.getByTestId("pvp-flag-interact");
    await mount.click();
    await expect.poll(rider).toBe(4);
    await place(blue);
    await prompt.click();
    await expect(flag).toBeVisible();
    await expect(mount).toBeDisabled();
    await expect.poll(rider).toBe(0);
    await page.keyboard.press("b");
    await expect(page.locator("#castFailure")).toContainText("Flag carriers cannot mount");
    await flag.click({button:"right"});
    const lock=effect("recent_drop");
    await expect(lock).toHaveAttribute("data-kind","debuff");
    await lock.click({button:"right"});
    await expect(lock).toBeVisible();
    expect((await state()).battleground.flags[0].state).toBe("dropped");
    for(let i=1;i<=3;i++) {
      if(i>1) await place(blue);
      await expect(prompt).toBeVisible({timeout:18000});
      await page.keyboard.press("t");
      await expect(flag).toBeVisible();
      await page.keyboard.down("s");
      await expect.poll(async()=> (await state()).players[playerId].position.z).toBeLessThan(316);
      await page.keyboard.up("s");
      await place(red);
      await expect.poll(async()=> (await state()).battleground.scores.red).toBe(i);
    }
    const table=page.getByTestId("pvp-battleground-results");
    await expect(table.locator("tbody tr")).toHaveCount(2);
    await expect(table.locator(".self [data-key=flagCaptures]")).toContainText("3");
    await table.getByRole("button",{name:"Flag Captures"}).click();
    await expect(table.locator("tbody tr").first()).toHaveClass(/self/);
    expect(errors).toEqual([]);
  } finally { opponent.close(); }
});
