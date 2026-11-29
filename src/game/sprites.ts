import { KitConfig, SwimmerState, TessaState } from "./types";

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/**
 * Draw crisp 16-bit pixel Yohan or rival swimmer in any swimming phase/stroke.
 * Base facing = RIGHT (+1). When direction === -1 we mirror cleanly around (cx, cy).
 */
export function drawPixelSwimmer(
  ctx: CanvasRenderingContext2D,
  swimmer: SwimmerState,
  cx: number,
  cy: number,
  time: number,
  scale = 1
) {
  const { kit, phase, stroke, strokeAnimPhase, direction, boostActiveTimer } = swimmer;

  ctx.save();
  ctx.translate(Math.round(cx), Math.round(cy));
  if (direction === -1) {
    ctx.scale(-scale, scale);
  } else {
    ctx.scale(scale, scale);
  }

  // Golden Tessa Boost Aura!
  if (boostActiveTimer > 0) {
    const pulse = 0.55 + Math.sin(time * 22) * 0.25;
    ctx.fillStyle = `rgba(250, 204, 21, ${pulse * 0.35})`;
    ctx.fillRect(-20, -10, 40, 20);
    ctx.fillStyle = `rgba(254, 240, 138, ${pulse * 0.6})`;
    ctx.fillRect(-16, -7, 32, 14);
  }

  if (phase === "block_ready" || phase === "block_charge") {
    drawBlockPose(ctx, kit, swimmer.chargeValue, phase === "block_charge", time);
  } else if (phase === "dive_air") {
    const angle = Math.atan2(swimmer.vy, Math.max(2, swimmer.vx)) * 0.65;
    ctx.rotate(angle);
    drawStreamlinePose(ctx, kit, 0, true);
  } else if (phase === "underwater") {
    const wave = Math.sin(time * 16 + swimmer.dolphinKickPhase * Math.PI * 2);
    drawStreamlinePose(ctx, kit, wave, false);
  } else if (phase === "flip_turn") {
    drawFlipTurnPose(ctx, kit, swimmer.turnTimer);
  } else if (phase === "finished") {
    drawFinishedPose(ctx, kit, time, swimmer.rank === 1);
  } else {
    // Active Swimming (4 authentic strokes!)
    switch (stroke) {
      case "butterfly":
        drawButterflyPose(ctx, kit, strokeAnimPhase, boostActiveTimer > 0);
        break;
      case "backstroke":
        drawBackstrokePose(ctx, kit, strokeAnimPhase);
        break;
      case "breaststroke":
        drawBreaststrokePose(ctx, kit, strokeAnimPhase, swimmer.breastStage);
        break;
      case "freestyle":
      default:
        drawFreestylePose(ctx, kit, strokeAnimPhase, swimmer.needsBreath);
        break;
    }
  }

  ctx.restore();
}

function drawHead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kit: KitConfig,
  facingUp = false
) {
  // Face / skin base
  px(ctx, x, y, 7, 7, kit.skinTone);
  px(ctx, x, y + 5, 7, 2, kit.skinShadow);

  if (facingUp) {
    // Backstroke face up
    px(ctx, x - 1, y + 1, 6, 6, kit.capColor);
    px(ctx, x, y + 2, 4, 2, kit.capStripe);
    // Goggles looking skyward
    px(ctx, x + 2, y - 1, 4, 3, kit.goggleRim);
    px(ctx, x + 3, y, 2, 2, kit.goggleColor);
    return;
  }

  // Swim Cap
  px(ctx, x - 1, y - 1, 7, 5, kit.capColor);
  px(ctx, x, y - 2, 5, 2, kit.capColor);
  // Cap stripe / 12.5 accent
  px(ctx, x, y, 5, 1, kit.capStripe);

  // Space-Cat Easter Egg Ears + Galaxy Eyes!
  if (kit.isSpaceCat) {
    px(ctx, x, y - 4, 2, 2, "#4ade80");
    px(ctx, x + 4, y - 4, 2, 2, "#4ade80");
    px(ctx, x + 1, y - 3, 1, 1, "#c084fc");
    px(ctx, x + 4, y - 3, 1, 1, "#c084fc");
  }

  // Racing Goggles (Yohan's turquoise goggles!)
  px(ctx, x + 4, y + 1, 4, 3, kit.goggleRim);
  px(ctx, x + 5, y + 2, 2, 2, kit.goggleColor);
  // Bright glint on lens
  px(ctx, x + 5, y + 2, 1, 1, "#ffffff");
  // Goggle strap
  px(ctx, x - 1, y + 2, 5, 1, kit.goggleRim);
}

function drawBlockPose(
  ctx: CanvasRenderingContext2D,
  kit: KitConfig,
  charge: number,
  isCharging: boolean,
  time: number
) {
  const crouch = isCharging ? Math.round(charge * 3) : 0;
  const jitter = isCharging && charge > 0.65 ? (Math.sin(time * 60) > 0 ? 1 : 0) : 0;

  // Feet gripping block edge
  px(ctx, -6, -2, 4, 2, kit.skinShadow);
  px(ctx, 1, -2, 4, 2, kit.skinTone);
  // Bent legs
  px(ctx, -5, -8 + crouch, 3, 6 - crouch, kit.skinShadow);
  px(ctx, 0, -9 + crouch, 3, 7 - crouch, kit.skinTone);
  // Jammer shorts
  px(ctx, -6, -13 + crouch, 8, 5, kit.suitPrimary);
  px(ctx, -5, -12 + crouch, 6, 2, kit.suitAccent);
  // Torso leaning forward over water
  px(ctx, -3 + jitter, -19 + crouch, 10, 6, kit.skinTone);
  px(ctx, -2 + jitter, -15 + crouch, 8, 2, kit.skinShadow);
  // Arms gripping front edge of block
  px(ctx, 5 + jitter, -15 + crouch, 3, 13 - crouch, kit.skinTone);
  px(ctx, 6 + jitter, -3, 3, 2, kit.skinShadow);
  // Head looking down at water
  drawHead(ctx, 6 + jitter, -22 + crouch, kit);
}

function drawStreamlinePose(
  ctx: CanvasRenderingContext2D,
  kit: KitConfig,
  wave: number,
  isAir: boolean
) {
  const kickY = isAir ? 0 : Math.round(wave * 3);
  const hipY = isAir ? 0 : Math.round(wave * 1.5);

  // Arms stretched arrow-tight forward (streamline!)
  px(ctx, 10, -2, 11, 3, kit.skinTone);
  px(ctx, 12, 0, 9, 1, kit.skinShadow);
  // Head tucked between arms
  drawHead(ctx, 4, -4, kit);
  // Torso
  px(ctx, -6, -3 + Math.round(hipY * 0.4), 11, 6, kit.skinTone);
  px(ctx, -5, 1 + Math.round(hipY * 0.4), 9, 2, kit.skinShadow);
  // Jammer suit
  px(ctx, -13, -3 + hipY, 8, 6, kit.suitPrimary);
  px(ctx, -11, -1 + hipY, 5, 2, kit.suitAccent);
  // Dolphin-kicking legs together
  px(ctx, -21, -2 + kickY, 9, 4, kit.skinTone);
  px(ctx, -24, -1 + Math.round(kickY * 1.3), 4, 3, kit.skinShadow);
}

function drawFreestylePose(
  ctx: CanvasRenderingContext2D,
  kit: KitConfig,
  phase: number,
  breathing: boolean
) {
  const a = phase * Math.PI * 2;
  const kick1 = Math.round(Math.sin(a * 2) * 2.5);
  const kick2 = -kick1;
  const roll = Math.round(Math.sin(a) * 1.2);

  // Back arm (underwater pull or high recovery)
  const backArmX = Math.round(Math.cos(a + Math.PI) * 9);
  const backArmY = Math.round(Math.sin(a + Math.PI) * 6);
  px(ctx, 2 + Math.min(0, backArmX), -1 + Math.min(0, backArmY), Math.abs(backArmX) + 4, 3, kit.skinShadow);

  // Fluttering legs
  px(ctx, -21, -2 + kick1, 9, 3, kit.skinShadow);
  px(ctx, -22, 0 + kick2, 10, 3, kit.skinTone);
  // Jammer suit
  px(ctx, -13, -3, 8, 6, kit.suitPrimary);
  px(ctx, -11, -1, 5, 2, kit.suitAccent);
  // Torso
  px(ctx, -5, -3 + roll, 11, 6, kit.skinTone);
  px(ctx, -4, 1 + roll, 9, 2, kit.skinShadow);

  // Head (turns slightly upward when breathing)
  drawHead(ctx, 5, breathing ? -6 : -5 + Math.round(roll * 0.5), kit);

  // Front arm (high-elbow recovery arc over water!)
  const frontArmX = Math.round(Math.cos(a) * 10);
  const frontArmY = Math.round(Math.sin(a) * 7);
  if (frontArmY < 0) {
    // High elbow arch above water
    px(ctx, 2, -3, 4, 3, kit.skinTone);
    px(ctx, 2 + Math.round(frontArmX * 0.5), frontArmY - 3, 5, 3, kit.skinTone);
    px(ctx, 4 + frontArmX, frontArmY - 1, 4, 3, kit.skinTone);
  } else {
    // Deep underwater catch & pull
    px(ctx, 2 + Math.round(frontArmX * 0.5), 1, 4, Math.max(3, frontArmY + 2), kit.skinTone);
    px(ctx, 2 + frontArmX, frontArmY + 1, 5, 3, kit.skinShadow);
  }
}

function drawButterflyPose(
  ctx: CanvasRenderingContext2D,
  kit: KitConfig,
  phase: number,
  isBoosted: boolean
) {
  const a = phase * Math.PI * 2;
  const undulate = Math.sin(a);
  const bodyRise = Math.round(-Math.max(0, undulate) * 5);
  const hipWave = Math.round(Math.sin(a - 0.8) * 3);
  const kickWave = Math.round(Math.sin(a - 1.5) * 4);

  // Dolphin kick (both legs moving together!)
  px(ctx, -22, -1 + kickWave, 10, 4, kit.skinTone);
  px(ctx, -24, 0 + kickWave, 4, 3, kit.skinShadow);
  // Jammer
  px(ctx, -13, -3 + hipWave, 8, 6, kit.suitPrimary);
  px(ctx, -11, -1 + hipWave, 5, 2, kit.suitAccent);
  // Arching torso rising out of water!
  px(ctx, -5, -3 + bodyRise, 11, 6, kit.skinTone);
  px(ctx, -4, 1 + bodyRise, 9, 2, kit.skinShadow);

  // Head lifts cleanly forward to breathe at peak!
  drawHead(ctx, 5, -6 + bodyRise, kit);

  // Twin sweeping Butterfly Wings!
  const armSweepX = Math.round(Math.cos(a) * 11);
  const armSweepY = Math.round(Math.sin(a) * 8);
  if (armSweepY <= 1) {
    // Sweeping BOTH arms above water — "WINGS OF SPEED!"
    px(ctx, 1, -4 + bodyRise, 4, 3, kit.skinShadow);
    px(ctx, 3 + armSweepX, -6 + bodyRise + Math.round(armSweepY * 0.6), 7, 3, kit.skinTone);
    // Wing water-arc glow!
    const wingColor = isBoosted ? "#fde047" : "#bae6fd";
    px(ctx, -2 + armSweepX, -8 + bodyRise, 8, 2, wingColor);
    px(ctx, 5 + armSweepX, -4 + bodyRise, 3, 2, "#ffffff");
  } else {
    // Deep double-arm underwater power pull!
    px(ctx, 2 + Math.round(armSweepX * 0.4), 1 + bodyRise, 4, 6, kit.skinTone);
    px(ctx, 2 + armSweepX, 5 + bodyRise, 6, 3, kit.skinShadow);
  }
}

function drawBackstrokePose(
  ctx: CanvasRenderingContext2D,
  kit: KitConfig,
  phase: number
) {
  const a = phase * Math.PI * 2;
  const kick1 = Math.round(Math.sin(a * 2) * 2.5);
  const kick2 = -kick1;

  // Back arm windmilling down
  const arm2X = Math.round(Math.cos(a + Math.PI) * 9);
  const arm2Y = Math.round(Math.sin(a + Math.PI) * 8);
  px(ctx, 2 + Math.round(arm2X * 0.5), arm2Y - 2, 4, 4, kit.skinShadow);

  // Legs trailing left (since swimming right on back, head leads right!)
  px(ctx, -21, -1 + kick1, 9, 3, kit.skinShadow);
  px(ctx, -22, 1 + kick2, 10, 3, kit.skinTone);
  // Suit
  px(ctx, -13, -2, 8, 6, kit.suitPrimary);
  px(ctx, -11, 0, 5, 2, kit.suitAccent);
  // Supine chest facing sky
  px(ctx, -5, -2, 11, 5, kit.skinTone);
  // Head facing skyward!
  drawHead(ctx, 5, -5, kit, true);

  // Front arm straight vertical windmill into water
  const arm1X = Math.round(Math.cos(a) * 10);
  const arm1Y = Math.round(Math.sin(a) * 9);
  px(ctx, 3 + Math.round(arm1X * 0.4), Math.min(0, arm1Y) - 2, 3, Math.abs(arm1Y) + 4, kit.skinTone);
  px(ctx, 3 + arm1X, arm1Y - 2, 4, 3, kit.skinTone);
}

function drawBreaststrokePose(
  ctx: CanvasRenderingContext2D,
  kit: KitConfig,
  phase: number,
  stage: "pull" | "glide" | "kick"
) {
  const headLift = stage === "pull" ? -5 : -2;
  const legBend = stage === "kick" ? 1 : 0;

  // Frog whip kick vs streamlined legs
  if (legBend) {
    px(ctx, -18, -5, 7, 3, kit.skinShadow);
    px(ctx, -18, 2, 7, 3, kit.skinTone);
    px(ctx, -23, -6, 5, 3, kit.skinTone);
    px(ctx, -23, 3, 5, 3, kit.skinTone);
  } else {
    px(ctx, -22, -2, 10, 4, kit.skinTone);
  }

  // Suit & torso
  px(ctx, -13, -3, 8, 6, kit.suitPrimary);
  px(ctx, -11, -1, 5, 2, kit.suitAccent);
  px(ctx, -5, -3 + Math.round(headLift * 0.3), 11, 6, kit.skinTone);

  // Head
  drawHead(ctx, 5, headLift - 2, kit);

  // Arms: Glide = extended forward; Pull = sweeping out/back; Kick = shooting forward
  if (stage === "glide") {
    px(ctx, 11, -2, 10, 3, kit.skinTone);
  } else if (stage === "pull") {
    const spread = Math.round(Math.sin(phase * Math.PI) * 5);
    px(ctx, 3, 2, 5, 4 + spread, kit.skinTone);
    px(ctx, 5, 4 + spread, 4, 3, kit.skinShadow);
  } else {
    px(ctx, 9, -2, 8, 3, kit.skinTone);
  }
}

function drawFlipTurnPose(
  ctx: CanvasRenderingContext2D,
  kit: KitConfig,
  turnTimer: number
) {
  // Tight mid-water tuck somersault rotating 180 deg!
  ctx.rotate(turnTimer * Math.PI * 3.2);
  px(ctx, -6, -6, 12, 10, kit.suitPrimary);
  px(ctx, -5, -4, 9, 3, kit.suitAccent);
  px(ctx, -8, -3, 6, 8, kit.skinTone);
  px(ctx, 2, -5, 6, 8, kit.skinTone);
  drawHead(ctx, -2, -9, kit);
}

function drawFinishedPose(
  ctx: CanvasRenderingContext2D,
  kit: KitConfig,
  time: number,
  isWinner: boolean
) {
  const bob = Math.round(Math.sin(time * 6) * 1.5);
  // Treading water happily at touchpad, raising fist if winner!
  px(ctx, -4, -3 + bob, 9, 8, kit.skinTone);
  px(ctx, -4, 4 + bob, 9, 4, kit.suitPrimary);
  drawHead(ctx, -3, -10 + bob, kit);
  if (isWinner) {
    const pump = Math.round(Math.sin(time * 12) * 2);
    px(ctx, -7, -14 + bob + pump, 3, 10, kit.skinTone);
    px(ctx, 5, -14 + bob - pump, 3, 10, kit.skinTone);
    // Victory sparkle
    px(ctx, -7, -17 + bob + pump, 2, 2, "#fde047");
    px(ctx, 6, -17 + bob - pump, 2, 2, "#fde047");
  }
}

/**
 * Draw MOM TESSA — Yohan's #1 Super-Mom Cheerleader & Best Mom!
 * Runs along the pool deck keeping pace with Yohan, waving pom-poms,
 * spinning/boxing on high combos, blasting her golden megaphone on TESSA BOOST!
 */
export function drawPixelMomTessa(
  ctx: CanvasRenderingContext2D,
  tessa: TessaState,
  screenX: number,
  deckY: number,
  time: number
) {
  const x = Math.round(screenX);
  const hop =
    tessa.mood === "super_cheer" || tessa.mood === "victory"
      ? Math.round(Math.abs(Math.sin(time * 14)) * 7)
      : tessa.mood === "hype_dance"
        ? Math.round(Math.abs(Math.sin(time * 11)) * 5)
        : Math.round(Math.abs(Math.sin(time * 8)) * 2);
  const y = Math.round(deckY - hop);

  ctx.save();
  ctx.translate(x, y);

  // Subtle shadow on deck
  ctx.fillStyle = "rgba(15, 23, 42, 0.3)";
  ctx.fillRect(-6, hop - 1, 13, 3);

  // Shoes (running/CrossFit sneakers!)
  const stride = Math.round(Math.sin(time * 12) * 3);
  px(ctx, -4 + stride, -3, 4, 3, "#f8fafc");
  px(ctx, -4 + stride, -1, 4, 1, "#f43f5e");
  px(ctx, 1 - stride, -3, 4, 3, "#f8fafc");
  px(ctx, 1 - stride, -1, 4, 1, "#f43f5e");

  // Athletic leggings/shorts
  px(ctx, -4, -9, 3, 6, "#1e293b");
  px(ctx, 1, -9, 3, 6, "#1e293b");
  px(ctx, -4, -10, 8, 3, "#1e293b");

  // Sporty Coral/Gold "#1 MOM" Cheer Top (bright, super visible on every stadium deck!)
  px(ctx, -5, -18, 10, 9, "#f43f5e");
  px(ctx, -4, -17, 8, 2, "#fde047"); // Gold chest band
  px(ctx, -2, -14, 4, 3, "#ffffff"); // Heart / #1 badge!

  // Flowing long dark hair behind head
  px(ctx, -6, -26, 12, 10, "#1c1917");
  px(ctx, -7, -23, 3, 8, "#292524");
  px(ctx, 5, -23, 3, 8, "#292524");

  // Face & warm radiant smile!
  px(ctx, -4, -25, 8, 7, "#eab894");
  // Eyes
  px(ctx, -2, -23, 1, 1, "#1c1917");
  px(ctx, 2, -23, 1, 1, "#1c1917");
  // Rosy cheeks + bright smile
  px(ctx, -3, -21, 1, 1, "#fb7185");
  px(ctx, 3, -21, 1, 1, "#fb7185");
  px(ctx, -1, -20, 3, 1, "#ffffff");

  // Sporty Gold Headband / Visor
  px(ctx, -5, -26, 10, 2, "#facc15");

  // Animated Arms + Pom-Poms / Megaphone!
  const waveL = Math.round(Math.sin(time * 16) * 4);
  const waveR = Math.round(Math.cos(time * 16) * 4);

  if (tessa.mood === "super_cheer") {
    // Left arm waving golden pom-pom high!
    px(ctx, -8, -24 + waveL, 3, 8, "#eab894");
    drawPomPom(ctx, -9, -27 + waveL, "#fde047", "#f43f5e", time);
    // Right arm holding GOLDEN MEGAPHONE blasting cheer waves!
    px(ctx, 5, -19, 4, 3, "#eab894");
    px(ctx, 9, -21, 4, 5, "#facc15");
    px(ctx, 13, -23, 2, 9, "#ef4444");
    // Soundwave arcs!
    const wPulse = (time * 18) % 10;
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(15, -18, 4 + wPulse, -0.7, 0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(15, -18, 8 + wPulse, -0.6, 0.6);
    ctx.stroke();
  } else if (tessa.mood === "hype_dance") {
    // High-energy Dance-Fitness + Boxing Uppercuts!
    px(ctx, -9, -24 + waveL, 4, 7, "#eab894");
    px(ctx, 5, -24 - waveL, 4, 7, "#eab894");
    drawPomPom(ctx, -10, -27 + waveL, "#f43f5e", "#fde047", time);
    drawPomPom(ctx, 7, -27 - waveL, "#38bdf8", "#fde047", time);
  } else {
    // Classic Super-Mom Jogging & Pom-Pom Cheering!
    px(ctx, -8, -22 + waveL, 3, 6, "#eab894");
    px(ctx, 5, -22 + waveR, 3, 6, "#eab894");
    drawPomPom(ctx, -10, -25 + waveL, "#fde047", "#ef4444", time);
    drawPomPom(ctx, 6, -25 + waveR, "#fde047", "#38bdf8", time);
  }

  // Floating Pixel Speech Bubble / Cheer Sign above Mom Tessa!
  if (tessa.signTimer > 0 && tessa.signText) {
    const txt = tessa.signText;
    ctx.font = "bold 7px monospace";
    const tw = Math.max(46, txt.length * 4.6 + 10);
    const bx = Math.round(-tw / 2);
    const by = -44;

    // Gold border + crisp bubble
    const isSuper = tessa.mood === "super_cheer";
    px(ctx, bx - 1, by - 1, tw + 2, 13, isSuper ? "#facc15" : "#0f172a");
    px(ctx, bx, by, tw, 11, isSuper ? "#dc2626" : "#ffffff");
    // Bubble tail
    px(ctx, -2, by + 11, 4, 2, isSuper ? "#dc2626" : "#ffffff");

    ctx.fillStyle = isSuper ? "#fef08a" : "#0f172a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(txt, 0, by + 6);
  }

  // Tiny "MOM TESSA" heart badge at feet
  ctx.font = "bold 6px monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = "#fde047";
  ctx.fillText("♥ TESSA", 0, 7 + hop);

  ctx.restore();
}

function drawPomPom(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  c1: string,
  c2: string,
  time: number
) {
  const fl = Math.sin(time * 24) > 0 ? 1 : 0;
  px(ctx, x, y, 5, 5, c1);
  px(ctx, x - 1, y + 1, 7, 3, c2);
  px(ctx, x + 1, y - 1 + fl, 3, 7, c1);
  px(ctx, x + 1, y + 1, 2, 2, "#ffffff");
}

/**
 * Draw a crisp pixel portrait of Yohan (for Locker Room / Podium / Cards)
 */
export function drawYohanPortraitCanvas(
  canvas: HTMLCanvasElement,
  kit: KitConfig
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  const W = 48;
  const H = 48;
  canvas.width = W;
  canvas.height = H;

  // Starburst sky background
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#0284c7");
  grad.addColorStop(1, "#0f172a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Diagonal shimmer stripes
  ctx.fillStyle = "rgba(56, 189, 248, 0.22)";
  for (let i = -H; i < W + H; i += 10) {
    ctx.fillRect(i, 0, 4, H);
  }

  // Shoulders & Team Kit Jersey
  px(ctx, 9, 34, 30, 14, kit.suitPrimary);
  px(ctx, 13, 35, 22, 13, kit.suitPrimary);
  px(ctx, 16, 35, 16, 3, kit.suitAccent);
  // Gold medal ribbons hanging proudly!
  px(ctx, 19, 34, 2, 10, "#ef4444");
  px(ctx, 27, 34, 2, 10, "#2563eb");
  px(ctx, 20, 41, 8, 6, "#facc15");
  px(ctx, 22, 42, 4, 3, "#fef08a");

  // Neck
  px(ctx, 20, 29, 8, 6, kit.skinShadow);

  // Head
  px(ctx, 14, 13, 20, 18, kit.skinTone);
  px(ctx, 16, 29, 16, 2, kit.skinShadow);
  // Ears
  px(ctx, 12, 20, 2, 5, kit.skinShadow);
  px(ctx, 34, 20, 2, 5, kit.skinShadow);

  // Swim Cap
  px(ctx, 13, 8, 22, 10, kit.capColor);
  px(ctx, 16, 6, 16, 3, kit.capColor);
  px(ctx, 14, 14, 20, 2, kit.capStripe);

  if (kit.isSpaceCat) {
    // Space-cat ears!
    px(ctx, 14, 3, 5, 5, "#4ade80");
    px(ctx, 29, 3, 5, 5, "#4ade80");
    px(ctx, 15, 4, 3, 3, "#a855f7");
    px(ctx, 30, 4, 3, 3, "#a855f7");
  }

  // Resting Turquoise Racing Goggles on forehead!
  px(ctx, 15, 11, 8, 5, kit.goggleRim);
  px(ctx, 25, 11, 8, 5, kit.goggleRim);
  px(ctx, 23, 13, 2, 2, kit.goggleRim);
  px(ctx, 16, 12, 6, 3, kit.goggleColor);
  px(ctx, 26, 12, 6, 3, kit.goggleColor);
  px(ctx, 17, 12, 2, 1, "#ffffff");
  px(ctx, 27, 12, 2, 1, "#ffffff");

  // Eyes & confident champion smile!
  px(ctx, 18, 20, 3, 3, "#1c1917");
  px(ctx, 27, 20, 3, 3, "#1c1917");
  px(ctx, 19, 20, 1, 1, "#ffffff");
  px(ctx, 28, 20, 1, 1, "#ffffff");
  // Eyebrows
  px(ctx, 17, 18, 5, 1, "#1c1917");
  px(ctx, 26, 18, 5, 1, "#1c1917");
  // Big joyful smile
  px(ctx, 20, 26, 8, 2, "#ffffff");
  px(ctx, 19, 25, 1, 1, "#9a3412");
  px(ctx, 28, 25, 1, 1, "#9a3412");
}

/**
 * Draw a crisp pixel portrait of Mom Tessa ("BEST MOM & #1 FAN") for Podium Polaroids!
 */
export function drawTessaPortraitCanvas(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  const W = 48;
  const H = 48;
  canvas.width = W;
  canvas.height = H;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#fb7185");
  grad.addColorStop(1, "#f59e0b");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Floating hearts
  px(ctx, 5, 6, 2, 2, "#fef08a");
  px(ctx, 41, 8, 2, 2, "#fef08a");
  px(ctx, 6, 28, 2, 2, "#ffffff");
  px(ctx, 40, 24, 2, 2, "#ffffff");

  // Flowing long dark hair
  px(ctx, 11, 9, 26, 32, "#1c1917");
  px(ctx, 13, 6, 22, 6, "#1c1917");

  // Sporty coral/gold #1 MOM jersey
  px(ctx, 10, 34, 28, 14, "#e11d48");
  px(ctx, 14, 36, 20, 3, "#facc15");
  px(ctx, 21, 40, 6, 5, "#ffffff");

  // Neck & Face
  px(ctx, 20, 29, 8, 6, "#d49b76");
  px(ctx, 15, 13, 18, 17, "#eab894");

  // Hair bangs & gold headband
  px(ctx, 14, 10, 20, 3, "#facc15");
  px(ctx, 14, 13, 4, 4, "#1c1917");
  px(ctx, 30, 13, 4, 4, "#1c1917");

  // Warm eyes, lashes, cheeks, radiant smile
  px(ctx, 18, 19, 3, 3, "#1c1917");
  px(ctx, 27, 19, 3, 3, "#1c1917");
  px(ctx, 19, 19, 1, 1, "#ffffff");
  px(ctx, 28, 19, 1, 1, "#ffffff");
  px(ctx, 16, 23, 2, 1, "#fb7185");
  px(ctx, 30, 23, 2, 1, "#fb7185");
  px(ctx, 20, 25, 8, 2, "#ffffff");
  px(ctx, 21, 27, 6, 1, "#fb7185");

  // Pom-poms on both sides!
  drawPomPom(ctx, 4, 34, "#fde047", "#ffffff", 0.1);
  drawPomPom(ctx, 39, 34, "#fde047", "#38bdf8", 0.5);
}
