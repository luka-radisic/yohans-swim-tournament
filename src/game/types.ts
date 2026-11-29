export type StrokeType = "freestyle" | "butterfly" | "backstroke" | "breaststroke";

export type EventKind =
  | "50m_free"
  | "50m_fly"
  | "100m_free"
  | "100m_fly"
  | "100m_back"
  | "100m_breast"
  | "200m_free"
  | "200m_im";

export type KitId = "club125" | "dumaguete" | "nir_palaro" | "space_cat";

export type DifficultyMode = "arcade" | "pro";

export type GameMode = "tour" | "quick" | "versus";

export type SwimmerPhase =
  | "block_ready"
  | "block_charge"
  | "dive_air"
  | "underwater"
  | "swimming"
  | "flip_turn"
  | "finished";

export interface KitConfig {
  id: KitId;
  name: string;
  subtitle: string;
  badge: string;
  capColor: string;
  capStripe: string;
  capText: string;
  goggleColor: string;
  goggleRim: string;
  suitPrimary: string;
  suitAccent: string;
  skinTone: string;
  skinShadow: string;
  isSpaceCat?: boolean;
  unlockStage: number; // 0 = unlocked from start
}

export interface EventConfig {
  id: EventKind;
  name: string;
  shortName: string;
  distanceMeters: number;
  laps: number; // 1 lap = 50m visual course
  strokesByLap: StrokeType[];
  targetGoldTime: number; // seconds (arcade-paced!)
  worldRecordTime: number;
  description: string;
}

export interface VenueConfig {
  id: string;
  stage: number; // 1..8
  name: string;
  city: string;
  country: string;
  flag: string;
  defaultEvent: EventKind;
  difficulty: number; // 0.72..1.05 rival pace multiplier
  tagline: string;
  tessaQuote: string;
  polaroidCaption: string;
  palette: {
    skyTop: string;
    skyBottom: string;
    roofPrimary: string;
    roofAccent: string;
    wallBg: string;
    deckTop: string;
    deckFront: string;
    waterSurface: string;
    waterMid: string;
    waterDeep: string;
    caustic: string;
    crowdColors: string[];
    ambientGlow: string;
  };
  theme:
    | "dumaguete"
    | "palaro"
    | "singapore"
    | "barcelona"
    | "sydney"
    | "tokyo"
    | "beijing"
    | "paris";
}

export interface RivalProfile {
  id: string;
  name: string;
  country: string;
  capColor: string;
  suitColor: string;
  goggleColor: string;
  skinTone: string;
  skinShadow: string;
  speedBias: number; // relative to stage difficulty
  diveSkill: number;
  turnSkill: number;
}

export interface SwimmerState {
  id: string;
  name: string;
  isPlayer: boolean;
  playerIndex: 0 | 1 | -1; // 0 = P1 (Yohan), 1 = P2, -1 = AI
  lane: number; // 0..3 visual depth
  kit: KitConfig;

  phase: SwimmerPhase;
  lap: number; // 0-indexed
  totalLaps: number;
  direction: 1 | -1; // 1 = left->right, -1 = right->left
  xMeters: number; // 0..50 along pool
  totalDistanceMeters: number;
  yDepth: number; // 0 = surface, negative = above water, positive = underwater depth (px)
  vx: number; // m/s
  vy: number;

  // Start block POP MARK & Short/Long jump
  chargeValue: number; // 0..1 oscillating jump length gauge
  chargeDir: 1 | -1;
  isCharging: boolean;
  reactionTime: number | null;
  jumpLabel: "NONE" | "FALSE START" | "SHORT JUMP" | "LONG JUMP" | "PERFECT POP!";
  diveAirDuration: number;
  diveAirTimer: number;
  diveEntryDistance: number; // meters flown in air

  // Underwater dive glide (longer vs shorter)
  holdingDive: boolean;
  oxygen: number; // 0..100
  underwaterDistance: number; // meters traveled underwater on current dive/turn
  dolphinKickPhase: number; // 0..1 beat ring for underwater kicks
  dolphinKickCount: number;
  dolphinKickCooldown: number;
  bestUnderwaterGlide: number;
  autoBreakoutTriggered: boolean;

  // Swimming stroke & rhythm
  stroke: StrokeType;
  beatPhase: number; // 0..1 cyclic rhythm beat
  beatRate: number; // beats per second
  expectedSide: "L" | "R" | "BOTH";
  breastStage: "pull" | "glide" | "kick";
  breastHoldTimer: number;
  holdingLeft: boolean;
  holdingRight: boolean;
  lastLeftTapTime: number;
  lastRightTapTime: number;
  strokeAnimPhase: number; // 0..1 continuous animation cycle
  strokePowerBoost: number; // transient burst from perfect stroke
  stamina: number; // 0..100
  strokesSinceBreath: number;
  needsBreath: boolean;

  // Combo & stats
  combo: number;
  maxCombo: number;
  perfectHits: number;
  goodHits: number;
  totalHits: number;
  slipPenaltyTimer: number;

  // Flip turn
  turnWindowOpen: boolean;
  turnTriggered: boolean;
  turnQuality: "NONE" | "PERFECT" | "GOOD" | "LATE";
  turnTimer: number;
  perfectTurns: number;

  // Tessa Cheer Boost
  cheerMeter: number; // 0..100
  boostActiveTimer: number; // seconds remaining
  boostCount: number;

  // Finish
  finishTime: number | null;
  rank: number;

  // AI internal timers
  aiReactionDelay: number;
  aiTargetUnderwater: number;
  aiNextKickTimer: number;
  aiNextStrokeTimer: number;
}

export type TessaMood =
  | "ready"
  | "jog_cheer"
  | "hype_dance"
  | "super_cheer"
  | "encourage"
  | "victory";

export interface TessaState {
  xMeters: number; // runs along deck tracking Yohan!
  mood: TessaMood;
  animTimer: number;
  signText: string;
  signTimer: number;
  megaphoneWaveTimer: number;
  jumpOffset: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  kind: "splash" | "bubble" | "spark" | "confetti" | "ring" | "petal";
  viewport: 0 | 1;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  subColor?: string;
  life: number;
  maxLife: number;
  scale: number;
  viewport: 0 | 1;
}

export interface RaceHudSnapshot {
  raceState: "countdown" | "racing" | "finished";
  countdownStage: "idle" | "ready" | "marks" | "go";
  countdownText: string;
  elapsed: number;
  venue: VenueConfig;
  event: EventConfig;
  mode: GameMode;
  difficulty: DifficultyMode;
  p1: {
    phase: SwimmerPhase;
    stroke: StrokeType;
    lap: number;
    totalLaps: number;
    rank: number;
    speed: number;
    oxygen: number;
    stamina: number;
    cheerMeter: number;
    boostActive: boolean;
    combo: number;
    expectedSide: "L" | "R" | "BOTH";
    breastStage: "pull" | "glide" | "kick";
    turnWindowOpen: boolean;
    needsBreath: boolean;
    chargeValue: number;
    underwaterDistance: number;
    distanceMeters: number;
    totalDistanceMeters: number;
    finishTime: number | null;
    reactionTime: number | null;
  };
  p2?: {
    phase: SwimmerPhase;
    stroke: StrokeType;
    lap: number;
    totalLaps: number;
    rank: number;
    cheerMeter: number;
    boostActive: boolean;
    expectedSide: "L" | "R" | "BOTH";
    breastStage: "pull" | "glide" | "kick";
    turnWindowOpen: boolean;
    finishTime: number | null;
  };
  tessaSign: string;
}

export interface RaceResult {
  venueId: string;
  eventId: EventKind;
  mode: GameMode;
  difficulty: DifficultyMode;
  rank: number; // 1..4
  medal: "gold" | "silver" | "bronze" | "none";
  finishTime: number;
  isNewBest: boolean;
  isNewRecord: boolean;
  reactionTime: number;
  jumpLabel: string;
  diveAirDistance: number;
  bestUnderwaterGlide: number;
  rhythmAccuracy: number; // 0..100
  maxCombo: number;
  perfectTurns: number;
  tessaBoostsUsed: number;
  newlyUnlockedStage?: number;
  newlyUnlockedKit?: KitId;
  standings: {
    name: string;
    isPlayer: boolean;
    time: number;
    rank: number;
    capColor: string;
    suitColor: string;
  }[];
  p2Rank?: number;
  p2Time?: number;
}

export interface SaveProgress {
  unlockedStage: number; // 1..8
  unlockAllOverride: boolean;
  selectedKit: KitId;
  difficulty: DifficultyMode;
  soundEnabled: boolean;
  musicEnabled: boolean;
  voicesEnabled: boolean;
  stageMedals: Record<string, "gold" | "silver" | "bronze">; // venueId -> best medal
  bestTimes: Record<string, number>; // `${venueId}:${eventId}` -> seconds
  polaroidsUnlocked: string[]; // venueIds where player medaled
  stats: {
    racesCompleted: number;
    goldMedals: number;
    silverMedals: number;
    bronzeMedals: number;
    bestReaction: number | null;
    longestCombo: number;
    totalTessaBoosts: number;
  };
}
