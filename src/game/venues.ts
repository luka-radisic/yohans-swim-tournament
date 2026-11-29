import { POOL_LENGTH_METERS } from "./data";
import { VenueConfig } from "./types";

export const PIXELS_PER_METER = 18; // 50m pool = 900 virtual px long!
export const POOL_LEFT_X = 76; // world x where 0m start wall sits
export const POOL_RIGHT_X = POOL_LEFT_X + POOL_LENGTH_METERS * PIXELS_PER_METER; // 976px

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

export interface VenueRenderLayout {
  width: number;
  height: number;
  deckY: number;
  waterY: number;
  poolBottomY: number;
}

export function getVenueLayout(width: number, height: number): VenueRenderLayout {
  const waterY = Math.round(height * 0.56);
  const deckY = waterY - 12;
  const poolBottomY = height - 8;
  return { width, height, deckY, waterY, poolBottomY };
}

/**
 * Draw the complete upper stadium + architecture + crowd + deck + pool walls + underwater tiles + caustics.
 * Swimmers & Tessa are rendered in between the background water and foreground water surface!
 */
export function drawVenueBackground(
  ctx: CanvasRenderingContext2D,
  venue: VenueConfig,
  camX: number,
  time: number,
  layout: VenueRenderLayout,
  scoreText: string,
  lapText: string
) {
  const { width, deckY, waterY, poolBottomY } = layout;
  const pal = venue.palette;

  // 1. Sky / Arena ceiling gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, deckY);
  skyGrad.addColorStop(0, pal.skyTop);
  skyGrad.addColorStop(1, pal.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, deckY);

  // 2. Signature World-Famous Venue Landmark & Architecture (0.2x parallax)
  drawVenueArchitecture(ctx, venue, camX * 0.22, time, width, deckY);

  // 3. Stadium Seating Bowl & Animated Cheering Pixel Crowd (0.55x parallax)
  drawStadiumCrowd(ctx, venue, camX * 0.55, time, width, deckY);

  // 4. Giant Pixel LED Scoreboard centered in arena (0.4x parallax)
  drawLedScoreboard(ctx, venue, camX * 0.4, width, deckY, scoreText, lapText);

  // 5. Pool Deck & Backstroke Flags (1.0x world coordinates!)
  const worldLeft = POOL_LEFT_X - camX;
  const worldRight = POOL_RIGHT_X - camX;

  // Deck apron spanning beyond both pool walls
  px(ctx, 0, deckY, width, waterY - deckY, pal.deckTop);
  px(ctx, 0, deckY + 7, width, 2, "#cbd5e1");
  px(ctx, 0, waterY - 4, width, 4, pal.deckFront);

  // Pool interior cutout (underwater gradient)
  const poolX0 = Math.max(0, Math.round(worldLeft));
  const poolX1 = Math.min(width, Math.round(worldRight));
  if (poolX1 > poolX0) {
    const wGrad = ctx.createLinearGradient(0, waterY, 0, poolBottomY);
    wGrad.addColorStop(0, pal.waterSurface);
    wGrad.addColorStop(0.32, pal.waterMid);
    wGrad.addColorStop(1, pal.waterDeep);
    ctx.fillStyle = wGrad;
    ctx.fillRect(poolX0, waterY, poolX1 - poolX0, poolBottomY - waterY);
  }

  // Concrete side walls outside 0m and 50m
  if (worldLeft > 0) {
    px(ctx, 0, waterY - 4, worldLeft, poolBottomY - waterY + 12, "#334155");
    px(ctx, worldLeft - 6, waterY - 2, 6, poolBottomY - waterY + 4, "#facc15"); // Electronic yellow touchpad!
    px(ctx, worldLeft - 4, waterY + 2, 2, poolBottomY - waterY - 6, "#0f172a");
  }
  if (worldRight < width) {
    px(ctx, worldRight, waterY - 4, width - worldRight, poolBottomY - waterY + 12, "#334155");
    px(ctx, worldRight, waterY - 2, 6, poolBottomY - waterY + 4, "#facc15"); // Far electronic touchpad!
    px(ctx, worldRight + 2, waterY + 2, 2, poolBottomY - waterY - 6, "#0f172a");
  }

  // 6. Underwater Tiled Floor + Distance Markers (5m, 15m, 25m, 35m, 45m) + Black T-Marks!
  drawPoolFloorAndMarkers(ctx, venue, camX, time, layout);

  // 7. Starting Blocks at 0m (and turn blocks at 50m)
  drawStartingBlocks(ctx, worldLeft, worldRight, deckY, waterY, width);

  // 8. 5-Meter Backstroke Flags overhead at BOTH ends!
  drawBackstrokeFlags(ctx, worldLeft, worldRight, deckY, time, width);

  // 9. Animated Underwater Caustic Sunbeams!
  drawWaterCaustics(ctx, pal.caustic, camX, time, layout, poolX0, poolX1);
}

function drawVenueArchitecture(
  ctx: CanvasRenderingContext2D,
  venue: VenueConfig,
  pxOffset: number,
  time: number,
  width: number,
  deckY: number
) {
  const pal = venue.palette;
  const h = deckY - 34;

  switch (venue.theme) {
    case "dumaguete": {
      // Warm tropical Philippine sunrise + Silliman campus silhouette + swaying pixel palms + 12.5 SWIM CLUB banner!
      // Glowing morning sun
      const sunX = Math.round(width * 0.76 - (pxOffset % 60) * 0.2);
      px(ctx, sunX, 16, 26, 26, "#fef08a");
      px(ctx, sunX + 4, 20, 18, 18, "#ffffff");

      // Distant Cuernos de Negros mountain ridge
      ctx.fillStyle = "#0369a1";
      for (let x = -40; x < width + 60; x += 48) {
        const mx = Math.round(x - (pxOffset * 0.4) % 48);
        ctx.beginPath();
        ctx.moveTo(mx, h + 14);
        ctx.lineTo(mx + 28, h - 18);
        ctx.lineTo(mx + 56, h + 14);
        ctx.fill();
      }

      // Swaying pixel palm trees along Dumaguete boulevard!
      for (let i = 0; i < 8; i++) {
        const tx = Math.round(i * 78 - (pxOffset % 78));
        const sway = Math.round(Math.sin(time * 2.2 + i) * 2);
        px(ctx, tx, h - 22, 4, 32, "#78350f");
        px(ctx, tx + 1, h - 22, 1, 32, "#92400e");
        // Fronds
        px(ctx, tx - 10 + sway, h - 24, 12, 4, "#15803d");
        px(ctx, tx + 2 + sway, h - 25, 13, 4, "#16a34a");
        px(ctx, tx - 7 + sway, h - 29, 9, 4, "#22c55e");
        px(ctx, tx + 2 + sway, h - 29, 9, 4, "#15803d");
      }

      // Official 12.5 SWIM CLUB Clubhouse Roof & Banner!
      px(ctx, 0, 0, width, 11, pal.roofPrimary);
      px(ctx, 0, 11, width, 2, pal.roofAccent);
      break;
    }

    case "palaro": {
      // Palarong Pambansa festive Philippine bunting flags & grand covered gymnasium trusses!
      px(ctx, 0, 0, width, 14, "#065f46");
      for (let x = -20; x < width + 40; x += 44) {
        const bx = Math.round(x - (pxOffset % 44));
        px(ctx, bx, 0, 4, h, "#047857");
        px(ctx, bx + 4, 10, 40, 3, "#fbbf24");
      }
      // Colorful Filipino fiesta bunting triangles across ceiling
      const flagCols = ["#dc2626", "#2563eb", "#facc15", "#10b981", "#ffffff"];
      for (let i = 0; i < 36; i++) {
        const fx = Math.round(i * 16 - (pxOffset % 16));
        const fy = 15 + Math.round(Math.sin(i * 0.5) * 4);
        px(ctx, fx, fy, 8, 5, flagCols[i % flagCols.length]);
        px(ctx, fx + 2, fy + 5, 4, 3, flagCols[i % flagCols.length]);
      }
      break;
    }

    case "singapore": {
      // OCBC Aquatic Centre futuristic lattice dome + glowing Marina Bay skyline!
      for (let i = 0; i < 6; i++) {
        const bx = Math.round(i * 90 - (pxOffset % 90));
        // Distant skyline skyscrapers
        px(ctx, bx + 8, h - 28, 14, 38, "#0f172a");
        px(ctx, bx + 26, h - 42, 18, 52, "#1e293b");
        px(ctx, bx + 12, h - 24, 2, 2, "#38bdf8");
        px(ctx, bx + 30, h - 36, 3, 2, "#fde047");
        px(ctx, bx + 36, h - 28, 3, 2, "#38bdf8");
      }
      // Giant sweeping curved mega-dome steel ribs!
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(width / 2, deckY + 135, width * 0.62, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        const rx = Math.round(i * 48 - (pxOffset % 48));
        ctx.beginPath();
        ctx.moveTo(rx, 0);
        ctx.lineTo(rx + 28, h);
        ctx.stroke();
      }
      break;
    }

    case "barcelona": {
      // Open-air Montjuïc hilltop sunset + pixel Sagrada Família spires + glowing sun!
      // Golden Mediterranean Sun
      px(ctx, 84, 16, 28, 28, "#fde047");
      px(ctx, 89, 21, 18, 18, "#fffbeb");

      // Iconic Sagrada Família pixel silhouette in distance!
      const sfX = Math.round(width * 0.64 - (pxOffset * 0.35) % 240);
      px(ctx, sfX, h - 18, 44, 28, "#9a3412");
      // 4 soaring iconic bell towers!
      px(ctx, sfX + 4, h - 46, 6, 32, "#b45309");
      px(ctx, sfX + 13, h - 54, 7, 40, "#c2410c");
      px(ctx, sfX + 24, h - 54, 7, 40, "#c2410c");
      px(ctx, sfX + 34, h - 46, 6, 32, "#b45309");
      // Golden cross tips
      px(ctx, sfX + 16, h - 58, 1, 4, "#fde047");
      px(ctx, sfX + 27, h - 58, 1, 4, "#fde047");

      // Terracotta Barcelona rooftops
      for (let i = 0; i < 12; i++) {
        const hx = Math.round(i * 48 - (pxOffset % 48));
        const bh = 14 + ((i * 7) % 14);
        px(ctx, hx, h - bh + 10, 38, bh, "#7c2d12");
        px(ctx, hx - 1, h - bh + 8, 40, 3, "#ea580c");
      }
      break;
    }

    case "sydney": {
      // Sydney Aquatic Centre sunlit vaulted timber & steel trusses!
      px(ctx, 0, 0, width, 16, "#b45309");
      for (let i = -1; i < 9; i++) {
        const ax = Math.round(i * 68 - (pxOffset % 68));
        ctx.strokeStyle = "#fde68a";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(ax + 34, 42, 34, Math.PI, 0);
        ctx.stroke();
        px(ctx, ax + 32, 0, 4, h, "#d97706");
      }
      // Sunlight glass shafts
      ctx.fillStyle = "rgba(254, 240, 138, 0.16)";
      for (let i = 0; i < 6; i++) {
        const sx = Math.round(i * 92 - (pxOffset % 92));
        ctx.beginPath();
        ctx.moveTo(sx, 14);
        ctx.lineTo(sx + 24, 14);
        ctx.lineTo(sx + 6, h + 10);
        ctx.lineTo(sx - 18, h + 10);
        ctx.fill();
      }
      break;
    }

    case "tokyo": {
      // Tokyo Aquatics Centre Japanese cedar roof grid + night stars + drifting cherry blossoms!
      for (let s = 0; s < 22; s++) {
        const sx = (s * 43 + 17) % width;
        const sy = 12 + ((s * 19) % 36);
        const tw = Math.sin(time * 4 + s) > 0.2 ? 2 : 1;
        px(ctx, sx, sy, tw, tw, "#e0e7ff");
      }
      // Modern Japanese cedar-and-white origami roof grid
      px(ctx, 0, 0, width, 14, "#451a03");
      for (let i = 0; i < 16; i++) {
        const gx = Math.round(i * 36 - (pxOffset % 36));
        px(ctx, gx, 0, 3, 18, "#f59e0b");
        px(ctx, gx + 14, 6, 16, 3, "#fef3c7");
      }
      // Drifting sakura petals outside panoramic glass!
      for (let p = 0; p < 16; p++) {
        const pxX = (p * 37 + Math.round(time * 18)) % width;
        const pxY = 16 + ((p * 23 + Math.round(time * 12)) % Math.max(24, h - 10));
        px(ctx, pxX, pxY, 3, 2, p % 2 === 0 ? "#fbcfe8" : "#f472b6");
      }
      break;
    }

    case "beijing": {
      // Beijing "Water Cube" — Iconic glowing electric-blue ETFE translucent soap-bubble walls!
      const cellSize = 26;
      for (let row = 0; row < 4; row++) {
        for (let col = -1; col < Math.ceil(width / cellSize) + 2; col++) {
          const bx = Math.round(col * cellSize - (pxOffset % cellSize) + (row % 2) * 12);
          const by = row * 22 + 4;
          const pulse = 0.25 + 0.2 * Math.sin(time * 2.5 + col * 0.7 + row * 1.1);
          ctx.fillStyle = `rgba(34, 211, 238, ${pulse})`;
          ctx.fillRect(bx + 2, by + 2, cellSize - 4, 18);
          ctx.strokeStyle = "rgba(186, 230, 253, 0.75)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(bx + 1.5, by + 1.5, cellSize - 3, 19);
        }
      }
      break;
    }

    case "paris": {
      // Paris Olympic Aquatics Arena — Concave timber roof + twinkling Eiffel Tower + golden spotlights!
      // Twinkling Eiffel Tower silhouette through grand twilight window!
      const efX = Math.round(width * 0.52 - (pxOffset * 0.3) % 160);
      px(ctx, efX + 11, 14, 2, 54, "#fbbf24"); // Spire & core
      px(ctx, efX + 7, 34, 10, 3, "#f59e0b"); // 2nd deck
      px(ctx, efX + 4, 48, 16, 3, "#f59e0b"); // 1st deck
      px(ctx, efX + 2, 51, 5, 18, "#d97706"); // Left leg
      px(ctx, efX + 17, 51, 5, 18, "#d97706"); // Right leg
      px(ctx, efX + 8, 22, 8, 12, "#d97706");
      // Sparkling Eiffel lights!
      for (let k = 0; k < 6; k++) {
        if (Math.sin(time * 10 + k * 2.3) > 0.3) {
          px(ctx, efX + 6 + ((k * 5) % 12), 20 + k * 8, 2, 2, "#ffffff");
        }
      }

      // Sweeping golden spotlights cutting across stadium!
      const sweep = Math.sin(time * 1.4) * 28;
      ctx.fillStyle = "rgba(253, 224, 71, 0.14)";
      for (let i = 0; i < 4; i++) {
        const sx = Math.round((width / 4) * (i + 0.5));
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + 10, 0);
        ctx.lineTo(sx + 48 + sweep, deckY);
        ctx.lineTo(sx - 24 + sweep, deckY);
        ctx.fill();
      }

      // Curved timber Olympic ceiling ribs
      px(ctx, 0, 0, width, 10, "#78350f");
      px(ctx, 0, 10, width, 2, "#fcd34d");
      break;
    }
  }
}

function drawStadiumCrowd(
  ctx: CanvasRenderingContext2D,
  venue: VenueConfig,
  pxOffset: number,
  time: number,
  width: number,
  deckY: number
) {
  const pal = venue.palette;
  const standsH = 32;
  const standsY = deckY - standsH;

  // Bleacher tiers
  px(ctx, 0, standsY, width, standsH, "#1e293b");
  px(ctx, 0, standsY, width, 2, "#475569");
  px(ctx, 0, standsY + 11, width, 2, "#334155");
  px(ctx, 0, standsY + 22, width, 2, "#334155");

  // Animated pixel spectators cheering in 3 rows!
  const spacing = 10;
  for (let row = 0; row < 3; row++) {
    const baseY = standsY + 4 + row * 10;
    for (let col = -1; col < Math.ceil(width / spacing) + 2; col++) {
      const seed = (col + 1000) * 17 + row * 31;
      const sx = Math.round(col * spacing - (pxOffset % spacing) + (row % 2) * 4);
      const jump = Math.sin(time * 7 + seed) > 0.55 ? -2 : 0;
      const shirt = pal.crowdColors[Math.abs(seed) % pal.crowdColors.length];

      // Secret Easter Egg: Yohan's Pixel Space-Cat Mascot cheering in the crowd!
      if (row === 1 && Math.abs(col) % 24 === 7) {
        px(ctx, sx, baseY + jump - 2, 6, 5, "#4ade80");
        px(ctx, sx, baseY + jump - 4, 2, 2, "#4ade80");
        px(ctx, sx + 4, baseY + jump - 4, 2, 2, "#4ade80");
        px(ctx, sx + 1, baseY + jump - 1, 4, 2, "#a855f7");
        px(ctx, sx - 1, baseY + 3, 8, 4, "#312e81");
        continue;
      }

      // Spectator head & cheering shirt
      px(ctx, sx + 1, baseY + jump, 4, 3, seed % 3 === 0 ? "#d49b76" : "#f1c7a4");
      px(ctx, sx, baseY + 3 + jump, 6, 4, shirt);
      if (jump < 0) {
        // Raised cheering arms!
        px(ctx, sx - 1, baseY + jump, 1, 3, shirt);
        px(ctx, sx + 6, baseY + jump, 1, 3, shirt);
      }
      // Occasional camera flash pop in stands!
      if (Math.sin(time * 9 + seed * 1.9) > 0.985) {
        px(ctx, sx - 1, baseY - 2, 7, 7, "#ffffff");
      }
    }
  }

  // Poolside sponsor/club advertising wall right behind Mom Tessa's deck!
  px(ctx, 0, deckY - 9, width, 9, "#0f172a");
  px(ctx, 0, deckY - 9, width, 1, "#38bdf8");
  const boards = [
    "12.5 SWIM CLUB",
    "GO YOHAN!",
    "WINGS OF SPEED",
    venue.city.toUpperCase(),
    "BEST MOM TESSA ♥",
  ];
  ctx.font = "bold 6px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = -1; i < 6; i++) {
    const bx = Math.round(i * 110 - (pxOffset % 110));
    const idx = ((i % boards.length) + boards.length) % boards.length;
    px(ctx, bx + 2, deckY - 8, 104, 7, idx % 2 === 0 ? "#1d4ed8" : "#b91c1c");
    ctx.fillStyle = "#fef08a";
    ctx.fillText(boards[idx], bx + 54, deckY - 4);
  }
}

function drawLedScoreboard(
  ctx: CanvasRenderingContext2D,
  venue: VenueConfig,
  pxOffset: number,
  width: number,
  deckY: number,
  scoreText: string,
  lapText: string
) {
  const sbW = 148;
  const sbH = 26;
  const sbX = Math.round(width / 2 - sbW / 2 - ((pxOffset % 40) - 20) * 0.25);
  const sbY = Math.max(8, deckY - 68);

  px(ctx, sbX - 2, sbY - 2, sbW + 4, sbH + 4, "#334155");
  px(ctx, sbX, sbY, sbW, sbH, "#020617");
  px(ctx, sbX + 1, sbY + 1, sbW - 2, 1, venue.palette.ambientGlow);

  ctx.font = "bold 6px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#38bdf8";
  ctx.fillText(`${venue.name.toUpperCase()}`, sbX + sbW / 2, sbY + 3);

  ctx.font = "bold 9px monospace";
  ctx.fillStyle = "#fde047";
  ctx.fillText(scoreText, sbX + sbW / 2 - 22, sbY + 13);

  ctx.font = "bold 7px monospace";
  ctx.fillStyle = "#4ade80";
  ctx.fillText(lapText, sbX + sbW / 2 + 40, sbY + 14);
}

function drawPoolFloorAndMarkers(
  ctx: CanvasRenderingContext2D,
  venue: VenueConfig,
  camX: number,
  time: number,
  layout: VenueRenderLayout
) {
  const { width, waterY, poolBottomY } = layout;

  // Underwater pool floor ledge
  px(ctx, 0, poolBottomY, width, 10, "#0f172a");
  px(ctx, 0, poolBottomY - 3, width, 4, "#e2e8f0");

  // Black Olympic center lane line + T-marks 2m from each wall!
  const lineL = Math.round(POOL_LEFT_X + 2 * PIXELS_PER_METER - camX);
  const lineR = Math.round(POOL_RIGHT_X - 2 * PIXELS_PER_METER - camX);
  px(ctx, lineL, poolBottomY - 2, lineR - lineL, 2, "#0f172a");
  // T-marks!
  px(ctx, lineL - 2, poolBottomY - 6, 4, 6, "#0f172a");
  px(ctx, lineR - 2, poolBottomY - 6, 4, 6, "#0f172a");

  // Vertical pool wall depth tiles & Distance Markers (5m, 15m BREAKOUT, 25m, 35m, 45m!)
  const marks = [5, 15, 25, 35, 45];
  for (const m of marks) {
    const mx = Math.round(POOL_LEFT_X + m * PIXELS_PER_METER - camX);
    if (mx < -20 || mx > width + 20) continue;

    const is15 = m === 15 || m === 35;
    // Subtle vertical lane tile grid line
    ctx.fillStyle = is15 ? "rgba(248, 113, 113, 0.38)" : "rgba(255, 255, 255, 0.14)";
    ctx.fillRect(mx, waterY + 2, is15 ? 2 : 1, poolBottomY - waterY - 4);

    // Distance label on pool wall / floor
    ctx.font = "bold 6px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = is15 ? "#fca5a5" : "#bae6fd";
    ctx.fillText(is15 ? `${m}m` : `${m}m`, mx, poolBottomY - 6);
  }

  // Background Lane Ropes (red 5m zones, yellow 15m buoy, alternating blue/white mid-pool!)
  const ropeY = waterY + 4;
  for (let m = 0; m < POOL_LENGTH_METERS; m += 0.5) {
    const bx = Math.round(POOL_LEFT_X + m * PIXELS_PER_METER - camX);
    if (bx < -8 || bx > width + 8) continue;
    const bob = Math.round(Math.sin(time * 5 + m * 1.4) * 0.8);
    let col = Math.floor(m) % 2 === 0 ? "#ffffff" : "#2563eb";
    if (m < 5 || m >= 45) col = "#ef4444";
    else if (Math.abs(m - 15) < 0.6 || Math.abs(m - 35) < 0.6) col = "#facc15";
    else if (Math.abs(m - 25) < 0.6) col = "#ef4444";
    px(ctx, bx, ropeY + bob, 6, 3, col);
    px(ctx, bx, ropeY + bob, 6, 1, "rgba(255,255,255,0.45)");
  }

  // Venue-specific subtle pool floor crest at 25m center!
  const midX = Math.round(POOL_LEFT_X + 25 * PIXELS_PER_METER - camX);
  if (midX > -40 && midX < width + 40) {
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(midX - 24, waterY + 28, 48, 14);
    ctx.font = "bold 7px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.fillText(venue.theme === "dumaguete" ? "12.5 CLUB" : venue.flag, midX, waterY + 37);
  }
}

function drawStartingBlocks(
  ctx: CanvasRenderingContext2D,
  worldLeft: number,
  worldRight: number,
  deckY: number,
  waterY: number,
  width: number
) {
  // Left Starting Block (0m)
  if (worldLeft > -30 && worldLeft < width + 60) {
    const bx = Math.round(worldLeft - 24);
    const by = deckY - 11;
    // Pedestal base
    px(ctx, bx + 4, by + 6, 14, waterY - by - 8, "#475569");
    px(ctx, bx + 6, by + 6, 10, waterY - by - 8, "#94a3b8");
    // Tilted top grip deck
    px(ctx, bx, by, 22, 6, "#f8fafc");
    px(ctx, bx, by, 22, 2, "#ef4444");
    // Lane number "4" (center champion lane!)
    px(ctx, bx + 6, by + 7, 10, 8, "#0f172a");
    ctx.font = "bold 6px monospace";
    ctx.fillStyle = "#fde047";
    ctx.textAlign = "center";
    ctx.fillText("4", bx + 11, by + 13);
  }

  // Far End Turn Block (50m)
  if (worldRight > -30 && worldRight < width + 60) {
    const bx = Math.round(worldRight + 4);
    const by = deckY - 9;
    px(ctx, bx + 2, by + 5, 14, waterY - by - 7, "#64748b");
    px(ctx, bx, by, 18, 5, "#f8fafc");
    px(ctx, bx, by, 18, 2, "#38bdf8");
  }
}

function drawBackstrokeFlags(
  ctx: CanvasRenderingContext2D,
  worldLeft: number,
  worldRight: number,
  deckY: number,
  time: number,
  width: number
) {
  const flagLineY = deckY - 24;
  const ends = [
    worldLeft + 5 * PIXELS_PER_METER,
    worldRight - 5 * PIXELS_PER_METER,
  ];
  const colors = ["#ef4444", "#ffffff", "#2563eb", "#facc15"];

  for (const fx of ends) {
    if (fx < -40 || fx > width + 60) continue;
    // Tall stainless steel flag stanchion
    px(ctx, fx - 1, flagLineY, 2, deckY - flagLineY, "#cbd5e1");
    // Pennant string waving slightly
    const flutter = Math.round(Math.sin(time * 8) * 1.5);
    for (let i = -2; i <= 2; i++) {
      const pxPos = Math.round(fx + i * 7);
      const col = colors[Math.abs(i) % colors.length];
      px(ctx, pxPos - 2, flagLineY + 1, 5, 5, col);
      px(ctx, pxPos - 1 + flutter, flagLineY + 6, 3, 3, col);
    }
  }
}

function drawWaterCaustics(
  ctx: CanvasRenderingContext2D,
  causticColor: string,
  camX: number,
  time: number,
  layout: VenueRenderLayout,
  poolX0: number,
  poolX1: number
) {
  if (poolX1 <= poolX0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(poolX0, layout.waterY, poolX1 - poolX0, layout.poolBottomY - layout.waterY);
  ctx.clip();

  ctx.fillStyle = causticColor;
  for (let i = 0; i < 14; i++) {
    const rayX = Math.round(((i * 58 - camX * 0.85 + time * 10) % (layout.width + 120)) - 60);
    const alpha = 0.06 + 0.04 * Math.sin(time * 2.4 + i);
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(rayX, layout.waterY);
    ctx.lineTo(rayX + 16, layout.waterY);
    ctx.lineTo(rayX - 18, layout.poolBottomY);
    ctx.lineTo(rayX - 34, layout.poolBottomY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draw shimmering foreground pixel waterline waves & specular foam right over swimmers!
 */
export function drawWaterSurfaceForeground(
  ctx: CanvasRenderingContext2D,
  venue: VenueConfig,
  camX: number,
  time: number,
  layout: VenueRenderLayout
) {
  const worldLeft = Math.max(0, Math.round(POOL_LEFT_X - camX));
  const worldRight = Math.min(layout.width, Math.round(POOL_RIGHT_X - camX));
  if (worldRight <= worldLeft) return;

  const wy = layout.waterY;
  // Crisp animated pixel wave crests!
  for (let x = worldLeft; x < worldRight; x += 4) {
    const worldX = x + camX;
    const wave = Math.round(
      Math.sin(worldX * 0.06 + time * 5.2) * 1.4 +
        Math.cos(worldX * 0.13 - time * 3.8) * 0.8
    );
    ctx.fillStyle = "rgba(255, 255, 255, 0.52)";
    ctx.fillRect(x, wy + wave - 1, 4, 2);
    ctx.fillStyle = venue.palette.waterSurface;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(x, wy + wave + 1, 4, 3);
    ctx.globalAlpha = 1;
  }
}

/**
 * Render a mini crisp 16-bit pixel preview postcard of any World Venue for the Tour Map!
 */
export function drawVenueThumbnailCanvas(
  canvas: HTMLCanvasElement,
  venue: VenueConfig
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = 160;
  const H = 88;
  canvas.width = W;
  canvas.height = H;
  ctx.imageSmoothingEnabled = false;

  const layout = getVenueLayout(W, H);
  drawVenueBackground(ctx, venue, 140, 1.2, layout, venue.flag, `STG ${venue.stage}`);
  drawWaterSurfaceForeground(ctx, venue, 140, 1.2, layout);
}
