import {
  EventConfig,
  EventKind,
  GhostFrame,
  KitConfig,
  KitId,
  RivalProfile,
  SaveProgress,
  UpgradeLevels,
  VenueConfig,
} from "./types";

export const POOL_LENGTH_METERS = 50;
export const LANE_WIDTH_METERS = 2.5;
export const NUM_LANES = 6; // 6 crisp Olympic broadcast lanes (Yohan in center Lane 3!)
export const YOHAN_LANE_INDEX = 2; // 0-indexed -> Lane 3 center spotlight!

export const KITS: Record<KitId, KitConfig> = {
  club125: {
    id: "club125",
    name: "12.5 Swim Club",
    subtitle: "Dumaguete 7-Medal Champion Kit",
    badge: "HOME CLUB",
    portraitSrc: "/art/hero-yohan.jpg",
    capColor: "#f8fafc",
    capStripe: "#dc2626",
    goggleColor: "#22d3ee",
    goggleRim: "#0369a1",
    suitPrimary: "#dc2626",
    suitAccent: "#ffffff",
    skinTone: "#e5b084",
    skinShadow: "#bc8157",
    unlockStage: 0,
  },
  dumaguete: {
    id: "dumaguete",
    name: "Dumaguete Blue",
    subtitle: "NIRAAM 2026 100m Butterfly Gold Kit",
    badge: "GOLD FLY",
    portraitSrc: "/art/kit-dumaguete.jpg",
    capColor: "#f8fafc",
    capStripe: "#2563eb",
    goggleColor: "#38bdf8",
    goggleRim: "#1d4ed8",
    suitPrimary: "#1d4ed8",
    suitAccent: "#facc15",
    skinTone: "#e5b084",
    skinShadow: "#bc8157",
    unlockStage: 2,
  },
  nir_palaro: {
    id: "nir_palaro",
    name: "NIR Palarong Kit",
    subtitle: "Negros Island Region Emerald & Gold",
    badge: "NATIONALS",
    portraitSrc: "/art/kit-nir.jpg",
    capColor: "#059669",
    capStripe: "#facc15",
    goggleColor: "#fde047",
    goggleRim: "#047857",
    suitPrimary: "#047857",
    suitAccent: "#fbbf24",
    skinTone: "#e5b084",
    skinShadow: "#bc8157",
    unlockStage: 4,
  },
  space_cat: {
    id: "space_cat",
    name: "Cosmic Space-Cat",
    subtitle: "Yohan's Galaxy-Brain Cat Meme Cap!",
    badge: "SECRET CAP",
    portraitSrc: "/art/kit-spacecat.jpg",
    capColor: "#4ade80",
    capStripe: "#9333ea",
    goggleColor: "#facc15",
    goggleRim: "#6b21a8",
    suitPrimary: "#312e81",
    suitAccent: "#22d3ee",
    skinTone: "#e5b084",
    skinShadow: "#bc8157",
    isSpaceCat: true,
    unlockStage: 6,
  },
};

export const KIT_LIST: KitConfig[] = [
  KITS.club125,
  KITS.dumaguete,
  KITS.nir_palaro,
  KITS.space_cat,
];

export const UPGRADE_INFO: {
  key: keyof UpgradeLevels;
  name: string;
  tagline: string;
  maxLevel: number;
  costs: number[]; // cost to upgrade from lv1->2, 2->3, 3->4, 4->5
  effectLabel: (lv: number) => string;
}[] = [
  {
    key: "suit",
    name: "Hydro-Tech Suit",
    tagline: "Cuts water drag & unlocks laminar speed glow",
    maxLevel: 5,
    costs: [140, 300, 580, 950],
    effectLabel: (lv) => `-${(lv - 1) * 3}% Drag · +${((lv - 1) * 0.06).toFixed(2)} m/s`,
  },
  {
    key: "goggles",
    name: "Pro Hydro-Goggles",
    tagline: "Crisper timing lock-on & wider GREAT margin",
    maxLevel: 5,
    costs: [120, 260, 520, 880],
    effectLabel: (lv) => `+${(lv - 1) * 5}ms GREAT Window · Sharp Turn Cue`,
  },
  {
    key: "lungs",
    name: "Lung VO2 Training",
    tagline: "Ride deep 15m underwater dolphin-kick chains!",
    maxLevel: 5,
    costs: [130, 280, 540, 900],
    effectLabel: (lv) => `+${(lv - 1) * 12}% Max O2 · Faster Breath Recovery`,
  },
  {
    key: "tessaCheer",
    name: "Mom Tessa Mega-Cheer",
    tagline: "Longer golden boost & bigger poolside cheer props!",
    maxLevel: 5,
    costs: [150, 320, 620, 1050],
    effectLabel: (lv) =>
      `${(3.4 + (lv - 1) * 0.5).toFixed(1)}s Boost · ${
        ["Pom-Poms", "Towel Spin", "Gold Megaphone", "Stadium Drum", "Giant Champion Banner"][
          lv - 1
        ]
      }`,
  },
];

export const EVENTS: Record<EventKind, EventConfig> = {
  "50m_free": {
    id: "50m_free",
    name: "50m Freestyle Sprint",
    shortName: "50m FREE",
    distanceMeters: 50,
    laps: 1,
    strokesByLap: ["freestyle"],
    bpm: 128,
    worldRecordTime: 18.2,
    description:
      "Alternating L → R marks on the 128 BPM beat! Spamming triggers Cavitation Stall — hit every mark cleanly!",
  },
  "50m_fly": {
    id: "50m_fly",
    name: "50m Butterfly Dash",
    shortName: "50m FLY",
    distanceMeters: 50,
    laps: 1,
    strokesByLap: ["butterfly"],
    bpm: 122,
    worldRecordTime: 19.0,
    description:
      "Yohan's signature Wings of Speed! Beat 1: DUAL PULL (L+R) → Beat 2: DOLPHIN SNAP!",
  },
  "100m_free": {
    id: "100m_free",
    name: "100m Freestyle",
    shortName: "100m FREE",
    distanceMeters: 100,
    laps: 2,
    strokesByLap: ["freestyle", "freestyle"],
    bpm: 128,
    worldRecordTime: 35.8,
    description:
      "Two roaring 50m laps with a precision Flip-Turn Bullseye & 15m underwater push-off!",
  },
  "100m_fly": {
    id: "100m_fly",
    name: "100m Butterfly",
    shortName: "100m FLY",
    distanceMeters: 100,
    laps: 2,
    strokesByLap: ["butterfly", "butterfly"],
    bpm: 124,
    worldRecordTime: 37.2,
    description:
      "Yohan's NIRAAM 2026 Gold Event! Chain twin-wing butterfly marks + two-hand wall turn!",
  },
  "100m_back": {
    id: "100m_back",
    name: "100m Backstroke",
    shortName: "100m BACK",
    distanceMeters: 100,
    laps: 2,
    strokesByLap: ["backstroke", "backstroke"],
    bpm: 126,
    worldRecordTime: 38.2,
    description:
      "Smooth alternating L → R cadence — count the colorful 5m overhead flags for a blind flip-turn!",
  },
  "100m_breast": {
    id: "100m_breast",
    name: "100m Breaststroke",
    shortName: "100m BREAST",
    distanceMeters: 100,
    laps: 2,
    strokesByLap: ["breaststroke", "breaststroke"],
    bpm: 120,
    worldRecordTime: 39.8,
    description:
      "Ultimate Anti-Spam test: Beat 1 PULL → Beat 2 WHIP KICK → Beat 3 GLIDE (DO NOT PRESS!).",
  },
  "200m_free": {
    id: "200m_free",
    name: "200m Freestyle",
    shortName: "200m FREE",
    distanceMeters: 200,
    laps: 4,
    strokesByLap: ["freestyle", "freestyle", "freestyle", "freestyle"],
    bpm: 130,
    worldRecordTime: 71.0,
    description:
      "Four laps of championship pacing, 3 lightning flip-turns, and a final-lap sprint!",
  },
  "200m_im": {
    id: "200m_im",
    name: "200m Individual Medley",
    shortName: "200m IM",
    distanceMeters: 200,
    laps: 4,
    strokesByLap: ["butterfly", "backstroke", "breaststroke", "freestyle"],
    bpm: 126,
    worldRecordTime: 73.5,
    description:
      "Grand Championship Medley! Master all 4 strokes back-to-back: Fly → Back → Breast → Free!",
  },
};

export const EVENT_LIST: EventConfig[] = [
  EVENTS["50m_free"],
  EVENTS["50m_fly"],
  EVENTS["100m_free"],
  EVENTS["100m_fly"],
  EVENTS["100m_back"],
  EVENTS["100m_breast"],
  EVENTS["200m_free"],
  EVENTS["200m_im"],
];

export const VENUES: VenueConfig[] = [
  {
    id: "dumaguete",
    stage: 1,
    name: 'Dumaguete "12.5" Pool',
    city: "Dumaguete City",
    country: "Philippines",
    flag: "PH",
    imageSrc: "/art/venue-dumaguete.jpg",
    defaultEvent: "50m_free",
    difficulty: 0.78,
    bpm: 124,
    tessaQuote: "Go Yohan! Hit every beat cleanly — show our 12.5 heart!",
    polaroidCaption: "Home Pool Warmup — City of Gentle People!",
    palette: {
      skyTop: "#0ea5e9",
      skyBottom: "#fde68a",
      waterSurface: "#38bdf8",
      waterMid: "#0284c7",
      waterDeep: "#075985",
      ambientGlow: "#fef08a",
      deckTint: "#f5e6d3",
    },
  },
  {
    id: "palaro",
    stage: 2,
    name: "Palarong Pambansa Arena",
    city: "Agusan del Sur",
    country: "Philippines",
    flag: "PH",
    imageSrc: "/art/venue-palaro.jpg",
    defaultEvent: "100m_fly",
    difficulty: 0.84,
    bpm: 124,
    tessaQuote: "Bawi ta, Yohan! Fly like NIRAAM Gold, anak!",
    polaroidCaption: "Palarong Pambansa Pride — Wings of Speed!",
    palette: {
      skyTop: "#0284c7",
      skyBottom: "#7dd3fc",
      waterSurface: "#22d3ee",
      waterMid: "#0891b2",
      waterDeep: "#155e75",
      ambientGlow: "#fde047",
      deckTint: "#f1f5f9",
    },
  },
  {
    id: "singapore",
    stage: 3,
    name: "OCBC Aquatic Centre",
    city: "Singapore",
    country: "Singapore",
    flag: "SG",
    imageSrc: "/art/venue-singapore.jpg",
    defaultEvent: "100m_free",
    difficulty: 0.88,
    bpm: 128,
    tessaQuote: "Smooth streamline, Yohan! Ride that 15m underwater!",
    polaroidCaption: "Singapore Mega-Dome Champion!",
    palette: {
      skyTop: "#0f172a",
      skyBottom: "#1e3a8a",
      waterSurface: "#2dd4bf",
      waterMid: "#0d9488",
      waterDeep: "#115e59",
      ambientGlow: "#38bdf8",
      deckTint: "#e2e8f0",
    },
  },
  {
    id: "barcelona",
    stage: 4,
    name: "Piscina de Montjuïc",
    city: "Barcelona",
    country: "Spain",
    flag: "ES",
    imageSrc: "/art/venue-barcelona.jpg",
    defaultEvent: "100m_back",
    difficulty: 0.91,
    bpm: 126,
    tessaQuote: "Watch the 5m flags against that Barcelona sunset!",
    polaroidCaption: "Golden Sunset Swim over Barcelona!",
    palette: {
      skyTop: "#7c2d12",
      skyBottom: "#fb923c",
      waterSurface: "#38bdf8",
      waterMid: "#0369a1",
      waterDeep: "#0c4a6e",
      ambientGlow: "#fdba74",
      deckTint: "#fef3c7",
    },
  },
  {
    id: "sydney",
    stage: 5,
    name: "Sydney Aquatic Centre",
    city: "Sydney",
    country: "Australia",
    flag: "AU",
    imageSrc: "/art/venue-sydney.jpg",
    defaultEvent: "100m_breast",
    difficulty: 0.94,
    bpm: 120,
    tessaQuote: "Pull, kick, GLIDE! Hold still on glide beat!",
    polaroidCaption: "Sydney Olympic Park — Pure Gold Glide!",
    palette: {
      skyTop: "#0ea5e9",
      skyBottom: "#bae6fd",
      waterSurface: "#06b6d4",
      waterMid: "#0284c7",
      waterDeep: "#075985",
      ambientGlow: "#fef08a",
      deckTint: "#f8fafc",
    },
  },
  {
    id: "tokyo",
    stage: 6,
    name: "Tokyo Aquatics Centre",
    city: "Tokyo",
    country: "Japan",
    flag: "JP",
    imageSrc: "/art/venue-tokyo.jpg",
    defaultEvent: "100m_fly",
    difficulty: 0.97,
    bpm: 126,
    tessaQuote: "Wings of speed in Tokyo! Mom is cheering loudest!",
    polaroidCaption: "Tokyo Night Finals under Sakura Skies!",
    palette: {
      skyTop: "#1e1b4b",
      skyBottom: "#4c1d95",
      waterSurface: "#38bdf8",
      waterMid: "#1d4ed8",
      waterDeep: "#1e3a8a",
      ambientGlow: "#f9a8d4",
      deckTint: "#e2e8f0",
    },
  },
  {
    id: "beijing",
    stage: 7,
    name: 'Beijing "Water Cube"',
    city: "Beijing",
    country: "China",
    flag: "CN",
    imageSrc: "/art/venue-beijing.jpg",
    defaultEvent: "200m_free",
    difficulty: 1.0,
    bpm: 130,
    tessaQuote: "Four laps of pure rhythm! Pace it and rocket home!",
    polaroidCaption: "Electric Night inside the Water Cube!",
    palette: {
      skyTop: "#020617",
      skyBottom: "#0c4a6e",
      waterSurface: "#22d3ee",
      waterMid: "#0284c7",
      waterDeep: "#082f49",
      ambientGlow: "#22d3ee",
      deckTint: "#cbd5e1",
    },
  },
  {
    id: "paris",
    stage: 8,
    name: "Paris Olympic Aquatics",
    city: "Paris",
    country: "France",
    flag: "FR",
    imageSrc: "/art/venue-paris.jpg",
    defaultEvent: "200m_im",
    difficulty: 1.04,
    bpm: 132,
    tessaQuote: "Grand Finals, Yohan! Best swimmer & best son ever!",
    polaroidCaption: "PARIS WORLD CHAMPION — Best Mom Hug!",
    palette: {
      skyTop: "#0f172a",
      skyBottom: "#312e81",
      waterSurface: "#38bdf8",
      waterMid: "#0284c7",
      waterDeep: "#1e3a8a",
      ambientGlow: "#fbbf24",
      deckTint: "#e2e8f0",
    },
  },
];

export const RIVALS: RivalProfile[] = [
  {
    id: "bagz",
    name: "Bagz G.",
    country: "PH",
    archetype: "rocket",
    capColor: "#10b981",
    suitColor: "#047857",
    goggleColor: "#fde047",
    skinTone: "#dca579",
    skinShadow: "#b57d52",
    speedBias: 0.96,
  },
  {
    id: "kenji",
    name: "Kenji T.",
    country: "JP",
    archetype: "submarine",
    capColor: "#f43f5e",
    suitColor: "#1e293b",
    goggleColor: "#38bdf8",
    skinTone: "#f1c7a4",
    skinShadow: "#cda07c",
    speedBias: 1.0,
  },
  {
    id: "leon",
    name: "Léon M.",
    country: "FR",
    archetype: "closer",
    capColor: "#2563eb",
    suitColor: "#1d4ed8",
    goggleColor: "#fbbf24",
    skinTone: "#f3cdb0",
    skinShadow: "#cca182",
    speedBias: 1.02,
  },
  {
    id: "liam",
    name: "Liam W.",
    country: "AU",
    archetype: "metronome",
    capColor: "#facc15",
    suitColor: "#15803d",
    goggleColor: "#22d3ee",
    skinTone: "#f2c8a2",
    skinShadow: "#cb9e77",
    speedBias: 0.99,
  },
  {
    id: "wei",
    name: "Wei L.",
    country: "CN",
    archetype: "submarine",
    capColor: "#ef4444",
    suitColor: "#b91c1c",
    goggleColor: "#facc15",
    skinTone: "#ecc19c",
    skinShadow: "#c49670",
    speedBias: 1.01,
  },
];

export const TESSA_CHEERS = [
  "GO YOHAN! PURE RHYTHM!",
  "WINGS OF SPEED, ANAK!",
  "BAWI TA! STRONG FINISH!",
  "12.5 SWIM CLUB PRIDE!",
  "BEST SWIMMER EVER!",
  "SMOOTH GLIDE, YOHAN!",
  "MOM LOVES YOU!",
];

export const DEFAULT_SAVE: SaveProgress = {
  unlockedStage: 1,
  unlockAllOverride: false,
  selectedKit: "club125",
  difficulty: "arcade",
  cameraMode: "auto",
  ghostEnabled: true,
  pureTimeTrial: false,
  soundEnabled: true,
  musicEnabled: true,
  voicesEnabled: true,
  coins: 150, // starter coins so players can try the Pro Shop early!
  upgrades: {
    suit: 1,
    goggles: 1,
    lungs: 1,
    tessaCheer: 1,
  },
  stageMedals: {},
  stageStars: {},
  bestTimes: {},
  polaroidsUnlocked: [],
  stats: {
    racesCompleted: 0,
    goldMedals: 0,
    silverMedals: 0,
    bronzeMedals: 0,
    bestReaction: null,
    longestCombo: 0,
    totalTessaBoosts: 0,
    zeroMashRaces: 0,
  },
};

const SAVE_VERSION = 2;
const STORAGE_KEY = `yohans_swim_tournament_v${SAVE_VERSION}`;
const GHOST_PREFIX = `yohans_swim_ghost_v${SAVE_VERSION}:`;
// Even the longest event is 200 m with automatic starts and forward drift.
const MAX_RACE_SECONDS = 3600;

function count(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

export function parseProgress(value: unknown): SaveProgress {
  const result: SaveProgress = {
    ...DEFAULT_SAVE, upgrades: { ...DEFAULT_SAVE.upgrades }, stats: { ...DEFAULT_SAVE.stats },
    stageMedals: {}, stageStars: {}, bestTimes: {}, polaroidsUnlocked: [],
  };
  if (!value || typeof value !== "object" || Array.isArray(value)) return result;
  // Original v2 saves used only the storage key to identify the schema.
  if ("version" in value && value.version !== SAVE_VERSION) return result;
  const save = value as Partial<SaveProgress>;
  for (const key of ["unlockAllOverride", "ghostEnabled", "pureTimeTrial", "soundEnabled", "musicEnabled", "voicesEnabled"] as const) {
    if (typeof save[key] === "boolean") result[key] = save[key];
  }
  if (typeof save.selectedKit === "string" && Object.prototype.hasOwnProperty.call(KITS, save.selectedKit)) {
    result.selectedKit = save.selectedKit;
  }
  if (save.difficulty === "pro") result.difficulty = save.difficulty;
  if (save.cameraMode === "iso" || save.cameraMode === "side") result.cameraMode = save.cameraMode;
  result.coins = count(save.coins, DEFAULT_SAVE.coins);
  result.unlockedStage = Math.min(VENUES.length, Math.max(1, count(save.unlockedStage)));
  for (const { key, maxLevel } of UPGRADE_INFO) {
    result.upgrades[key] = Math.min(maxLevel, Math.max(1, count(save.upgrades?.[key])));
  }
  for (const key of Object.keys(result.stats) as (keyof SaveProgress["stats"])[]) {
    if (key !== "bestReaction") result.stats[key] = count(save.stats?.[key]);
  }
  const reaction = save.stats?.bestReaction;
  if (typeof reaction === "number" && reaction >= 0 && reaction <= MAX_RACE_SECONDS) {
    result.stats.bestReaction = reaction;
  }
  for (const { id } of VENUES) {
    const medal = save.stageMedals?.[id];
    if (medal === "gold" || medal === "silver" || medal === "bronze") result.stageMedals[id] = medal;
    const stars = save.stageStars?.[id];
    if (stars !== undefined) result.stageStars[id] = Math.min(3, count(stars));
    if (Array.isArray(save.polaroidsUnlocked) && save.polaroidsUnlocked.includes(id)) {
      result.polaroidsUnlocked.push(id);
    }
    for (const event of EVENT_LIST) {
      const key = `${id}:${event.id}`;
      const time = save.bestTimes?.[key];
      const ticks = typeof time === "number" ? toHundredths(time) : 0;
      if (ticks > 0 && ticks <= MAX_RACE_SECONDS * 100) result.bestTimes[key] = ticks / 100;
    }
  }
  return result;
}

export function loadProgress(): SaveProgress {
  try {
    const raw = typeof window !== "undefined" && window.localStorage.getItem(STORAGE_KEY);
    return parseProgress(raw ? JSON.parse(raw) : null);
  } catch {
    return parseProgress(null);
  }
}

export function saveProgress(progress: SaveProgress): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...progress, version: SAVE_VERSION }));
  } catch {
    // ignore storage errors
  }
}

export function loadGhostReplay(venueId: string, eventId: EventKind): GhostFrame[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${GHOST_PREFIX}${venueId}:${eventId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GhostFrame[];
    if (!Array.isArray(parsed) || parsed.length <= 5 || parsed.length > MAX_RACE_SECONDS * 20) return null;
    const valid = parsed.every((frame, i) =>
      frame && [frame.t, frame.x, frame.z, frame.d].every(Number.isFinite) &&
      frame.t >= 0 && frame.t <= MAX_RACE_SECONDS && Math.abs(frame.z) <= POOL_LENGTH_METERS &&
      (i === 0 || (frame.t > parsed[i - 1].t && frame.d >= parsed[i - 1].d)) &&
      frame.x >= 0 && frame.x <= POOL_LENGTH_METERS &&
      frame.d >= 0 && frame.d <= EVENTS[eventId].distanceMeters &&
      (frame.dir === 1 || frame.dir === -1) &&
      EVENTS[eventId].strokesByLap.includes(frame.stroke) &&
      ["block_ready", "block_charge", "dive_air", "underwater", "swimming", "flip_turn", "finished"].includes(frame.phase)
    );
    return valid ? parsed : null;
  } catch {
    return null;
  }
}

export function saveGhostReplay(
  venueId: string,
  eventId: EventKind,
  frames: GhostFrame[]
): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(
      `${GHOST_PREFIX}${venueId}:${eventId}`,
      JSON.stringify(frames)
    );
    return true;
  } catch {
    return false;
  }
}

export function toHundredths(seconds: number): number {
  const scaled = seconds * 100;
  if (!Number.isFinite(scaled) || scaled < 0 || scaled > Number.MAX_SAFE_INTEGER) return 0;
  // Guard decimal half-hundredths such as 1.005 against binary rounding error.
  return Math.round(scaled + scaled * Number.EPSILON);
}

export function formatSwimTime(seconds: number): string {
  const ticks = toHundredths(seconds);
  const mins = Math.floor(ticks / 6000);
  const secs = Math.floor(ticks / 100) % 60;
  const hundredths = ticks % 100;
  const ss = secs.toString().padStart(2, "0");
  const hh = hundredths.toString().padStart(2, "0");
  return mins > 0 ? `${mins}:${ss}.${hh}` : `${ss}.${hh}`;
}

export function getVenueById(id: string): VenueConfig {
  return VENUES.find((v) => v.id === id) ?? VENUES[0];
}
