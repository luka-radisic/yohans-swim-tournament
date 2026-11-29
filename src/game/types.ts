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

export type CameraMode = "auto" | "iso" | "side";

export type DiveStyle = "short" | "long";

export type JudgeTier =
  | "PERFECT"
  | "GREAT"
  | "GOOD"
  | "EARLY_MISS"
  | "LATE_MISS"
  | "MASH_CAVITATION"
  | "GLIDE_VIOLATION"
  | "WRONG_ARM";

export type SwimmerPhase =
  | "block_ready"
  | "block_charge"
  | "dive_air"
  | "underwater"
  | "swimming"
  | "flip_turn"
  | "finished";

export interface UpgradeLevels {
  suit: number; // 1..5 reduces surface drag & lifts top speed
  goggles: number; // 1..5 widens GREAT window slightly & adds beat lead-in
  lungs: number; // 1..5 boosts O2 & breath recovery for long 15m dives
  tessaCheer: number; // 1..5 extends Mega-Cheer duration & boosts deck props
}

export interface KitConfig {
  id: KitId;
  name: string;
  subtitle: string;
  badge: string;
  portraitSrc: string;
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
  unlockStage: number;
}

export interface EventConfig {
  id: EventKind;
  name: string;
  shortName: string;
  distanceMeters: number;
  laps: number;
  strokesByLap: StrokeType[];
  bpm: number;
  targetGoldTime: number;
  worldRecordTime: number;
  description: string;
}

export interface VenueConfig {
  id: string;
  stage: number;
  name: string;
  city: string;
  country: string;
  flag: string;
  imageSrc: string;
  defaultEvent: EventKind;
  difficulty: number;
  bpm: number;
  tagline: string;
  tessaQuote: string;
  polaroidCaption: string;
  palette: {
    skyTop: string;
    skyBottom: string;
    waterSurface: string;
    waterMid: string;
    waterDeep: string;
    caustic: string;
    ambientGlow: string;
    deckTint: string;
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
  archetype: "rocket" | "submarine" | "metronome" | "closer";
  capColor: string;
  suitColor: string;
  goggleColor: string;
  skinTone: string;
  skinShadow: string;
  speedBias: number;
  diveSkill: number;
  turnSkill: number;
}

export interface WakeNode {
  x: number; // world meters
  y: number; // lane center meters
  age: number;
  width: number;
  intensity: number;
  cavitation: boolean;
  gold: boolean;
}

export interface GhostFrame {
  t: number; // elapsed seconds
  x: number; // world X meters
  z: number; // vertical meters (0 = surface, negative = underwater, positive = air)
  d: number; // total distance meters
  dir: 1 | -1;
  phase: SwimmerPhase;
  stroke: StrokeType;
}

export interface SwimmerState {
  id: string;
  name: string;
  isPlayer: boolean;
  playerIndex: 0 | 1 | -1;
  lane: number; // 0..5 (Yohan is lane 2/3 center!)
  laneY: number; // world meters Y across pool width
  kit: KitConfig;
  archetype?: RivalProfile["archetype"];

  phase: SwimmerPhase;
  lap: number;
  totalLaps: number;
  direction: 1 | -1;
  xMeters: number; // 0..50
  totalDistanceMeters: number;
  zMeters: number; // +0.75 block, 0 surface, -1.35 deep underwater
  vx: number; // m/s
  vz: number; // m/s

  // Start block POP MARK & Short/Long Jump
  diveStyle: DiveStyle;
  chargeValue: number; // 0..1 oscillating power coil
  chargeDir: 1 | -1;
  isCharging: boolean;
  reactionTime: number | null;
  falseStartLockTimer: number;
  jumpLabel: "NONE" | "FALSE START" | "SHORT KNIFE" | "LONG WHIP" | "PERFECT POP!";
  diveAirDuration: number;
  diveAirTimer: number;
  diveEntryDistance: number;

  // Underwater Dive (Longer vs Shorter + Dolphin Kick Marks + 15m Gate)
  holdingDive: boolean;
  oxygen: number; // 0..100
  maxOxygen: number;
  underwaterDistance: number;
  dolphinKickPhase: number; // 0..1
  dolphinKickSlotConsumed: number;
  dolphinKickCount: number;
  bestUnderwaterGlide: number;
  inBreakoutGate: boolean;

  // Precision Rhythm & Strict Anti-Spam Cavitation Engine
  stroke: StrokeType;
  beatIndex: number;
  beatFrac: number; // 0..1 where 0.5 is exact hit mark!
  lastConsumedBeat: number;
  lastInputTimeSec: number;
  expectedSide: "L" | "R" | "BOTH";
  strokeCycleStep: number; // Butterfly 0=PULL 1=KICK; Breast 0=PULL 1=KICK 2=GLIDE(NO PRESS!)
  holdingLeft: boolean;
  holdingRight: boolean;
  lastLeftTapSec: number;
  lastRightTapSec: number;
  strokeAnimPhase: number;
  strokeSurge: number;
  stamina: number; // 0..100
  lacticWall: boolean;
  strokesSinceBreath: number;
  needsBreath: boolean;

  // Strict Anti-Spam Lockout & Heat
  lockoutTimer: number; // seconds disabled from thrusting
  cavitationTimer: number; // drag spike duration
  cavitationHeat: number; // 0..3 escalates on repeated mashing!
  cavitationCount: number;
  lastJudge: JudgeTier | null;
  lastJudgeDeltaMs: number;
  lastJudgeTimer: number;

  // Combo & Stats
  combo: number;
  maxCombo: number;
  perfectHits: number;
  greatHits: number;
  goodHits: number;
  missHits: number;
  totalHits: number;

  // Flip Turn Bullseye
  turnWindowOpen: boolean;
  turnTriggered: boolean;
  turnQuality: "NONE" | "PERFECT" | "GREAT" | "GOOD" | "CRASH";
  turnTimer: number;
  perfectTurns: number;

  // Mom Tessa Mega-Cheer
  cheerMeter: number; // 0..100
  boostActiveTimer: number;
  boostCount: number;

  // Wake Ribbon Pool
  wake: WakeNode[];
  wakeSampleTimer: number;

  // Finish
  finishTime: number | null;
  rank: number;

  // AI internal timers
  aiReactionDelay: number;
  aiTargetUnderwater: number;
  aiNextKickTimer: number;
}

export type TessaMood =
  | "ready"
  | "jog_cheer"
  | "hype_dance"
  | "super_cheer"
  | "coach_warn"
  | "victory";

export interface TessaState {
  xMeters: number;
  mood: TessaMood;
  animTimer: number;
  signText: string;
  signTimer: number;
  popupText: string;
  popupTimer: number;
  popupTone: "hype" | "warn" | "gold";
  megaphoneWaveTimer: number;
}

export interface Particle3D {
  x: number; // meters
  y: number; // meters
  z: number; // meters
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  kind: "splash" | "bubble" | "spark" | "confetti" | "froth" | "ring";
}

export interface FloatingCallout {
  x: number; // world meters
  y: number;
  z: number;
  text: string;
  subText?: string;
  color: string;
  bgColor: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface RhythmNotePreview {
  id: number;
  offsetBeats: number; // 0 = right on hit gate, positive = upcoming
  kind: "L" | "R" | "BOTH" | "KICK" | "GLIDE" | "BREATH" | "TURN" | "BREAKOUT";
  consumed: boolean;
}

export interface RaceHudSnapshot {
  raceState: "countdown" | "racing" | "photo_finish" | "finished";
  countdownStage: "ready" | "marks" | "go";
  elapsed: number;
  bpm: number;
  venue: VenueConfig;
  event: EventConfig;
  mode: GameMode;
  difficulty: DifficultyMode;
  cameraMode: CameraMode;
  effectiveIsoBlend: number;
  photoFinishActive: boolean;
  ghostDeltaSec: number | null; // negative = AHEAD of PB Ghost!
  p1: {
    phase: SwimmerPhase;
    stroke: StrokeType;
    diveStyle: DiveStyle;
    lap: number;
    totalLaps: number;
    rank: number;
    speed: number;
    oxygen: number;
    stamina: number;
    lacticWall: boolean;
    cheerMeter: number;
    boostActive: boolean;
    combo: number;
    expectedSide: "L" | "R" | "BOTH";
    strokeCycleStep: number;
    turnWindowOpen: boolean;
    inBreakoutGate: boolean;
    needsBreath: boolean;
    chargeValue: number;
    underwaterDistance: number;
    distanceMeters: number;
    totalDistanceMeters: number;
    finishTime: number | null;
    reactionTime: number | null;
    cavitationHeat: number;
    lockoutActive: boolean;
    lastJudge: JudgeTier | null;
    lastJudgeDeltaMs: number;
    beatFrac: number;
    upcomingNotes: RhythmNotePreview[];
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
    turnWindowOpen: boolean;
    cavitationHeat: number;
    lastJudge: JudgeTier | null;
    finishTime: number | null;
  };
  tessa: {
    signText: string;
    popupText: string;
    popupTone: "hype" | "warn" | "gold";
    popupVisible: boolean;
  };
}

export interface RaceResult {
  venueId: string;
  eventId: EventKind;
  mode: GameMode;
  difficulty: DifficultyMode;
  rank: number;
  medal: "gold" | "silver" | "bronze" | "none";
  starsEarned: number; // 0..3
  starChecks: {
    podium: boolean;
    cleanRhythm: boolean;
    championAce: boolean;
  };
  coinsEarned: number;
  finishTime: number;
  isNewBest: boolean;
  isNewRecord: boolean;
  ghostSaved: boolean;
  reactionTime: number;
  jumpLabel: string;
  diveAirDistance: number;
  bestUnderwaterGlide: number;
  rhythmAccuracy: number;
  perfectCount: number;
  cavitationCount: number;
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
    deltaToWinner: number;
  }[];
  ghostFrames?: GhostFrame[];
}

export interface SaveProgress {
  unlockedStage: number;
  unlockAllOverride: boolean;
  selectedKit: KitId;
  difficulty: DifficultyMode;
  cameraMode: CameraMode;
  ghostEnabled: boolean;
  pureTimeTrial: boolean; // ignores gear stat boosts for skill-pure leaderboard
  soundEnabled: boolean;
  musicEnabled: boolean;
  voicesEnabled: boolean;
  coins: number;
  upgrades: UpgradeLevels;
  stageMedals: Record<string, "gold" | "silver" | "bronze">;
  stageStars: Record<string, number>; // venueId -> 0..3
  bestTimes: Record<string, number>; // `${venueId}:${eventId}` -> seconds
  polaroidsUnlocked: string[];
  stats: {
    racesCompleted: number;
    goldMedals: number;
    silverMedals: number;
    bronzeMedals: number;
    bestReaction: number | null;
    longestCombo: number;
    totalTessaBoosts: number;
    zeroMashRaces: number;
  };
}
