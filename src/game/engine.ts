import { audioEngine, VoiceId } from "./audio";
import {
  EVENTS,
  KITS,
  POOL_LENGTH_METERS,
  RIVALS,
  TESSA_CHEERS,
  formatSwimTime,
} from "./data";
import { drawPixelMomTessa, drawPixelSwimmer } from "./sprites";
import {
  DifficultyMode,
  EventConfig,
  EventKind,
  FloatingText,
  GameMode,
  KitConfig,
  KitId,
  Particle,
  RaceHudSnapshot,
  RaceResult,
  StrokeType,
  SwimmerState,
  TessaState,
  VenueConfig,
} from "./types";
import {
  PIXELS_PER_METER,
  POOL_LEFT_X,
  POOL_RIGHT_X,
  drawVenueBackground,
  drawWaterSurfaceForeground,
  getVenueLayout,
} from "./venues";

export const VIRTUAL_W = 480;
export const VIRTUAL_H = 270;

export interface RaceEngineConfig {
  venue: VenueConfig;
  eventId: EventKind;
  mode: GameMode;
  difficulty: DifficultyMode;
  p1KitId: KitId;
  p2KitId?: KitId;
  demoMode?: boolean;
  onHudUpdate?: (snapshot: RaceHudSnapshot) => void;
  onFinish?: (result: RaceResult) => void;
}

export class SwimRaceEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private buffer: HTMLCanvasElement;
  private bctx: CanvasRenderingContext2D;

  private config: RaceEngineConfig;
  private event: EventConfig;

  private rafId: number | null = null;
  private lastFrameTs = 0;
  private accumulator = 0;
  private readonly fixedDt = 1 / 120;

  private animTime = 0;
  private raceElapsed = 0;
  private raceState: "countdown" | "racing" | "finished" = "countdown";
  private countdownStage: "idle" | "ready" | "marks" | "go" = "ready";
  private countdownTimer = 0;
  private marksDuration = 1.45;
  private goBannerTimer = 0;
  private finishHoldTimer = 0;
  private finishEmitted = false;
  private paused = false;

  private swimmers: SwimmerState[] = [];
  private tessa: TessaState;
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];

  private camX: [number, number] = [0, 0];
  private viewW = VIRTUAL_W;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private hitStopTimer = 0;
  private hudEmitTimer = 0;
  private finalLapAnnounced = false;
  private halfwayCheerPlayed = false;
  private tessaCheerIdx = 0;

  constructor(canvas: HTMLCanvasElement, config: RaceEngineConfig) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D context unavailable");
    this.ctx = ctx;

    this.buffer = document.createElement("canvas");
    this.buffer.width = VIRTUAL_W;
    this.buffer.height = VIRTUAL_H;
    const bctx = this.buffer.getContext("2d");
    if (!bctx) throw new Error("Offscreen 2D context unavailable");
    this.bctx = bctx;
    this.bctx.imageSmoothingEnabled = false;

    this.config = config;
    this.event = EVENTS[config.eventId];
    this.marksDuration = 1.2 + Math.random() * 0.65;

    this.tessa = {
      xMeters: 2,
      mood: "ready",
      animTimer: 0,
      signText: config.venue.tessaQuote.slice(0, 26).toUpperCase(),
      signTimer: 3.5,
      megaphoneWaveTimer: 0,
      jumpOffset: 0,
    };

    this.initSwimmers();

    if (config.demoMode) {
      this.startDemoImmediately();
    } else {
      audioEngine.setUnderwater(false);
      audioEngine.setMusic("race");
      audioEngine.playWhistle();
    }
  }

  private initSwimmers(): void {
    const p1Kit = KITS[this.config.p1KitId] ?? KITS.club125;
    const firstStroke = this.event.strokesByLap[0];

    const makeSwimmer = (
      id: string,
      name: string,
      isPlayer: boolean,
      playerIndex: 0 | 1 | -1,
      lane: number,
      kit: KitConfig,
      speedBias = 1
    ): SwimmerState => ({
      id,
      name,
      isPlayer,
      playerIndex,
      lane,
      kit,
      phase: "block_ready",
      lap: 0,
      totalLaps: this.event.laps,
      direction: 1,
      xMeters: 0,
      totalDistanceMeters: 0,
      yDepth: 0,
      vx: 0,
      vy: 0,
      chargeValue: 0.25,
      chargeDir: 1,
      isCharging: false,
      reactionTime: null,
      jumpLabel: "NONE",
      diveAirDuration: 0.45,
      diveAirTimer: 0,
      diveEntryDistance: 0,
      holdingDive: false,
      oxygen: 100,
      underwaterDistance: 0,
      dolphinKickPhase: 0,
      dolphinKickCount: 0,
      dolphinKickCooldown: 0,
      bestUnderwaterGlide: 0,
      autoBreakoutTriggered: false,
      stroke: firstStroke,
      beatPhase: 0,
      beatRate: this.getStrokeBeatRate(firstStroke),
      expectedSide: firstStroke === "butterfly" ? "BOTH" : "L",
      breastStage: "pull",
      breastHoldTimer: 0,
      holdingLeft: false,
      holdingRight: false,
      lastLeftTapTime: -10,
      lastRightTapTime: -10,
      strokeAnimPhase: 0,
      strokePowerBoost: 0,
      stamina: 100,
      strokesSinceBreath: 0,
      needsBreath: false,
      combo: 0,
      maxCombo: 0,
      perfectHits: 0,
      goodHits: 0,
      totalHits: 0,
      slipPenaltyTimer: 0,
      turnWindowOpen: false,
      turnTriggered: false,
      turnQuality: "NONE",
      turnTimer: 0,
      perfectTurns: 0,
      cheerMeter: 0,
      boostActiveTimer: 0,
      boostCount: 0,
      finishTime: null,
      rank: lane + 1,
      aiReactionDelay: 0.14 + Math.random() * 0.22 / speedBias,
      aiTargetUnderwater: 8.5 + Math.random() * 5.2,
      aiNextKickTimer: 0.25,
      aiNextStrokeTimer: 0.2,
    });

    this.swimmers = [];
    // Lane 0: Yohan (Player 1 - foreground focal lane!)
    this.swimmers.push(makeSwimmer("p1", "Yohan D.", true, 0, 0, p1Kit, 1));

    if (this.config.mode === "versus") {
      const p2Kit = KITS[this.config.p2KitId ?? "dumaguete"] ?? KITS.dumaguete;
      this.swimmers.push(makeSwimmer("p2", "Player 2", true, 1, 1, p2Kit, 1));
    }

    // Add AI rivals up to 4 total swimmers
    const rivalPool = [...RIVALS];
    // Deterministic shuffle by venue stage so every pool has fun rival lineups
    const offset = (this.config.venue.stage - 1) % rivalPool.length;
    for (let i = this.swimmers.length; i < 4; i++) {
      const r = rivalPool[(offset + i) % rivalPool.length];
      const rivalKit: KitConfig = {
        id: "club125",
        name: r.name,
        subtitle: r.country,
        badge: r.country,
        capColor: r.capColor,
        capStripe: "#ffffff",
        capText: r.country,
        goggleColor: r.goggleColor,
        goggleRim: "#0f172a",
        suitPrimary: r.suitColor,
        suitAccent: "#ffffff",
        skinTone: r.skinTone,
        skinShadow: r.skinShadow,
        unlockStage: 0,
      };
      this.swimmers.push(
        makeSwimmer(
          r.id,
          r.name,
          false,
          -1,
          i,
          rivalKit,
          r.speedBias * this.config.venue.difficulty
        )
      );
    }
  }

  private startDemoImmediately(): void {
    this.raceState = "racing";
    this.countdownStage = "go";
    for (const s of this.swimmers) {
      s.phase = "swimming";
      s.stroke = "butterfly";
      s.xMeters = 10 + s.lane * 3.5;
      s.vx = 2.85;
      s.yDepth = 0;
    }
    this.tessa.mood = "hype_dance";
    this.tessa.signText = "GO YOHAN! WINGS OF SPEED!";
    this.tessa.signTimer = 999;
  }

  private getStrokeBeatRate(stroke: StrokeType): number {
    switch (stroke) {
      case "butterfly":
        return 1.38;
      case "breaststroke":
        return 1.15;
      case "backstroke":
        return 1.62;
      case "freestyle":
      default:
        return 1.78;
    }
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastFrameTs = performance.now();
    const loop = (ts: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (ts - this.lastFrameTs) / 1000));
      this.lastFrameTs = ts;

      if (!this.paused) {
        this.accumulator += rawDt;
        while (this.accumulator >= this.fixedDt) {
          this.step(this.fixedDt);
          this.accumulator -= this.fixedDt;
        }
      }

      this.render();
      this.rafId = window.requestAnimationFrame(loop);
    };
    this.rafId = window.requestAnimationFrame(loop);
  }

  public stop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    audioEngine.setUnderwater(false);
  }

  public setPaused(p: boolean): void {
    this.paused = p;
  }

  // ==================== PLAYER INPUT API ====================

  public handleInputDown(playerIndex: 0 | 1, side: "L" | "R" | "BOTH"): void {
    if (this.paused || this.config.demoMode) return;
    audioEngine.unlock();
    const s = this.swimmers.find((sw) => sw.playerIndex === playerIndex);
    if (!s || s.phase === "finished") return;

    const now = this.raceElapsed;
    if (side === "L" || side === "BOTH") {
      s.holdingLeft = true;
      s.lastLeftTapTime = now;
    }
    if (side === "R" || side === "BOTH") {
      s.holdingRight = true;
      s.lastRightTapTime = now;
    }

    // 1. Start Block: HOLD to charge jump length (Short vs Long!)
    if (s.phase === "block_ready" || s.phase === "block_charge") {
      if (this.countdownStage === "go") {
        // Player tapped right after GO without pre-holding — launch crisp Quick Jump!
        this.launchFromBlock(s, true);
      } else {
        s.phase = "block_charge";
        s.isCharging = true;
      }
      return;
    }

    // 2. Underwater Dive: Holding keeps you diving deeper/longer; tapping triggers Dolphin Kicks!
    if (s.phase === "underwater") {
      s.holdingDive = true;
      s.autoBreakoutTriggered = false;
      if (s.dolphinKickCooldown <= 0) {
        this.performDolphinKick(s);
      }
      return;
    }

    // 3. Flip Turn Window!
    if (s.phase === "swimming" && s.turnWindowOpen && !s.turnTriggered) {
      this.triggerFlipTurn(s, false);
      return;
    }

    // 4. Active Swimming Rhythm Stroke!
    if (s.phase === "swimming") {
      this.evaluateStrokeTap(s, side);
    }
  }

  public handleInputUp(playerIndex: 0 | 1, side: "L" | "R" | "BOTH"): void {
    if (this.paused || this.config.demoMode) return;
    const s = this.swimmers.find((sw) => sw.playerIndex === playerIndex);
    if (!s) return;

    if (side === "L" || side === "BOTH") s.holdingLeft = false;
    if (side === "R" || side === "BOTH") s.holdingRight = false;

    const stillHoldingAny = s.holdingLeft || s.holdingRight;

    // 1. Release on POP MARK to launch Short or Long Jump!
    if (s.phase === "block_charge" && !stillHoldingAny) {
      if (this.countdownStage === "go") {
        this.launchFromBlock(s, false);
      } else if (this.countdownStage === "marks") {
        // Released slightly early! Friendly warning + slight stagger on GO
        s.jumpLabel = "FALSE START";
        s.isCharging = false;
        s.phase = "block_ready";
        audioEngine.playFalseStart();
        this.spawnFloatingText(
          s,
          "HOLD FOR BEEP!",
          "#fb923c",
          "#ffffff",
          1.1
        );
      } else {
        s.isCharging = false;
        s.phase = "block_ready";
      }
      return;
    }

    // 2. Underwater Dive: Releasing both pads lets you choose Short vs Long Dive Breakout!
    if (s.phase === "underwater" && !stillHoldingAny) {
      s.holdingDive = false;
      // Short grace after a dolphin kick lets players chain taps smoothly; releasing after holding surfaces cleanly!
      if (s.underwaterDistance >= 3.2 && s.dolphinKickCooldown <= 0.04) {
        this.triggerSurfaceBreakout(s, false);
      }
    }
  }

  public triggerManualBreakout(playerIndex: 0 | 1): void {
    if (this.paused || this.config.demoMode) return;
    const s = this.swimmers.find((sw) => sw.playerIndex === playerIndex);
    if (!s || s.phase !== "underwater") return;
    this.triggerSurfaceBreakout(s, false);
  }

  public triggerTessaBoost(playerIndex: 0 | 1): void {
    if (this.paused || this.config.demoMode) return;
    const s = this.swimmers.find((sw) => sw.playerIndex === playerIndex);
    if (!s || s.cheerMeter < 100 || s.boostActiveTimer > 0 || s.phase === "finished") {
      return;
    }

    s.cheerMeter = 0;
    s.boostActiveTimer = 4.6;
    s.boostCount += 1;
    s.stamina = Math.min(100, s.stamina + 40);
    s.oxygen = Math.min(100, s.oxygen + 30);
    s.vx = Math.max(s.vx + 1.0, 4.4);

    audioEngine.playTessaBoost();
    const boostVoices: VoiceId[] = ["tessa-wings", "tessa-go", "tessa-bawi", "tessa-champ"];
    const voice = boostVoices[(s.boostCount - 1) % boostVoices.length];
    if (playerIndex === 0) {
      audioEngine.playVoice(voice, true);
      this.tessa.mood = "super_cheer";
      this.tessa.megaphoneWaveTimer = 4.6;
      this.tessa.signText =
        s.stroke === "butterfly" ? "WINGS OF SPEED!!" : "GO YOHAN!! BEST SWIMMER!";
      this.tessa.signTimer = 4.6;
    }

    this.triggerShake(0.25, 3);
    this.hitStopTimer = 0.045;
    this.spawnFloatingText(s, "♥ TESSA SUPER-BOOST!", "#fde047", "#f43f5e", 1.25);
    this.spawnSplashBurst(s, 18, "#fde047", "spark");
  }

  // ==================== MECHANIC TRIGGERS ====================

  private launchFromBlock(s: SwimmerState, quickTap: boolean): void {
    const reaction = Math.max(0.06, this.raceElapsed);
    s.reactionTime = reaction;
    s.phase = "dive_air";
    s.isCharging = false;
    s.diveAirTimer = 0;

    // Determine Jump Length (Short vs Long vs Perfect Pop!)
    const charge = quickTap ? 0.35 : s.chargeValue;
    const wasFalse = s.jumpLabel === "FALSE START";

    const popWindow = this.config.difficulty === "arcade" ? 0.36 : 0.24;
    const greatReaction = !wasFalse && reaction <= popWindow;
    const inLongZone = charge >= 0.42 && charge <= 0.82;

    let airDist = 2.8;
    let launchVx = 4.8;
    if (wasFalse) {
      airDist = 2.4;
      launchVx = 4.2;
      s.jumpLabel = "SHORT JUMP";
      this.spawnFloatingText(s, "RECOVER JUMP!", "#fb923c");
    } else if (greatReaction && inLongZone) {
      airDist = 4.6;
      launchVx = 6.4;
      s.jumpLabel = "PERFECT POP!";
      s.cheerMeter = Math.min(100, s.cheerMeter + 22);
      s.combo += 2;
      this.triggerShake(0.18, 2.5);
      this.hitStopTimer = 0.04;
      this.spawnFloatingText(s, "PERFECT POP! LONG JUMP!", "#fde047", "#38bdf8", 1.2);
      if (s.playerIndex === 0) {
        audioEngine.playVoice("ref-start");
        this.tessa.mood = "hype_dance";
        this.tessa.signText = "AWESOME LAUNCH!!";
        this.tessa.signTimer = 2.6;
      }
    } else if (charge < 0.42) {
      airDist = 2.9;
      launchVx = 5.2;
      s.jumpLabel = "SHORT JUMP";
      s.cheerMeter = Math.min(100, s.cheerMeter + 10);
      this.spawnFloatingText(s, "QUICK SHORT JUMP!", "#38bdf8");
    } else if (inLongZone) {
      airDist = 4.1;
      launchVx = 5.85;
      s.jumpLabel = "LONG JUMP";
      s.cheerMeter = Math.min(100, s.cheerMeter + 14);
      this.spawnFloatingText(s, "LONG POWER JUMP!", "#4ade80");
    } else {
      airDist = 3.5;
      launchVx = 5.0;
      s.jumpLabel = "LONG JUMP";
      this.spawnFloatingText(s, "DEEP PLUNGE!", "#a78bfa");
    }

    s.diveEntryDistance = airDist;
    s.diveAirDuration = 0.36 + (airDist / 4.6) * 0.18;
    s.vx = launchVx;
    s.vy = -2.4 - (airDist / 4.6) * 1.1;
    s.yDepth = -18;
    s.holdingDive = s.holdingLeft || s.holdingRight;
  }

  private performDolphinKick(s: SwimmerState): void {
    s.dolphinKickCooldown = 0.22;
    s.dolphinKickCount += 1;

    // Rhythm check against dolphinKickPhase (0.5 is peak sweet spot)
    const dist = Math.abs(s.dolphinKickPhase - 0.5);
    const perfect = dist <= 0.26 || s.dolphinKickCount === 1;
    const kickBoost = perfect ? 0.85 : 0.45;
    s.vx = Math.min(5.9, Math.max(3.0, s.vx + kickBoost));
    s.oxygen = Math.max(0, s.oxygen - 7);

    if (s.isPlayer) {
      audioEngine.playDolphinKick(perfect);
      this.spawnSplashBurst(s, perfect ? 9 : 5, "#bae6fd", "bubble");
      if (perfect) {
        s.cheerMeter = Math.min(100, s.cheerMeter + 5);
        this.spawnFloatingText(s, "DOLPHIN KICK!", "#7dd3fc", "#ffffff", 0.95);
      }
    }
  }

  private triggerSurfaceBreakout(s: SwimmerState, forcedOverLimit: boolean): void {
    if (s.phase !== "underwater") return;
    s.phase = "swimming";
    s.yDepth = 0;
    s.holdingDive = false;
    s.beatPhase = 0.2;
    s.bestUnderwaterGlide = Math.max(s.bestUnderwaterGlide, s.underwaterDistance);

    if (s.playerIndex === 0) {
      audioEngine.setUnderwater(false);
    }
    if (s.isPlayer) {
      audioEngine.playDiveSplash(false);
    }

    const glide = s.underwaterDistance;
    if (forcedOverLimit) {
      s.vx = Math.max(2.3, s.vx * 0.78);
      if (s.isPlayer) {
        this.spawnFloatingText(s, "15m LIMIT BREAKOUT!", "#fb923c");
      }
    } else if (glide >= 9.5 && glide <= 15.2) {
      // Elite competitive long-dive breakout right near the 15m flags!
      s.vx = Math.min(5.2, s.vx + 0.95);
      s.cheerMeter = Math.min(100, s.cheerMeter + 18);
      s.combo += 2;
      if (s.isPlayer) {
        this.spawnFloatingText(
          s,
          `${glide.toFixed(1)}m PRO BREAKOUT!`,
          "#fde047",
          "#22d3ee",
          1.15
        );
        if (s.playerIndex === 0 && s.lap === 0) {
          audioEngine.playVoice("tessa-dive");
        }
      }
    } else {
      // Crisp short dive!
      s.vx = Math.max(3.3, s.vx + 0.35);
      if (s.isPlayer) {
        this.spawnFloatingText(
          s,
          `${glide.toFixed(1)}m SHORT DIVE!`,
          "#38bdf8",
          "#ffffff",
          1.0
        );
      }
    }
    this.spawnSplashBurst(s, 14, "#ffffff", "splash");
  }

  private evaluateStrokeTap(s: SwimmerState, side: "L" | "R" | "BOTH"): void {
    // Handle Butterfly BOTH-thumb window cleanly: if player taps L and R within 120ms, treat as BOTH!
    const now = this.raceElapsed;
    const dualThumbSync =
      Math.abs(s.lastLeftTapTime - s.lastRightTapTime) <= 0.13;

    const isButterfly = s.stroke === "butterfly";
    const isBreast = s.stroke === "breaststroke";

    // Timing accuracy relative to beat center (0.5)
    const distFromBeat = Math.min(
      Math.abs(s.beatPhase - 0.5),
      Math.abs(s.beatPhase - 1.5),
      Math.abs(s.beatPhase + 0.5)
    );
    const perfectTol =
      (this.config.difficulty === "arcade" ? 0.24 : 0.17) +
      (s.boostActiveTimer > 0 ? 0.08 : 0);
    const goodTol = this.config.difficulty === "arcade" ? 0.38 : 0.29;

    // Check side match
    let sideOk = true;
    if (isButterfly) {
      sideOk = side === "BOTH" || dualThumbSync || this.config.difficulty === "arcade";
    } else if (isBreast) {
      sideOk = true; // Breaststroke alternates pull -> glide -> kick cleanly on any thumb!
    } else {
      sideOk = side === "BOTH" || side === s.expectedSide;
    }

    s.totalHits += 1;

    if (!sideOk) {
      // Wrong arm tapped! Gentle splash feedback
      s.combo = 0;
      s.slipPenaltyTimer = 0.25;
      s.vx = Math.max(2.1, s.vx - 0.35);
      audioEngine.playStroke("slip");
      this.spawnFloatingText(s, `USE ${s.expectedSide}!`, "#fb923c", "#ffffff", 0.9);
      return;
    }

    // Advance breaststroke sub-stage
    if (isBreast) {
      if (s.breastStage === "pull") {
        s.breastStage = "glide";
      } else if (s.breastStage === "glide") {
        s.breastStage = "kick";
      } else {
        s.breastStage = "pull";
      }
    } else if (!isButterfly) {
      s.expectedSide = s.expectedSide === "L" ? "R" : "L";
    }

    // Breathing rhythm check
    s.strokesSinceBreath += 1;
    if (s.needsBreath) {
      s.needsBreath = false;
      s.strokesSinceBreath = 0;
      s.stamina = Math.min(100, s.stamina + 26);
    } else if (s.strokesSinceBreath >= 4) {
      if (this.config.difficulty === "arcade") {
        // Automatic clean breath in Arcade mode!
        s.strokesSinceBreath = 0;
        s.stamina = Math.min(100, s.stamina + 18);
      } else {
        s.needsBreath = true;
      }
    }

    // Score timing quality!
    const boostMult = s.boostActiveTimer > 0 ? 1.24 : 1.0;
    const staminaFactor = 0.8 + (s.stamina / 100) * 0.25;

    if (distFromBeat <= perfectTol) {
      s.perfectHits += 1;
      s.combo += 1;
      s.maxCombo = Math.max(s.maxCombo, s.combo);
      const comboBonus = Math.min(0.65, s.combo * 0.055);
      const targetSpeed = (3.45 + comboBonus) * boostMult * staminaFactor;
      s.vx = Math.max(s.vx + 0.52, targetSpeed);
      s.strokePowerBoost = 1.0;
      s.cheerMeter = Math.min(100, s.cheerMeter + (isButterfly ? 11 : 9));
      s.stamina = Math.max(18, s.stamina - (this.config.difficulty === "pro" ? 4.5 : 2.2));

      audioEngine.playStroke("perfect");
      this.spawnSplashBurst(
        s,
        isButterfly ? 12 : 7,
        s.boostActiveTimer > 0 || isButterfly ? "#fde047" : "#e0f2fe",
        isButterfly ? "spark" : "splash"
      );

      const label =
        isButterfly && s.combo >= 3
          ? "WINGS OF SPEED!"
          : s.combo >= 6
            ? `FLOW x${s.combo}!`
            : isBreast && s.breastStage === "kick"
              ? "WHIP KICK!"
              : "PERFECT!";
      this.spawnFloatingText(
        s,
        label,
        s.boostActiveTimer > 0 ? "#fde047" : "#4ade80",
        "#ffffff",
        s.combo >= 5 ? 1.08 : 0.95
      );

      // Hype Mom Tessa on combo streaks!
      if (s.playerIndex === 0 && s.combo > 0 && s.combo % 5 === 0) {
        this.tessa.mood = s.boostActiveTimer > 0 ? "super_cheer" : "hype_dance";
        this.tessa.signText = TESSA_CHEERS[this.tessaCheerIdx % TESSA_CHEERS.length];
        this.tessaCheerIdx += 1;
        this.tessa.signTimer = 2.4;
        if (s.combo === 5 || s.combo === 12) {
          audioEngine.playVoice(isButterfly ? "tessa-wings" : "tessa-go");
        }
      }
    } else if (distFromBeat <= goodTol) {
      s.goodHits += 1;
      s.combo += 1;
      s.maxCombo = Math.max(s.maxCombo, s.combo);
      const targetSpeed = 3.1 * boostMult * staminaFactor;
      s.vx = Math.max(s.vx + 0.28, targetSpeed);
      s.strokePowerBoost = 0.65;
      s.cheerMeter = Math.min(100, s.cheerMeter + 4.5);
      s.stamina = Math.max(20, s.stamina - 3);
      audioEngine.playStroke("good");
      this.spawnSplashBurst(s, 5, "#bae6fd", "splash");
      this.spawnFloatingText(s, "GOOD!", "#38bdf8", "#ffffff", 0.85);
    } else {
      // Too early/late (mashing!) -> slight water slip
      s.combo = 0;
      s.slipPenaltyTimer = 0.22;
      s.vx = Math.max(2.15, s.vx - 0.32);
      audioEngine.playStroke("slip");
      this.spawnFloatingText(s, "FEEL THE BEAT!", "#f97316", "#ffffff", 0.85);
      if (s.playerIndex === 0 && this.tessa.signTimer <= 0.3) {
        this.tessa.mood = "encourage";
        this.tessa.signText = "BAWI TA, ANAK!";
        this.tessa.signTimer = 2.0;
      }
    }

    // Nudge beatPhase slightly so consecutive rhythm flows smoothly
    s.strokeAnimPhase = (s.strokeAnimPhase + 0.32) % 1;
  }

  private triggerFlipTurn(s: SwimmerState, lateAuto: boolean): void {
    s.turnTriggered = true;
    s.turnWindowOpen = false;
    s.phase = "flip_turn";
    s.turnTimer = 0;

    const wallDist = s.direction === 1 ? POOL_LENGTH_METERS - s.xMeters : s.xMeters;
    const perfect = !lateAuto && wallDist >= 0.7 && wallDist <= 2.9;

    if (perfect) {
      s.turnQuality = "PERFECT";
      s.perfectTurns += 1;
      s.cheerMeter = Math.min(100, s.cheerMeter + 20);
      s.combo += 2;
      if (s.isPlayer) {
        audioEngine.playFlipTurn(true);
        this.triggerShake(0.16, 2.2);
        this.hitStopTimer = 0.035;
        this.spawnFloatingText(s, "LIGHTNING FLIP TURN!", "#fde047", "#38bdf8", 1.15);
        if (s.playerIndex === 0) {
          audioEngine.playVoice("ref-turn");
        }
      }
    } else if (!lateAuto) {
      s.turnQuality = "GOOD";
      s.cheerMeter = Math.min(100, s.cheerMeter + 10);
      if (s.isPlayer) {
        audioEngine.playFlipTurn(false);
        this.spawnFloatingText(s, "CLEAN TURN!", "#4ade80");
      }
    } else {
      s.turnQuality = "LATE";
      if (s.isPlayer) {
        audioEngine.playDiveSplash(false);
        this.spawnFloatingText(s, "WALL TURN", "#cbd5e1");
      }
    }

    this.spawnSplashBurst(s, 14, "#ffffff", "splash");
  }

  // ==================== MAIN FIXED-TIMESTEP UPDATE ====================

  private step(dt: number): void {
    this.animTime += dt;

    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      this.updateParticles(dt * 0.35);
      return;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    if (this.config.demoMode) {
      this.stepDemo(dt);
      return;
    }

    // Countdown State Machine
    if (this.raceState === "countdown") {
      this.countdownTimer += dt;
      if (this.countdownStage === "ready" && this.countdownTimer >= 1.0) {
        this.countdownStage = "marks";
        this.countdownTimer = 0;
        audioEngine.playVoice("ref-marks", true);
      } else if (
        this.countdownStage === "marks" &&
        this.countdownTimer >= this.marksDuration
      ) {
        this.countdownStage = "go";
        this.raceState = "racing";
        this.goBannerTimer = 1.1;
        this.raceElapsed = 0;
        audioEngine.playStartHorn();
      }
    } else if (this.raceState === "racing") {
      this.raceElapsed += dt;
      if (this.goBannerTimer > 0) this.goBannerTimer = Math.max(0, this.goBannerTimer - dt);
    } else if (this.raceState === "finished") {
      this.finishHoldTimer += dt;
      if (this.finishHoldTimer >= 1.35 && !this.finishEmitted) {
        this.finishEmitted = true;
        this.emitRaceResult();
      }
    }

    // Update all swimmers
    for (const s of this.swimmers) {
      this.updateSwimmer(s, dt);
    }

    // Live rankings!
    const sorted = [...this.swimmers].sort((a, b) => {
      if (a.finishTime !== null && b.finishTime !== null) {
        return a.finishTime - b.finishTime;
      }
      if (a.finishTime !== null) return -1;
      if (b.finishTime !== null) return 1;
      return b.totalDistanceMeters - a.totalDistanceMeters;
    });
    sorted.forEach((sw, idx) => {
      sw.rank = idx + 1;
    });

    // Update Mom Tessa on the pool deck tracking Yohan!
    this.updateMomTessa(dt);

    // Update Cameras smoothly
    this.updateCamera(dt);

    // Update Particles & Floating Text
    this.updateParticles(dt);

    // Check race finish condition
    const p1 = this.swimmers[0];
    const p2 = this.config.mode === "versus" ? this.swimmers[1] : null;
    const playersDone =
      p1.phase === "finished" && (!p2 || p2.phase === "finished");
    if (this.raceState === "racing" && playersDone) {
      this.raceState = "finished";
      this.finishHoldTimer = 0;
      audioEngine.setUnderwater(false);
      const isGold = p1.rank === 1;
      audioEngine.setMusic("victory");
      audioEngine.playFinishFanfare(isGold);
      if (isGold) {
        audioEngine.playVoice("ref-gold", true);
        this.tessa.mood = "victory";
        this.tessa.signText = "GOLD MEDAL!! BEST SON ♥";
        this.tessa.signTimer = 8;
        this.spawnConfettiExplosion();
      } else {
        audioEngine.playVoice("tessa-proud", true);
        this.tessa.mood = "victory";
        this.tessa.signText = "SO PROUD OF YOU, YOHAN ♥";
        this.tessa.signTimer = 8;
        this.spawnConfettiExplosion();
      }
    }

    // Throttled HUD snapshot push (~20 Hz to React HUD — super light!)
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.05 && this.config.onHudUpdate) {
      this.hudEmitTimer = 0;
      this.config.onHudUpdate(this.buildHudSnapshot());
    }
  }

  private stepDemo(dt: number): void {
    for (const s of this.swimmers) {
      s.strokeAnimPhase = (s.strokeAnimPhase + dt * 1.45) % 1;
      s.xMeters += s.direction * 2.9 * dt;
      if (s.xMeters >= 45) {
        s.xMeters = 45;
        s.direction = -1;
      } else if (s.xMeters <= 5) {
        s.xMeters = 5;
        s.direction = 1;
      }
      if (Math.random() < 0.25) {
        this.spawnSplashBurst(s, 1, "#e0f2fe", "splash");
      }
    }
    this.tessa.xMeters += (this.swimmers[0].xMeters - this.tessa.xMeters) * Math.min(1, dt * 6);
    this.updateCamera(dt);
    this.updateParticles(dt);
  }

  private updateSwimmer(s: SwimmerState, dt: number): void {
    if (s.boostActiveTimer > 0) {
      s.boostActiveTimer = Math.max(0, s.boostActiveTimer - dt);
      if (Math.random() < 0.45) {
        this.spawnSplashBurst(s, 1, "#fde047", "spark");
      }
    }
    if (s.slipPenaltyTimer > 0) {
      s.slipPenaltyTimer = Math.max(0, s.slipPenaltyTimer - dt);
    }
    if (s.dolphinKickCooldown > 0) {
      s.dolphinKickCooldown = Math.max(0, s.dolphinKickCooldown - dt);
    }

    // 1. Block Charge Gauge Oscillation (Short <-> Long Gold Jump!)
    if (s.phase === "block_ready" || s.phase === "block_charge") {
      if (s.isCharging) {
        s.chargeValue += s.chargeDir * dt * 1.15;
        if (s.chargeValue >= 1) {
          s.chargeValue = 1;
          s.chargeDir = -1;
        } else if (s.chargeValue <= 0) {
          s.chargeValue = 0;
          s.chargeDir = 1;
        }
      }

      if (this.countdownStage === "go") {
        if (!s.isPlayer) {
          if (this.raceElapsed >= s.aiReactionDelay) {
            s.chargeValue = 0.52 + Math.random() * 0.24;
            this.launchFromBlock(s, false);
          }
        } else if (this.raceElapsed >= 1.35) {
          // Friendly safety auto-dive so young kids never get stuck!
          this.launchFromBlock(s, true);
        }
      }
      return;
    }

    // 2. Airborne Dive Flight!
    if (s.phase === "dive_air") {
      s.diveAirTimer += dt;
      const t = Math.min(1, s.diveAirTimer / s.diveAirDuration);
      s.xMeters = Math.min(POOL_LENGTH_METERS - 1, s.diveEntryDistance * t);
      s.totalDistanceMeters = s.xMeters;
      // Parabolic dive arc from block (-18px) into water (+16px depth)
      const arc = -18 * (1 - t) - Math.sin(t * Math.PI) * 14 + t * 18;
      s.yDepth = arc;
      s.vy = (t - 0.35) * 6;

      if (t >= 1) {
        // SPLASHDOWN into Underwater Streamline!
        s.phase = "underwater";
        s.yDepth = 20;
        s.underwaterDistance = 0;
        s.oxygen = 100;
        s.dolphinKickPhase = 0;
        s.dolphinKickCount = 0;
        if (s.playerIndex === 0) {
          audioEngine.setUnderwater(true);
        }
        if (s.isPlayer) {
          audioEngine.playDiveSplash(true);
        }
        this.spawnSplashBurst(s, 18, "#ffffff", "splash");
        this.spawnSplashBurst(s, 10, "#bae6fd", "bubble");
      }
      return;
    }

    // 3. Underwater Dive Streamline & Dolphin Kicks!
    if (s.phase === "underwater") {
      // Gentle depth curve rising slowly toward surface as you glide
      const targetDepth = 20 - Math.min(14, s.underwaterDistance * 0.85);
      s.yDepth += (targetDepth - s.yDepth) * Math.min(1, dt * 6);

      // Drag underwater is low in streamline!
      const drag = 0.55;
      s.vx = Math.max(2.3, s.vx - drag * dt);
      const stepMeters = s.vx * dt;
      s.xMeters += s.direction * stepMeters;
      s.underwaterDistance += stepMeters;
      s.totalDistanceMeters =
        s.lap * POOL_LENGTH_METERS +
        (s.direction === 1 ? s.xMeters : POOL_LENGTH_METERS - s.xMeters);

      // Pulsing dolphin kick beat
      s.dolphinKickPhase = (s.dolphinKickPhase + dt * 2.2) % 1;
      s.oxygen = Math.max(0, s.oxygen - dt * 22);

      if (Math.random() < 0.35) {
        this.spawnSplashBurst(s, 1, "#e0f2fe", "bubble");
      }

      if (!s.isPlayer) {
        s.aiNextKickTimer -= dt;
        if (s.aiNextKickTimer <= 0) {
          s.aiNextKickTimer = 0.36 + Math.random() * 0.14;
          s.vx = Math.min(5.2, s.vx + 0.55);
        }
        if (s.underwaterDistance >= s.aiTargetUnderwater || s.oxygen <= 18) {
          this.triggerSurfaceBreakout(s, false);
        }
      } else {
        // Player can stay underwater up to the 15m rule line!
        const distFromWall = s.direction === 1 ? s.xMeters : POOL_LENGTH_METERS - s.xMeters;
        if (distFromWall >= 15.4 || s.oxygen <= 0) {
          this.triggerSurfaceBreakout(s, true);
        } else if (
          !s.holdingDive &&
          s.dolphinKickCooldown <= 0 &&
          ((s.dolphinKickCount === 0 && s.underwaterDistance >= 4.2) ||
            (s.dolphinKickCount > 0 && s.underwaterDistance >= 5.0 && !s.holdingLeft && !s.holdingRight))
        ) {
          // Smooth breakout when player stops holding/kicking!
          this.triggerSurfaceBreakout(s, false);
        }
      }
      return;
    }

    // 4. Flip Turn Somersault Animation!
    if (s.phase === "flip_turn") {
      s.turnTimer += dt;
      s.yDepth = 10 + Math.sin(s.turnTimer * Math.PI * 2.5) * 8;
      if (s.turnTimer >= 0.38) {
        // Flip complete! Push off wall into new lap!
        s.lap += 1;
        s.direction = s.lap % 2 === 0 ? 1 : -1;
        s.xMeters = s.direction === 1 ? 1.2 : POOL_LENGTH_METERS - 1.2;
        s.stroke = this.event.strokesByLap[Math.min(s.lap, this.event.strokesByLap.length - 1)];
        s.beatRate = this.getStrokeBeatRate(s.stroke);
        s.expectedSide = s.stroke === "butterfly" ? "BOTH" : "L";
        s.breastStage = "pull";
        s.turnTriggered = false;
        s.turnWindowOpen = false;
        s.phase = "underwater";
        s.underwaterDistance = 0;
        s.oxygen = 92;
        s.stamina = Math.min(100, s.stamina + 25);
        s.dolphinKickCount = 0;
        s.holdingDive = s.holdingLeft || s.holdingRight;
        s.vx =
          s.turnQuality === "PERFECT"
            ? 5.5
            : s.turnQuality === "GOOD"
              ? 4.7
              : 3.9;
        if (s.playerIndex === 0) {
          audioEngine.setUnderwater(true);
          // Final lap announcement + tempo lift!
          if (s.lap === s.totalLaps - 1 && !this.finalLapAnnounced) {
            this.finalLapAnnounced = true;
            audioEngine.setMusic("final_lap");
            audioEngine.playVoice("ref-final");
            this.tessa.mood = "hype_dance";
            this.tessa.signText = "FINAL LAP!! BAWI TA!";
            this.tessa.signTimer = 3.2;
          }
          // IM Stroke change banner!
          if (this.event.id === "200m_im") {
            this.spawnFloatingText(
              s,
              `NEXT: ${s.stroke.toUpperCase()}!`,
              "#fde047",
              "#38bdf8",
              1.15
            );
          }
        }
        this.spawnSplashBurst(s, 14, "#bae6fd", "bubble");
      }
      return;
    }

    // 5. Active Swimming Phase!
    if (s.phase === "swimming") {
      s.yDepth += (0 - s.yDepth) * Math.min(1, dt * 10);
      const speedMult = s.boostActiveTimer > 0 ? 1.18 : 1.0;

      // Rhythm Beat Oscillator
      s.beatPhase = (s.beatPhase + dt * s.beatRate * speedMult) % 1;
      s.strokeAnimPhase = (s.strokeAnimPhase + dt * (0.85 + s.vx * 0.22)) % 1;
      s.strokePowerBoost = Math.max(0, s.strokePowerBoost - dt * 2.2);

      // Gentle arcade auto-boost trigger in final 15m if player forgot to press Tessa Boost!
      if (
        s.isPlayer &&
        this.config.difficulty === "arcade" &&
        s.cheerMeter >= 100 &&
        s.lap === s.totalLaps - 1 &&
        s.totalDistanceMeters >= this.event.distanceMeters - 16
      ) {
        this.triggerTessaBoost(s.playerIndex as 0 | 1);
      }

      if (!s.isPlayer) {
        // Competitive, fair AI swimmer pace tuned to venue difficulty
        const venueDiff = this.config.venue.difficulty;
        const rivalProfile = RIVALS.find((r) => r.id === s.id);
        const bias = rivalProfile ? rivalProfile.speedBias : 0.98;
        const diffScale = this.config.difficulty === "arcade" ? 0.92 : 1.01;
        const wave = Math.sin(this.animTime * 2.1 + s.lane * 1.7) * 0.16;
        const baseTarget = 3.05 * venueDiff * bias * diffScale + wave;
        s.vx += (baseTarget - s.vx) * Math.min(1, dt * 3.5);
      } else {
        // Natural hydrodynamic water drag (keeps moving smoothly even if beat missed, rewards rhythm!)
        const minGlide = s.boostActiveTimer > 0 ? 3.2 : 1.85;
        const dragRate = s.stroke === "breaststroke" && s.breastStage === "glide" ? 0.45 : 0.95;
        s.vx = Math.max(minGlide, s.vx - dragRate * dt);
        s.stamina = Math.min(100, s.stamina + dt * 4.5);
      }

      // Advance position
      s.xMeters += s.direction * s.vx * dt;
      const distInLap = s.direction === 1 ? s.xMeters : POOL_LENGTH_METERS - s.xMeters;
      s.totalDistanceMeters = s.lap * POOL_LENGTH_METERS + Math.max(0, Math.min(POOL_LENGTH_METERS, distInLap));

      // Wake foam particles
      if (Math.random() < 0.28) {
        this.spawnSplashBurst(s, 1, "#ffffff", "splash");
      }

      // Wall Approach — Flip Turn OR Finish Touchpad!
      const remainingToWall = POOL_LENGTH_METERS - distInLap;
      const isFinalLap = s.lap >= s.totalLaps - 1;

      if (!isFinalLap) {
        if (remainingToWall <= 4.3 && !s.turnTriggered) {
          s.turnWindowOpen = true;
          if (!s.isPlayer && remainingToWall <= 1.8) {
            this.triggerFlipTurn(s, false);
          }
        }
        if (remainingToWall <= 0.4 && !s.turnTriggered) {
          this.triggerFlipTurn(s, true);
        }
      } else {
        // Final Touchpad Finish!
        if (remainingToWall <= 0.3) {
          s.xMeters = s.direction === 1 ? POOL_LENGTH_METERS - 0.3 : 0.3;
          s.totalDistanceMeters = this.event.distanceMeters;
          s.phase = "finished";
          s.finishTime = this.raceElapsed;
          s.vx = 0;
          if (s.isPlayer) {
            this.spawnSplashBurst(s, 22, "#fde047", "spark");
            this.spawnFloatingText(
              s,
              s.rank === 1 ? "GOLD FINISH!!" : `FINISHED #${s.rank}!`,
              "#fde047",
              "#ffffff",
              1.3
            );
          }
        }
      }
    }
  }

  private updateMomTessa(dt: number): void {
    const yohan = this.swimmers[0];
    this.tessa.animTimer += dt;
    if (this.tessa.signTimer > 0) {
      this.tessa.signTimer = Math.max(0, this.tessa.signTimer - dt);
    }
    if (this.tessa.megaphoneWaveTimer > 0) {
      this.tessa.megaphoneWaveTimer = Math.max(0, this.tessa.megaphoneWaveTimer - dt);
    }

    // Mom Tessa energetically jogs along the pool deck keeping right beside Yohan!
    const targetX = Math.max(1.5, Math.min(POOL_LENGTH_METERS - 1.5, yohan.xMeters + yohan.direction * 1.6));
    this.tessa.xMeters += (targetX - this.tessa.xMeters) * Math.min(1, dt * 5.5);

    // Guaranteed heartwarming Mom Tessa halfway cheer during every race!
    if (
      !this.halfwayCheerPlayed &&
      this.raceState === "racing" &&
      yohan.totalDistanceMeters >= this.event.distanceMeters * 0.48
    ) {
      this.halfwayCheerPlayed = true;
      audioEngine.playVoice(
        yohan.stroke === "butterfly" ? "tessa-wings" : "tessa-go"
      );
      this.tessa.mood = "hype_dance";
      this.tessa.signText =
        yohan.stroke === "butterfly" ? "FLY, YOHAN, FLY!!" : "GO YOHAN! YOU GOT THIS!";
      this.tessa.signTimer = 2.8;
    }

    if (this.raceState === "finished") {
      this.tessa.mood = "victory";
    } else if (yohan.boostActiveTimer > 0) {
      this.tessa.mood = "super_cheer";
    } else if (yohan.combo >= 4) {
      this.tessa.mood = "hype_dance";
    } else if (this.raceState === "racing") {
      this.tessa.mood = "jog_cheer";
    }
  }

  private updateCamera(dt: number): void {
    const viewports = this.config.mode === "versus" ? 2 : 1;
    for (let v = 0; v < viewports; v++) {
      const s = this.swimmers[v];
      if (!s) continue;
      const worldX = POOL_LEFT_X + s.xMeters * PIXELS_PER_METER;
      // Lead camera slightly in swimming direction so upcoming walls & rivals are crystal clear!
      const lead = s.direction === 1 ? Math.round(this.viewW * 0.13) : -Math.round(this.viewW * 0.13);
      const desired = worldX + lead - this.viewW / 2;
      const minCam = 0;
      const maxCam = Math.max(0, POOL_RIGHT_X + 76 - this.viewW);
      const clamped = Math.max(minCam, Math.min(maxCam, desired));
      this.camX[v] += (clamped - this.camX[v]) * Math.min(1, dt * 6.5);
    }
  }

  private spawnSplashBurst(
    s: SwimmerState,
    count: number,
    color: string,
    kind: Particle["kind"]
  ): void {
    const vp: 0 | 1 = s.playerIndex === 1 && this.config.mode === "versus" ? 1 : 0;
    const worldX = POOL_LEFT_X + s.xMeters * PIXELS_PER_METER;
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * Math.random();
      const spd = kind === "bubble" ? 10 + Math.random() * 18 : 28 + Math.random() * 55;
      this.particles.push({
        x: worldX + (Math.random() - 0.5) * 14,
        y: s.yDepth + (Math.random() - 0.5) * 6,
        vx: Math.cos(ang) * spd - s.direction * 14,
        vy: kind === "bubble" ? -(14 + Math.random() * 24) : Math.sin(ang) * spd - 12,
        size: kind === "bubble" ? 1.5 + Math.random() * 2 : 2 + Math.random() * 2.5,
        color,
        alpha: 1,
        life: 0,
        maxLife: kind === "bubble" ? 0.65 + Math.random() * 0.45 : 0.35 + Math.random() * 0.3,
        gravity: kind === "bubble" ? -8 : 135,
        kind,
        viewport: vp,
      });
    }
  }

  private spawnConfettiExplosion(): void {
    const colors = ["#fde047", "#f43f5e", "#38bdf8", "#4ade80", "#a855f7", "#ffffff"];
    const p1 = this.swimmers[0];
    const wx = POOL_LEFT_X + p1.xMeters * PIXELS_PER_METER;
    for (let i = 0; i < 60; i++) {
      this.particles.push({
        x: wx + (Math.random() - 0.5) * 260,
        y: -70 - Math.random() * 50,
        vx: (Math.random() - 0.5) * 70,
        vy: 15 + Math.random() * 45,
        size: 3,
        color: colors[i % colors.length],
        alpha: 1,
        life: 0,
        maxLife: 2.2 + Math.random() * 1.2,
        gravity: 35,
        kind: "confetti",
        viewport: 0,
      });
    }
  }

  private spawnFloatingText(
    s: SwimmerState,
    text: string,
    color: string,
    subColor = "#0f172a",
    scale = 1
  ): void {
    const vp: 0 | 1 = s.playerIndex === 1 && this.config.mode === "versus" ? 1 : 0;
    const worldX = POOL_LEFT_X + s.xMeters * PIXELS_PER_METER;
    this.floatingTexts.push({
      x: worldX,
      y: Math.min(-18, s.yDepth - 20),
      text,
      color,
      subColor,
      life: 0,
      maxLife: 0.95,
      scale,
      viewport: vp,
    });
  }

  private triggerShake(duration: number, intensity: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = 1 - p.life / p.maxLife;
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life += dt;
      if (ft.life >= ft.maxLife) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y -= 24 * dt;
    }
  }

  // ==================== CRISP 16-BIT PIXEL RENDERER ====================

  private render(): void {
    // Dynamically match screen aspect ratio (Fold 7 square, iPad 4:3, Phone, Desktop 16:9) with 1:1 square pixels!
    const rect = this.canvas.getBoundingClientRect();
    const aspect = rect.width > 0 && rect.height > 0 ? rect.width / rect.height : 16 / 9;
    const dynamicW = Math.max(280, Math.min(600, Math.round(VIRTUAL_H * aspect)));
    if (this.viewW !== dynamicW || this.buffer.width !== dynamicW) {
      this.viewW = dynamicW;
      this.buffer.width = dynamicW;
      this.buffer.height = VIRTUAL_H;
      this.bctx.imageSmoothingEnabled = false;
    }

    const bctx = this.bctx;
    bctx.imageSmoothingEnabled = false;
    bctx.clearRect(0, 0, this.viewW, VIRTUAL_H);

    const shakeX =
      this.shakeTimer > 0 ? Math.round((Math.random() - 0.5) * 2 * this.shakeIntensity) : 0;
    const shakeY =
      this.shakeTimer > 0 ? Math.round((Math.random() - 0.5) * 2 * this.shakeIntensity) : 0;

    bctx.save();
    bctx.translate(shakeX, shakeY);

    if (this.config.mode === "versus") {
      // True 2-Player Split-Screen (Top = P1 Yohan, Bottom = P2 Challenger)
      const halfH = Math.floor(VIRTUAL_H / 2);
      this.renderViewport(bctx, 0, 0, this.viewW, halfH, 0);
      this.renderViewport(bctx, 0, halfH, this.viewW, VIRTUAL_H - halfH, 1);
      // Crisp split divider
      bctx.fillStyle = "#020617";
      bctx.fillRect(0, halfH - 2, this.viewW, 4);
      bctx.fillStyle = "#facc15";
      bctx.fillRect(0, halfH - 1, this.viewW, 1);
    } else {
      this.renderViewport(bctx, 0, 0, this.viewW, VIRTUAL_H, 0);
    }

    bctx.restore();

    // Crisp nearest-neighbor blit to DPR-scaled display canvas!
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(1, Math.round(rect.width * dpr));
    const targetH = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.clearRect(0, 0, targetW, targetH);
    this.ctx.drawImage(this.buffer, 0, 0, this.viewW, VIRTUAL_H, 0, 0, targetW, targetH);
  }

  private renderViewport(
    ctx: CanvasRenderingContext2D,
    vx: number,
    vy: number,
    vw: number,
    vh: number,
    vpIndex: 0 | 1
  ): void {
    const focus = this.swimmers[vpIndex] ?? this.swimmers[0];
    const camX = this.camX[vpIndex];
    const layout = getVenueLayout(vw, vh);

    ctx.save();
    ctx.beginPath();
    ctx.rect(vx, vy, vw, vh);
    ctx.clip();
    ctx.translate(vx, vy);

    const scoreText = formatSwimTime(this.raceElapsed);
    const lapText = `L${Math.min(focus.lap + 1, focus.totalLaps)}/${focus.totalLaps}`;

    // 1. World-Famous Venue Background + Crowd + Deck + Underwater Pool
    drawVenueBackground(
      ctx,
      this.config.venue,
      camX,
      this.animTime,
      layout,
      scoreText,
      lapText
    );

    // 2. MOM TESSA cheering right on the pool deck!
    if (vpIndex === 0) {
      const tessaScreenX = POOL_LEFT_X + this.tessa.xMeters * PIXELS_PER_METER - camX;
      drawPixelMomTessa(ctx, this.tessa, tessaScreenX, layout.deckY + 3, this.animTime);
    }

    // 3. Swimmers layered by perspective lane (far rivals behind, focused swimmer front!)
    const drawOrder = [...this.swimmers].sort((a, b) => {
      if (a === focus) return 1;
      if (b === focus) return -1;
      return b.lane - a.lane;
    });

    for (const sw of drawOrder) {
      const sx =
        sw.phase === "block_ready" || sw.phase === "block_charge"
          ? POOL_LEFT_X - 10 - camX
          : POOL_LEFT_X + sw.xMeters * PIXELS_PER_METER - camX;
      if (sx < -60 || sx > vw + 60) continue;

      const isFocus = sw === focus;
      const laneOffsetY = isFocus ? 8 : -2 - sw.lane * 2.5;
      const sy =
        sw.phase === "block_ready" || sw.phase === "block_charge"
          ? layout.deckY - 11
          : layout.waterY + laneOffsetY + sw.yDepth;

      ctx.save();
      if (!isFocus) {
        ctx.globalAlpha = 0.78;
      }
      drawPixelSwimmer(ctx, sw, sx, sy, this.animTime, isFocus ? 1.15 : 0.88);

      // Tiny crisp name tag over rivals / P2
      if (!isFocus && !this.config.demoMode) {
        ctx.font = "bold 6px monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.fillText(sw.name.split(" ")[0], sx, sy - 14);
      }
      ctx.restore();
    }

    // 4. Shimmering Foreground Waterline Waves!
    drawWaterSurfaceForeground(ctx, this.config.venue, camX, this.animTime, layout);

    // 5. Particles (splashes, rising bubbles, golden butterfly sparks, victory confetti!)
    for (const p of this.particles) {
      if (p.viewport !== vpIndex && p.kind !== "confetti") continue;
      const pxX = Math.round(p.x - camX);
      const pxY = Math.round(layout.waterY + 6 + p.y);
      if (pxX < -10 || pxX > vw + 10) continue;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
      ctx.fillStyle = p.color;
      ctx.fillRect(pxX, pxY, Math.round(p.size), Math.round(p.size));
    }
    ctx.globalAlpha = 1;

    // 6. Diegetic In-Pool Visual Guides (Start POP Arc, 15m Underwater Bar, Stroke Rhythm Diamond, Flip-Turn Ring!)
    if (!this.config.demoMode) {
      this.drawInPoolGuides(ctx, focus, camX, layout);
    }

    // 7. Floating Pixel Feedback Pop-Text ("PERFECT!", "WINGS OF SPEED!", "TESSA BOOST!")
    for (const ft of this.floatingTexts) {
      if (ft.viewport !== vpIndex) continue;
      const tx = Math.round(ft.x - camX);
      const ty = Math.round(layout.waterY + ft.y);
      const alpha = Math.min(1, (1 - ft.life / ft.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `bold ${Math.round(8 * ft.scale)}px monospace`;
      ctx.textAlign = "center";
      ctx.fillStyle = ft.subColor ?? "#020617";
      ctx.fillText(ft.text, tx + 1, ty + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, tx, ty);
      ctx.restore();
    }

    // 8. Center Countdown Strobe Banner ("READY" -> "TAKE YOUR MARKS" -> "GO! POP!")
    if (!this.config.demoMode && (this.raceState === "countdown" || this.goBannerTimer > 0)) {
      this.drawCountdownStrobe(ctx, vw, vh);
    }

    // 9. Mini Lane Progress Bar along bottom edge of pool!
    if (!this.config.demoMode) {
      this.drawMiniRaceRadar(ctx, focus, vw, vh);
    }

    ctx.restore();
  }

  private drawInPoolGuides(
    ctx: CanvasRenderingContext2D,
    s: SwimmerState,
    camX: number,
    layout: { width: number; height: number; deckY: number; waterY: number; poolBottomY: number }
  ): void {
    const sx = Math.round(POOL_LEFT_X + s.xMeters * PIXELS_PER_METER - camX);

    // PHASE 1: Start Block Short / Long Jump Arc Meter + POP Strobe!
    if (s.phase === "block_ready" || s.phase === "block_charge") {
      const gx = Math.max(24, Math.min(layout.width - 130, POOL_LEFT_X + 18 - camX));
      const gy = layout.deckY - 46;
      const gw = 98;
      const gh = 10;

      // Frame
      ctx.fillStyle = "#020617";
      ctx.fillRect(gx - 2, gy - 12, gw + 4, gh + 16);
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(gx, gy, Math.round(gw * 0.42), gh); // SHORT JUMP zone
      ctx.fillStyle = "#22c55e";
      ctx.fillRect(gx + Math.round(gw * 0.42), gy, Math.round(gw * 0.4), gh); // LONG POWER JUMP gold zone!
      ctx.fillStyle = "#facc15";
      ctx.fillRect(gx + Math.round(gw * 0.56), gy, Math.round(gw * 0.14), gh); // SWEET POP!
      ctx.fillStyle = "#f97316";
      ctx.fillRect(gx + Math.round(gw * 0.82), gy, Math.round(gw * 0.18), gh); // OVER-LEAN

      // Moving Jump Power Needle!
      const needleX = gx + Math.round(s.chargeValue * (gw - 3));
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(needleX, gy - 2, 3, gh + 4);

      ctx.font = "bold 6px monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = "#bae6fd";
      ctx.fillText("SHORT", gx + 2, gy - 4);
      ctx.textAlign = "center";
      ctx.fillStyle = "#fde047";
      ctx.fillText("LONG POP", gx + Math.round(gw * 0.62), gy - 4);
      return;
    }

    // PHASE 2: Underwater Dive Glide & Oxygen + 15m Breakout Gauge!
    if (s.phase === "underwater") {
      const bx = Math.max(14, Math.min(layout.width - 126, sx - 54));
      const by = layout.waterY + 48;
      const bw = 112;

      ctx.fillStyle = "rgba(2, 6, 23, 0.82)";
      ctx.fillRect(bx - 2, by - 11, bw + 4, 24);

      // Oxygen bar
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(bx, by, bw, 5);
      ctx.fillStyle = s.oxygen > 30 ? "#38bdf8" : "#f43f5e";
      ctx.fillRect(bx, by, Math.round((s.oxygen / 100) * bw), 5);

      // Dolphin Kick Pulse Ring inside underwater HUD
      const pulsePos = bx + Math.round(s.dolphinKickPhase * (bw - 6));
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(bx, by + 7, bw, 4);
      ctx.fillStyle = "#22c55e";
      ctx.fillRect(bx + Math.round(bw * 0.34), by + 7, Math.round(bw * 0.32), 4);
      ctx.fillStyle = "#fde047";
      ctx.fillRect(pulsePos, by + 6, 5, 6);

      ctx.font = "bold 6px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "#e0f2fe";
      ctx.fillText(
        `DIVE ${s.underwaterDistance.toFixed(1)}m / 15m • RELEASE=UP`,
        bx + bw / 2,
        by - 4
      );
      return;
    }

    // PHASE 3 & 4: Active Swimming Rhythm Beat Bar OR Flip Turn Shrinking Ring!
    if (s.phase === "swimming") {
      if (s.turnWindowOpen) {
        // GOLDEN SHRINKING FLIP-TURN TARGET RING!
        const wallX =
          s.direction === 1
            ? Math.round(POOL_RIGHT_X - 18 - camX)
            : Math.round(POOL_LEFT_X + 18 - camX);
        const wallDist = s.direction === 1 ? POOL_LENGTH_METERS - s.xMeters : s.xMeters;
        const radius = Math.max(6, Math.round(wallDist * 6.5));

        ctx.strokeStyle = wallDist <= 2.9 ? "#fde047" : "#38bdf8";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(wallX, layout.waterY + 14, radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "#020617";
        ctx.fillRect(wallX - 24, layout.waterY - 22, 48, 12);
        ctx.font = "bold 7px monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = "#fde047";
        ctx.fillText("TURN NOW!", wallX, layout.waterY - 14);
        return;
      }

      // Clean floating Stroke Rhythm Beat Bar right above swimmer!
      const rw = 84;
      const rx = Math.max(12, Math.min(layout.width - rw - 12, sx - rw / 2));
      const ry = layout.waterY + 46;

      ctx.fillStyle = "rgba(2, 6, 23, 0.82)";
      ctx.fillRect(rx - 2, ry - 11, rw + 4, 20);

      // Sweet-spot center band (Green + Gold core!)
      const tol = this.config.difficulty === "arcade" ? 0.24 : 0.17;
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(rx, ry, rw, 7);
      ctx.fillStyle = "#16a34a";
      ctx.fillRect(rx + Math.round((0.5 - tol) * rw), ry, Math.round(tol * 2 * rw), 7);
      ctx.fillStyle = "#facc15";
      ctx.fillRect(rx + Math.round(0.44 * rw), ry, Math.round(0.12 * rw), 7);

      // Moving Beat Diamond!
      const bx = rx + Math.round(s.beatPhase * (rw - 5));
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(bx, ry - 1, 5, 9);

      // Prompt label (Next arm L/R, FLY BOTH, or Breaststroke PULL/GLIDE/KICK!)
      ctx.font = "bold 6px monospace";
      ctx.textAlign = "center";
      let cue = "";
      if (s.needsBreath) {
        cue = "BREATHE + STROKE!";
        ctx.fillStyle = "#38bdf8";
      } else if (s.stroke === "butterfly") {
        cue = "TAP BOTH (FLY SURGE!)";
        ctx.fillStyle = "#fde047";
      } else if (s.stroke === "breaststroke") {
        cue = `BREAST: ${s.breastStage.toUpperCase()}!`;
        ctx.fillStyle = "#4ade80";
      } else {
        cue = `NEXT: ${s.expectedSide === "L" ? "◄ LEFT" : "RIGHT ►"}`;
        ctx.fillStyle = s.expectedSide === "L" ? "#38bdf8" : "#4ade80";
      }
      ctx.fillText(cue, rx + rw / 2, ry - 4);
    }
  }

  private drawCountdownStrobe(ctx: CanvasRenderingContext2D, vw: number, vh: number): void {
    const cx = Math.round(vw / 2);
    const cy = Math.round(vh * 0.32);

    let bg = "#0f172a";
    let border = "#38bdf8";
    let title = "SWIMMERS READY";
    let sub = "HOLD BUTTON TO CHARGE JUMP ARC";

    if (this.countdownStage === "marks") {
      bg = "#78350f";
      border = "#facc15";
      title = "TAKE YOUR MARKS...";
      sub = "HOLD! RELEASE ON GREEN POP MARK!";
    } else if (this.countdownStage === "go") {
      bg = "#14532d";
      border = "#4ade80";
      title = "GO!! POP MARK!!";
      sub = "RELEASE NOW TO DIVE!";
    }

    ctx.fillStyle = border;
    ctx.fillRect(cx - 102, cy - 18, 204, 34);
    ctx.fillStyle = bg;
    ctx.fillRect(cx - 100, cy - 16, 200, 30);

    ctx.font = "bold 11px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(title, cx, cy - 3);

    ctx.font = "bold 6px monospace";
    ctx.fillStyle = "#fef08a";
    ctx.fillText(sub, cx, cy + 9);
  }

  private drawMiniRaceRadar(
    ctx: CanvasRenderingContext2D,
    focus: SwimmerState,
    vw: number,
    vh: number
  ): void {
    const barW = vw - 24;
    const barX = 12;
    const barY = vh - 6;

    ctx.fillStyle = "rgba(2, 6, 23, 0.85)";
    ctx.fillRect(barX, barY, barW, 4);

    for (const sw of this.swimmers) {
      const frac = Math.max(0, Math.min(1, sw.totalDistanceMeters / this.event.distanceMeters));
      const dotX = barX + Math.round(frac * (barW - 4));
      ctx.fillStyle = sw === focus ? "#fde047" : sw.kit.capColor;
      ctx.fillRect(dotX, barY - (sw === focus ? 1 : 0), sw === focus ? 5 : 3, sw === focus ? 6 : 4);
    }
  }

  private buildHudSnapshot(): RaceHudSnapshot {
    const p1 = this.swimmers[0];
    const p2 = this.config.mode === "versus" ? this.swimmers[1] : undefined;
    return {
      raceState: this.raceState,
      countdownStage: this.countdownStage,
      countdownText:
        this.countdownStage === "ready"
          ? "READY"
          : this.countdownStage === "marks"
            ? "TAKE YOUR MARKS"
            : "GO!",
      elapsed: this.raceElapsed,
      venue: this.config.venue,
      event: this.event,
      mode: this.config.mode,
      difficulty: this.config.difficulty,
      p1: {
        phase: p1.phase,
        stroke: p1.stroke,
        lap: p1.lap,
        totalLaps: p1.totalLaps,
        rank: p1.rank,
        speed: p1.vx,
        oxygen: p1.oxygen,
        stamina: p1.stamina,
        cheerMeter: p1.cheerMeter,
        boostActive: p1.boostActiveTimer > 0,
        combo: p1.combo,
        expectedSide: p1.expectedSide,
        breastStage: p1.breastStage,
        turnWindowOpen: p1.turnWindowOpen,
        needsBreath: p1.needsBreath,
        chargeValue: p1.chargeValue,
        underwaterDistance: p1.underwaterDistance,
        distanceMeters: p1.xMeters,
        totalDistanceMeters: p1.totalDistanceMeters,
        finishTime: p1.finishTime,
        reactionTime: p1.reactionTime,
      },
      p2: p2
        ? {
            phase: p2.phase,
            stroke: p2.stroke,
            lap: p2.lap,
            totalLaps: p2.totalLaps,
            rank: p2.rank,
            cheerMeter: p2.cheerMeter,
            boostActive: p2.boostActiveTimer > 0,
            expectedSide: p2.expectedSide,
            breastStage: p2.breastStage,
            turnWindowOpen: p2.turnWindowOpen,
            finishTime: p2.finishTime,
          }
        : undefined,
      tessaSign: this.tessa.signText,
    };
  }

  private emitRaceResult(): void {
    if (!this.config.onFinish) return;
    const p1 = this.swimmers[0];
    const p2 = this.config.mode === "versus" ? this.swimmers[1] : undefined;

    // Estimate finish times for any AI swimmers still completing final meters
    const standings = this.swimmers
      .map((sw) => {
        const rem = Math.max(0, this.event.distanceMeters - sw.totalDistanceMeters);
        const estTime = sw.finishTime ?? this.raceElapsed + rem / Math.max(2.5, sw.vx);
        return {
          name: sw.name,
          isPlayer: sw.isPlayer,
          time: Number(estTime.toFixed(2)),
          rank: 1,
          capColor: sw.kit.capColor,
          suitColor: sw.kit.suitPrimary,
        };
      })
      .sort((a, b) => a.time - b.time)
      .map((row, idx) => ({ ...row, rank: idx + 1 }));

    const p1Standing = standings.find((st) => st.name === p1.name);
    const rank = p1Standing ? p1Standing.rank : p1.rank;
    const medal: RaceResult["medal"] =
      rank === 1 ? "gold" : rank === 2 ? "silver" : rank === 3 ? "bronze" : "none";

    const accuracy =
      p1.totalHits > 0
        ? Math.round(((p1.perfectHits + p1.goodHits * 0.65) / p1.totalHits) * 100)
        : 100;

    const finishTime = p1.finishTime ?? this.raceElapsed;
    const result: RaceResult = {
      venueId: this.config.venue.id,
      eventId: this.event.id,
      mode: this.config.mode,
      difficulty: this.config.difficulty,
      rank,
      medal,
      finishTime,
      isNewBest: false,
      isNewRecord: finishTime <= this.event.worldRecordTime,
      reactionTime: p1.reactionTime ?? 0.35,
      jumpLabel: p1.jumpLabel,
      diveAirDistance: p1.diveEntryDistance,
      bestUnderwaterGlide: p1.bestUnderwaterGlide,
      rhythmAccuracy: Math.min(100, accuracy),
      maxCombo: p1.maxCombo,
      perfectTurns: p1.perfectTurns,
      tessaBoostsUsed: p1.boostCount,
      standings,
      p2Rank: p2 ? standings.find((st) => st.name === p2.name)?.rank : undefined,
      p2Time: p2 ? p2.finishTime ?? undefined : undefined,
    };

    this.config.onFinish(result);
  }
}
