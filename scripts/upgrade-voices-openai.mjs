#!/usr/bin/env node
/**
 * Optional one-shot OpenAI `gpt-4o-mini-tts` expressive studio voice upgrader!
 * Run: OPENAI_API_KEY=sk-... node scripts/upgrade-voices-openai.mjs
 */
import fs from "node:fs/promises";
import path from "node:path";

const API_KEY = process.env.OPENAI_API_KEY;
if (!API_KEY) {
  console.error("Set OPENAI_API_KEY=sk-... before running.");
  process.exit(1);
}

const OUT_DIR = path.resolve("public/audio/voices");
await fs.mkdir(OUT_DIR, { recursive: true });

const TESSA_DIR =
  "Speak like an ecstatic, super-proud Filipina swimming mom cheering poolside at an Olympic stadium — warm, joyful, energetic, heartfelt, bright smile in your voice.";
const REF_DIR =
  "Speak like an iconic Olympic swimming stadium broadcaster calling a thrilling championship race — crisp, electric, authoritative, dramatic hype.";

const LINES = [
  ["tessa-go", "coral", TESSA_DIR, "Go Yohan! You got this, anak!"],
  ["tessa-wings", "coral", TESSA_DIR, "Wings of speed! Fly, Yohan, fly!"],
  ["tessa-bawi", "coral", TESSA_DIR, "Bawi ta, Yohan! Strong finish!"],
  ["tessa-dive", "coral", TESSA_DIR, "Awesome dive, Yohan! Keep going!"],
  ["tessa-champ", "coral", TESSA_DIR, "That's my champion! Best swimmer ever!"],
  ["tessa-proud", "coral", TESSA_DIR, "So proud of you, Yohan! Mom loves you!"],
  ["tessa-spam", "coral", TESSA_DIR, "Whoa, slow down Yohan! Feel the rhythm, don't mash!"],
  ["tessa-flow", "coral", TESSA_DIR, "Yes! Pure rhythm! Look at that glide, anak!"],
  ["tessa-turn", "coral", TESSA_DIR, "Lightning turn, Yohan! Push off strong!"],
  ["tessa-false", "coral", TESSA_DIR, "Oops, wait for the beep! You got this!"],
  ["ref-marks", "onyx", REF_DIR, "Swimmers, take your marks!"],
  ["ref-start", "onyx", REF_DIR, "What a blazing pop start!"],
  ["ref-splash", "onyx", REF_DIR, "Incredible long launch off the blocks!"],
  ["ref-breakout", "onyx", REF_DIR, "Fifteen meter rocket breakout!"],
  ["ref-turn", "onyx", REF_DIR, "Bullseye flip turn!"],
  ["ref-final", "onyx", REF_DIR, "Final lap! Touch the wall!"],
  ["ref-photo", "onyx", REF_DIR, "It is a photo finish at the touchpad!"],
  ["ref-gold", "onyx", REF_DIR, "Gold medal for Yohan Daclan!"],
  ["ref-record", "onyx", REF_DIR, "Unbelievable! New tournament record!"],
];

for (const [id, voice, instructions, input] of LINES) {
  const res = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini-tts",
      voice,
      instructions,
      input,
      response_format: "mp3",
    }),
  });
  if (!res.ok) {
    throw new Error(`${id}: ${res.status} ${await res.text()}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(path.join(OUT_DIR, `${id}.mp3`), buf);
  console.log("Generated:", id, `${Math.round(buf.length / 1024)}KB`);
}
console.log("All 19 OpenAI studio voices updated!");
