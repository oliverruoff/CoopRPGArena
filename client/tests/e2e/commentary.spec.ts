import { expect, test } from "@playwright/test";
import { Commentary, type Fight, type CommentaryCall } from "../../src/commentary";

const hero = (hp: number, classId = "warrior") => ({ classId, hp, maxHealth: 100, dead: hp <= 0 });
const fight = (players: Fight["players"], enemies: Fight["enemies"] = {}): Fight =>
  ({ players, enemies, matchState: "running", wave: {number: 1, state:"active"} });
function scenario(initial: Fight | null) {
  const calls: CommentaryCall[] = [];
  const voice = new Commentary();
  let before = initial;
  function tick(now: number, after: Fight, available = true) {
    voice.observe(before, after, now, name => {
      if (available) calls.push(name);
      return available;
    });
    before = after;
  }
  return { calls, tick };
}

test("all eight heroes have their own strict low and recovery thresholds", () => {
  for (const id of ["warrior","hunter","mage","rogue","priest","paladin","druid","shaman"]) {
    const hp = (value: number) => fight({a:hero(value, id)});
    const {calls, tick} = scenario(hp(100));
    tick(0, hp(10));
    tick(500, hp(10));
    tick(900, hp(9.9));
    tick(1000, hp(9.9));
    expect(calls).toEqual([]);
    tick(1100, hp(9.9));
    tick(2500, hp(13));
    tick(5000, hp(8));
    tick(7000, hp(30));
    tick(8000, hp(30.1));
    tick(8500, hp(30));
    tick(9800, hp(31));
    tick(10400, hp(31));
    expect(calls).toEqual([id+"-low"]);
    tick(10500, hp(31));
    tick(11200, hp(100));
    expect(calls).toEqual([id+"-low", id+"-safe"]);
    tick(15000, hp(9));
    tick(15500, hp(9));
    tick(15900, hp(80));
    tick(19500, hp(80));
    expect(calls).toHaveLength(2);
    tick(22000, hp(9));
    tick(22300, hp(9));
    expect(calls).toEqual([id+"-low", id+"-safe", id+"-low"]);
  }
});

test("reconnect, healing before playback, death, spectator, and wave boundaries do not invent rescues", () => {
  const healthy = fight({a: hero(100)});
  const low = fight({a: hero(8)});
  const {calls,tick} = scenario(null);
  tick(0, low);
  tick(500, low);
  tick(800, healthy);
  tick(1300, low);
  tick(1600, low, false);
  tick(1750, healthy);
  tick(3700, healthy);
  tick(4000, fight({a: {...hero(3), spectator:true}}));
  tick(4500, low);
  tick(4800, low);
  tick(5200, healthy);
  expect(calls).toEqual([]);
  tick(5300, low);
  tick(5500, low);
  tick(6000, fight({a: hero(0)}));
  tick(6500, healthy);
  tick(10500, healthy);
  tick(30000, low);
  tick(30300, low);
  tick(30700, {...healthy, wave:{state:"break", number:1}});
  tick(36000, {...healthy, wave:{state:"active", number:2}});
  expect(calls).toEqual(["warrior-low", "warrior-low"]);
});

test("party burst damage is one call, not a series of low and saved lines", () => {
  const party = (a: number,b: number,c = 100) => fight({a:hero(a), b:hero(b,"mage"), c:hero(c,"rogue")});
  const {calls,tick} = scenario(party(80,90));
  tick(100, party(8,90));
  tick(200, party(7,3));
  tick(300, party(6,3));
  tick(600, party(95,4));
  tick(1000, party(95,90));
  tick(4000, party(95,90,3));
  tick(4400, party(95,90,3));
  tick(5000, party(95,90));
  expect(calls).toEqual(["party-low"]);
  tick(9000, party(95,90,3));
  tick(9200, party(95,90,3));
  expect(calls).toEqual(["party-low", "rogue-low"]);
});

test("a rescue belongs to the injured player even with two warriors", () => {
  const duo = (a: number, b: number) => fight({a:hero(a), b:hero(b)});
  const {calls,tick} = scenario(duo(80,20));
  tick(0, duo(8,20));
  tick(200, duo(8,20));
  tick(900, duo(12,75));
  tick(5000, duo(12,100));
  expect(calls).toEqual(["warrior-low"]);
  tick(6000, duo(50,100));
  tick(7000, duo(50,100));
  expect(calls).toEqual(["warrior-low","warrior-safe"]);
});

test("one highlight per wave and a shared cooldown across waves", () => {
  const mobs = (count:number) => fight({},Object.fromEntries(Array.from({length:count}, (_,i)=>[i,{boss:false}])));
  const boss = (hp:number) => ({...fight({}, {dragon:{boss:true, hp, maxHealth:100}}),wave:{number:5, state:"active", boss:true}});
  const {calls,tick} = scenario(mobs(13));
  tick(0, mobs(10));
  tick(4000, mobs(9));
  tick(4100, mobs(9));
  expect(calls).toEqual([]);
  tick(4200, mobs(6));
  tick(5000, mobs(2));
  tick(6500, boss(40));
  tick(7000, boss(15));
  expect(calls).toEqual(["onslaught"]);
  tick(36000, boss(25));
  tick(36300, boss(15));
  tick(36400, boss(11));
  tick(36500, boss(4));
  expect(calls).toEqual(["onslaught","finish"]);
});
