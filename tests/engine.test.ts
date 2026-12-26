import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { DEFAULT_SAVE, EVENT_LIST, loadGhostReplay, saveGhostReplay, NUM_LANES, RIVALS, VENUES, YOHAN_LANE_INDEX } from "../src/game/data";
import { SwimRaceEngine, type RaceEngineConfig } from "../src/game/engine";
import type { RaceResult } from "../src/game/types";

// Run the real fixed-step simulation without animation frames, canvas rendering or browser audio.
beforeEach(() => { mock.method(Math, "random", () => 0.5); });
afterEach(() => mock.restoreAll());

function heat(config: Partial<RaceEngineConfig> = {}) {
  const results: RaceResult[] = [];
  const canvas = { getContext: () => ({}) } as unknown as HTMLCanvasElement;
  const engine = new SwimRaceEngine(canvas, {
    venue: VENUES[0], eventId: "50m_free", mode: "tour", difficulty: "arcade",
    cameraMode: "auto", p1KitId: "club125", pureTimeTrial: false,
    upgrades: DEFAULT_SAVE.upgrades, ghostEnabled: false, ...config,
    onFinish: (result) => {
      results.push(result);
      config.onFinish?.(result);
    },
  });
  const tick = (count = 1) => {
    for (let i = 0; i < count; i++) engine["step"](1 / 120);
  };
  return { engine, swimmers: engine["swimmers"], results, tick };
}

for (const mode of ["tour", "quick", "versus"] as const) {
  test(`${mode} fills each lane once and rotates rivals from the venue seed`, () => {
    for (const venue of VENUES) {
      const { swimmers } = heat({ venue, mode });
      assert.equal(swimmers.length, NUM_LANES);
      assert.deepEqual(swimmers.map((s) => s.lane).sort(), [0, 1, 2, 3, 4, 5]);
      assert.equal(swimmers[0].lane, YOHAN_LANE_INDEX);
      const players = swimmers.filter((s) => s.isPlayer);
      assert.deepEqual(players.map((s) => s.playerIndex), mode === "versus" ? [0, 1] : [0]);
      const rivals = swimmers.filter((s) => !s.isPlayer);
      assert.equal(new Set(rivals.map((s) => s.name)).size, rivals.length);
      rivals.forEach((s, i) => assert.equal(s.name, RIVALS[(venue.stage - 1 + i) % RIVALS.length].name));
    }
  });
}

test("a frozen clock cannot give a rival a finish during the podium delay", () => {
  const { engine, swimmers, tick, results } = heat();
  engine["raceState"] = "racing";
  engine["raceElapsed"] = 20;
  for (const swimmer of swimmers) {
    swimmer.phase = "swimming";
    swimmer.xMeters = swimmer.isPlayer ? 49.749 : 49.65;
    swimmer.vx = 2;
  }
  tick();
  const snapshot = engine["buildHudSnapshot"]();
  assert.equal(snapshot.raceState, "finished");
  assert.equal(snapshot.p1.rank, 1);
  const distance = swimmers[1].totalDistanceMeters;
  tick(240);
  assert.equal(swimmers[1].totalDistanceMeters, distance);
  assert.equal(swimmers[1].finishTime, null);
  assert.equal(results.length, 1);
  const [result] = results;
  assert.equal(result.finishTime, 20.01);
  assert.equal(result.standings[0].time, result.finishTime);
  for (const row of result.standings.slice(1)) {
    assert.ok(row.estimated && row.deltaToWinner > 0);
  }
});

test("versus waits for both touches and awards a shared win independent of name or lane", () => {
  const { engine, swimmers, tick, results } = heat({ mode: "versus" });
  engine["raceState"] = "racing";
  engine["raceElapsed"] = 18.187;
  const [p1, p2] = swimmers;
  p2.name = p1.name;
  for (const s of [p1, p2]) {
    s.phase = "swimming";
    s.vx = 2;
    s.xMeters = s === p2 ? 49.749 : 49.73;
  }
  tick();
  assert.equal(p2.phase, "finished");
  assert.equal(p1.phase, "swimming");
  tick();
  assert.equal(p1.rank, 1);
  assert.equal(p2.rank, 1);
  tick(200);
  assert.equal(results[0].medal, "gold");
  assert.equal(results[0].isNewRecord, true);
  assert.deepEqual(results[0].standings.slice(0, 2).map((s) => [s.rank, s.time, s.deltaToWinner]), [
    [1, 18.2, 0], [1, 18.2, 0],
  ]);
});

test("each event reaches its final lap once and emits a single timed result", () => {
  for (const event of EVENT_LIST) {
    const { tick, swimmers, results } = heat({ eventId: event.id });
    const strokes = new Map<number, string>();
    for (let i = 0; i < 120 * 220 && results.length === 0; i++) {
      tick();
      strokes.set(swimmers[0].lap, swimmers[0].stroke);
    }
    tick(240);
    assert.equal(results.length, 1, event.id);
    assert.deepEqual([...strokes.values()], event.strokesByLap);
    assert.equal(swimmers[0].totalDistanceMeters, event.distanceMeters);
    assert.ok(results[0].finishTime > 0);
    assert.equal(results[0].standings.find((row) => row.isPlayer)?.rank, results[0].rank);
  }
});

test("consuming a freestyle beat leaves the opposite arm as the next visible note", () => {
  const { engine, swimmers } = heat();
  const [player] = swimmers;
  player.phase = "swimming";
  player.beatFrac = 0.5;
  engine.handleInputDown(0, "L");
  const notes = engine["buildHudSnapshot"]().p1.upcomingNotes.filter((note) => !note.consumed);
  assert.equal(notes[0].kind, "R");
  assert.equal(notes[1].kind, "L");
});

test("final-lap BPM boost keeps the beat clock continuous without jumping beats", () => {
  const { engine, swimmers, tick } = heat({ eventId: "100m_free", mode: "versus" });
  engine["raceState"] = "racing";
  engine["raceElapsed"] = 22.0;
  const [p1, p2] = swimmers;
  p1.phase = "flip_turn";
  p1.turnQuality = "PERFECT";
  p1.turnTimer = 0.35;
  p2.phase = "swimming";
  tick();
  const beatBefore = p2.beatIndex + p2.beatFrac;
  const bpmBefore = engine["bpm"];
  tick();
  const beatAfter = p2.beatIndex + p2.beatFrac;
  assert.ok(engine["bpm"] > bpmBefore);
  assert.ok(beatAfter >= beatBefore && beatAfter - beatBefore < 0.1, `unexpected jump: ${beatBefore} -> ${beatAfter}`);
});

test("successive on-beat dolphin kicks at low speed count once per visible mark", () => {
  const { engine, swimmers, tick } = heat();
  engine["raceState"] = "racing";
  const [player] = swimmers;
  player.phase = "underwater";
  player.holdingDive = true;
  player.vx = 1.8;
  tick(26);
  engine.handleInputDown(0, "L");
  assert.equal(player.combo, 1);
  assert.equal(engine["buildHudSnapshot"]().p1.upcomingNotes[0].consumed, true);
  tick(52);
  assert.ok(player.underwaterDistance < 2.2);
  engine.handleInputDown(0, "R");
  assert.equal(player.cavitationCount, 0);
  assert.equal(player.combo, 2);
  engine.handleInputDown(0, "L");
  assert.equal(player.cavitationCount, 1);
});

test("a perfect start counts toward the best combo even before the first stroke", () => {
  const { engine, swimmers } = heat();
  engine["countdownStage"] = "go";
  engine.handleInputDown(0, "L");
  assert.equal(swimmers[0].jumpLabel, "PERFECT POP!");
  assert.equal(swimmers[0].maxCombo, 3);
});

test("the breakout meter counts the dive from the wall and the 15 m limit is enforced", () => {
  const { engine, swimmers, tick } = heat();
  engine["raceState"] = "racing";
  const [player] = swimmers;
  player.phase = "underwater";
  player.holdingDive = true;
  player.xMeters = 11.99;
  player.underwaterDistance = 8;
  tick();
  const { p1 } = engine["buildHudSnapshot"]();
  assert.equal(p1.inBreakoutGate, true);
  assert.equal(p1.underwaterDistance, player.xMeters);
  player.xMeters = 14.999;
  tick();
  assert.equal(player.phase, "swimming");
  assert.equal(player.cavitationCount, 1);
});

test("turn cue stays visible on the DDR strip even when the current beat was just consumed", () => {
  const { engine, swimmers } = heat({ eventId: "100m_free" });
  const [player] = swimmers;
  player.phase = "swimming";
  player.beatIndex = 10;
  player.beatFrac = 0.55;
  player.lastConsumedBeat = 10;
  player.turnWindowOpen = true;
  const visible = engine["buildHudSnapshot"]().p1.upcomingNotes.filter((n) => !n.consumed);
  assert.equal(visible[0]?.kind, "TURN");
});

test("underwater kick followed by breakout does not falsely mash-stall the first clean stroke", () => {
  const { engine, swimmers, tick } = heat();
  engine["raceState"] = "racing";
  const [player] = swimmers;
  player.phase = "underwater";
  player.holdingDive = true;
  player.xMeters = 12.2;
  player.dolphinKickPhase = 0.5;
  const beatPeriod = engine["beatPeriodSec"];
  engine["raceElapsed"] = 10.9 * beatPeriod;
  tick();
  engine.handleInputDown(0, "L");
  engine.triggerManualBreakout(0);
  assert.equal(player.phase, "swimming");
  engine["raceElapsed"] = 11.45 * beatPeriod - 1 / 120;
  tick(4); // clear 24ms breakout hit-stop and advance into beat 11
  engine.handleInputDown(0, "L");
  assert.equal(player.cavitationCount, 0);
  assert.equal(player.perfectHits, 1);
});

test("auto-launch happens at 1.50 s and replay samples stay on the 20 Hz clock", () => {
  const { engine, swimmers, tick } = heat();
  engine["raceState"] = "racing";
  engine["countdownStage"] = "go";
  for (const rival of swimmers.slice(1)) rival.phase = "finished";
  tick(179);
  assert.equal(swimmers[0].reactionTime, null);
  tick();
  assert.equal(swimmers[0].reactionTime, 1.5);
  assert.equal(engine["recordedGhost"].length, 30);
  engine["recordedGhost"].forEach((frame, i) => assert.equal(frame.t, (i + 1) / 20));
});

test("last oxygen spent between ticks cannot earn a manual breakout bonus", () => {
  const { engine, swimmers } = heat();
  const [player] = swimmers;
  Object.assign(player, { phase: "underwater", xMeters: 12, inBreakoutGate: true, oxygen: 1 });
  engine.handleInputDown(0, "L");
  engine.triggerManualBreakout(0);
  assert.equal(player.phase, "swimming");
  assert.equal(player.cavitationCount, 1);
  assert.equal(player.combo, 0);
});

test("the finish publishes one final HUD snapshot while the podium delay runs", () => {
  const times: number[] = [];
  const { engine, swimmers, tick, results } = heat({
    onHudUpdate: hud => {
      if (hud.raceState === "finished") times.push(hud.elapsed);
    },
  });
  engine["raceState"] = "racing";
  engine["raceElapsed"] = 20;
  Object.assign(swimmers[0], { phase: "swimming", xMeters: 49.749, vx: 2 });
  tick();
  assert.deepEqual(times, [swimmers[0].finishTime]);
  assert.equal(results.length, 0);
  tick(240);
  assert.equal(times.length, 1);
  assert.equal(results.length, 1);
});

test("pause cancels rendering, clears charge and ignores stale callbacks after resume or stop", t => {
  const { engine, swimmers } = heat();
  let id = 0;
  const frames = new Map<number, FrameRequestCallback>();
  const browser = {
    requestAnimationFrame(callback: FrameRequestCallback) {
      frames.set(++id, callback);
      return id;
    },
    cancelAnimationFrame(handle: number) { frames.delete(handle); },
  };
  Object.defineProperty(globalThis, "window", { value: browser, configurable: true });
  t.after(() => { Reflect.deleteProperty(globalThis, "window"); });
  const draw = mock.fn(() => {});
  engine["render"] = draw;
  engine.handleInputDown(0, "L");
  engine.start();
  engine.start();
  assert.equal(frames.size, 1);
  const stale = frames.get(id)!;
  engine.setPaused(true);
  assert.equal(frames.size, 0);
  assert.equal(swimmers[0].phase, "block_ready");
  assert.equal(swimmers[0].holdingLeft, false);
  engine.setPaused(false);
  stale(performance.now() + 5000);
  assert.equal(draw.mock.callCount(), 0);
  const current = frames.get(id)!;
  frames.delete(id);
  current(engine["lastFrameTs"] + 10);
  assert.equal(draw.mock.callCount(), 1);
  assert.equal(engine["countdownTimer"], 1 / 120);
  const late = frames.get(id)!;
  engine.stop();
  late(performance.now() + 10);
  assert.equal(frames.size, 0);
  assert.equal(draw.mock.callCount(), 1);
});

test("a HUD listener stopping mid-frame cannot leave a second animation loop", t => {
  const { engine } = heat({ onHudUpdate: () => engine.stop() });
  let callback: FrameRequestCallback | undefined;
  const browser = {
    requestAnimationFrame(next: FrameRequestCallback) { callback = next; return 1; },
    cancelAnimationFrame() { callback = undefined; },
  };
  Object.defineProperty(globalThis, "window", { value: browser, configurable: true });
  t.after(() => { Reflect.deleteProperty(globalThis, "window"); });
  engine.start();
  callback!(engine["lastFrameTs"] + 50);
  assert.equal(callback, undefined);
  assert.equal(engine["countdownTimer"], 5 / 120);
});

test("compaction preserves translucent draw order and recycled particles start fresh", () => {
  const { engine, swimmers } = heat();
  engine["spawnParticles"](swimmers[0], 3, "#fff", "bubble");
  const [a, b, c] = engine["particles"];
  b.life = b.maxLife;
  engine["updateParticles"](1 / 120);
  assert.deepEqual(engine["particles"], [a, c]);
  engine["spawnParticles"](swimmers[0], 1, "#abc", "ring");
  const ring = engine["particles"][2];
  assert.equal(ring, b);
  assert.equal(ring.alpha, 1);
  assert.equal(ring.life, 0);
  assert.equal(ring.gravity, 0);
  assert.equal(ring.color, "#abc");
});

test("Space uses live state before the next HUD refresh and gives a turn priority over a boost", () => {
  const { engine, swimmers } = heat({ eventId: "100m_free" });
  const [p1] = swimmers;
  p1.phase = "underwater";
  p1.xMeters = 9;
  assert.equal(engine.handleSpaceDown(), false);
  assert.equal(p1.phase, "swimming");
  Object.assign(p1, { xMeters: 48.4, cheerMeter: 100, turnWindowOpen: true });
  assert.equal(engine.handleSpaceDown(), true);
  assert.equal(p1.phase, "flip_turn");
  assert.equal(p1.boostCount, 0);
});

test("medley replays round-trip through storage across turns and stroke changes", t => {
  const { tick, results } = heat({ eventId: "200m_im" });
  for (let i = 0; i < 120 * 220 && !results.length; i++) tick();
  const { venueId, eventId, ghostFrames } = results[0];
  assert.ok(ghostFrames && ghostFrames.length > 100);
  assert.equal(new Set(ghostFrames.map(frame => frame.stroke)).size, 4);
  let raw = "";
  const localStorage = {
    getItem: () => raw,
    setItem: (_key: string, value: string) => { raw = value; },
  };
  Object.defineProperty(globalThis, "window", { value: { localStorage }, configurable: true });
  t.after(() => { Reflect.deleteProperty(globalThis, "window"); });
  assert.equal(saveGhostReplay(venueId, eventId, ghostFrames), true);
  assert.deepEqual(loadGhostReplay(venueId, eventId), ghostFrames);
});

test("both camera paths draw finite coordinates and balance the canvas state without roundRect", t => {
  const { engine, swimmers, tick } = heat({ mode: "versus" });
  tick(900);
  assert.ok(swimmers[0].wake.length > 1);
  let depth = 0;
  let draws = 0;
  const ctx = new Proxy({}, {
    get(_, name) {
      if (name === "roundRect" || name === "isContextLost") return undefined;
      return (...args: unknown[]) => {
        for (const arg of args) if (typeof arg === "number") assert.ok(Number.isFinite(arg), String(name));
        if (name === "save") depth++;
        if (name === "restore") assert.ok(--depth >= 0);
        if (name === "fillRect") draws++;
        return { addColorStop() {}, width: 50 };
      };
    },
  });
  Object.defineProperty(globalThis, "window", { value: { devicePixelRatio: 2 }, configurable: true });
  t.after(() => { Reflect.deleteProperty(globalThis, "window"); });
  engine["ctx"] = ctx as CanvasRenderingContext2D;
  Object.assign(engine["canvas"], { getBoundingClientRect: () => ({ width: 960, height: 540 }) });
  for (const blend of [1, 0, 1]) {
    engine["cam"].isoBlend = blend;
    draws = 0;
    engine["render"]();
    assert.ok(draws > 0);
    assert.equal(depth, 0);
  }
});
