import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { audioEngine } from "../src/game/audio";

function worker() {
  const origin = "https://swim.test";
  const removed: string[] = [];
  const handlers = new Map<string, (event: object) => void>();
  const self = {
    location: { origin },
    clients: { claim() {} },
    addEventListener: handlers.set.bind(handlers),
    skipWaiting() {},
  };
  const assets: string[] = [];
  const caches = {
    keys: async () => ["other-app", "yohan-swim-v1"],
    delete: async (name: string) => removed.push(name),
    match: async () => new Response("0123456789"),
    open: async () => ({ addAll: (urls: string[]) => assets.push(...urls) }),
  };
  runInNewContext(readFileSync("public/sw.js", "utf8"), { self, caches, URL, Response });
  async function dispatch(type: string, request?: Request) {
    let pending: Promise<Response> | undefined;
    const capture = (promise: Promise<Response>) => { pending = promise; };
    handlers.get(type)!({ request, waitUntil: capture, respondWith: capture });
    return pending;
  }
  return { dispatch, removed, assets, origin };
}

test("offline installation has no missing assets and upgrades preserve unrelated caches", async () => {
  const { dispatch, assets, removed } = worker();
  await dispatch("install");
  assert.ok(assets.includes("/") && assets.includes("/manifest.json"));
  assert.equal(assets.length, new Set(assets).size);
  for (const path of assets) if (path !== "/") assert.ok(existsSync("public" + path), path);
  await dispatch("activate");
  assert.deepEqual(removed, ["yohan-swim-v1"]);
});

test("cached audio serves bounded, suffix and unsatisfiable ranges", async () => {
  const { dispatch, origin } = worker();
  for (const [range, status, contentRange, body] of [
    ["2-5", 206, "bytes 2-5/10", "2345"],
    ["8-", 206, "bytes 8-9/10", "89"],
    ["7-100", 206, "bytes 7-9/10", "789"],
    ["-3", 206, "bytes 7-9/10", "789"],
    ["10-", 416, "bytes */10", ""],
    ["4-1", 416, "bytes */10", ""],
    ["0-1,4-5", 200, null, "0123456789"],
  ] as const) {
    const req = new Request(origin + "/audio/test.mp3", { headers: { range: "bytes=" + range } });
    const response = await dispatch("fetch", req);
    assert.ok(response);
    assert.equal(response.status, status);
    assert.equal(response.headers.get("Content-Range"), contentRange);
    assert.equal(await response.text(), body);
  }
});

test("voice playback creates only requested clips, reuses them and stops on mute", t => {
  const voices: Clip[] = [];
  class Clip {
    paused = true;
    constructor() { voices.push(this); }
    async play() { this.paused = false; }
    pause() { this.paused = true; }
  }
  Object.defineProperty(globalThis, "Audio", { value: Clip, configurable: true });
  t.after(() => { Reflect.deleteProperty(globalThis, "Audio"); });
  audioEngine.playVoice("ref-marks", true);
  audioEngine.playVoice("ref-marks", true);
  assert.equal(voices.length, 1);
  assert.equal(voices[0].paused, false);
  audioEngine.configure({ voicesEnabled: false });
  audioEngine.playVoice("ref-gold", true);
  assert.equal(voices[0].paused, true);
  assert.equal(voices.length, 1);
});
