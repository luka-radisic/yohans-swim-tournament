# Yohan's Swim Tournament

A 16-bit pixel-art competitive swimming World Tour game built with **Next.js 15 + Fixed-Timestep 120 Hz Hardware-Accelerated 2D Pixel Canvas Engine**, celebrating **Yohan Travis Yaun Daclan** (*12 Point 5 Swim Club*, Dumaguete City — *"Wings of Speed. Heart of a Champion."*) and his #1 poolside cheerleader **Mom Tessa**!

## Features
- **Zero-Stretch 16-Bit Pixel Engine (`120 Hz` Physics):** Dynamic square-pixel scaling adapts cleanly to **iPad, Samsung Galaxy Z Fold 7 unfolded, phones, and desktop** with zero blur and zero WebGL context-loss bugs.
- **4-Phase Tactile Swimming Controls:**
  1. **Start Block POP Mark:** Hold to charge the Jump Arc Needle and release on the green POP beep for a **Quick Short Jump** or explosive **Long Power Jump**.
  2. **Underwater Dive Glide (Longer or Shorter):** Hold to stay streamlined underwater & tap rhythmically for **Dolphin Kicks**, releasing early for a Short Dive or riding right up to the **15m red breakout line** for a Pro Breakout burst!
  3. **Rhythm Stroke Engine (4 Real Strokes):** Freestyle (`L/R`), Butterfly (`L+R` Wings of Speed surge), Backstroke (with 5m overhead flags), Breaststroke (`PULL -> GLIDE -> KICK`), and **200m Individual Medley**!
  4. **Flip Turns & Touchpad Finish:** Shrinking golden wall turn ring + hundredth-of-a-second finish scoreboard.
- **Mom Tessa (#1 Cheerleader & Best Mom):** Animated deck-side runner waving pom-poms, busting dance-fitness & boxing hype moves on streaks, blasting her golden megaphone for **Mom Tessa Super-Boost**, and awarding collectible **Best Mom Polaroids** at every venue!
- **8 World-Famous Pools:** Dumaguete "12.5" Home Pool, Palarong Pambansa Arena, Singapore OCBC Aquatic Centre, Barcelona Piscina de Montjuïc, Sydney Aquatic Centre, Tokyo Aquatics Centre, Beijing "Water Cube", and Paris Olympic Aquatics Arena.
- **Audio & Voices:** Procedural 16-bit piano + drums chiptune synth (with real-time underwater low-pass filter!) + 12 neural voice clips for Mom Tessa & the Olympic Announcer.
- **Offline PWA:** Installable full-screen Home Screen app with Range-request audio caching for iPadOS Safari & Android.

## Local Development
```bash
npm install
npm run dev
```

## Verification

Use Node 22 and run `npm ci`, `npm test`, `npm run typecheck`, then `npm run build`.
Tests compile into the ignored `.test-build/` directory and use Node's test runner.
They exercise the fixed-step engine and simulate browser APIs without a live server.

## Race results

The clock, medals, records and personal bests use the nearest hundredth of a second.
Equal times share a place (1, 1, 3). Lane number orders tied rows.
Once the last human swimmer finishes, the clock and field freeze together.
The podium marks projected times for unfinished rivals with **Est.**
