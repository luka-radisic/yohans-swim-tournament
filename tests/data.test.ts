import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_SAVE, EVENT_LIST, EVENTS, loadGhostReplay, loadProgress, parseProgress,
  POOL_LENGTH_METERS, saveGhostReplay, saveProgress, VENUES,
} from "../src/game/data";
import type { GhostFrame } from "../src/game/types";

test("the event schedule fits the pool, including medley order and every tour default", () => {
  assert.deepEqual(VENUES.map((v) => v.stage), VENUES.map((_, i) => i + 1));
  assert.equal(new Set(VENUES.map((v) => v.id)).size, VENUES.length);
  for (const venue of VENUES) assert.ok(EVENTS[venue.defaultEvent]);
  for (const event of EVENT_LIST) {
    assert.equal(event.laps * POOL_LENGTH_METERS, event.distanceMeters);
    assert.equal(event.strokesByLap.length, event.laps);
  }
  assert.deepEqual(EVENTS["200m_im"].strokesByLap, ["butterfly", "backstroke", "breaststroke", "freestyle"]);
});

test("empty saves never share nested progress", () => {
  const first = loadProgress();
  first.upgrades.suit = 5;
  first.stats.goldMedals = 99;
  first.polaroidsUnlocked.push("bad");
  assert.deepEqual(loadProgress(), DEFAULT_SAVE);
  assert.equal(DEFAULT_SAVE.upgrades.suit, 1);
  assert.deepEqual(DEFAULT_SAVE.polaroidsUnlocked, []);
});

test("partial or corrupt saves keep valid data but cannot poison totals, kits or times", () => {
  const id = VENUES[0].id;
  const key = `${id}:50m_free`;
  const save = parseProgress({
    selectedKit: "constructor", unlockedStage: 500, coins: "100", difficulty: "pro",
    soundEnabled: false, ghostEnabled: 1, cameraMode: "unknown",
    upgrades: { suit: 7, lungs: -2, goggles: 2.5 },
    stageStars: { [id]: 99, unknown: 3 }, stageMedals: { [id]: "plastic" },
    stats: { racesCompleted: -2, longestCombo: 9, bestReaction: Infinity },
    polaroidsUnlocked: ["unknown", id, id], bestTimes: {
      [key]: 25.341, [`${id}:100m_free`]: -2, [`${id}:50m_fly`]: "10", other: 1,
    },
  });
  assert.equal(save.selectedKit, "club125");
  assert.equal(save.unlockedStage, VENUES.length);
  assert.equal(save.coins, DEFAULT_SAVE.coins);
  assert.equal(save.difficulty, "pro");
  assert.equal(save.cameraMode, "auto");
  assert.equal(save.soundEnabled, false);
  assert.equal(save.ghostEnabled, true);
  assert.deepEqual(save.upgrades, { ...DEFAULT_SAVE.upgrades, suit: 5 });
  assert.deepEqual(save.stageStars, { [id]: 3 });
  assert.deepEqual(save.stageMedals, {});
  assert.deepEqual(save.stats, { ...DEFAULT_SAVE.stats, longestCombo: 9 });
  assert.deepEqual(save.polaroidsUnlocked, [id]);
  assert.deepEqual(save.bestTimes, { [key]: 25.34 });
});

test("bad JSON, malformed replays and quota failures are recoverable", (t) => {
  let raw = "{";
  const localStorage = {
    getItem: () => raw,
    setItem: (_key: string, value: string) => { raw = value; },
  };
  Object.defineProperty(globalThis, "window", { value: { localStorage }, configurable: true });
  t.after(() => { Reflect.deleteProperty(globalThis, "window"); });
  const venue = VENUES[0].id;
  assert.deepEqual(loadProgress(), DEFAULT_SAVE);
  const read = () => loadGhostReplay(venue, "50m_free");
  assert.equal(read(), null);
  const frames: GhostFrame[] = Array.from({ length: 6 }, (_, i) => ({
    t: i / 20, x: i, z: 0, d: i, dir: 1, phase: "swimming", stroke: "freestyle",
  }));
  assert.equal(saveGhostReplay(venue, "50m_free", frames), true);
  assert.deepEqual(read(), frames);
  for (const bad of [null, { t: 2 }, { ...frames[5], t: 0 }, { ...frames[5], x: 51 }]) {
    raw = JSON.stringify([...frames.slice(0, 5), bad]);
    assert.equal(read(), null);
  }
  localStorage.setItem = () => { throw new Error("quota exceeded"); };
  assert.equal(saveGhostReplay(venue, "50m_free", frames), false);
});

test("v2 storage round-trips legacy progress and rejects incompatible or malformed roots", (t) => {
  const key = "yohans_swim_tournament_v2";
  const store = new Map<string, string>();
  const localStorage = {
    getItem: (name: string) => store.get(name) ?? null,
    setItem: (name: string, raw: string) => store.set(name, raw),
  };
  Object.defineProperty(globalThis, "window", { value: { localStorage }, configurable: true });
  t.after(() => { Reflect.deleteProperty(globalThis, "window"); });
  const legacy = { coins: 799, musicEnabled: false, cameraMode: "side", unlockedStage: 4 };
  store.set("yohans_swim_tournament_v1", JSON.stringify(legacy));
  assert.deepEqual(loadProgress(), DEFAULT_SAVE);
  store.set(key, JSON.stringify(legacy));
  const loaded = loadProgress();
  assert.deepEqual(loaded, { ...DEFAULT_SAVE, ...legacy });
  saveProgress(loaded);
  assert.equal(JSON.parse(store.get(key)!).version, 2);
  assert.deepEqual(loadProgress(), loaded);
  for (const bad of [[], null, true, "text", 2, ...[1, 3, null, "2", {}].map(version => ({ ...legacy, version }))]) {
    store.set(key, JSON.stringify(bad));
    assert.deepEqual(loadProgress(), DEFAULT_SAVE);
  }
});

test("storage access denial and failed writes leave the in-memory game usable", (t) => {
  const fail = () => { throw new Error("storage disabled"); };
  const browser = { localStorage: { getItem: fail, setItem: fail } };
  Object.defineProperty(globalThis, "window", { value: browser, configurable: true });
  t.after(() => { Reflect.deleteProperty(globalThis, "window"); });
  for (const denyGetter of [false, true]) {
    if (denyGetter) Object.defineProperty(browser, "localStorage", { get: fail });
    const save = loadProgress();
    assert.deepEqual(save, DEFAULT_SAVE);
    save.coins++;
    saveProgress(save);
    assert.equal(save.coins, 151);
    assert.equal(loadGhostReplay(VENUES[0].id, "50m_free"), null);
    assert.equal(saveGhostReplay(VENUES[0].id, "50m_free", []), false);
  }
});

test("malformed records cannot poison valid neighboring times, settings or statistics", () => {
  const id = VENUES[0].id;
  const valid = `${id}:50m_free`;
  const invalid = `${id}:100m_free`;
  for (const time of [Number.MAX_VALUE, 1e12, NaN, Infinity, -1, 0.001, "29", {}, null]) {
    const save = parseProgress({
      version: 2, stats: { bestReaction: 1e100, racesCompleted: 4, longestCombo: 1e90 },
      bestTimes: { [valid]: 20.005, [invalid]: time, constructor: 5 },
      selectedKit: "__proto__", soundEnabled: [], voicesEnabled: false,
      upgrades: "bad", stageMedals: [], polaroidsUnlocked: id,
    });
    assert.deepEqual(save, {
      ...DEFAULT_SAVE, bestTimes: { [valid]: 20.01 }, voicesEnabled: false,
      stats: { ...DEFAULT_SAVE.stats, racesCompleted: 4 },
    });
  }
});

test("ghost interpolation rejects extreme coordinates, time overflow and backwards progress", (t) => {
  const frames = Array.from({ length: 6 }, (_, i) => ({
    t: i / 20, x: i, z: -0.2, d: i, dir: 1, phase: "swimming", stroke: "freestyle",
  }));
  let raw = JSON.stringify(frames);
  const localStorage = { getItem: () => raw };
  Object.defineProperty(globalThis, "window", { value: { localStorage }, configurable: true });
  t.after(() => { Reflect.deleteProperty(globalThis, "window"); });
  const read = () => loadGhostReplay(VENUES[0].id, "50m_free");
  assert.deepEqual(read(), frames);
  for (const patch of [{ z: 1e308 }, { z: -1e308 }, { t: 1e308 }, { d: 2 }, { d: 51 },
    { phase: "unknown" }, { dir: 0 }, { stroke: "butterfly" }]) {
    raw = JSON.stringify([...frames.slice(0, 5), { ...frames[5], ...patch }]);
    assert.equal(read(), null);
  }
  raw = JSON.stringify({ version: 3, frames });
  assert.equal(read(), null);
});
