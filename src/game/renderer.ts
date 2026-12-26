import {
  LANE_WIDTH_METERS,
  NUM_LANES,
  POOL_LENGTH_METERS,
  YOHAN_LANE_INDEX,
} from "./data";
import {
  FloatingCallout,
  GhostFrame,
  KitConfig,
  Particle3D,
  SwimmerState,
  TessaState,
  VenueConfig,
} from "./types";

export interface CameraState {
  x: number; // world focus X meters
  y: number; // world focus Y meters (Yohan's lane center)
  z: number; // vertical focus meters
  zoom: number;
  isoBlend: number; // 0 = Side HD-2D Cross-Section, 1 = Isometric 2.5D Broadcast
}

const COS_YAW = Math.cos((13 * Math.PI) / 180);
const SIN_YAW = Math.sin((13 * Math.PI) / 180);
const COS_PITCH = Math.cos((33 * Math.PI) / 180);
const SIN_PITCH = Math.sin((33 * Math.PI) / 180);

export interface ProjectedPoint {
  sx: number;
  sy: number;
  scale: number;
}

const FLAG_COLORS = ["#ef4444", "#ffffff", "#2563eb", "#facc15"];
const FLAG_MARKS = [5, POOL_LENGTH_METERS - 5];
const T_MARKS = [2, POOL_LENGTH_METERS - 2];
const BREAKOUT_MARKS = [15, 35];
const DISTANCE_MARKS = [5, 15, 25, 35, 45];
const KICK_MARKS = [4.5, 7, 9.5, 12, 14.2];
const RETURN_KICK_MARKS = [45.5, 43, 40.5, 38, 35.8];
const DASH = [8, 6];
const SHORT_DASH = [7, 5];
const SOLID: number[] = [];

export function projectPoint(
  wx: number,
  wy: number,
  wz: number,
  cam: CameraState,
  vw: number,
  vh: number,
  basePxPerMeter: number,
  out: ProjectedPoint = { sx: 0, sy: 0, scale: 0 }
): ProjectedPoint {
  const dx = wx - cam.x;
  const dy = wy - cam.y;
  const dz = wz - cam.z;

  // 1) Side Cross-Section HD-2D coordinates
  const sideScale = basePxPerMeter * cam.zoom;
  const sideX = dx * sideScale;
  // Subtle perspective stagger so far lanes sit cleanly slightly higher above the waterline
  const sideY = -dz * sideScale - dy * 4.5;

  // 2) Isometric 2.5D Olympic Broadcast coordinates (yaw 13°, pitch 33°)
  const depthFactor = 1 / (1 + dy * 0.015);
  const isoScale = basePxPerMeter * cam.zoom * 0.64 * depthFactor;
  const isoX = (dx * COS_YAW + dy * SIN_YAW) * isoScale;
  const isoY =
    (dx * SIN_YAW * SIN_PITCH - dy * COS_YAW * SIN_PITCH - dz * COS_PITCH) *
    isoScale;

  const b = cam.isoBlend;
  // Side HD-2D puts waterline at 45% (full HD-2D stadium sky above + deep underwater tank below!)
  // Isometric 2.5D anchors pool center at 63% so the full HD-2D stadium & landmarks shine in the top 38%!
  const anchorY = vh * (0.45 * (1 - b) + 0.63 * b);

  out.sx = vw * 0.5 + sideX * (1 - b) + isoX * b;
  out.sy = anchorY + sideY * (1 - b) + isoY * b;
  out.scale = (sideScale * (1 - b) + isoScale * b) / basePxPerMeter;
  return out;
}

export class SwimWorldRenderer {
  private venueImages = new Map<string, HTMLImageElement | null>();
  private causticTile: HTMLCanvasElement | null = null;
  // Only reuse points whose coordinates have been consumed before the next projection.
  private readonly point = { sx: 0, sy: 0, scale: 0 };
  private readonly wakeLeft: ProjectedPoint[] = [];
  private readonly wakeRight: ProjectedPoint[] = [];
  private readonly fonts;
  private sky?: {
    ctx: CanvasRenderingContext2D;
    bottomY: number;
    top: string;
    bottom: string;
    gradient: CanvasGradient;
  };

  constructor() {
    let pixel = '"Press Start 2P"';
    let arcade = '"Chakra Petch"';
    if (typeof document !== "undefined") {
      try {
        this.causticTile = this.buildCausticTile();
      } catch {
        // A second canvas or pixel buffer may be unavailable on constrained devices.
      }
      if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
        const styles = window.getComputedStyle(document.documentElement);
        pixel = styles.getPropertyValue("--font-pixel").trim() || pixel;
        arcade = styles.getPropertyValue("--font-arcade").trim() || arcade;
      }
    }
    arcade += ", system-ui, sans-serif";
    this.fonts = {
      small: `800 9px ${arcade}`,
      label: `800 11px ${arcade}`,
      callout: `900 15px ${arcade}`,
      subtitle: `700 10px ${arcade}`,
      block: `800 10px ${pixel}, monospace`,
      finish: `800 12px ${pixel}, monospace`,
    };
  }

  public preloadVenueImage(venue: VenueConfig): HTMLImageElement | null {
    if (typeof window === "undefined" || typeof Image === "undefined") return null;
    const existing = this.venueImages.get(venue.imageSrc);
    if (existing !== undefined) return existing;
    try {
      const img = new Image();
      img.src = venue.imageSrc;
      this.venueImages.set(venue.imageSrc, img);
      return img;
    } catch {
      // Keep the gradient backdrop without retrying a denied image every frame.
      this.venueImages.set(venue.imageSrc, null);
      return null;
    }
  }

  private buildCausticTile(): HTMLCanvasElement | null {
    const c = document.createElement("canvas");
    const size = 160;
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    if (!ctx) return null;

    // Wrap distances across both axes so the Voronoi tile repeats seamlessly.
    const pts: [number, number][] = [];
    for (let i = 0; i < 18; i++) {
      // Deterministic golden-ratio Halton-like scatter for uniform organic water cells
      const px = ((i * 0.61803398875 + 0.13) % 1) * size;
      const py = ((i * 0.38196601125 * 2.1 + 0.27) % 1) * size;
      pts.push([px, py]);
    }

    const imgData = ctx.createImageData(size, size);
    const data = imgData.data;
    const half = size * 0.5;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let d1 = 1e9;
        let d2 = 1e9;
        for (let i = 0; i < pts.length; i++) {
          let dx = Math.abs(x - pts[i][0]);
          let dy = Math.abs(y - pts[i][1]);
          if (dx > half) dx = size - dx;
          if (dy > half) dy = size - dy;
          const d = dx * dx + dy * dy;
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else if (d < d2) {
            d2 = d;
          }
        }
        // Only the two closest sites need actual distances for the edge glow.
        const edge = Math.max(0, 1 - (Math.sqrt(d2) - Math.sqrt(d1)) / 9.5);
        const glow = Math.pow(edge, 2.4);
        const idx = (y * size + x) * 4;
        data[idx] = 210 + Math.round(glow * 45);
        data[idx + 1] = 248 + Math.round(glow * 7);
        data[idx + 2] = 255;
        data[idx + 3] = Math.min(255, Math.round(glow * 235));
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return c;
  }

  public renderScene(
    ctx: CanvasRenderingContext2D,
    vw: number,
    vh: number,
    venue: VenueConfig,
    cam: CameraState,
    swimmers: SwimmerState[],
    focusSwimmer: SwimmerState,
    ghostFrame: GhostFrame | null,
    tessa: TessaState,
    tessaPropLevel: number,
    particles: Particle3D[],
    callouts: FloatingCallout[],
    time: number,
    photoFinishFlash: number,
    photoFinishActive: boolean,
    beatPulse: number // 0..1 pulses sharply on BPM beat!
  ): void {
    const basePxPerMeter = Math.max(36, Math.min(72, vw / 13.5));
    const b = cam.isoBlend;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    // ==================== PASS 0: HD-2D STADIUM BACKDROP ====================
    const horizonY = Math.round(
      b < 0.5
        ? projectPoint(cam.x, focusSwimmer.laneY, 0, cam, vw, vh, basePxPerMeter).sy
        : projectPoint(
            cam.x,
            NUM_LANES * LANE_WIDTH_METERS,
            0,
            cam,
            vw,
            vh,
            basePxPerMeter
          ).sy
    );
    const isoEdgePad = b >= 0.45 ? Math.round(vw * 0.075) : 8;
    const backdropBottom = Math.max(vh * 0.28, Math.min(vh * 0.65, horizonY + isoEdgePad));
    this.drawStadiumPanorama(ctx, venue, cam, vw, backdropBottom, time, beatPulse);

    // ==================== PASS 1 & 2: DUAL-CAMERA POOL RENDER ====================
    if (b >= 0.45) {
      this.renderIsometricPool(
        ctx,
        vw,
        vh,
        venue,
        cam,
        basePxPerMeter,
        swimmers,
        focusSwimmer,
        ghostFrame,
        tessa,
        tessaPropLevel,
        particles,
        time,
        beatPulse
      );
    } else {
      this.renderSideCrossSectionPool(
        ctx,
        vw,
        vh,
        venue,
        cam,
        basePxPerMeter,
        swimmers,
        focusSwimmer,
        ghostFrame,
        tessa,
        tessaPropLevel,
        particles,
        time,
        beatPulse
      );
    }

    // ==================== PASS 7: FLOATING 4K CALLOUTS + FLOW SPEED LINES ====================
    if (focusSwimmer.combo >= 8 || focusSwimmer.boostActiveTimer > 0) {
      this.drawFlowSpeedLines(
        ctx,
        vw,
        vh,
        time,
        focusSwimmer.boostActiveTimer > 0 ? "#fde047" : "#38bdf8",
        focusSwimmer.boostActiveTimer > 0 ? 0.24 : 0.14
      );
    }

    // Crisp 4K world-projected callouts ("PERFECT!", "MASH! CAVITATION!", "15m BREAKOUT!")
    for (const c of callouts) {
      const p = projectPoint(c.x, c.y, c.z, cam, vw, vh, basePxPerMeter);
      const prog = c.life / c.maxLife;
      const alpha = prog < 0.15 ? prog / 0.15 : Math.max(0, 1 - (prog - 0.55) / 0.45);
      const lift = prog * 36;
      const pop = prog < 0.14 ? 0.75 + (prog / 0.14) * 0.35 : 1.0;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.sx, p.sy - lift);
      ctx.scale(c.scale * pop, c.scale * pop);
      ctx.font = this.fonts.callout;
      const tw = ctx.measureText(c.text).width;
      const padX = 12;
      const boxH = c.subText ? 34 : 24;

      // Crisp Steam arcade pill badge
      ctx.fillStyle = c.bgColor;
      this.roundRect(ctx, -tw / 2 - padX, -boxH / 2, tw + padX * 2, boxH, 7);
      ctx.fill();
      ctx.strokeStyle = c.color;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, 0, c.subText ? -5 : 1);

      if (c.subText) {
        ctx.font = this.fonts.subtitle;
        ctx.fillStyle = "#f8fafc";
        ctx.fillText(c.subText, 0, 9);
      }
      ctx.restore();
    }

    // ==================== PHOTO-FINISH BROADCAST OVERLAY ====================
    if (photoFinishActive) {
      const wallX =
        focusSwimmer.direction === 1 ? POOL_LENGTH_METERS : 0;
      const wp = projectPoint(wallX, focusSwimmer.laneY, 0, cam, vw, vh, basePxPerMeter);
      ctx.save();
      ctx.strokeStyle = "rgba(250, 204, 21, 0.92)";
      ctx.lineWidth = 3;
      ctx.setLineDash(DASH);
      ctx.beginPath();
      ctx.moveTo(wp.sx, 0);
      ctx.lineTo(wp.sx, vh);
      ctx.stroke();
      ctx.setLineDash(SOLID);

      // Top broadcast photo-finish banner
      ctx.fillStyle = "rgba(2, 6, 23, 0.86)";
      this.roundRect(ctx, vw / 2 - 115, 16, 230, 30, 8);
      ctx.fill();
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = this.fonts.finish;
      ctx.fillStyle = "#fde047";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("PHOTO FINISH!", vw / 2, 31);
      ctx.restore();
    }

    if (photoFinishFlash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.85, photoFinishFlash)})`;
      ctx.fillRect(0, 0, vw, vh);
    }

    // Low-oxygen dramatic underwater vignette
    if (focusSwimmer.phase === "underwater" && focusSwimmer.oxygen < 32) {
      const pulse = 0.25 + 0.15 * Math.sin(time * 14);
      const vg = ctx.createRadialGradient(vw / 2, vh / 2, vh * 0.25, vw / 2, vh / 2, vw * 0.65);
      vg.addColorStop(0, "rgba(0,0,0,0)");
      vg.addColorStop(1, `rgba(127, 29, 29, ${pulse})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, vw, vh);
    }

    ctx.restore();
  }

  private drawStadiumPanorama(
    ctx: CanvasRenderingContext2D,
    venue: VenueConfig,
    cam: CameraState,
    vw: number,
    bottomY: number,
    time: number,
    beatPulse: number
  ): void {
    const img = this.preloadVenueImage(venue);
    const pal = venue.palette;

    // Fallback atmospheric sky gradient
    const { skyTop: top, skyBottom: bottom } = pal;
    if (this.sky?.ctx !== ctx || this.sky.bottomY !== bottomY || this.sky.top !== top || this.sky.bottom !== bottom) {
      const gradient = ctx.createLinearGradient(0, 0, 0, bottomY);
      gradient.addColorStop(0, top);
      gradient.addColorStop(1, bottom);
      this.sky = { ctx, bottomY, top, bottom, gradient };
    }
    ctx.fillStyle = this.sky.gradient;
    ctx.fillRect(0, 0, vw, bottomY + 14);

    if (img && img.complete && img.naturalWidth > 0) {
      // Fit FULL height of the HD-2D panorama (palms, sunrise, Eiffel Tower, Water Cube!) cleanly above the waterline!
      const imgAspect = img.naturalWidth / img.naturalHeight;
      const drawH = bottomY + 12;
      const drawW = Math.max(vw * 1.08, drawH * imgAspect);
      const maxShift = Math.max(0, drawW - vw);
      const normX = Math.max(0, Math.min(1, cam.x / POOL_LENGTH_METERS));
      const drawX = -normX * maxShift;
      const drawY = bottomY - drawH + 8;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, vw, bottomY + 12);
      ctx.clip();
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      // Beat-synced subtle stadium light shimmer & camera flash sparkles!
      if (beatPulse > 0.05) {
        ctx.fillStyle = pal.ambientGlow;
        ctx.globalAlpha = beatPulse * 0.075;
        ctx.fillRect(0, 0, vw, bottomY);
      }

      // Live crowd camera flashes & venue atmospheric particles (e.g. Tokyo Sakura!)
      ctx.globalAlpha = 1;
      for (let i = 0; i < 6; i++) {
        const phase = Math.sin(time * 7.3 + i * 2.17);
        if (phase > 0.96) {
          const fx = ((i * 197 + 60) % Math.max(200, vw - 80)) + 40;
          const fy = bottomY * (0.48 + (i % 3) * 0.14);
          const fg = ctx.createRadialGradient(fx, fy, 1, fx, fy, 16);
          fg.addColorStop(0, "rgba(255,255,255,0.95)");
          fg.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = fg;
          ctx.fillRect(fx - 16, fy - 16, 32, 32);
        }
      }

      if (venue.id === "tokyo") {
        // Drifting glowing pink sakura petals!
        for (let p = 0; p < 18; p++) {
          const px = (p * 97 + time * 32) % vw;
          const py = (p * 53 + time * 20) % bottomY;
          ctx.fillStyle = p % 2 === 0 ? "rgba(251, 207, 232, 0.85)" : "rgba(244, 114, 182, 0.75)";
          ctx.beginPath();
          ctx.ellipse(px, py, 4, 2.2, time * 2 + p, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  // ==================== SIDE CROSS-SECTION 4K HD-2D AQUARIUM VIEW ====================

  private renderSideCrossSectionPool(
    ctx: CanvasRenderingContext2D,
    vw: number,
    vh: number,
    venue: VenueConfig,
    cam: CameraState,
    ppm: number,
    swimmers: SwimmerState[],
    focusSwimmer: SwimmerState,
    ghostFrame: GhostFrame | null,
    tessa: TessaState,
    tessaPropLevel: number,
    particles: Particle3D[],
    time: number,
    beatPulse: number
  ): void {
    const pal = venue.palette;
    const laneY = focusSwimmer.laneY;
    const leftTop = projectPoint(0, laneY, 0, cam, vw, vh, ppm);
    const rightTop = projectPoint(POOL_LENGTH_METERS, laneY, 0, cam, vw, vh, ppm);
    const floorPt = projectPoint(cam.x, laneY, -2.15, cam, vw, vh, ppm);

    const waterY = leftTop.sy;
    // Deep, lush crystal-clear aquarium cutaway extending cleanly down to the DDR highway!
    const floorY = Math.max(waterY + 145, Math.min(vh - 96, Math.max(floorPt.sy, vh * 0.83)));

    // Pool deck coping edge cleanly uniting HD-2D panorama & crystal water
    const deckH = 18;
    const deckGrad = ctx.createLinearGradient(0, waterY - deckH, 0, waterY + 2);
    deckGrad.addColorStop(0, pal.deckTint);
    deckGrad.addColorStop(0.75, "#cbd5e1");
    deckGrad.addColorStop(1, "#64748b");
    ctx.fillStyle = deckGrad;
    ctx.fillRect(0, waterY - deckH, vw, deckH + 2);

    // Mom Tessa jogging cleanly along the sunlit deck terrace ABOVE Yohan's lane!
    const tessaPt = projectPoint(tessa.xMeters, laneY, 0, cam, vw, vh, ppm);
    this.drawHighResMomTessa(ctx, tessa, tessaPt.sx, waterY - deckH + 1, 1.04, tessaPropLevel, time, beatPulse);

    // 5-Meter Colorful Overhead Backstroke Flags!
    this.drawSideBackstrokeFlags(ctx, cam, laneY, vw, vh, ppm, waterY - deckH, time);

    // Starting Blocks at 0m and Turn Block at 50m
    this.drawSideStartingBlock(ctx, leftTop.sx, waterY - deckH, true);
    this.drawSideStartingBlock(ctx, rightTop.sx, waterY - deckH, false);

    // Crystal-Clear Pool Water Volume
    const poolX0 = Math.max(0, leftTop.sx);
    const poolX1 = Math.min(vw, rightTop.sx);
    const waterGrad = ctx.createLinearGradient(0, waterY, 0, vh);
    waterGrad.addColorStop(0, pal.waterSurface);
    waterGrad.addColorStop(0.28, pal.waterMid);
    waterGrad.addColorStop(0.86, pal.waterDeep);
    waterGrad.addColorStop(1, "#020617");
    ctx.fillStyle = waterGrad;
    ctx.fillRect(poolX0, waterY, Math.max(0, poolX1 - poolX0), vh - waterY);

    // Concrete Pool End Walls + Glowing Electronic Yellow Touchpads!
    if (leftTop.sx > 0) {
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(0, waterY, leftTop.sx, vh - waterY);
      ctx.fillStyle = "#facc15";
      ctx.fillRect(leftTop.sx - 10, waterY + 2, 10, floorY - waterY - 8);
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(leftTop.sx - 6, waterY + 12, 3, floorY - waterY - 28);
    }
    if (rightTop.sx < vw) {
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(rightTop.sx, waterY, vw - rightTop.sx, vh - waterY);
      ctx.fillStyle = "#facc15";
      ctx.fillRect(rightTop.sx, waterY + 2, 10, floorY - waterY - 8);
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(rightTop.sx + 3, waterY + 12, 3, floorY - waterY - 28);
    }

    // Volumetric Sunbeams + Pre-Baked Dual-Layer Voronoi Water Caustics!
    if (poolX1 > poolX0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(poolX0, waterY, poolX1 - poolX0, floorY - waterY);
      ctx.clip();

      // Diagonal sun shafts
      for (let i = 0; i < 10; i++) {
        const rx = ((i * 175 - cam.x * ppm * 0.45 + time * 18) % (vw + 240)) - 120;
        // The clipped shaft spans rx - 78 to rx + 46. Allow for edge antialiasing.
        if (rx + 48 < poolX0 || rx - 80 > poolX1) continue;
        const a = 0.06 + 0.035 * Math.sin(time * 2.1 + i);
        const sg = ctx.createLinearGradient(rx, waterY, rx - 55, floorY);
        sg.addColorStop(0, `rgba(224, 249, 255, ${a * 1.8})`);
        sg.addColorStop(1, "rgba(224, 249, 255, 0)");
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.moveTo(rx, waterY);
        ctx.lineTo(rx + 46, waterY);
        ctx.lineTo(rx - 30, floorY);
        ctx.lineTo(rx - 78, floorY);
        ctx.closePath();
        ctx.fill();
      }

      // Counter-drifting seamless Voronoi caustics!
      if (this.causticTile) {
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.24;
        const tw = this.causticTile.width;
        const off1 = ((time * 22 - cam.x * ppm * 0.5) % tw + tw) % tw;
        const off2 = ((-time * 16 - cam.x * ppm * 0.35) % tw + tw) % tw;
        for (let x = -tw; x < vw + tw; x += tw) {
          ctx.drawImage(this.causticTile, x + off1, waterY + 6, tw, floorY - waterY - 8);
          ctx.globalAlpha = 0.14;
          ctx.drawImage(this.causticTile, x + off2, waterY + 14, tw, floorY - waterY - 14);
          ctx.globalAlpha = 0.24;
        }
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
      }

      // Crisp Pool Wall Distance Markers (5m, 15m FINA RED BREAKOUT, 25m, 35m, 45m)
      for (const m of DISTANCE_MARKS) {
        const mp = projectPoint(m, laneY, 0, cam, vw, vh, ppm, this.point);
        const is15 = m === 15 || m === 35;
        ctx.strokeStyle = is15 ? "rgba(248, 113, 113, 0.72)" : "rgba(255, 255, 255, 0.16)";
        ctx.lineWidth = is15 ? 2.5 : 1.5;
        ctx.setLineDash(is15 ? SHORT_DASH : SOLID);
        ctx.beginPath();
        ctx.moveTo(mp.sx, waterY + 4);
        ctx.lineTo(mp.sx, floorY);
        ctx.stroke();
        ctx.setLineDash(SOLID);

        ctx.font = this.fonts.label;
        ctx.textAlign = "center";
        ctx.fillStyle = is15 ? "#fca5a5" : "rgba(224, 242, 254, 0.75)";
        ctx.fillText(is15 ? `${m}m BREAKOUT` : `${m}m`, mp.sx, floorY - 12);
      }

      // Glowing Underwater Dolphin-Kick Chevrons when player is underwater!
      if (focusSwimmer.phase === "underwater") {
        for (const km of focusSwimmer.direction === 1 ? KICK_MARKS : RETURN_KICK_MARKS) {
          const kp = projectPoint(km, laneY, -1.05, cam, vw, vh, ppm, this.point);
          const isGate = Math.abs(km - 14.2) < 0.5 || Math.abs(km - 35.8) < 0.5;
          ctx.save();
          ctx.translate(kp.sx, kp.sy);
          if (focusSwimmer.direction === -1) ctx.scale(-1, 1);
          ctx.strokeStyle = isGate ? "#fde047" : "rgba(56, 189, 248, 0.8)";
          ctx.lineWidth = isGate ? 3.5 : 2.5;
          ctx.beginPath();
          ctx.moveTo(-7, -11);
          ctx.lineTo(6, 0);
          ctx.lineTo(-7, 11);
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.restore();
    }

    // Pool Floor Tiles & Black Olympic T-Marks + Sleek Aquarium Cutaway Frame below floorY!
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(poolX0, floorY, Math.max(0, poolX1 - poolX0), 7);
    const tL = projectPoint(2, laneY, 0, cam, vw, vh, ppm).sx;
    const tR = projectPoint(POOL_LENGTH_METERS - 2, laneY, 0, cam, vw, vh, ppm).sx;
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(Math.max(poolX0, tL), floorY + 1, Math.max(0, Math.min(poolX1, tR) - Math.max(poolX0, tL)), 4);
    ctx.fillRect(tL - 3, floorY - 7, 6, 12);
    ctx.fillRect(tR - 3, floorY - 7, 6, 12);

    // Sleek broadcast underwater tank cutaway shell beneath floorY (frames the DDR Highway!)
    const tankGrad = ctx.createLinearGradient(0, floorY + 7, 0, vh);
    tankGrad.addColorStop(0, "#0f172a");
    tankGrad.addColorStop(1, "#020617");
    ctx.fillStyle = tankGrad;
    ctx.fillRect(0, floorY + 7, vw, Math.max(0, vh - (floorY + 7)));
    ctx.fillStyle = "rgba(56, 189, 248, 0.3)";
    ctx.fillRect(0, floorY + 7, vw, 2);

    // Bobbing Olympic Lane Buoy Rope
    this.drawSideLaneRope(ctx, cam, laneY, vw, vh, ppm, waterY + 4, time, beatPulse);

    // Side View: Keep focus razor-sharp on Yohan! Render only 2 nearest rivals softly in background water depth
    let nearest: SwimmerState | undefined;
    let second: SwimmerState | undefined;
    let firstGap = Infinity;
    let secondGap = Infinity;
    for (const rival of swimmers) {
      if (rival === focusSwimmer) continue;
      const gap = Math.abs(rival.xMeters - focusSwimmer.xMeters);
      // Strict comparisons preserve input order for equal distances.
      if (gap < firstGap) {
        second = nearest;
        secondGap = firstGap;
        nearest = rival;
        firstGap = gap;
      } else if (gap < secondGap) {
        second = rival;
        secondGap = gap;
      }
    }

    for (let i = 0; i < 3; i++) {
      const sw = i === 0 ? nearest : i === 1 ? second : focusSwimmer;
      if (!sw) continue;
      const isFocus = sw === focusSwimmer;
      const p = projectPoint(
        sw.xMeters,
        laneY,
        sw.zMeters + (isFocus ? 0 : 0.14),
        cam,
        vw,
        vh,
        ppm
      );
      if (p.sx < -160 || p.sx > vw + 160) continue;

      if (sw.phase !== "block_ready" && sw.phase !== "block_charge") {
        ctx.fillStyle = isFocus ? "rgba(2, 6, 23, 0.34)" : "rgba(2, 6, 23, 0.14)";
        ctx.beginPath();
        ctx.ellipse(p.sx, floorY + 2, 38 * p.scale, 5.5 * p.scale, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (isFocus) {
        this.drawWakeRibbonSide(ctx, sw, cam, vw, vh, ppm, waterY);
      }

      this.drawHighResSwimmer(ctx, sw, p.sx, p.sy, p.scale * (isFocus ? 1.32 : 0.88), time, false, !isFocus);
    }

    // PB Ghost Swimmer Silhouette in Lane!
    if (ghostFrame) {
      const gp = projectPoint(ghostFrame.x, laneY, ghostFrame.z, cam, vw, vh, ppm);
      this.drawGhostSilhouette(ctx, ghostFrame, gp.sx, gp.sy, gp.scale * 1.1, time);
    }

    // Foreground Meniscus Glass Waterline & Specular Glints!
    if (poolX1 > poolX0) {
      ctx.save();
      ctx.beginPath();
      for (let x = poolX0; x <= poolX1; x += 6) {
        const wx = cam.x + (x - vw * 0.5) / (ppm * cam.zoom);
        const wave = Math.sin(wx * 2.4 + time * 6.2) * 2.5 + Math.cos(wx * 4.7 - time * 4.3) * 1.4;
        if (x === poolX0) ctx.moveTo(x, waterY + wave);
        else ctx.lineTo(x, waterY + wave);
      }
      ctx.strokeStyle = "rgba(255, 255, 255, 0.82)";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }

    // 3D Particles (splashes, bubbles, golden sparks, cavitation froth!)
    this.drawParticles(ctx, particles, cam, vw, vh, ppm);

    // Contracting Flip-Turn Bullseye Target Ring right over wall!
    if (focusSwimmer.turnWindowOpen) {
      const wallX = focusSwimmer.direction === 1 ? POOL_LENGTH_METERS : 0;
      const wp = projectPoint(wallX, laneY, -0.35, cam, vw, vh, ppm);
      const dist = focusSwimmer.direction === 1 ? POOL_LENGTH_METERS - focusSwimmer.xMeters : focusSwimmer.xMeters;
      this.drawTurnBullseye(ctx, wp.sx, wp.sy, dist);
    }
  }

  // ==================== ISOMETRIC 2.5D OLYMPIC BROADCAST VIEW ====================

  private renderIsometricPool(
    ctx: CanvasRenderingContext2D,
    vw: number,
    vh: number,
    venue: VenueConfig,
    cam: CameraState,
    ppm: number,
    swimmers: SwimmerState[],
    focusSwimmer: SwimmerState,
    ghostFrame: GhostFrame | null,
    tessa: TessaState,
    tessaPropLevel: number,
    particles: Particle3D[],
    time: number,
    beatPulse: number
  ): void {
    const pal = venue.palette;
    const poolWidth = NUM_LANES * LANE_WIDTH_METERS; // 15m across 6 lanes

    // 4 Pool Corners in 2.5D Isometric Projection!
    const cFarL = projectPoint(0, poolWidth, 0, cam, vw, vh, ppm);
    const cFarR = projectPoint(POOL_LENGTH_METERS, poolWidth, 0, cam, vw, vh, ppm);
    const cNearR = projectPoint(POOL_LENGTH_METERS, 0, 0, cam, vw, vh, ppm);
    const cNearL = projectPoint(0, 0, 0, cam, vw, vh, ppm);

    // Outer Sunlit Pool Deck Apron surrounding the Olympic basin (trim far deck so full HD-2D stadium shines above!)
    const dFarL = projectPoint(-5, poolWidth + 1.9, 0.1, cam, vw, vh, ppm);
    const dFarR = projectPoint(POOL_LENGTH_METERS + 5, poolWidth + 1.9, 0.1, cam, vw, vh, ppm);
    const dNearR = projectPoint(POOL_LENGTH_METERS + 5, -5.0, 0.1, cam, vw, vh, ppm);
    const dNearL = projectPoint(-5, -5.0, 0.1, cam, vw, vh, ppm);

    const deckGrad = ctx.createLinearGradient(0, dFarL.sy, 0, vh);
    deckGrad.addColorStop(0, "#cbd5e1");
    deckGrad.addColorStop(0.5, pal.deckTint);
    deckGrad.addColorStop(1, "#94a3b8");
    ctx.fillStyle = deckGrad;
    ctx.beginPath();
    ctx.moveTo(dFarL.sx, dFarL.sy);
    ctx.lineTo(dFarR.sx, dFarR.sy);
    ctx.lineTo(dNearR.sx, dNearR.sy);
    ctx.lineTo(dNearL.sx, dNearL.sy);
    ctx.closePath();
    ctx.fill();

    // Subtle tiled deck perspective lines
    ctx.strokeStyle = "rgba(15, 23, 42, 0.08)";
    ctx.lineWidth = 1;
    for (let x = -4; x <= POOL_LENGTH_METERS + 4; x += 2.5) {
      const a = projectPoint(x, poolWidth + 3, 0.15, cam, vw, vh, ppm);
      const c = projectPoint(x, -4.5, 0.15, cam, vw, vh, ppm);
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(c.sx, c.sy);
      ctx.stroke();
    }

    // Gleaming 2.5D Isometric Turquoise Pool Basin!
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cFarL.sx, cFarL.sy);
    ctx.lineTo(cFarR.sx, cFarR.sy);
    ctx.lineTo(cNearR.sx, cNearR.sy);
    ctx.lineTo(cNearL.sx, cNearL.sy);
    ctx.closePath();
    const wGrad = ctx.createLinearGradient(0, cFarL.sy, 0, cNearL.sy);
    wGrad.addColorStop(0, pal.waterDeep);
    wGrad.addColorStop(0.45, pal.waterMid);
    wGrad.addColorStop(1, pal.waterSurface);
    ctx.fillStyle = wGrad;
    ctx.fill();
    ctx.clip();

    // Pre-baked Counter-Drifting Voronoi Water Caustics across the entire Isometric Pool!
    if (this.causticTile) {
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = 0.28;
      const tw = this.causticTile.width;
      const th = this.causticTile.height;
      const ox = ((time * 22 - cam.x * 20) % tw + tw) % tw;
      const oy = ((time * 10) % th + th) % th;
      for (let x = -tw; x < vw + tw; x += tw) {
        for (let y = cFarL.sy - th; y < cNearL.sy + th; y += th) {
          ctx.drawImage(this.causticTile, x + ox, y + oy);
        }
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    }

    // Black Center Lane Lines + T-Marks on the Pool Floor (z = -1.6m) for all 6 lanes!
    for (let l = 0; l < NUM_LANES; l++) {
      const ly = (l + 0.5) * LANE_WIDTH_METERS;
      const p0 = projectPoint(2, ly, -1.2, cam, vw, vh, ppm);
      const p1 = projectPoint(POOL_LENGTH_METERS - 2, ly, -1.2, cam, vw, vh, ppm);
      ctx.strokeStyle =
        l === focusSwimmer.lane
          ? "rgba(250, 204, 21, 0.35)"
          : "rgba(2, 6, 23, 0.35)";
      ctx.lineWidth = l === focusSwimmer.lane ? 4 : 3;
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.stroke();

      // T-mark crossbars at 2m & 48m!
      for (const tx of T_MARKS) {
        const ta = projectPoint(tx, ly - 0.55, -1.2, cam, vw, vh, ppm);
        const tb = projectPoint(tx, ly + 0.55, -1.2, cam, vw, vh, ppm);
        ctx.strokeStyle = "rgba(2, 6, 23, 0.5)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(ta.sx, ta.sy);
        ctx.lineTo(tb.sx, tb.sy);
        ctx.stroke();
      }
    }

    // Red 15.0m FINA Underwater Breakout Laser Line across ALL 6 Lanes!
    for (const m15 of BREAKOUT_MARKS) {
      const a = projectPoint(m15, 0, -0.1, cam, vw, vh, ppm);
      const c = projectPoint(m15, poolWidth, -0.1, cam, vw, vh, ppm);
      ctx.strokeStyle = "rgba(248, 113, 113, 0.7)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash(DASH);
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(c.sx, c.sy);
      ctx.stroke();
      ctx.setLineDash(SOLID);
    }

    // Subtle Specular Floodlight Shimmer Glints across the water!
    ctx.globalCompositeOperation = "lighter";
    for (let g = 0; g < 18; g++) {
      const gx = (g * 3.1 + Math.sin(time * 0.5 + g)) % POOL_LENGTH_METERS;
      const gy = ((g * 4.7) % (poolWidth - 1)) + 0.5;
      const gp = projectPoint(gx, gy, 0, cam, vw, vh, ppm, this.point);
      const a = 0.08 + 0.12 * Math.max(0, Math.sin(time * 4.5 + g * 1.9));
      ctx.fillStyle = `rgba(224, 249, 255, ${a})`;
      ctx.beginPath();
      ctx.ellipse(gp.sx, gp.sy, 14 + beatPulse * 4, 2.5, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.restore();

    // Crisp Pool Coping Border + Electronic Yellow Touchpads at 0m & 50m!
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cFarL.sx, cFarL.sy);
    ctx.lineTo(cFarR.sx, cFarR.sy);
    ctx.lineTo(cNearR.sx, cNearR.sy);
    ctx.lineTo(cNearL.sx, cNearL.sy);
    ctx.closePath();
    ctx.stroke();

    // Yellow electronic touchpads along 0m & 50m bulkheads!
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cFarL.sx, cFarL.sy);
    ctx.lineTo(cNearL.sx, cNearL.sy);
    ctx.moveTo(cFarR.sx, cFarR.sy);
    ctx.lineTo(cNearR.sx, cNearR.sy);
    ctx.stroke();

    // Starting Blocks lined up diagonally along 0m bulkhead!
    for (let l = NUM_LANES - 1; l >= 0; l--) {
      const ly = (l + 0.5) * LANE_WIDTH_METERS;
      const bp = projectPoint(-0.4, ly, 0.35, cam, vw, vh, ppm, this.point);
      this.drawIsoStartingBlock(ctx, bp.sx, bp.sy, bp.scale, l + 1, l === YOHAN_LANE_INDEX);
    }

    // ==================== INTERLEAVED LANES (FAR LANE 6 -> NEAR LANE 1) ====================
    for (let l = NUM_LANES - 1; l >= 0; l--) {
      // Far buoy rope of this lane
      this.drawIsoLaneRope(ctx, (l + 1) * LANE_WIDTH_METERS, cam, vw, vh, ppm, time, beatPulse);

      // Swimmers in this lane
      for (const sw of swimmers) {
        if (sw.lane !== l) continue;
        // 19.47° Analytic Kelvin V-Wake Polygon in true 2.5D Isometric Perspective!
        this.drawKelvinWakeIso(ctx, sw, cam, vw, vh, ppm);

        // Floor shadow
        const sp = projectPoint(sw.xMeters, sw.laneY, -1.2, cam, vw, vh, ppm, this.point);
        ctx.fillStyle = "rgba(2, 6, 23, 0.25)";
        ctx.beginPath();
        ctx.ellipse(sp.sx, sp.sy, 26 * sp.scale, 7 * sp.scale, 0.18, 0, Math.PI * 2);
        ctx.fill();

        const p = projectPoint(sw.xMeters, sw.laneY, sw.zMeters, cam, vw, vh, ppm);
        const isFocus = sw === focusSwimmer;
        this.drawHighResSwimmer(ctx, sw, p.sx, p.sy, p.scale * (isFocus ? 1.05 : 0.92), time, true);

        // Crisp lane tag pill for Yohan, P2, & rivals
        ctx.save();
        ctx.font = isFocus || sw.isPlayer ? this.fonts.label : this.fonts.small;
        ctx.textAlign = "center";
        if (isFocus || sw.isPlayer) {
          const isP1 = sw.playerIndex === 0;
          ctx.fillStyle = "rgba(2, 6, 23, 0.78)";
          this.roundRect(ctx, p.sx - 28, p.sy - 38, 56, 16, 4);
          ctx.fill();
          ctx.fillStyle = isP1 ? "#fde047" : "#34d399";
          ctx.fillText(isP1 ? "YOHAN ★" : "P2 ★", p.sx, p.sy - 27);
        } else {
          ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
          ctx.fillText(sw.name, p.sx, p.sy - 26);
        }
        ctx.restore();
      }

      // PB Ghost Silhouette in Yohan's lane!
      if (ghostFrame && l === focusSwimmer.lane) {
        const gp = projectPoint(ghostFrame.x, focusSwimmer.laneY, ghostFrame.z, cam, vw, vh, ppm);
        this.drawGhostSilhouette(ctx, ghostFrame, gp.sx, gp.sy, gp.scale * 1.02, time);
      }
    }
    // Nearest Lane 1 Rope
    this.drawIsoLaneRope(ctx, 0, cam, vw, vh, ppm, time, beatPulse);

    // Overhead 5m Backstroke Flags strung diagonally across the Isometric Pool!
    this.drawIsoBackstrokeFlags(ctx, poolWidth, cam, vw, vh, ppm, time);

    // 3D Splash, Bubble & Spark Particles
    this.drawParticles(ctx, particles, cam, vw, vh, ppm);

    // Flip-Turn Bullseye in Isometric Space!
    if (focusSwimmer.turnWindowOpen) {
      const wallX = focusSwimmer.direction === 1 ? POOL_LENGTH_METERS : 0;
      const wp = projectPoint(wallX, focusSwimmer.laneY, 0.1, cam, vw, vh, ppm);
      const dist = focusSwimmer.direction === 1 ? POOL_LENGTH_METERS - focusSwimmer.xMeters : focusSwimmer.xMeters;
      this.drawTurnBullseye(ctx, wp.sx, wp.sy, dist);
    }

    // ==================== FAR SUNLIT DECK: MOM TESSA (#1 CHEERLEADER — 100% UNOBSTRUCTED!) ====================
    const tessaPt = projectPoint(tessa.xMeters, poolWidth + 0.95, 0.15, cam, vw, vh, ppm);
    this.drawHighResMomTessa(
      ctx,
      tessa,
      tessaPt.sx,
      tessaPt.sy,
      Math.max(0.95, tessaPt.scale * 1.16),
      tessaPropLevel,
      time,
      beatPulse
    );
  }

  // ==================== KELVIN V-WAKE & LANE PROPS ====================

  private drawKelvinWakeIso(
    ctx: CanvasRenderingContext2D,
    sw: SwimmerState,
    cam: CameraState,
    vw: number,
    vh: number,
    ppm: number
  ): void {
    if (sw.wake.length < 2) return;

    const leftPts = this.wakeLeft;
    const rightPts = this.wakeRight;
    const count = sw.wake.length;

    for (let i = 0; i < count; i++) {
      const x = sw.wake[i];
      // Kelvin wake half-angle, clamped inside the lane.
      const halfW = Math.min(1.08, 0.28 + Math.abs(sw.wakeOriginX - x) * 0.3536);
      leftPts[i] = projectPoint(x, sw.laneY + halfW, 0, cam, vw, vh, ppm, leftPts[i]);
      rightPts[i] = projectPoint(x, sw.laneY - halfW, 0, cam, vw, vh, ppm, rightPts[i]);
    }

    const head = sw.wake[sw.wake.length - 1];
    const headPt = projectPoint(head, sw.laneY, 0, cam, vw, vh, ppm);
    const tail = sw.wake[0];
    const tailPt = projectPoint(tail, sw.laneY, 0, cam, vw, vh, ppm);

    ctx.save();
    // Soft translucent turquoise/gold V-wake body!
    const grad = ctx.createLinearGradient(headPt.sx, headPt.sy, tailPt.sx, tailPt.sy);
    if (sw.wakeCavitation) {
      grad.addColorStop(0, "rgba(226, 232, 240, 0.72)");
      grad.addColorStop(1, "rgba(148, 163, 184, 0)");
    } else if (sw.wakeGold || sw.boostActiveTimer > 0) {
      grad.addColorStop(0, "rgba(254, 240, 138, 0.85)");
      grad.addColorStop(0.45, "rgba(56, 189, 248, 0.45)");
      grad.addColorStop(1, "rgba(56, 189, 248, 0)");
    } else if (sw.combo >= 8) {
      grad.addColorStop(0, "rgba(186, 245, 255, 0.82)");
      grad.addColorStop(0.5, "rgba(34, 211, 238, 0.4)");
      grad.addColorStop(1, "rgba(34, 211, 238, 0)");
    } else {
      grad.addColorStop(0, "rgba(255, 255, 255, 0.65)");
      grad.addColorStop(1, "rgba(186, 230, 253, 0)");
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(leftPts[0].sx, leftPts[0].sy);
    for (let i = 1; i < count; i++) ctx.lineTo(leftPts[i].sx, leftPts[i].sy);
    for (let i = count - 1; i >= 0; i--) ctx.lineTo(rightPts[i].sx, rightPts[i].sy);
    ctx.closePath();
    ctx.fill();

    // Crisp outer foam crests!
    ctx.strokeStyle = sw.wakeGold || sw.boostActiveTimer > 0 ? "rgba(253, 224, 71, 0.9)" : "rgba(255, 255, 255, 0.75)";
    ctx.lineWidth = sw.wakeCavitation ? 3.5 : 2;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      if (i === 0) ctx.moveTo(leftPts[i].sx, leftPts[i].sy);
      else ctx.lineTo(leftPts[i].sx, leftPts[i].sy);
    }
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      if (i === 0) ctx.moveTo(rightPts[i].sx, rightPts[i].sy);
      else ctx.lineTo(rightPts[i].sx, rightPts[i].sy);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawWakeRibbonSide(
    ctx: CanvasRenderingContext2D,
    sw: SwimmerState,
    cam: CameraState,
    vw: number,
    vh: number,
    ppm: number,
    waterY: number
  ): void {
    if (sw.wake.length < 2) return;
    const head = sw.wake[sw.wake.length - 1];
    const tail = sw.wake[0];
    const hp = projectPoint(head, sw.laneY, 0, cam, vw, vh, ppm);
    const tp = projectPoint(tail, sw.laneY, 0, cam, vw, vh, ppm);

    const grad = ctx.createLinearGradient(hp.sx, waterY, tp.sx, waterY);
    if (sw.wakeCavitation) {
      grad.addColorStop(0, "rgba(226, 232, 240, 0.75)");
      grad.addColorStop(1, "rgba(226, 232, 240, 0)");
    } else if (sw.boostActiveTimer > 0) {
      grad.addColorStop(0, "rgba(253, 224, 71, 0.9)");
      grad.addColorStop(0.5, "rgba(56, 189, 248, 0.45)");
      grad.addColorStop(1, "rgba(56, 189, 248, 0)");
    } else {
      grad.addColorStop(0, "rgba(255, 255, 255, 0.72)");
      grad.addColorStop(1, "rgba(255, 255, 255, 0)");
    }

    ctx.save();
    ctx.fillStyle = grad;
    const x0 = Math.min(hp.sx, tp.sx);
    const w = Math.abs(hp.sx - tp.sx);
    ctx.fillRect(x0, waterY - 3, w, sw.wakeCavitation ? 13 : 8);
    ctx.restore();
  }

  private drawIsoLaneRope(
    ctx: CanvasRenderingContext2D,
    yMeters: number,
    cam: CameraState,
    vw: number,
    vh: number,
    ppm: number,
    time: number,
    beatPulse: number
  ): void {
    for (let m = 0; m < POOL_LENGTH_METERS; m += 0.65) {
      const p = projectPoint(m, yMeters, 0, cam, vw, vh, ppm, this.point);
      if (p.sx < -20 || p.sx > vw + 20) continue;
      const bob = Math.sin(time * 5 + m * 1.4) * 1.4 + beatPulse * 1.2;
      let col = Math.floor(m) % 2 === 0 ? "#ffffff" : "#0284c7";
      if (m < 5 || m >= 45) col = "#ef4444";
      else if (Math.abs(m - 15) < 0.7 || Math.abs(m - 35) < 0.7) col = "#facc15";
      else if (Math.abs(m - 25) < 0.7) col = "#ef4444";

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(p.sx, p.sy + bob, Math.max(2.5, 4.2 * p.scale), Math.max(1.8, 2.5 * p.scale), 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawSideLaneRope(
    ctx: CanvasRenderingContext2D,
    cam: CameraState,
    laneY: number,
    vw: number,
    vh: number,
    ppm: number,
    yPx: number,
    time: number,
    beatPulse: number
  ): void {
    for (let m = 0; m < POOL_LENGTH_METERS; m += 0.45) {
      const p = projectPoint(m, laneY, 0, cam, vw, vh, ppm, this.point);
      if (p.sx < -16 || p.sx > vw + 16) continue;
      const bob = Math.sin(time * 5 + m * 1.5) * 1.6 + beatPulse * 1.3;
      let col = Math.floor(m) % 2 === 0 ? "#ffffff" : "#2563eb";
      if (m < 5 || m >= 45) col = "#ef4444";
      else if (Math.abs(m - 15) < 0.6 || Math.abs(m - 35) < 0.6) col = "#facc15";
      else if (Math.abs(m - 25) < 0.6) col = "#ef4444";

      ctx.fillStyle = col;
      this.roundRect(ctx, p.sx - 4, yPx + bob - 3, 8, 6, 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.fillRect(p.sx - 3, yPx + bob - 2, 6, 2);
    }
  }

  private drawSideStartingBlock(
    ctx: CanvasRenderingContext2D,
    wallX: number,
    deckY: number,
    isStart: boolean
  ): void {
    const bx = isStart ? wallX - 42 : wallX + 6;
    const by = deckY - 26;
    ctx.save();
    ctx.fillStyle = "#334155";
    ctx.fillRect(bx + 8, by + 10, 22, 18);
    ctx.fillStyle = "#f8fafc";
    this.roundRect(ctx, bx, by, 38, 12, 3);
    ctx.fill();
    ctx.fillStyle = isStart ? "#dc2626" : "#0284c7";
    ctx.fillRect(bx, by, 38, 4);
    if (isStart) {
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(bx + 12, by + 12, 14, 13);
      ctx.font = this.fonts.block;
      ctx.fillStyle = "#fde047";
      ctx.textAlign = "center";
      ctx.fillText("3", bx + 19, by + 22);
    }
    ctx.restore();
  }

  private drawIsoStartingBlock(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    scale: number,
    laneNum: number,
    isYohanLane: boolean
  ): void {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(scale, scale);
    ctx.fillStyle = "#334155";
    ctx.fillRect(-10, -2, 20, 12);
    ctx.fillStyle = isYohanLane ? "#fef08a" : "#f8fafc";
    this.roundRect(ctx, -14, -10, 28, 10, 3);
    ctx.fill();
    ctx.fillStyle = isYohanLane ? "#dc2626" : "#0284c7";
    ctx.fillRect(-14, -10, 28, 3);
    ctx.font = this.fonts.small;
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "center";
    ctx.fillText(String(laneNum), 0, -1);
    ctx.restore();
  }

  private drawSideBackstrokeFlags(
    ctx: CanvasRenderingContext2D,
    cam: CameraState,
    laneY: number,
    vw: number,
    vh: number,
    ppm: number,
    deckY: number,
    time: number
  ): void {
    for (const fm of FLAG_MARKS) {
      const p = projectPoint(fm, laneY, 0, cam, vw, vh, ppm, this.point);
      if (p.sx < -80 || p.sx > vw + 80) continue;
      const topY = deckY - 62;
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.sx, deckY);
      ctx.lineTo(p.sx, topY);
      ctx.stroke();

      for (let i = -2; i <= 2; i++) {
        const fx = p.sx + i * 14;
        const flutter = Math.sin(time * 8 + i) * 3;
        ctx.fillStyle = FLAG_COLORS[Math.abs(i) % FLAG_COLORS.length];
        ctx.beginPath();
        ctx.moveTo(fx - 6, topY + 2);
        ctx.lineTo(fx + 6, topY + 2);
        ctx.lineTo(fx + flutter, topY + 18);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  private drawIsoBackstrokeFlags(
    ctx: CanvasRenderingContext2D,
    poolWidth: number,
    cam: CameraState,
    vw: number,
    vh: number,
    ppm: number,
    time: number
  ): void {
    for (const fm of FLAG_MARKS) {
      const a = projectPoint(fm, 0, 1.8, cam, vw, vh, ppm);
      const b = projectPoint(fm, poolWidth, 1.8, cam, vw, vh, ppm);
      if (Math.max(a.sx, b.sx) < -40 || Math.min(a.sx, b.sx) > vw + 40) continue;

      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();

      const steps = 12;
      for (let i = 0; i < steps; i++) {
        const t = (i + 0.5) / steps;
        const fx = a.sx + (b.sx - a.sx) * t;
        const fy = a.sy + (b.sy - a.sy) * t;
        const fl = Math.sin(time * 9 + i) * 2;
        ctx.fillStyle = FLAG_COLORS[i % FLAG_COLORS.length];
        ctx.beginPath();
        ctx.moveTo(fx - 5, fy);
        ctx.lineTo(fx + 5, fy);
        ctx.lineTo(fx + fl, fy + 13);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // ==================== 4K HD-2D ARTICULATED SWIMMER & MOM TESSA ====================

  private drawHighResSwimmer(
    ctx: CanvasRenderingContext2D,
    sw: SwimmerState,
    cx: number,
    cy: number,
    scale: number,
    time: number,
    isIso: boolean,
    faded = false
  ): void {
    const { kit, phase, stroke, strokeAnimPhase, direction, boostActiveTimer, cavitationTimer } = sw;

    ctx.save();
    if (faded) ctx.globalAlpha = 0.38;
    ctx.translate(cx, cy);
    ctx.scale(direction === -1 ? -scale : scale, scale);

    // Golden Aura on Mom Tessa Mega-Cheer!
    if (boostActiveTimer > 0) {
      const pulse = 0.5 + 0.25 * Math.sin(time * 20);
      const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, 48);
      aura.addColorStop(0, `rgba(254, 240, 138, ${pulse * 0.7})`);
      aura.addColorStop(0.6, `rgba(250, 204, 21, ${pulse * 0.35})`);
      aura.addColorStop(1, "rgba(250, 204, 21, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.fill();
    }

    // Red-white Cavitation Warning Halo when spamming!
    if (cavitationTimer > 0) {
      ctx.fillStyle = "rgba(248, 113, 113, 0.28)";
      ctx.beginPath();
      ctx.ellipse(0, 2, 34, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (phase === "block_ready" || phase === "block_charge") {
      this.drawSwimmerBlockHD(ctx, kit, sw.chargeValue, phase === "block_charge", time);
    } else if (phase === "dive_air") {
      const angle = Math.atan2(-sw.vz, Math.max(2.5, sw.vx)) * 0.55;
      ctx.rotate(angle);
      this.drawSwimmerStreamlineHD(ctx, kit, 0, true);
    } else if (phase === "underwater") {
      const wave = Math.sin(time * 16 + sw.dolphinKickPhase * Math.PI * 2);
      this.drawSwimmerStreamlineHD(ctx, kit, wave, false);
    } else if (phase === "flip_turn") {
      ctx.rotate(sw.turnTimer * Math.PI * 4.5);
      this.drawSwimmerTuckHD(ctx, kit);
    } else if (phase === "finished") {
      this.drawSwimmerFinishedHD(ctx, kit, time, sw.rank === 1);
    } else {
      const jitter = cavitationTimer > 0 ? Math.sin(time * 55) * 3 : 0;
      ctx.translate(0, jitter);
      if (stroke === "butterfly") {
        this.drawSwimmerButterflyHD(ctx, kit, strokeAnimPhase, boostActiveTimer > 0 || sw.combo >= 5, isIso);
      } else if (stroke === "backstroke") {
        this.drawSwimmerBackstrokeHD(ctx, kit, strokeAnimPhase);
      } else if (stroke === "breaststroke") {
        this.drawSwimmerBreaststrokeHD(ctx, kit, strokeAnimPhase, sw.strokeCycleStep);
      } else {
        this.drawSwimmerFreestyleHD(ctx, kit, strokeAnimPhase, sw.needsBreath);
      }
    }

    ctx.restore();
  }

  private drawLimb(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    thickness: number,
    color: string,
    outline = "#0f172a"
  ): void {
    ctx.lineCap = "round";
    ctx.strokeStyle = outline;
    ctx.lineWidth = thickness + 2.6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  private drawHeadHD(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    kit: KitConfig,
    facingUp = false
  ): void {
    ctx.save();
    ctx.translate(x, y);

    // Outline + face oval
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = kit.skinTone;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();

    // Swim Cap dome!
    ctx.fillStyle = kit.capColor;
    ctx.beginPath();
    ctx.arc(facingUp ? -1 : -0.5, facingUp ? 1.5 : -1.5, 8.2, facingUp ? 0.3 : Math.PI * 0.9, facingUp ? Math.PI * 1.65 : Math.PI * 2.15);
    ctx.closePath();
    ctx.fill();

    // Cap signature racing stripe!
    ctx.strokeStyle = kit.capStripe;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-6, facingUp ? 2 : -4);
    ctx.lineTo(5, facingUp ? 2 : -4);
    ctx.stroke();

    // Secret Cosmic Space-Cat Ears!
    if (kit.isSpaceCat) {
      ctx.fillStyle = "#4ade80";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.6;
      for (const ex of [-5, 2]) {
        ctx.beginPath();
        ctx.moveTo(ex, -7);
        ctx.lineTo(ex + 2.5, -14);
        ctx.lineTo(ex + 5.5, -7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Glossy Reflective Racing Goggles!
    const gx = facingUp ? 2 : 4.5;
    const gy = facingUp ? -4.5 : -1;
    ctx.fillStyle = kit.goggleRim;
    ctx.beginPath();
    ctx.ellipse(gx, gy, 4.2, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = kit.goggleColor;
    ctx.beginPath();
    ctx.ellipse(gx + 0.5, gy, 2.8, 2.1, 0, 0, Math.PI * 2);
    ctx.fill();
    // Specular glint on goggle glass!
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(gx + 1.2, gy - 0.8, 1.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawTorsoAndSuitHD(
    ctx: CanvasRenderingContext2D,
    kit: KitConfig,
    hipY = 0,
    chestY = 0
  ): void {
    // Sculpted back & shoulders
    this.drawLimb(ctx, -18, hipY, 8, chestY, 12, kit.skinTone);
    // Athletic Jammer suit with accent stripe
    this.drawLimb(ctx, -20, hipY, -6, hipY * 0.6, 12.5, kit.suitPrimary);
    ctx.strokeStyle = kit.suitAccent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-18, hipY - 2);
    ctx.lineTo(-7, hipY * 0.6 - 2);
    ctx.stroke();
  }

  private drawSwimmerBlockHD(
    ctx: CanvasRenderingContext2D,
    kit: KitConfig,
    charge: number,
    isCharging: boolean,
    time: number
  ): void {
    const crouch = isCharging ? charge * 7 : 0;
    const shake = isCharging && charge > 0.6 ? Math.sin(time * 55) * 1.2 : 0;
    // Coiled rear & front legs
    this.drawLimb(ctx, -8, -4, -3, -15 + crouch, 6.5, kit.skinShadow);
    this.drawLimb(ctx, 2, -4, 5, -16 + crouch, 6.8, kit.skinTone);
    // Jammer shorts
    this.drawLimb(ctx, -6, -17 + crouch, 5, -19 + crouch, 11, kit.suitPrimary);
    // Leaning sculpted torso
    this.drawLimb(ctx, -2 + shake, -19 + crouch, 12 + shake, -24 + crouch, 11, kit.skinTone);
    // Hands gripping front block lip
    this.drawLimb(ctx, 10 + shake, -22 + crouch, 13 + shake, -4, 5.5, kit.skinTone);
    this.drawHeadHD(ctx, 18 + shake, -25 + crouch, kit);
  }

  private drawSwimmerStreamlineHD(
    ctx: CanvasRenderingContext2D,
    kit: KitConfig,
    wave: number,
    isAir: boolean
  ): void {
    const kY = isAir ? 0 : wave * 6.5;
    const hY = isAir ? 0 : wave * 3;
    // Sleek dolphin-kicking legs
    this.drawLimb(ctx, -18, hY, -34, kY, 7.5, kit.skinTone);
    this.drawLimb(ctx, -34, kY, -44, kY * 1.25, 5.5, kit.skinShadow);
    this.drawTorsoAndSuitHD(ctx, kit, hY, 0);
    // Razor-straight streamline arms locked overhead!
    this.drawLimb(ctx, 8, -1, 36, -2, 6, kit.skinTone);
    this.drawHeadHD(ctx, 14, -2, kit);
  }

  private drawSwimmerFreestyleHD(
    ctx: CanvasRenderingContext2D,
    kit: KitConfig,
    phase: number,
    breathing: boolean
  ): void {
    const a = phase * Math.PI * 2;
    const k1 = Math.sin(a * 2) * 5.5;
    const k2 = -k1;
    const roll = Math.sin(a) * 2.5;

    // Back arm (underwater pull / recovery)
    const baX = 8 + Math.cos(a + Math.PI) * 19;
    const baY = Math.sin(a + Math.PI) * 13;
    this.drawLimb(ctx, 6, 0, baX, baY, 5.2, kit.skinShadow);

    // Flutter legs
    this.drawLimb(ctx, -18, 0, -39, k1, 6.5, kit.skinShadow);
    this.drawLimb(ctx, -18, 1, -40, k2, 6.8, kit.skinTone);

    this.drawTorsoAndSuitHD(ctx, kit, 0, roll * 0.5);
    this.drawHeadHD(ctx, 14, breathing ? -6 : -3 + roll * 0.4, kit);

    // Front high-elbow arm recovery!
    const faX = 8 + Math.cos(a) * 21;
    const faY = Math.sin(a) * 14;
    const elbowX = 8 + Math.cos(a - 0.5) * 12;
    const elbowY = Math.sin(a - 0.5) * 11 - (faY < 0 ? 6 : 0);
    this.drawLimb(ctx, 6, -1, elbowX, elbowY, 5.8, kit.skinTone);
    this.drawLimb(ctx, elbowX, elbowY, faX, faY, 5.2, kit.skinTone);
  }

  private drawSwimmerButterflyHD(
    ctx: CanvasRenderingContext2D,
    kit: KitConfig,
    phase: number,
    wingsGlow: boolean,
    isIso: boolean
  ): void {
    const a = phase * Math.PI * 2;
    const rise = -Math.max(0, Math.sin(a)) * 10;
    const hipY = Math.sin(a - 0.8) * 5.5;
    const kickY = Math.sin(a - 1.5) * 8;

    // Undulating dolphin legs together
    this.drawLimb(ctx, -18, hipY, -39, kickY, 7.5, kit.skinTone);
    this.drawTorsoAndSuitHD(ctx, kit, hipY, rise);
    this.drawHeadHD(ctx, 15, rise - 5, kit);

    // Twin sweeping Butterfly Wings + Glowing "WINGS OF SPEED" Water Arc!
    const ax = 6 + Math.cos(a) * 22;
    const ay = rise + Math.sin(a) * 14;

    if (ay < 3) {
      // Glowing luminous golden-aqua water wings erupting off Yohan's butterfly pull!
      ctx.save();
      const wingGrad = ctx.createLinearGradient(-14, rise - 18, 28, rise + 2);
      wingGrad.addColorStop(0, wingsGlow ? "rgba(254, 240, 138, 0.92)" : "rgba(186, 230, 253, 0.78)");
      wingGrad.addColorStop(1, "rgba(56, 189, 248, 0.05)");
      ctx.fillStyle = wingGrad;
      ctx.beginPath();
      ctx.moveTo(4, rise - 2);
      ctx.quadraticCurveTo(ax * 0.5 - 6, rise - (isIso ? 28 : 24), ax + 6, ay - 6);
      ctx.quadraticCurveTo(ax * 0.6, rise - 4, 4, rise + 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Far wing + near wing!
    this.drawLimb(ctx, 5, rise - 2, ax - 3, ay - 4, 5.2, kit.skinShadow);
    this.drawLimb(ctx, 7, rise, ax, ay, 5.8, kit.skinTone);
  }

  private drawSwimmerBackstrokeHD(
    ctx: CanvasRenderingContext2D,
    kit: KitConfig,
    phase: number
  ): void {
    const a = phase * Math.PI * 2;
    const k1 = Math.sin(a * 2) * 5;
    this.drawLimb(ctx, 6, 0, 6 + Math.cos(a + Math.PI) * 19, Math.sin(a + Math.PI) * 15, 5, kit.skinShadow);
    this.drawLimb(ctx, -18, 0, -39, k1, 6.5, kit.skinShadow);
    this.drawLimb(ctx, -18, 2, -40, -k1, 6.8, kit.skinTone);
    this.drawTorsoAndSuitHD(ctx, kit, 1, 0);
    this.drawHeadHD(ctx, 14, -4, kit, true);
    this.drawLimb(ctx, 6, -1, 6 + Math.cos(a) * 20, Math.sin(a) * 16, 5.8, kit.skinTone);
  }

  private drawSwimmerBreaststrokeHD(
    ctx: CanvasRenderingContext2D,
    kit: KitConfig,
    phase: number,
    cycleStep: number
  ): void {
    const isGlide = cycleStep === 2;
    const isKick = cycleStep === 1;
    const headLift = cycleStep === 0 ? -7 : -2;

    if (isKick) {
      // Frog whip kick!
      this.drawLimb(ctx, -18, 0, -29, -11, 6.5, kit.skinShadow);
      this.drawLimb(ctx, -29, -11, -39, -5, 5.5, kit.skinShadow);
      this.drawLimb(ctx, -18, 2, -29, 12, 6.8, kit.skinTone);
      this.drawLimb(ctx, -29, 12, -39, 6, 5.8, kit.skinTone);
    } else {
      this.drawLimb(ctx, -18, 0, -40, 0, 7.2, kit.skinTone);
    }
    this.drawTorsoAndSuitHD(ctx, kit, 0, headLift * 0.4);
    this.drawHeadHD(ctx, 14, headLift, kit);

    if (isGlide) {
      // Sleek bullet glide!
      this.drawLimb(ctx, 8, -1, 35, -1, 5.8, kit.skinTone);
    } else {
      const spread = Math.sin(phase * Math.PI) * 14;
      this.drawLimb(ctx, 7, 1, 16, 8 + spread * 0.5, 5.8, kit.skinTone);
    }
  }

  private drawSwimmerTuckHD(ctx: CanvasRenderingContext2D, kit: KitConfig): void {
    ctx.fillStyle = kit.suitPrimary;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    this.drawLimb(ctx, -10, 4, 8, 12, 6.5, kit.skinTone);
    this.drawHeadHD(ctx, 0, -11, kit);
  }

  private drawSwimmerFinishedHD(
    ctx: CanvasRenderingContext2D,
    kit: KitConfig,
    time: number,
    isWinner: boolean
  ): void {
    const bob = Math.sin(time * 6) * 2.5;
    this.drawLimb(ctx, 0, 4 + bob, 0, -10 + bob, 14, kit.skinTone);
    this.drawHeadHD(ctx, 0, -18 + bob, kit);
    if (isWinner) {
      const pump = Math.sin(time * 12) * 4;
      this.drawLimb(ctx, -8, -8 + bob, -15, -26 + bob + pump, 5.5, kit.skinTone);
      this.drawLimb(ctx, 8, -8 + bob, 15, -26 + bob - pump, 5.5, kit.skinTone);
    }
  }

  private drawGhostSilhouette(
    ctx: CanvasRenderingContext2D,
    ghost: GhostFrame,
    sx: number,
    sy: number,
    scale: number,
    time: number
  ): void {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(ghost.dir === -1 ? -scale : scale, scale);
    ctx.globalAlpha = 0.42;

    const pulse = 0.7 + 0.3 * Math.sin(time * 10);
    ctx.fillStyle = `rgba(34, 211, 238, ${pulse})`;
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 2;

    // Sleek glowing translucent PB ghost swimmer!
    ctx.beginPath();
    ctx.ellipse(-6, 0, 26, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(16, -2, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.scale(ghost.dir === -1 ? -1 : 1, 1);
    ctx.globalAlpha = 0.85;
    ctx.font = this.fonts.small;
    ctx.fillStyle = "#67e8f9";
    ctx.textAlign = "center";
    ctx.fillText("PB GHOST", 0, -16);
    ctx.restore();
  }

  private drawHighResMomTessa(
    ctx: CanvasRenderingContext2D,
    tessa: TessaState,
    sx: number,
    deckY: number,
    scale: number,
    propLevel: number,
    time: number,
    beatPulse: number
  ): void {
    const hop =
      tessa.mood === "super_cheer" || tessa.mood === "victory"
        ? Math.abs(Math.sin(time * 13)) * 14
        : tessa.mood === "hype_dance"
          ? Math.abs(Math.sin(time * 10)) * 9
          : beatPulse * 4.5;

    ctx.save();
    ctx.translate(sx, deckY - hop);
    ctx.scale(scale, scale);

    // Ground shadow
    ctx.fillStyle = "rgba(15, 23, 42, 0.32)";
    ctx.beginPath();
    ctx.ellipse(0, hop + 1, 15, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sneakers & athletic legs
    const stride = Math.sin(time * 11) * 5;
    this.drawLimb(ctx, -4, -18, -5 + stride, -3, 5.5, "#1e293b");
    this.drawLimb(ctx, 4, -18, 5 - stride, -3, 5.5, "#1e293b");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-8 + stride, -4, 7, 3.5);
    ctx.fillRect(2 - stride, -4, 7, 3.5);

    // Flowing long dark hair behind shoulders
    ctx.fillStyle = "#1c1917";
    ctx.beginPath();
    ctx.ellipse(0, -35, 13, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Coral & Gold "#1 MOM" Athletic Jersey!
    ctx.fillStyle = "#f43f5e";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.2;
    this.roundRect(ctx, -10, -34, 20, 18, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#facc15";
    ctx.fillRect(-9, -31, 18, 3.5);

    // Radiant Face + Gold Headband!
    ctx.fillStyle = "#eab894";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -42, 8.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Gold athletic headband
    ctx.fillStyle = "#facc15";
    ctx.fillRect(-8.5, -49, 17, 3.5);
    // Warm eyes & proud smile!
    ctx.fillStyle = "#1c1917";
    ctx.beginPath();
    ctx.arc(-3, -43, 1.3, 0, Math.PI * 2);
    ctx.arc(3, -43, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -39.5, 3.2, 0.15, Math.PI - 0.15);
    ctx.stroke();

    // Animated Cheering Arms & Upgraded Props!
    const waveL = Math.sin(time * 15) * 8;
    const waveR = Math.cos(time * 15) * 8;
    this.drawLimb(ctx, -9, -30, -18, -42 + waveL, 4.8, "#eab894");
    this.drawLimb(ctx, 9, -30, 18, -42 + waveR, 4.8, "#eab894");

    // Sparkling Gold & Crimson Pom-Poms (or Golden Megaphone on Super-Cheer / Lv3+!)
    this.drawPomPomHD(ctx, -19, -45 + waveL, "#fde047", "#f43f5e", time);

    if (tessa.mood === "super_cheer" || propLevel >= 3) {
      // Golden Megaphone blasting animated golden acoustic waves!
      ctx.fillStyle = "#facc15";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(15, -42 + waveR);
      ctx.lineTo(29, -49 + waveR);
      ctx.lineTo(29, -35 + waveR);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (tessa.mood === "super_cheer") {
        const wPulse = (time * 36) % 24;
        ctx.strokeStyle = "rgba(253, 224, 71, 0.9)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(30, -42 + waveR, 8 + wPulse, -0.7, 0.7);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(30, -42 + waveR, 16 + wPulse, -0.6, 0.6);
        ctx.stroke();
      }
    } else {
      this.drawPomPomHD(ctx, 19, -45 + waveR, "#fde047", "#38bdf8", time + 0.5);
    }

    // Crisp "♥ MOM TESSA" badge right below her sneakers
    ctx.font = this.fonts.small;
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(2, 6, 23, 0.78)";
    this.roundRect(ctx, -32, hop + 4, 64, 15, 4);
    ctx.fill();
    ctx.fillStyle = "#fde047";
    ctx.fillText("♥ MOM TESSA", 0, hop + 14);

    ctx.restore();
  }

  private drawPomPomHD(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    c1: string,
    c2: string,
    time: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 5);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      ctx.strokeStyle = i % 2 === 0 ? c1 : c2;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ang) * 9, Math.sin(ang) * 9);
      ctx.stroke();
    }
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawParticles(
    ctx: CanvasRenderingContext2D,
    particles: Particle3D[],
    cam: CameraState,
    vw: number,
    vh: number,
    ppm: number
  ): void {
    if (!particles.length) return;
    ctx.save();
    for (const p of particles) {
      const pt = projectPoint(p.x, p.y, p.z, cam, vw, vh, ppm, this.point);
      if (pt.sx < -20 || pt.sx > vw + 20 || pt.sy < -20 || pt.sy > vh + 20) continue;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
      if (p.kind === "ring") {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(pt.sx, pt.sy, p.size * pt.scale * 2.2, p.size * pt.scale * 0.9, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === "bubble") {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
        ctx.fillStyle = "rgba(186, 245, 255, 0.4)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, Math.max(1.8, p.size * pt.scale), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === "spark") {
        ctx.fillStyle = p.color;
        const r = p.size * pt.scale;
        ctx.beginPath();
        ctx.moveTo(pt.sx, pt.sy - r * 1.6);
        ctx.lineTo(pt.sx + r * 0.6, pt.sy);
        ctx.lineTo(pt.sx, pt.sy + r * 1.6);
        ctx.lineTo(pt.sx - r * 0.6, pt.sy);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, Math.max(1.5, p.size * pt.scale), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawTurnBullseye(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    distMeters: number
  ): void {
    const outerR = Math.max(18, Math.min(68, distMeters * 15));
    const inSweet = distMeters >= 0.85 && distMeters <= 2.35;

    ctx.save();
    // Static sweet-spot target ring
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.stroke();

    // Contracting approach ring!
    ctx.strokeStyle = inSweet ? "#4ade80" : "#38bdf8";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(x, y, outerR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(2, 6, 23, 0.88)";
    this.roundRect(ctx, x - 52, y - 48, 104, 22, 6);
    ctx.fill();
    ctx.strokeStyle = inSweet ? "#4ade80" : "#facc15";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = this.fonts.label;
    ctx.fillStyle = inSweet ? "#4ade80" : "#fde047";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(inSweet ? "FLIP NOW! ★" : "FLIP TURN", x, y - 37);
    ctx.restore();
  }

  private drawFlowSpeedLines(
    ctx: CanvasRenderingContext2D,
    vw: number,
    vh: number,
    time: number,
    color: string,
    alpha: number
  ): void {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const y = ((i * 89 + time * 40) % vh);
      const len = 45 + (i % 4) * 28;
      const left = i % 2 === 0;
      const x = left ? 0 : vw - len;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }
}
