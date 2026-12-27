import { audioEngine, VoiceId } from "./audio";
import {
  EVENTS,
  KITS,
  LANE_WIDTH_METERS,
  NUM_LANES,
  POOL_LENGTH_METERS,
  RIVALS,
  TESSA_CHEERS,
  YOHAN_LANE_INDEX,
  loadGhostReplay,
  toHundredths,
} from "./data";
import { buildStandings, scoreRace, updateRanks } from "./results";
import { CameraState, SwimWorldRenderer } from "./renderer";
import {
  CameraMode,
  DifficultyMode,
  DiveStyle,
  EventConfig,
  EventKind,
  FloatingCallout,
  GameMode,
  GhostFrame,
  JudgeTier,
  KitConfig,
  KitId,
  Particle3D,
  RaceHudSnapshot,
  RaceResult,
  RhythmNotePreview,
  SwimmerState,
  TessaState,
  UpgradeLevels,
  VenueConfig,
} from "./types";

const KICK_PERIOD = 1 / 2.3;

function distanceFromWall(s: SwimmerState): number {
  return s.direction === 1 ? s.xMeters : POOL_LENGTH_METERS - s.xMeters;
}

export interface RaceEngineConfig {
  venue: VenueConfig;
  eventId: EventKind;
  mode: GameMode;
  difficulty: DifficultyMode;
  cameraMode: CameraMode;
  p1KitId: KitId;
  p2KitId?: KitId;
  upgrades: UpgradeLevels;
  pureTimeTrial: boolean;
  ghostEnabled: boolean;
  onHudUpdate?: (snapshot: RaceHudSnapshot) => void;
  onFinish?: (result: RaceResult) => void;
}

export class SwimRaceEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null = null;
  private contextLost = false;
  private renderer: SwimWorldRenderer;

  private config: RaceEngineConfig;
  private event: EventConfig;
  private effectiveUpgrades: UpgradeLevels;

  private running = false;
  private loop: FrameRequestCallback | null = null;
  private rafId: number | null = null;
  private lastFrameTs = 0;
  private accumulator = 0;
  private readonly fixedDt = 1 / 120;

  private animTime = 0;
  private raceElapsed = 0;
  private elapsedError = 0;
  private beatBaseElapsed = 0;
  private beatBasePhase = 0;
  private bpm: number;
  private beatPeriodSec: number;
  private timeScale = 1.0;

  private raceState: "countdown" | "racing" | "photo_finish" | "finished" = "countdown";
  private countdownStage: "ready" | "marks" | "go" = "ready";
  private countdownTimer = 0;
  private marksDuration = 1.35;
  private finishHoldTimer = 0;
  private finishEmitted = false;
  private paused = false;

  private swimmers: SwimmerState[] = [];
  private tessa: TessaState;
  private particles: Particle3D[] = [];
  private recycledParticles: Particle3D[] = [];
  private callouts: FloatingCallout[] = [];

  private camMode: CameraMode;
  private cam: CameraState;
  private camVelX = 0;
  private zoomPulse = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private hitStopTimer = 0;
  private photoFinishFlash = 0;
  private photoFinishTriggered = false;
  private hudEmitTimer = 0;
  private finalLapAnnounced = false;
  private halfwayCheerPlayed = false;
  private tessaCheerIdx = 0;

  // PB Ghost recording & playback (20 Hz!)
  private pbGhost: GhostFrame[] | null = null;
  private recordedGhost: GhostFrame[] = [];

  constructor(canvas: HTMLCanvasElement, config: RaceEngineConfig) {
    this.canvas = canvas;
    try {
      this.ctx = canvas.getContext("2d");
    } catch {
      // Privacy settings may block Canvas. HUD and controls still work.
    }
    this.renderer = new SwimWorldRenderer();
    this.renderer.preloadVenueImage(config.venue);

    this.config = config;
    this.event = EVENTS[config.eventId];
    this.bpm = Math.round((this.event.bpm + config.venue.bpm) * 0.5);
    this.beatPeriodSec = 60 / this.bpm;
    this.camMode = config.cameraMode;
    this.marksDuration = 1.05 + Math.random() * 0.65;

    // Pure Time-Trial normalizes gear stats to Lv 3 for fair leaderboard skill runs!
    this.effectiveUpgrades = config.pureTimeTrial
      ? { suit: 3, goggles: 3, lungs: 3, tessaCheer: 3 }
      : { ...config.upgrades };

    if (config.ghostEnabled && config.mode !== "versus") {
      this.pbGhost = loadGhostReplay(config.venue.id, config.eventId);
    }

    const startIso = this.camMode === "side" ? 0 : 1;
    this.cam = {
      x: 5.5,
      y: (YOHAN_LANE_INDEX + 0.5) * LANE_WIDTH_METERS,
      z: 0,
      zoom: 1.18,
      isoBlend: startIso,
    };

    this.tessa = {
      xMeters: 2.2,
      mood: "ready",
      popupText: config.venue.tessaQuote,
      popupTimer: 3.2,
      popupTone: "hype",
    };

    this.initSwimmers();

    audioEngine.setUnderwater(false);
    audioEngine.setPhotoFinishSlowMo(false);
    audioEngine.setMusic("race");
    audioEngine.playWhistle();
  }

  private initSwimmers(): void {
    const p1Kit = KITS[this.config.p1KitId] ?? KITS.club125;
    const firstStroke = this.event.strokesByLap[0];
    const maxO2 = 100 + (this.effectiveUpgrades.lungs - 1) * 12;

    const makeSwimmer = (
      id: string,
      name: string,
      isPlayer: boolean,
      playerIndex: 0 | 1 | -1,
      lane: number,
      kit: KitConfig,
      archetype?: SwimmerState["archetype"],
      speedBias = 1
    ): SwimmerState => ({
      id,
      name,
      isPlayer,
      playerIndex,
      lane,
      laneY: (lane + 0.5) * LANE_WIDTH_METERS,
      kit,
      archetype,
      phase: "block_ready",
      lap: 0,
      totalLaps: this.event.laps,
      direction: 1,
      xMeters: 0,
      totalDistanceMeters: 0,
      zMeters: 0.72,
      vx: 0,
      vz: 0,
      diveStyle: "long",
      chargeValue: 0.25,
      chargeDir: 1,
      isCharging: false,
      reactionTime: null,
      falseStartLockTimer: 0,
      jumpLabel: "NONE",
      diveAirDuration: 0.45,
      diveAirTimer: 0,
      diveEntryDistance: 0,
      holdingDive: false,
      oxygen: isPlayer ? maxO2 : 100,
      maxOxygen: isPlayer ? maxO2 : 100,
      underwaterDistance: 0,
      dolphinKickPhase: 0,
      dolphinKickConsumed: false,
      dolphinKickCount: 0,
      bestUnderwaterGlide: 0,
      inBreakoutGate: false,
      stroke: firstStroke,
      beatIndex: 0,
      beatFrac: 0,
      lastConsumedBeat: -1,
      lastInputTimeSec: -10,
      expectedSide: firstStroke === "butterfly" || firstStroke === "breaststroke" ? "BOTH" : "L",
      strokeCycleStep: 0,
      holdingLeft: false,
      holdingRight: false,
      lastLeftTapSec: -10,
      lastRightTapSec: -10,
      strokeAnimPhase: 0,
      strokeSurge: 0,
      stamina: 100,
      lacticWall: false,
      strokesSinceBreath: 0,
      needsBreath: false,
      lockoutTimer: 0,
      cavitationTimer: 0,
      cavitationHeat: 0,
      cavitationCount: 0,
      lastJudge: null,
      lastJudgeDeltaMs: 0,
      lastJudgeTimer: 0,
      combo: 0,
      maxCombo: 0,
      perfectHits: 0,
      greatHits: 0,
      goodHits: 0,
      totalHits: 0,
      turnWindowOpen: false,
      turnTriggered: false,
      turnQuality: "NONE",
      turnTimer: 0,
      perfectTurns: 0,
      cheerMeter: 0,
      boostActiveTimer: 0,
      boostCount: 0,
      wake: [],
      wakeOriginX: 0,
      wakeCavitation: false,
      wakeGold: false,
      wakeSampleTimer: 0,
      finishTime: null,
      rank: 1,
      aiReactionDelay: 0.14 + (Math.random() * 0.18) / Math.max(0.7, speedBias),
      aiTargetUnderwater:
        archetype === "submarine"
          ? 13.8
          : archetype === "rocket"
            ? 8.5
            : 10.5 + Math.random() * 2.5,
      aiNextKickTimer: 0.28,
    });

    this.swimmers = [];
    // Yohan in center champion Lane 3 (index 2)!
    this.swimmers.push(
      makeSwimmer("p1", "Yohan D.", true, 0, YOHAN_LANE_INDEX, p1Kit)
    );

    const otherLanes = Array.from({ length: NUM_LANES }, (_, lane) => lane)
      .filter((lane) => lane !== YOHAN_LANE_INDEX);
    let laneCursor = 0;

    if (this.config.mode === "versus") {
      const p2Kit = KITS[this.config.p2KitId ?? "dumaguete"] ?? KITS.dumaguete;
      this.swimmers.push(
        makeSwimmer("p2", "Player 2", true, 1, otherLanes[laneCursor++], p2Kit)
      );
    }

    // Fill all remaining 6 Olympic lanes with diverse rival archetypes!
    const offset = (this.config.venue.stage - 1) % RIVALS.length;
    const firstRival = laneCursor;
    while (laneCursor < otherLanes.length) {
      const r = RIVALS[(offset + laneCursor - firstRival) % RIVALS.length];
      const rKit: KitConfig = {
        id: "club125",
        name: r.name,
        subtitle: r.country,
        badge: r.country,
        portraitSrc: "/art/hero-yohan.jpg",
        capColor: r.capColor,
        capStripe: "#ffffff",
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
          `${r.id}_${laneCursor}`,
          r.name,
          false,
          -1,
          otherLanes[laneCursor],
          rKit,
          r.archetype,
          r.speedBias * this.config.venue.difficulty
        )
      );
      laneCursor += 1;
    }
  }

  public start(): void {
    if (this.running || this.finishEmitted) return;
    this.running = true;
    if (!this.paused) this.scheduleFrames();
  }

  private scheduleFrames(): void {
    this.lastFrameTs = performance.now();
    const loop = (ts: number) => {
      // A cancelled frame may already be queued when the race resumes.
      if (this.loop !== loop) return;
      if (ts < this.lastFrameTs) {
        this.lastFrameTs = Math.min(this.lastFrameTs, performance.now());
      } else if (Number.isFinite(ts) && ts <= Number.MAX_SAFE_INTEGER) {
        this.accumulator += Math.min(0.05, (ts - this.lastFrameTs) / 1000);
        this.lastFrameTs = ts;
      }
      while (this.accumulator >= this.fixedDt) {
        this.accumulator -= this.fixedDt;
        this.step(this.fixedDt);
        if (this.loop !== loop || this.finishEmitted) return;
      }
      this.render();
      this.rafId = window.requestAnimationFrame(loop);
    };
    this.loop = loop;
    this.rafId = window.requestAnimationFrame(loop);
  }

  private cancelFrames(): void {
    this.loop = null;
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.accumulator = 0;
  }

  public stop(): void {
    this.running = false;
    this.cancelFrames();
    audioEngine.setUnderwater(false);
    audioEngine.setPhotoFinishSlowMo(false);
  }

  public setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      this.cancelFrames();
      for (const s of this.swimmers) {
        if (!s.isPlayer) continue;
        s.holdingLeft = s.holdingRight = s.holdingDive = false;
        if (s.phase === "block_charge") {
          s.isCharging = false;
          s.phase = "block_ready";
        }
      }
    } else if (this.running && !this.finishEmitted) {
      this.scheduleFrames();
    }
  }

  public setCameraMode(mode: CameraMode): void {
    this.camMode = mode;
  }

  public setDiveStyle(playerIndex: 0 | 1, style: DiveStyle): void {
    const s = this.swimmers.find((sw) => sw.playerIndex === playerIndex);
    if (!s) return;
    if (s.phase === "block_ready" || s.phase === "block_charge") {
      s.diveStyle = style;
    }
  }

  // ==================== PLAYER INPUT (DDR PRECISION + ANTI-SPAM!) ====================

  // Decide from the current simulation tick. The HUD may be five ticks behind.
  public handleSpaceDown(): boolean {
    const s = this.swimmers[0];
    if (this.paused || s.phase === "finished") return false;
    if (s.phase === "underwater") {
      this.triggerManualBreakout(0);
      return false;
    }
    if (s.phase === "swimming" && !s.turnWindowOpen && s.cheerMeter >= 100 &&
        s.boostActiveTimer <= 0 && s.stroke !== "butterfly" && s.stroke !== "breaststroke") {
      this.triggerTessaBoost(0);
      return false;
    }
    this.handleInputDown(0, "BOTH");
    return true;
  }

  public handleInputDown(playerIndex: 0 | 1, side: "L" | "R" | "BOTH"): void {
    if (this.paused) return;
    audioEngine.unlock();
    const s = this.swimmers.find((sw) => sw.playerIndex === playerIndex);
    if (!s || s.phase === "finished") return;

    const now = this.raceElapsed;
    if (side === "L" || side === "BOTH") {
      s.holdingLeft = true;
      s.lastLeftTapSec = now;
    }
    if (side === "R" || side === "BOTH") {
      s.holdingRight = true;
      s.lastRightTapSec = now;
    }

    // 1. START BLOCK: Hold to coil! Left selects SHORT KNIFE DIVE, Right/Center selects LONG WHIP JUMP!
    if (s.phase === "block_ready" || s.phase === "block_charge") {
      if (s.falseStartLockTimer > 0) return;
      if (side === "L") s.diveStyle = "short";
      else if (side === "R") s.diveStyle = "long";

      if (this.countdownStage === "go") {
        this.launchFromBlock(s, true);
      } else {
        s.phase = "block_charge";
        s.isCharging = true;
      }
      return;
    }

    // 2. UNDERWATER DIVE: Hit exact Dolphin Kick marks OR trigger Golden Breakout Gate!
    if (s.phase === "underwater") {
      s.holdingDive = true;
      if (side === "BOTH" && s.inBreakoutGate) {
        this.triggerSurfaceBreakout(s, true);
        return;
      }
      this.evaluateUnderwaterKick(s);
      return;
    }

    // 3. FLIP-TURN BULLSEYE!
    if (s.phase === "swimming" && s.turnWindowOpen && !s.turnTriggered) {
      this.triggerFlipTurn(s, false);
      return;
    }

    // 4. ACTIVE SWIMMING DDR RHYTHM EVALUATION (STRICT ANTI-SPAM!)
    if (s.phase === "swimming") {
      this.evaluateRhythmStroke(s, side);
    }
  }

  public handleInputUp(playerIndex: 0 | 1, side: "L" | "R" | "BOTH"): void {
    if (this.paused) return;
    const s = this.swimmers.find((sw) => sw.playerIndex === playerIndex);
    if (!s) return;

    if (side === "L" || side === "BOTH") s.holdingLeft = false;
    if (side === "R" || side === "BOTH") s.holdingRight = false;
    const stillHoldingAny = s.holdingLeft || s.holdingRight;

    // 1. Release on POP MARK to launch off starting block!
    if (s.phase === "block_charge" && !stillHoldingAny) {
      if (this.countdownStage === "go") {
        this.launchFromBlock(s, false);
      } else if (this.countdownStage === "marks") {
        // FALSE START PENALTY!
        s.jumpLabel = "FALSE START";
        s.isCharging = false;
        s.phase = "block_ready";
        s.falseStartLockTimer = 0.42;
        audioEngine.playCavitationStall();
        this.spawnCallout(s, "FALSE START!", "Wait for the GREEN BEEP!", "#fb7185", "rgba(136,19,55,0.92)", 1.1);
        if (s.playerIndex === 0) {
          audioEngine.playVoice("tessa-false", true);
          this.setTessaPopup("Oops, wait for the beep! You got this!", "warn");
        }
      } else {
        s.isCharging = false;
        s.phase = "block_ready";
      }
      return;
    }

    // 2. Underwater: releasing both buttons triggers Short/Long Dive breakout cleanly (unless chaining kicks)
    if (s.phase === "underwater" && !stillHoldingAny) {
      s.holdingDive = false;
    }
  }

  public triggerManualBreakout(playerIndex: 0 | 1): void {
    if (this.paused) return;
    const s = this.swimmers.find((sw) => sw.playerIndex === playerIndex);
    if (!s || s.phase !== "underwater") return;
    this.triggerSurfaceBreakout(s, s.inBreakoutGate);
  }

  public triggerTessaBoost(playerIndex: 0 | 1): void {
    if (this.paused) return;
    const s = this.swimmers.find((sw) => sw.playerIndex === playerIndex);
    if (!s || s.cheerMeter < 100 || s.boostActiveTimer > 0 || s.phase === "finished") return;

    const duration = 3.4 + (this.effectiveUpgrades.tessaCheer - 1) * 0.5;
    s.cheerMeter = 0;
    s.boostActiveTimer = duration;
    s.boostCount += 1;
    s.stamina = Math.min(100, s.stamina + 45);
    s.lacticWall = false;
    s.cavitationHeat = 0;
    s.lockoutTimer = 0;
    s.vx = Math.max(s.vx + 0.65, 3.25);

    audioEngine.playTessaBoost();
    const boostVoices: VoiceId[] = ["tessa-wings", "tessa-go", "tessa-bawi", "tessa-champ"];
    if (playerIndex === 0) {
      audioEngine.playVoice(boostVoices[(s.boostCount - 1) % boostVoices.length], true);
      this.tessa.mood = "super_cheer";
      this.setTessaPopup(
        s.stroke === "butterfly" ? "WINGS OF SPEED!! FLY YOHAN!!" : "MOM TESSA SUPER-BOOST!! GO ANAK!!",
        "gold"
      );
    }

    this.triggerShake(0.24, 5);
    this.hitStopTimer = 0.032;
    this.zoomPulse = 0.08;
    this.spawnCallout(s, "♥ MOM TESSA MEGA-CHEER!", "CAVITATION SHIELD + SPEED SURGE", "#fde047", "rgba(159, 18, 57, 0.94)", 1.2);
    this.spawnParticles(s, 22, "#fde047", "spark");
    this.spawnParticles(s, 2, "#fde047", "ring");
  }

  // ==================== PRECISION MECHANICS CORE ====================

  private launchFromBlock(s: SwimmerState, quickTap: boolean): void {
    const reaction = Math.max(0.05, this.raceElapsed);
    s.reactionTime = reaction;
    s.phase = "dive_air";
    s.isCharging = false;
    s.diveAirTimer = 0;

    const coilBonus = quickTap ? 0.45 : s.chargeValue;
    const wasFalse = s.jumpLabel === "FALSE START";
    const popTol = this.config.difficulty === "arcade" ? 0.22 : 0.16;
    const greatTol = this.config.difficulty === "arcade" ? 0.36 : 0.26;

    const isShortKnife = s.diveStyle === "short";
    let launchV = isShortKnife ? 4.85 : 4.55;
    let airDist = isShortKnife ? 3.05 : 3.95;

    if (wasFalse) {
      launchV = 3.55;
      airDist = 2.4;
      s.jumpLabel = "FALSE START";
      this.spawnCallout(s, "SLIPPED START", `${reaction.toFixed(2)}s`, "#fb923c", "rgba(124,45,18,0.9)");
    } else if (reaction <= popTol && coilBonus >= 0.45) {
      launchV += 0.95;
      airDist += 0.55;
      s.jumpLabel = "PERFECT POP!";
      this.addCombo(s, 3);
      s.cheerMeter = Math.min(100, s.cheerMeter + 24);
      this.hitStopTimer = 0.028;
      this.zoomPulse = 0.07;
      this.triggerShake(0.18, 4);
      this.spawnCallout(
        s,
        `PERFECT POP! (${(reaction * 1000).toFixed(0)}ms)`,
        isShortKnife ? "DEEP KNIFE -> 15m CHAIN!" : "LONG WHIP FLIGHT!",
        "#fde047",
        "rgba(20, 83, 45, 0.94)",
        1.18
      );
      if (s.playerIndex === 0) {
        audioEngine.playVoice(isShortKnife ? "ref-start" : "ref-splash", true);
        this.setTessaPopup("AWESOME POP START, YOHAN!!", "gold");
      }
    } else if (reaction <= greatTol) {
      launchV += 0.45;
      s.jumpLabel = isShortKnife ? "SHORT KNIFE" : "LONG WHIP";
      this.addCombo(s, 1);
      s.cheerMeter = Math.min(100, s.cheerMeter + 14);
      this.spawnCallout(
        s,
        isShortKnife ? "SHORT KNIFE DIVE!" : "LONG WHIP JUMP!",
        `${(reaction * 1000).toFixed(0)}ms reaction`,
        "#4ade80",
        "rgba(15, 23, 42, 0.9)"
      );
    } else {
      s.jumpLabel = isShortKnife ? "SHORT KNIFE" : "LONG WHIP";
      this.spawnCallout(s, "LATE START", `${(reaction * 1000).toFixed(0)}ms`, "#94a3b8", "rgba(15, 23, 42, 0.9)");
    }

    s.diveEntryDistance = airDist;
    s.diveAirDuration = isShortKnife ? 0.39 : 0.5;
    s.vx = launchV;
    s.vz = isShortKnife ? 0.4 : 1.75;
    s.holdingDive = true;
  }

  private addCombo(s: SwimmerState, amount: number): void {
    s.combo += amount;
    s.maxCombo = Math.max(s.maxCombo, s.combo);
  }

  private evaluateUnderwaterKick(s: SwimmerState): void {
    // Anti-spam check underwater too!
    const timeSinceLast = this.raceElapsed - s.lastInputTimeSec;
    s.lastInputTimeSec = this.raceElapsed;

    // Distance to pulsing underwater kick beat (0.5 center)
    const dist = Math.abs(s.dolphinKickPhase - 0.5);
    const perfectTol = this.config.difficulty === "arcade" ? 0.26 : 0.19;
    const minKickGap = KICK_PERIOD * Math.min(0.52, 1 - 2 * perfectTol);
    if (s.lockoutTimer > 0 || s.dolphinKickConsumed || (dist > perfectTol && timeSinceLast < minKickGap)) {
      // Mashing underwater breaks streamline!
      this.applyCavitationStall(s, "MASH_CAVITATION", 0, "UNDERWATER MASH! STREAMLINE BROKEN!");
      return;
    }

    s.dolphinKickConsumed = true;
    s.dolphinKickCount += 1;

    if (dist <= perfectTol || s.dolphinKickCount === 1) {
      s.vx = Math.min(4.2, Math.max(2.65, s.vx + 0.52));
      this.addCombo(s, 1);
      s.cheerMeter = Math.min(100, s.cheerMeter + 7);
      s.oxygen = Math.max(0, s.oxygen - 7);
      audioEngine.playDolphinKick(true, s.combo);
      this.spawnParticles(s, 10, "#7dd3fc", "bubble");
      this.spawnCallout(s, "DOLPHIN KICK! ★", `${distanceFromWall(s).toFixed(1)}m / 15m`, "#38bdf8", "rgba(12, 74, 110, 0.9)", 0.95);
    } else {
      s.vx = Math.min(3.6, s.vx + 0.25);
      s.oxygen = Math.max(0, s.oxygen - 11);
      audioEngine.playDolphinKick(false, s.combo);
      this.spawnParticles(s, 6, "#bae6fd", "bubble");
    }
  }

  private triggerSurfaceBreakout(s: SwimmerState, inGoldGate: boolean): void {
    if (s.phase !== "underwater") return;
    // A kick can spend the last oxygen between physics ticks, immediately
    // before a manual breakout. Judge every surface request at the same point.
    const overLimit = distanceFromWall(s) > 15;
    s.phase = "swimming";
    s.zMeters = 0;
    s.holdingDive = false;
    s.inBreakoutGate = false;
    s.bestUnderwaterGlide = Math.max(s.bestUnderwaterGlide, s.underwaterDistance);
    s.lastConsumedBeat = s.beatIndex;
    s.lastInputTimeSec = -10;

    if (s.playerIndex === 0) audioEngine.setUnderwater(false);
    if (s.isPlayer) audioEngine.playDiveSplash(false);

    if (s.isPlayer && (overLimit || s.oxygen <= 0)) {
      // Crossed 15.0m FINA underwater limit or ran out of oxygen!
      s.vx = Math.max(1.7, s.vx * 0.68);
      s.combo = 0;
      s.cavitationCount += 1;
      audioEngine.playCavitationStall();
      this.spawnCallout(
        s,
        overLimit ? "15m LIMIT PENALTY!" : "OUT OF O2!",
        overLimit ? "Surface BEFORE the red 15m line!" : "Surface earlier for fresh air!",
        "#fb7185",
        "rgba(136,19,55,0.92)",
        1.08
      );
    } else if (inGoldGate) {
      s.vx = Math.min(3.55, s.vx + 0.55);
      this.addCombo(s, 3);
      s.cheerMeter = Math.min(100, s.cheerMeter + 20);
      this.hitStopTimer = 0.024;
      this.zoomPulse = 0.05;
      if (s.isPlayer) {
        this.spawnCallout(s, `HYDRO-LAUNCH! (${distanceFromWall(s).toFixed(1)}m)`, "PERFECT 15m BREAKOUT!", "#fde047", "rgba(20, 83, 45, 0.94)", 1.15);
        if (s.playerIndex === 0 && s.lap === 0) {
          audioEngine.playVoice("ref-breakout");
        }
      }
    } else {
      s.vx = Math.max(2.35, s.vx + 0.15);
      if (s.isPlayer) {
        this.spawnCallout(s, `SHORT DIVE (${distanceFromWall(s).toFixed(1)}m)`, "Fresh O2 saved!", "#38bdf8", "rgba(15, 23, 42, 0.9)", 0.95);
      }
    }
    this.spawnParticles(s, 18, "#ffffff", "splash");
  }

  /**
   * STRICT DDR-STYLE PRECISION EVALUATION & ANTI-SPAM CAVITATION PUNISHMENT!
   */
  private evaluateRhythmStroke(s: SwimmerState, side: "L" | "R" | "BOTH"): void {
    const now = this.raceElapsed;
    const minInterTap = this.beatPeriodSec * 0.56;
    const sinceLast = now - s.lastInputTimeSec;

    // 1. Check active Recovery Lockout (pressing during lockout compounds the cavitation stall!)
    if (s.lockoutTimer > 0) {
      s.cavitationHeat = Math.min(3, s.cavitationHeat + 1);
      s.lockoutTimer = Math.min(0.45, s.lockoutTimer + 0.11);
      s.cavitationTimer = 0.5;
      s.vx *= 0.85;
      s.stamina = Math.max(0, s.stamina - 6);
      audioEngine.playCavitationStall();
      this.spawnParticles(s, 10, "#cbd5e1", "froth");
      this.spawnCallout(s, "STOP MASHING!", "WAIT FOR THE DDR ARROW!", "#fb7185", "rgba(136,19,55,0.95)", 1.08);
      return;
    }

    // 2. Breaststroke Beat 3 GLIDE — DO NOT PRESS!
    if (s.stroke === "breaststroke" && s.strokeCycleStep === 2) {
      s.lastInputTimeSec = now;
      this.applyCavitationStall(s, "GLIDE_VIOLATION", 0, "DON'T PRESS ON GLIDE!");
      return;
    }

    // 3. Double-Tap / Same-Beat-Slot Anti-Spam Trap!
    // Allow 140ms dual-thumb L+R chord tolerance for Butterfly/Breaststroke BOTH hits!
    // (When thumb #1 lands on strokeCycleStep 0, it advances strokeCycleStep to 1 and sets lastConsumedBeat = beatIndex,
    // so thumb #2 arriving from the opposite side within 140ms on the same beat is accepted cleanly once!)
    const justCompletedDualChord =
      side !== "BOTH" &&
      (s.stroke === "butterfly" || s.stroke === "breaststroke") &&
      s.strokeCycleStep === 1 &&
      s.lastConsumedBeat === s.beatIndex &&
      Math.abs(s.lastLeftTapSec - s.lastRightTapSec) <= 0.14;
    if (justCompletedDualChord) {
      s.lastLeftTapSec = -10;
      s.lastRightTapSec = -10;
      return; // Clean simultaneous 2nd thumb landing on a BOTH chord — ignore harmlessly once!
    }

    s.lastInputTimeSec = now;
    s.totalHits += 1;

    if (sinceLast < minInterTap || s.lastConsumedBeat === s.beatIndex) {
      this.applyCavitationStall(s, "MASH_CAVITATION", 0, "MASH! CAVITATION STALL!");
      return;
    }

    // 4. Exact millisecond offset from the beat's Hit Mark (beatFrac === 0.5 is dead center!)
    const deltaBeats = s.beatFrac - 0.5; // negative = EARLY, positive = LATE
    const deltaMs = deltaBeats * this.beatPeriodSec * 1000 - 6; // +6ms perception bias
    const absMs = Math.abs(deltaMs);

    const diffScale = this.config.difficulty === "arcade" ? 1.25 : 0.92;
    const gogglesBonus = (this.effectiveUpgrades.goggles - 1) * 5;
    const perfectMs = 46 * diffScale;
    const greatMs = 88 * diffScale + gogglesBonus;
    const goodMs = 132 * diffScale + gogglesBonus;

    // 5. Wrong Arm Check (Freestyle & Backstroke enforce alternating L -> R -> L -> R!)
    const enforcesSide = s.stroke === "freestyle" || s.stroke === "backstroke";
    if (enforcesSide && side !== "BOTH" && side !== s.expectedSide) {
      this.applyCavitationStall(
        s,
        "WRONG_ARM",
        deltaMs,
        `WRONG ARM! HIT ${s.expectedSide === "L" ? "◄ LEFT" : "RIGHT ►"}`
      );
      return;
    }

    // 6. Early / Late Miss Check (> goodMs away from mark!)
    if (absMs > goodMs) {
      const tier: JudgeTier = deltaMs < 0 ? "EARLY_MISS" : "LATE_MISS";
      this.applyCavitationStall(
        s,
        tier,
        deltaMs,
        deltaMs < 0 ? `◄ TOO EARLY (${Math.round(deltaMs)}ms)` : `TOO LATE (+${Math.round(deltaMs)}ms) ►`
      );
      return;
    }

    // ==================== CLEAN RHYTHM HIT!! ====================
    s.lastConsumedBeat = s.beatIndex;
    s.cavitationHeat = Math.max(0, s.cavitationHeat - 1);

    // Advance stroke grammar
    if (s.stroke === "freestyle" || s.stroke === "backstroke") {
      s.expectedSide = s.expectedSide === "L" ? "R" : "L";
    } else if (s.stroke === "butterfly") {
      s.strokeCycleStep = (s.strokeCycleStep + 1) % 2; // 0 = DUAL FLY PULL, 1 = DOLPHIN KICK
      s.expectedSide = s.strokeCycleStep === 0 ? "BOTH" : "R";
    } else if (s.stroke === "breaststroke") {
      s.strokeCycleStep = (s.strokeCycleStep + 1) % 3; // 0 = PULL, 1 = WHIP KICK, 2 = GLIDE (HANDS OFF!)
      s.expectedSide = s.strokeCycleStep === 0 ? "BOTH" : "R";
    }

    // Stamina & Breathing recovery
    s.strokesSinceBreath += 1;
    if (s.needsBreath) {
      s.needsBreath = false;
      s.strokesSinceBreath = 0;
      s.stamina = Math.min(100, s.stamina + 20 + (this.effectiveUpgrades.lungs - 1) * 4);
      s.lacticWall = false;
    } else if (s.strokesSinceBreath >= 4) {
      if (this.config.difficulty === "arcade") {
        s.strokesSinceBreath = 0;
        s.stamina = Math.min(100, s.stamina + 14);
      } else {
        s.needsBreath = true;
      }
    }

    const suitSpeedBonus = (this.effectiveUpgrades.suit - 1) * 0.06;
    const boostMult = s.boostActiveTimer > 0 ? 1.16 : 1.0;
    const flowBonus = Math.min(0.32, s.combo * 0.02);
    const lacticMult = s.lacticWall ? 0.74 : 1.0;

    // Mom Tessa Mega-Cheer upgrades GOOD hits into GREAT (cavitation shield!)
    let tier: "PERFECT" | "GREAT" | "GOOD" =
      absMs <= perfectMs ? "PERFECT" : absMs <= greatMs ? "GREAT" : "GOOD";
    if (tier === "GOOD" && s.boostActiveTimer > 0) tier = "GREAT";

    s.lastJudge = tier;
    s.lastJudgeDeltaMs = Math.round(deltaMs);
    s.lastJudgeTimer = 0.65;

    if (tier === "PERFECT") {
      s.perfectHits += 1;
      this.addCombo(s, 1);
      const targetV = (2.74 + flowBonus + suitSpeedBonus) * boostMult * lacticMult;
      s.vx = Math.min(targetV + 0.14, Math.max(s.vx + 0.46, targetV));
      s.strokeSurge = 1.0;
      s.stamina = Math.max(8, s.stamina - 1.8);
      s.cheerMeter = Math.min(100, s.cheerMeter + 13);
      this.zoomPulse = Math.max(this.zoomPulse, 0.025);

      audioEngine.playStrokeHit("PERFECT", s.combo);
      this.spawnParticles(
        s,
        s.stroke === "butterfly" ? 12 : 7,
        s.boostActiveTimer > 0 || s.combo >= 8 ? "#fde047" : "#38bdf8",
        s.stroke === "butterfly" || s.combo >= 6 ? "spark" : "splash"
      );

      const label =
        s.stroke === "butterfly" && s.combo >= 3
          ? "WINGS OF SPEED!"
          : s.combo >= 8
            ? `MAX FLOW x${s.combo}!`
            : "PERFECT! ★";
      this.spawnCallout(
        s,
        label,
        `${deltaMs >= 0 ? "+" : ""}${Math.round(deltaMs)}ms`,
        "#fde047",
        "rgba(20, 83, 45, 0.9)",
        s.combo >= 8 ? 1.08 : 0.96
      );

      if (s.playerIndex === 0 && s.combo > 0 && s.combo % 6 === 0) {
        this.tessa.mood = s.boostActiveTimer > 0 ? "super_cheer" : "hype_dance";
        this.setTessaPopup(TESSA_CHEERS[this.tessaCheerIdx % TESSA_CHEERS.length], "hype");
        this.tessaCheerIdx += 1;
        if (s.combo === 6 || s.combo === 12) {
          audioEngine.playVoice(s.stroke === "butterfly" ? "tessa-wings" : "tessa-flow");
        }
      }
    } else if (tier === "GREAT") {
      s.greatHits += 1;
      this.addCombo(s, 1);
      const targetV = (2.44 + flowBonus * 0.72 + suitSpeedBonus) * boostMult * lacticMult;
      s.vx = Math.min(targetV + 0.1, Math.max(s.vx + 0.28, targetV));
      s.strokeSurge = 0.7;
      s.stamina = Math.max(8, s.stamina - 3.0);
      s.cheerMeter = Math.min(100, s.cheerMeter + 8);
      audioEngine.playStrokeHit("GREAT", s.combo);
      this.spawnParticles(s, 5, "#bae6fd", "splash");
      this.spawnCallout(s, "GREAT!", `${deltaMs >= 0 ? "+" : ""}${Math.round(deltaMs)}ms`, "#4ade80", "rgba(15, 23, 42, 0.85)", 0.88);
    } else {
      s.goodHits += 1;
      const targetV = (2.06 + suitSpeedBonus) * boostMult * lacticMult;
      s.vx = Math.min(targetV + 0.08, Math.max(s.vx + 0.14, targetV));
      s.strokeSurge = 0.4;
      s.stamina = Math.max(5, s.stamina - 5.2);
      s.cheerMeter = Math.min(100, s.cheerMeter + 2);
      audioEngine.playStrokeHit("GOOD", s.combo);
      this.spawnParticles(s, 4, "#e0f2fe", "splash");
      this.spawnCallout(s, "GOOD", deltaMs < 0 ? "slightly early" : "slightly late", "#38bdf8", "rgba(15, 23, 42, 0.82)", 0.82);
    }

    s.strokeAnimPhase = (s.strokeAnimPhase + 0.45) % 1;
  }

  private applyCavitationStall(
    s: SwimmerState,
    tier: JudgeTier,
    deltaMs: number,
    message: string
  ): void {
    s.cavitationCount += 1;
    s.combo = 0;
    s.cavitationHeat = Math.min(3, s.cavitationHeat + 1);
    s.lockoutTimer = Math.min(0.42, 0.24 + (s.cavitationHeat - 1) * 0.08);
    s.cavitationTimer = 0.48;
    s.vx = Math.max(0.95, s.vx * 0.76);
    s.stamina = Math.max(0, s.stamina - 12.5);
    if (s.stamina <= 0) s.lacticWall = true;

    s.lastJudge = tier;
    s.lastJudgeDeltaMs = Math.round(deltaMs);
    s.lastJudgeTimer = 0.75;

    audioEngine.playCavitationStall();
    this.triggerShake(0.16, 4.5);
    this.spawnParticles(s, 14, "#cbd5e1", "froth");
    this.spawnCallout(s, message, "SPEED LOST · FEEL THE BEAT!", "#fb7185", "rgba(136, 19, 55, 0.94)", 1.04);

    if (s.playerIndex === 0 && (s.cavitationCount === 1 || s.cavitationCount % 3 === 0)) {
      this.tessa.mood = "coach_warn";
      this.setTessaPopup("Whoa, slow down Yohan! Wait for the arrow!", "warn");
      audioEngine.playVoice("tessa-spam");
    }
  }

  private triggerFlipTurn(s: SwimmerState, lateAuto: boolean): void {
    s.turnTriggered = true;
    s.turnWindowOpen = false;
    s.phase = "flip_turn";
    s.turnTimer = 0;

    const wallDist = s.direction === 1 ? POOL_LENGTH_METERS - s.xMeters : s.xMeters;
    const perfect = !lateAuto && wallDist >= 0.85 && wallDist <= 2.35;
    const great = !lateAuto && wallDist >= 0.5 && wallDist <= 3.1;

    if (perfect) {
      s.turnQuality = "PERFECT";
      s.perfectTurns += 1;
      this.addCombo(s, 3);
      s.cheerMeter = Math.min(100, s.cheerMeter + 22);
      if (s.isPlayer) {
        audioEngine.playFlipTurn(true);
        this.hitStopTimer = 0.035;
        this.zoomPulse = 0.06;
        this.triggerShake(0.18, 4);
        this.spawnCallout(s, "BULLSEYE FLIP TURN! ★", "MAX WALL PUSH!", "#fde047", "rgba(20, 83, 45, 0.94)", 1.15);
        if (s.playerIndex === 0) {
          audioEngine.playVoice("tessa-turn");
          this.setTessaPopup("LIGHTNING FLIP TURN, YOHAN!!", "gold");
        }
      }
    } else if (great) {
      s.turnQuality = "GREAT";
      this.addCombo(s, 1);
      s.cheerMeter = Math.min(100, s.cheerMeter + 12);
      if (s.isPlayer) {
        audioEngine.playFlipTurn(false);
        this.spawnCallout(s, "CLEAN TURN!", "Solid push-off", "#4ade80", "rgba(15, 23, 42, 0.9)");
      }
    } else {
      s.turnQuality = "CRASH";
      s.combo = 0;
      if (s.isPlayer) {
        audioEngine.playCavitationStall();
        this.spawnCallout(s, "LATE WALL CRASH", "Tap inside the gold ring!", "#fb923c", "rgba(124, 45, 18, 0.9)");
      }
    }

    this.spawnParticles(s, 18, "#ffffff", "splash");
    this.spawnParticles(s, 2, "#fde047", "ring");
  }

  // ==================== FIXED-TIMESTEP 120 Hz SIMULATION ====================

  private hasCloseRival(p1: SwimmerState): boolean {
    for (const sw of this.swimmers) {
      if (sw !== p1 && Math.abs(sw.totalDistanceMeters - p1.totalDistanceMeters) <= 1.35) return true;
    }
    return false;
  }

  private step(dt: number): void {
    this.animTime += dt;
    if (this.photoFinishFlash > 0) {
      this.photoFinishFlash = Math.max(0, this.photoFinishFlash - dt * 3.8);
    }
    if (this.zoomPulse > 0) {
      this.zoomPulse = Math.max(0, this.zoomPulse - dt * 0.42);
    }
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    // Visual-only Hit-Stop (Audio keeps running cleanly!)
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    const simDt = dt * this.timeScale;

    if (this.raceState === "countdown") {
      this.countdownTimer += dt;
      if (this.countdownStage === "ready" && this.countdownTimer >= 0.95) {
        this.countdownStage = "marks";
        this.countdownTimer = 0;
        audioEngine.playVoice("ref-marks", true);
      } else if (
        this.countdownStage === "marks" &&
        this.countdownTimer >= this.marksDuration
      ) {
        this.countdownStage = "go";
        this.raceState = "racing";
        this.raceElapsed = 0;
        this.elapsedError = 0;
        this.beatBaseElapsed = 0;
        this.beatBasePhase = 0;
        audioEngine.playStartHorn();
      }
    } else if (this.raceState === "racing" || this.raceState === "photo_finish") {
      // Compensated summation keeps 120 Hz ticks on half-hundredth boundaries
      // without rounding individual steps or quantizing photo-finish slow motion.
      const increment = simDt - this.elapsedError;
      const nextElapsed = this.raceElapsed + increment;
      this.elapsedError = (nextElapsed - this.raceElapsed) - increment;
      this.raceElapsed = nextElapsed;
    } else if (this.raceState === "finished") {
      this.finishHoldTimer += dt;
      if (this.finishHoldTimer >= 1.5 && !this.finishEmitted) {
        this.finishEmitted = true;
        this.emitRaceResult();
      }
    }

    // Freeze the field with the clock during the podium delay.
    if (this.raceState !== "finished") {
      for (const s of this.swimmers) this.updateSwimmer(s, simDt);
      if (this.raceState !== "countdown") updateRanks(this.swimmers);
    }

    // Live Photo-Finish Slow-Mo Check!
    const p1 = this.swimmers[0];
    if (
      !this.photoFinishTriggered &&
      this.raceState === "racing" &&
      p1.lap === p1.totalLaps - 1
    ) {
      const remP1 = this.event.distanceMeters - p1.totalDistanceMeters;
      if (remP1 <= 2.6 && remP1 > 0.15 && this.hasCloseRival(p1)) {
        this.photoFinishTriggered = true;
        this.raceState = "photo_finish";
        audioEngine.setPhotoFinishSlowMo(true);
        audioEngine.playVoice("ref-photo", true);
      }
    }

    if (this.raceState === "photo_finish") {
      this.timeScale += (0.34 - this.timeScale) * Math.min(1, dt * 8);
    } else {
      this.timeScale += (1.0 - this.timeScale) * Math.min(1, dt * 10);
    }

    // Record PB Ghost at 20 Hz!
    if (
      (this.raceState === "racing" || this.raceState === "photo_finish") &&
      p1.phase !== "finished" &&
      this.raceElapsed * 20 >= this.recordedGhost.length + 1
    ) {
      this.recordedGhost.push({
        t: Math.round(this.raceElapsed * 1000) / 1000,
        x: Math.round(p1.xMeters * 100) / 100,
        z: Math.round(p1.zMeters * 100) / 100,
        d: Math.round(p1.totalDistanceMeters * 100) / 100,
        dir: p1.direction,
        phase: p1.phase,
        stroke: p1.stroke,
      });
    }

    this.updateMomTessa(dt);
    this.updateCamera(dt);
    this.updateParticles(simDt);

    // Check Finish
    const p2 = this.config.mode === "versus" ? this.swimmers[1] : null;
    const playersDone = p1.phase === "finished" && (!p2 || p2.phase === "finished");
    if (this.raceState === "photo_finish" && p1.phase === "finished" && !playersDone) {
      this.raceState = "racing";
      audioEngine.setPhotoFinishSlowMo(false);
    }
    if ((this.raceState === "racing" || this.raceState === "photo_finish") && playersDone) {
      this.raceState = "finished";
      this.timeScale = 1.0;
      this.finishHoldTimer = 0;
      this.photoFinishFlash = 0.85;
      audioEngine.setUnderwater(false);
      audioEngine.setPhotoFinishSlowMo(false);
      audioEngine.playCameraShutter();
      audioEngine.setMusic("victory");

      if (p1.rank === 1) {
        audioEngine.playVoice("ref-gold", true);
        this.tessa.mood = "victory";
        this.setTessaPopup("GOLD MEDAL CHAMPION!! SO PROUD OF YOU, YOHAN ♥", "gold");
      } else {
        audioEngine.playVoice("tessa-proud", true);
        this.tessa.mood = "victory";
        this.setTessaPopup("Amazing swim, Yohan! Bawi ta next race ♥", "hype");
      }
      this.spawnConfetti();
    }

    // Publish the final time immediately and only once during the podium delay.
    if (this.finishHoldTimer > 0) return;
    this.hudEmitTimer += dt;
    if ((this.raceState === "finished" || this.hudEmitTimer >= 0.04) && this.config.onHudUpdate) {
      this.hudEmitTimer = 0;
      this.config.onHudUpdate(this.buildHudSnapshot());
    }
  }

  private updateSwimmer(s: SwimmerState, dt: number): void {
    if (s.falseStartLockTimer > 0) s.falseStartLockTimer = Math.max(0, s.falseStartLockTimer - dt);
    if (s.lockoutTimer > 0) s.lockoutTimer = Math.max(0, s.lockoutTimer - dt);
    if (s.cavitationTimer > 0) s.cavitationTimer = Math.max(0, s.cavitationTimer - dt);
    if (s.lastJudgeTimer > 0) s.lastJudgeTimer = Math.max(0, s.lastJudgeTimer - dt);
    if (s.boostActiveTimer > 0) {
      s.boostActiveTimer = Math.max(0, s.boostActiveTimer - dt);
      if (Math.random() < 0.45) this.spawnParticles(s, 1, "#fde047", "spark");
    }

    // Master Beat Clock progression!
    const exactBeat = this.beatBasePhase + (this.raceElapsed - this.beatBaseElapsed) / this.beatPeriodSec;
    const prevBeatIdx = s.beatIndex;
    s.beatIndex = Math.floor(exactBeat);
    s.beatFrac = exactBeat - s.beatIndex;

    // Auto-advance Breaststroke Beat 3 GLIDE cleanly when the glide beat passes without pressing!
    if (
      s.isPlayer &&
      s.phase === "swimming" &&
      s.stroke === "breaststroke" &&
      s.strokeCycleStep === 2 &&
      s.beatIndex > prevBeatIdx
    ) {
      s.strokeCycleStep = 0;
      s.expectedSide = "BOTH";
      this.addCombo(s, 1);
      s.cheerMeter = Math.min(100, s.cheerMeter + 6);
      this.spawnCallout(s, "CLEAN GLIDE! ★", "Zero drag!", "#38bdf8", "rgba(12,74,110,0.88)", 0.85);
    }

    // Sample Kelvin V-Wake Ribbon!
    if (s.phase === "swimming" || s.phase === "underwater") {
      // Widths use the pre-movement position and freeze during turns and finishes.
      s.wakeOriginX = s.xMeters;
      s.wakeSampleTimer += dt;
      if (s.wakeSampleTimer >= 0.05) {
        s.wakeSampleTimer = 0;
        if (s.wake.length === 26) s.wake.shift();
        s.wake.push(s.xMeters);
        s.wakeCavitation = s.cavitationTimer > 0;
        s.wakeGold = s.boostActiveTimer > 0 || s.combo >= 8;
      }
    }

    // 1. START BLOCK
    if (s.phase === "block_ready" || s.phase === "block_charge") {
      if (s.isCharging) {
        s.chargeValue += s.chargeDir * dt * 1.1;
        if (s.chargeValue >= 1) {
          s.chargeValue = 1;
          s.chargeDir = -1;
        } else if (s.chargeValue <= 0) {
          s.chargeValue = 0;
          s.chargeDir = 1;
        }
      }
      if (this.countdownStage === "go") {
        if (!s.isPlayer && this.raceElapsed >= s.aiReactionDelay) {
          s.diveStyle = s.archetype === "submarine" ? "short" : "long";
          s.chargeValue = 0.65 + Math.random() * 0.22;
          this.launchFromBlock(s, false);
        } else if (s.isPlayer && this.raceElapsed >= 1.5) {
          this.launchFromBlock(s, true);
        }
      }
      return;
    }

    // 2. AIRBORNE DIVE ARC
    if (s.phase === "dive_air") {
      s.diveAirTimer += dt;
      const t = Math.min(1, s.diveAirTimer / s.diveAirDuration);
      s.xMeters = Math.min(POOL_LENGTH_METERS - 1, s.diveEntryDistance * t);
      s.totalDistanceMeters = s.xMeters;
      const peakH = s.diveStyle === "long" ? 0.55 : 0.12;
      const entryDepth = s.diveStyle === "short" ? -1.18 : -0.68;
      s.zMeters = 0.72 * (1 - t) + Math.sin(t * Math.PI) * peakH + t * entryDepth;
      s.vz = (peakH - 0.8) * (1 - 2 * t);

      if (t >= 1) {
        s.phase = "underwater";
        s.zMeters = entryDepth;
        s.underwaterDistance = 0;
        s.dolphinKickPhase = 0;
        s.dolphinKickConsumed = false;
        s.dolphinKickCount = 0;
        if (s.playerIndex === 0) audioEngine.setUnderwater(true);
        if (s.isPlayer) audioEngine.playDiveSplash(true);
        this.spawnParticles(s, 20, "#ffffff", "splash");
        this.spawnParticles(s, 12, "#bae6fd", "bubble");
      }
      return;
    }

    // 3. UNDERWATER STREAMLINE & DOLPHIN KICKS
    if (s.phase === "underwater") {
      const targetZ = s.diveStyle === "short" ? -1.08 : -0.72;
      const riseZ = targetZ + Math.min(0.65, (s.underwaterDistance / 15) * 0.65);
      s.zMeters += (riseZ - s.zMeters) * Math.min(1, dt * 5);

      const drag = s.cavitationTimer > 0 ? 1.4 : 0.42;
      s.vx = Math.max(1.8, s.vx - drag * dt);
      const stepM = s.vx * dt;
      s.xMeters += s.direction * stepM;
      s.underwaterDistance += stepM;
      const distFromWall = distanceFromWall(s);
      s.totalDistanceMeters = s.lap * POOL_LENGTH_METERS + distFromWall;

      // Judge the same cycle shown on the strip regardless of swimmer speed.
      s.dolphinKickPhase += dt / KICK_PERIOD;
      if (s.dolphinKickPhase >= 1) {
        s.dolphinKickPhase -= 1;
        s.dolphinKickConsumed = false;
      }
      const o2Drain = 17.5 / (1 + (this.effectiveUpgrades.lungs - 1) * 0.12);
      s.oxygen = Math.max(0, s.oxygen - dt * o2Drain);

      s.inBreakoutGate = distFromWall >= 11.8 && distFromWall <= 15.0;

      if (Math.random() < 0.35) this.spawnParticles(s, 1, "#bae6fd", "bubble");

      if (!s.isPlayer) {
        s.aiNextKickTimer -= dt;
        if (s.aiNextKickTimer <= 0) {
          s.aiNextKickTimer = 0.38;
          s.vx = Math.min(3.55, s.vx + 0.45);
        }
        if (distFromWall >= s.aiTargetUnderwater || s.oxygen <= 18) {
          this.triggerSurfaceBreakout(s, s.inBreakoutGate);
        }
      } else {
        if (distFromWall > 15 || s.oxygen <= 0) {
          this.triggerSurfaceBreakout(s, false);
        } else if (!s.holdingDive && s.underwaterDistance >= 4.8 && s.dolphinKickCount === 0) {
          this.triggerSurfaceBreakout(s, false);
        }
      }
      return;
    }

    // 4. FLIP TURN
    if (s.phase === "flip_turn") {
      s.turnTimer += dt;
      s.zMeters = -0.55 - Math.sin(s.turnTimer * Math.PI * 2.4) * 0.45;
      const dur = s.turnQuality === "PERFECT" ? 0.36 : s.turnQuality === "GREAT" ? 0.46 : 0.62;
      if (s.turnTimer >= dur) {
        s.lap += 1;
        s.direction = s.lap % 2 === 0 ? 1 : -1;
        s.xMeters = s.direction === 1 ? 1.1 : POOL_LENGTH_METERS - 1.1;
        s.stroke = this.event.strokesByLap[Math.min(s.lap, this.event.strokesByLap.length - 1)];
        s.strokeCycleStep = 0;
        s.expectedSide = s.stroke === "butterfly" || s.stroke === "breaststroke" ? "BOTH" : "L";
        s.turnTriggered = false;
        s.turnWindowOpen = false;
        s.phase = "underwater";
        s.underwaterDistance = 0;
        s.oxygen = s.maxOxygen;
        s.stamina = Math.min(100, s.stamina + 28);
        s.lacticWall = false;
        s.dolphinKickCount = 0;
        s.dolphinKickPhase = 0;
        s.dolphinKickConsumed = false;
        s.holdingDive = s.holdingLeft || s.holdingRight;
        s.vx =
          s.turnQuality === "PERFECT" ? 4.35 : s.turnQuality === "GREAT" ? 3.7 : 2.75;

        if (s.playerIndex === 0) {
          audioEngine.setUnderwater(true);
          if (s.lap === s.totalLaps - 1 && !this.finalLapAnnounced) {
            this.finalLapAnnounced = true;
            // Change tempo from this beat, without retiming the completed laps.
            this.beatBasePhase = exactBeat;
            this.beatBaseElapsed = this.raceElapsed;
            this.bpm = Math.min(140, this.bpm + 8);
            this.beatPeriodSec = 60 / this.bpm;
            audioEngine.setMusic("final_lap");
            audioEngine.playVoice("ref-final");
            this.setTessaPopup("FINAL LAP!! BAWI TA, YOHAN!!", "gold");
          }
          if (this.event.id === "200m_im") {
            this.spawnCallout(s, `STROKE SHIFT: ${s.stroke.toUpperCase()}!`, "Watch the new DDR pattern!", "#fde047", "rgba(30, 58, 138, 0.94)", 1.15);
          }
        }
        this.spawnParticles(s, 14, "#bae6fd", "bubble");
      }
      return;
    }

    // 5. ACTIVE SWIMMING
    if (s.phase === "swimming") {
      s.zMeters += (0 - s.zMeters) * Math.min(1, dt * 9);
      s.strokeAnimPhase = (s.strokeAnimPhase + dt * (0.9 + s.vx * 0.25)) % 1;
      s.strokeSurge = Math.max(0, s.strokeSurge - dt * 2.4);

      if (!s.isPlayer) {
        // Archetype-driven fair AI rival pace (zero unfair rubber-banding!)
        const progressFrac = s.totalDistanceMeters / this.event.distanceMeters;
        let archMult = 1.0;
        if (s.archetype === "rocket") archMult = progressFrac < 0.55 ? 1.05 : 0.94;
        else if (s.archetype === "closer") archMult = progressFrac > 0.65 ? 1.08 : 0.96;
        else if (s.archetype === "submarine") archMult = 0.99;

        const diffScale = this.config.difficulty === "arcade" ? 0.9 : 1.01;
        const target =
          2.45 * this.config.venue.difficulty * archMult * diffScale +
          Math.sin(this.animTime * 2 + s.lane * 1.4) * 0.08;
        s.vx += (target - s.vx) * Math.min(1, dt * 3.2);
      } else {
        // Hydrodynamic water drag — spikes HARD during anti-spam cavitation!
        const suitDragMult = 1 - (this.effectiveUpgrades.suit - 1) * 0.03;
        const baseDrag =
          s.cavitationTimer > 0
            ? 1.95
            : s.stroke === "breaststroke" && s.strokeCycleStep === 2
              ? 0.28 // Smooth low-drag breaststroke glide!
              : 0.78 * suitDragMult;
        // Spamming clamps velocity severely so mashers CANNOT outswim clean players!
        const minDrift = s.cavitationHeat >= 2 ? 0.92 : s.boostActiveTimer > 0 ? 2.45 : 1.32;
        s.vx = Math.max(minDrift, s.vx - baseDrag * dt);
        if (s.cavitationHeat >= 2) {
          s.vx = Math.min(s.vx, 1.45); // Hard cavitation speed ceiling while mashing!
        }
        s.stamina = Math.min(100, s.stamina + dt * 3.8);
        if (s.lacticWall && s.stamina >= 22) s.lacticWall = false;
      }

      s.xMeters += s.direction * s.vx * dt;
      const distInLap = s.direction === 1 ? s.xMeters : POOL_LENGTH_METERS - s.xMeters;
      s.totalDistanceMeters =
        s.lap * POOL_LENGTH_METERS + Math.max(0, Math.min(POOL_LENGTH_METERS, distInLap));

      if (Math.random() < 0.25) {
        this.spawnParticles(s, 1, s.cavitationTimer > 0 ? "#cbd5e1" : "#ffffff", "splash");
      }

      const remToWall = POOL_LENGTH_METERS - distInLap;
      const isFinalLap = s.lap >= s.totalLaps - 1;

      if (!isFinalLap) {
        if (remToWall <= 3.8 && !s.turnTriggered) {
          s.turnWindowOpen = true;
          if (!s.isPlayer && remToWall <= 1.65) this.triggerFlipTurn(s, false);
        }
        if (remToWall <= 0.3 && !s.turnTriggered) this.triggerFlipTurn(s, true);
      } else if (remToWall <= 0.25) {
        s.xMeters = s.direction === 1 ? POOL_LENGTH_METERS - 0.2 : 0.2;
        s.totalDistanceMeters = this.event.distanceMeters;
        s.phase = "finished";
        s.finishTime = this.raceElapsed;
        s.vx = 0;
        if (s.isPlayer) {
          this.spawnParticles(s, 24, "#fde047", "spark");
        }
      }
    }
  }

  private setTessaPopup(text: string, tone: "hype" | "warn" | "gold"): void {
    this.tessa.popupText = text;
    this.tessa.popupTone = tone;
    this.tessa.popupTimer = 3.0;
  }

  private updateMomTessa(dt: number): void {
    const yohan = this.swimmers[0];
    if (this.tessa.popupTimer > 0) this.tessa.popupTimer = Math.max(0, this.tessa.popupTimer - dt);

    const targetX = Math.max(
      1.8,
      Math.min(POOL_LENGTH_METERS - 1.8, yohan.xMeters + yohan.direction * 1.8)
    );
    this.tessa.xMeters += (targetX - this.tessa.xMeters) * Math.min(1, dt * 5.2);

    if (
      !this.halfwayCheerPlayed &&
      this.raceState === "racing" &&
      yohan.totalDistanceMeters >= this.event.distanceMeters * 0.48
    ) {
      this.halfwayCheerPlayed = true;
      audioEngine.playVoice(yohan.stroke === "butterfly" ? "tessa-wings" : "tessa-go");
      this.setTessaPopup(
        yohan.stroke === "butterfly" ? "Wings of Speed! Fly, Yohan!" : "Go Yohan! Keep hitting the marks!",
        "hype"
      );
    }

    if (this.raceState === "finished") this.tessa.mood = "victory";
    else if (yohan.boostActiveTimer > 0) this.tessa.mood = "super_cheer";
    else if (yohan.cavitationTimer > 0) this.tessa.mood = "coach_warn";
    else if (yohan.combo >= 5) this.tessa.mood = "hype_dance";
    else if (this.raceState === "racing") this.tessa.mood = "jog_cheer";
  }

  private updateCamera(dt: number): void {
    const p1 = this.swimmers[0];

    // Smooth 550ms Dual-Camera Morph (AUTO switches cleanly to Side Cross-Section underwater & Isometric 2.5D on surface!)
    let targetIso = this.camMode === "iso" ? 1 : this.camMode === "side" ? 0 : 1;
    if (this.camMode === "auto") {
      if (p1.phase === "underwater" || p1.phase === "flip_turn") {
        targetIso = 0; // Aquarium cross-section underwater!
      } else {
        targetIso = 1; // Majestic 6-lane Isometric 2.5D Olympic Broadcast!
      }
    }
    this.cam.isoBlend += (targetIso - this.cam.isoBlend) * Math.min(1, dt * 5.2);

    // Critically damped camera lead ahead of Yohan
    const lead =
      p1.phase === "block_ready" || p1.phase === "block_charge"
        ? 4.6
        : p1.direction * (2.6 + Math.min(2.2, p1.vx * 0.55));
    const targetX = Math.max(4.5, Math.min(POOL_LENGTH_METERS - 4.5, p1.xMeters + lead));
    const stiffness = 34;
    const damping = 11;
    const force = (targetX - this.cam.x) * stiffness - this.camVelX * damping;
    this.camVelX += force * dt;
    this.cam.x += this.camVelX * dt;

    // Dynamic Cinema Zoom per race phase
    const baseZoom =
      this.raceState === "photo_finish"
        ? 1.24
        : p1.phase === "block_ready" || p1.phase === "block_charge"
          ? 1.15
          : p1.phase === "underwater"
            ? 1.22
            : 1.0;
    const targetZoom = baseZoom + this.zoomPulse;
    this.cam.zoom += (targetZoom - this.cam.zoom) * Math.min(1, dt * 6);
  }

  private sampleGhostFrame(t: number): GhostFrame | null {
    if (!this.pbGhost || this.pbGhost.length < 2) return null;
    if (t <= this.pbGhost[0].t) return this.pbGhost[0];
    const last = this.pbGhost[this.pbGhost.length - 1];
    if (t >= last.t) return last;

    // Binary search for fast O(log n) lookup
    let lo = 0;
    let hi = this.pbGhost.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (this.pbGhost[mid].t <= t) lo = mid;
      else hi = mid;
    }
    const a = this.pbGhost[lo];
    const b = this.pbGhost[hi];
    const f = Math.max(0, Math.min(1, (t - a.t) / Math.max(0.001, b.t - a.t)));
    return {
      t,
      x: a.x + (b.x - a.x) * f,
      z: a.z + (b.z - a.z) * f,
      d: a.d + (b.d - a.d) * f,
      dir: a.dir,
      phase: a.phase,
      stroke: a.stroke,
    };
  }

  private spawnParticles(
    s: SwimmerState,
    count: number,
    color: string,
    kind: Particle3D["kind"]
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.recycledParticles.pop() ?? {
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, color, alpha: 1, life: 0,
        maxLife: 0, gravity: 0, kind,
      };
      p.x = s.xMeters + (Math.random() - 0.5) * 0.6;
      p.y = s.laneY + (Math.random() - 0.5) * 0.45;
      p.z = s.zMeters + (Math.random() - 0.5) * 0.15;
      p.vx = (Math.random() - 0.5) * 2.2 - s.direction * 0.8;
      p.vy = (Math.random() - 0.5) * 1.4;
      p.vz = kind === "bubble" ? 0.5 + Math.random() * 0.8 : 1.0 + Math.random() * 2.2;
      p.size = kind === "ring" ? 12 : kind === "bubble" ? 3.5 : 3 + Math.random() * 3;
      p.color = color;
      p.alpha = 1;
      p.life = 0;
      p.maxLife = kind === "ring" ? 0.45 : kind === "bubble" ? 0.75 : 0.42;
      p.gravity = kind === "bubble" ? -0.4 : kind === "ring" ? 0 : -6.5;
      p.kind = kind;
      this.particles.push(p);
    }
  }

  private spawnConfetti(): void {
    const colors = ["#fde047", "#f43f5e", "#38bdf8", "#4ade80", "#a855f7", "#ffffff"];
    const p1 = this.swimmers[0];
    for (let i = 0; i < 65; i++) {
      this.particles.push({
        x: p1.xMeters + (Math.random() - 0.5) * 9,
        y: p1.laneY + (Math.random() - 0.5) * 7,
        z: 2.2 + Math.random() * 2.2,
        vx: (Math.random() - 0.5) * 2.4,
        vy: (Math.random() - 0.5) * 2.0,
        vz: -0.6 - Math.random() * 1.0,
        size: 4.5,
        color: colors[i % colors.length],
        alpha: 1,
        life: 0,
        maxLife: 2.2 + Math.random() * 1.0,
        gravity: -0.9,
        kind: "confetti",
      });
    }
  }

  private spawnCallout(
    s: SwimmerState,
    text: string,
    subText: string | undefined,
    color: string,
    bgColor: string,
    scale = 1
  ): void {
    this.callouts.push({
      x: s.xMeters,
      y: s.laneY,
      z: Math.max(0.55, s.zMeters + 0.7),
      text,
      subText,
      color,
      bgColor,
      life: 0,
      maxLife: 0.95,
      scale,
    });
  }

  private triggerShake(duration: number, intensity: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  private updateParticles(dt: number): void {
    // Compact in draw order. Swapping with the tail changes alpha blending.
    let live = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        if (p.kind !== "confetti") this.recycledParticles.push(p);
        continue;
      }
      if (p.kind === "ring") {
        p.size += dt * 42;
      } else {
        p.vz += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
      }
      p.alpha = 1 - p.life / p.maxLife;
      if (live !== i) this.particles[live] = p;
      live++;
    }
    if (live !== this.particles.length) this.particles.length = live;

    live = 0;
    for (const c of this.callouts) {
      c.life += dt;
      if (c.life < c.maxLife) this.callouts[live++] = c;
    }
    if (live !== this.callouts.length) this.callouts.length = live;
  }

  // ==================== 4K RETINA RENDER CALL ====================

  private render(): void {
    if (!this.ctx) return;
    this.contextLost = this.ctx.isContextLost?.() === true;
    if (this.contextLost) return;
    const rect = this.canvas.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0) || !Number.isFinite(rect.width + rect.height)) return;

    const dpr = window.devicePixelRatio > 0 ? Math.min(window.devicePixelRatio, 2) : 1;
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    this.ctx.save();
    this.ctx.scale(dpr, dpr);

    const sx = this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeIntensity : 0;
    const sy = this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeIntensity : 0;
    this.ctx.translate(sx, sy);

    const p1 = this.swimmers[0];
    const ghostFrame =
      this.raceState === "racing" || this.raceState === "photo_finish"
        ? this.sampleGhostFrame(this.raceElapsed)
        : null;

    // Beat pulse spikes cleanly at 0.5 hit mark
    const beatDist = Math.abs(p1.beatFrac - 0.5);
    const beatPulse = Math.max(0, 1 - beatDist * 5);

    this.renderer.renderScene(
      this.ctx,
      rect.width,
      rect.height,
      this.config.venue,
      this.cam,
      this.swimmers,
      p1,
      ghostFrame,
      this.tessa,
      this.effectiveUpgrades.tessaCheer,
      this.particles,
      this.callouts,
      this.animTime,
      this.photoFinishFlash,
      this.raceState === "photo_finish",
      beatPulse
    );

    this.ctx.restore();
  }

  // ==================== DDR NOTE HIGHWAY BUILDER ====================

  private buildUpcomingNotes(s: SwimmerState): RhythmNotePreview[] {
    const notes: RhythmNotePreview[] = [];
    if (s.phase === "underwater") {
      // Upcoming glowing Dolphin Kick & 15m Breakout notes!
      for (let k = 0; k < 4; k++) {
        const offset = (0.5 - s.dolphinKickPhase) + k;
        if (offset < -0.35) continue;
        notes.push({
          id: s.dolphinKickCount + k,
          offsetBeats: offset,
          kind: s.inBreakoutGate && k === 0 ? "BREAKOUT" : "KICK",
          consumed: k === 0 && s.dolphinKickConsumed && !s.inBreakoutGate,
        });
      }
      return notes;
    }

    if (s.phase !== "swimming") return notes;

    // Look ahead 4 beats so the DDR highway shows exact upcoming arrows!
    const firstActiveIdx = s.lastConsumedBeat === s.beatIndex || s.beatFrac > 0.85 ? 1 : 0;
    for (let i = 0; i <= 4; i++) {
      const bIdx = s.beatIndex + i;
      const offset = (bIdx + 0.5) - (s.beatIndex + s.beatFrac);
      if (offset < -0.35 || offset > 3.5) continue;

      // A successful hit has already advanced the stroke pattern.
      const ahead = Math.max(0, i - firstActiveIdx);
      let kind: RhythmNotePreview["kind"] = "L";
      if (s.turnWindowOpen && i === firstActiveIdx) {
        kind = "TURN";
      } else if (s.stroke === "freestyle" || s.stroke === "backstroke") {
        const flip = ahead % 2 === 1;
        const base = s.expectedSide === "L" ? "L" : "R";
        kind = flip ? (base === "L" ? "R" : "L") : base;
      } else if (s.stroke === "butterfly") {
        const step = (s.strokeCycleStep + ahead) % 2;
        kind = step === 0 ? "BOTH" : "KICK";
      } else if (s.stroke === "breaststroke") {
        const step = (s.strokeCycleStep + ahead) % 3;
        kind = step === 0 ? "BOTH" : step === 1 ? "KICK" : "GLIDE";
      }

      notes.push({
        id: bIdx,
        offsetBeats: offset,
        kind,
        consumed: bIdx <= s.lastConsumedBeat,
      });
    }
    return notes;
  }

  private buildHudSnapshot(): RaceHudSnapshot {
    const p1 = this.swimmers[0];
    const p2 = this.config.mode === "versus" ? this.swimmers[1] : undefined;

    let ghostDeltaSec: number | null = null;
    if (this.pbGhost && this.raceElapsed > 0.5) {
      const gf = this.sampleGhostFrame(this.raceElapsed);
      if (gf) {
        // Estimate time delta from distance gap at current pace
        const distDiff = p1.totalDistanceMeters - gf.d;
        ghostDeltaSec = Number((-distDiff / Math.max(2.0, p1.vx || 2.4)).toFixed(2));
      }
    }

    return {
      canvasUnavailable: !this.ctx || this.contextLost,
      raceState: this.raceState,
      countdownStage: this.countdownStage,
      elapsed: this.raceElapsed,
      bpm: this.bpm,
      event: this.event,
      mode: this.config.mode,
      ghostDeltaSec,
      p1: {
        phase: p1.phase,
        stroke: p1.stroke,
        diveStyle: p1.diveStyle,
        lap: p1.lap,
        totalLaps: p1.totalLaps,
        rank: p1.rank,
        speed: p1.vx,
        oxygen: (p1.oxygen / p1.maxOxygen) * 100,
        stamina: p1.stamina,
        lacticWall: p1.lacticWall,
        cheerMeter: p1.cheerMeter,
        boostActive: p1.boostActiveTimer > 0,
        combo: p1.combo,
        expectedSide: p1.expectedSide,
        strokeCycleStep: p1.strokeCycleStep,
        turnWindowOpen: p1.turnWindowOpen,
        inBreakoutGate: p1.inBreakoutGate,
        needsBreath: p1.needsBreath,
        chargeValue: p1.chargeValue,
        underwaterDistance: distanceFromWall(p1),
        distanceMeters: p1.xMeters,
        totalDistanceMeters: p1.totalDistanceMeters,
        finishTime: p1.finishTime,
        reactionTime: p1.reactionTime,
        cavitationHeat: p1.cavitationHeat,
        lockoutActive: p1.lockoutTimer > 0,
        lastJudge: p1.lastJudgeTimer > 0 ? p1.lastJudge : null,
        lastJudgeDeltaMs: p1.lastJudgeDeltaMs,
        beatFrac: p1.phase === "underwater" ? p1.dolphinKickPhase : p1.beatFrac,
        upcomingNotes: this.buildUpcomingNotes(p1),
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
            turnWindowOpen: p2.turnWindowOpen,
            cavitationHeat: p2.cavitationHeat,
            lastJudge: p2.lastJudgeTimer > 0 ? p2.lastJudge : null,
            finishTime: p2.finishTime,
          }
        : undefined,
      tessa: {
        popupText: this.tessa.popupText,
        popupTone: this.tessa.popupTone,
        popupVisible: this.tessa.popupTimer > 0,
      },
    };
  }

  private emitRaceResult(): void {
    if (!this.config.onFinish) return;
    const p1 = this.swimmers[0];

    if (p1.finishTime === null) return;
    const standings = buildStandings(this.swimmers, this.event.distanceMeters, this.raceElapsed);
    const finishTime = toHundredths(p1.finishTime) / 100;
    this.config.onFinish({
      venueId: this.config.venue.id,
      eventId: this.event.id,
      mode: this.config.mode,
      difficulty: this.config.difficulty,
      ...scoreRace(p1, p1.rank),
      finishTime,
      isNewBest: false,
      isNewRecord: finishTime <= this.event.worldRecordTime,
      ghostSaved: false,
      reactionTime: p1.reactionTime ?? 0.35,
      jumpLabel: p1.jumpLabel,
      diveAirDistance: p1.diveEntryDistance,
      bestUnderwaterGlide: p1.bestUnderwaterGlide,
      perfectCount: p1.perfectHits,
      cavitationCount: p1.cavitationCount,
      maxCombo: p1.maxCombo,
      perfectTurns: p1.perfectTurns,
      tessaBoostsUsed: p1.boostCount,
      standings,
      ghostFrames: this.recordedGhost,
    });
  }
}
