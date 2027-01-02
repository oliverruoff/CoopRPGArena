import { expect, test } from "@playwright/test";
import type { Scene } from "@babylonjs/core";

test("linked guards protect the king and a flying boss lands on his own target ring", async ({page,request}) => {
  test.setTimeout(55_000);
  const api=(process.env.ARENA_TEST_API || "http://127.0.0.1:8000")+"/debug/";
  async function debug(action:string,payload={}) {
    const response=await request.post(api+"action",{data:{action,payload}});
    expect(response.ok()).toBe(true);
    return response.json();
  }
  const state=async()=> (await request.get(api+"state")).json();
  const errors:string[]=[];
  page.on("pageerror", e=>errors.push(e.message));
  page.on("console", m=>{if(m.type()==="error") errors.push(m.text());});
  await debug("reset_match");
  await page.addInitScript(()=>localStorage.setItem("sunfall-settings", JSON.stringify({runes:true,adaptive:false})));
  await page.goto("/?q=low");
  await page.getByTestId("class-warrior").click();
  await page.locator("#quickBlessings").click();
  await page.getByTestId("ready-button").click();
  await expect(page.getByTestId("wave-counter")).toContainText("Wave 1",{timeout:16_000});
  const playerId=Object.keys((await state()).players)[0];
  const canvas=page.getByTestId("arena");
  const links=()=>canvas.evaluate(c=>{
    const scene=(c as HTMLCanvasElement & {scene:Scene}).scene;
    return scene.meshes.filter(m=>m.name.startsWith("heartwood-") && m.isEnabled() && m.isReady(true)).length;
  });
  const start=async (waveNumber:number,type:string) => {
    await debug("force_wave_start",{waveNumber});
    const {players,enemies}=await state();
    const p=players[playerId].position;
    const {enemyId}=await debug("spawn_enemy",{type,position:{x:p.x,z:p.z+6}});
    for(const id of Object.keys(enemies)) await debug("kill_enemy",{enemyId:id});
    await debug("set_player_hp",{playerId,hp:50000});
    await debug("set_enemy_hp",{enemyId,hp:650});
    return String(enemyId);
  };
  const king=await start(20,"thorn_king");
  const guards=async()=>Object.values<{id:string;linkedTo?:string}>((await state()).enemies).filter(e=>e.linkedTo===king);
  await expect.poll(links).toBe(3);
  const pair=await guards();
  expect(pair).toHaveLength(2);
  await debug("kill_enemy",{enemyId:pair[0].id});
  await expect.poll(links).toBe(2);
  expect((await state()).enemies[king].shielded).toBe(true);
  await debug("kill_enemy",{enemyId:pair[1].id});
  await expect.poll(links).toBe(0);
  expect((await state()).enemies[king].shielded).toBeUndefined();
  const drake=await start(15,"storm_drake");
  await expect(page.locator("#bossFrame")).toContainText("Ranged only");
  const heights=()=>canvas.evaluate((c,id)=>{
    const scene=(c as HTMLCanvasElement & {scene:Scene}).scene;
    return [scene.getTransformNodeByName(id)?.position.y ?? -1,scene.getMeshByName(id+"-ring")?.absolutePosition.y ?? -1];
  },drake);
  await expect.poll(async()=> (await heights())[0]).toBeGreaterThan(4);
  expect((await heights())[1]).toBeCloseTo(.045,1);
  await expect.poll(async()=> (await heights())[0],{timeout:12_000}).toBe(0);
  await expect(page.locator("#bossFrame")).not.toContainText("Ranged only");
  expect(errors).toEqual([]);
});
