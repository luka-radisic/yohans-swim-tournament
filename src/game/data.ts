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
    capText: "12.5",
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
    capText: "DGTE",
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
    capText: "NIR",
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
    capText: "CAT",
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
    effectLabel: (lv) => `-${(lv - 1) * 3}% Drag · +${((lv - 1) * 0.05).toFixed(2)} m/s`,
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
    targetGoldTime: 20.8,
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
    targetGoldTime: 21.6,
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
    targetGoldTime: 40.5,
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
    targetGoldTime: 42.0,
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
    targetGoldTime: 43.0,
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
    targetGoldTime: 44.8,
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
    targetGoldTime: 79.0,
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
    targetGoldTime: 82.0,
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
    tagline: "Where 12 Point 5 Swim Club dreams begin!",
    tessaQuote: "Go Yohan! Hit every beat cleanly — show our 12.5 heart!",
    polaroidCaption: "Home Pool Warmup — City of Gentle People!",
    theme: "dumaguete",
    palette: {
      skyTop: "#0ea5e9",
      skyBottom: "#fde68a",
      waterSurface: "#38bdf8",
      waterMid: "#0284c7",
      waterDeep: "#075985",
      caustic: "#bae6fd",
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
    tagline: "Wings of Speed — Represent Negros Island Region!",
    tessaQuote: "Bawi ta, Yohan! Fly like NIRAAM Gold, anak!",
    polaroidCaption: "Palarong Pambansa Pride — Wings of Speed!",
    theme: "palaro",
    palette: {
      skyTop: "#0284c7",
      skyBottom: "#7dd3fc",
      waterSurface: "#22d3ee",
      waterMid: "#0891b2",
      waterDeep: "#155e75",
      caustic: "#a5f3fc",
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
    tagline: "Under the gleaming Southeast Asian mega-dome!",
    tessaQuote: "Smooth streamline, Yohan! Ride that 15m underwater!",
    polaroidCaption: "Singapore Mega-Dome Champion!",
    theme: "singapore",
    palette: {
      skyTop: "#0f172a",
      skyBottom: "#1e3a8a",
      waterSurface: "#2dd4bf",
      waterMid: "#0d9488",
      waterDeep: "#115e59",
      caustic: "#99f6e4",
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
    tagline: "Hilltop sunset over Sagrada Família & the sea!",
    tessaQuote: "Watch the 5m flags against that Barcelona sunset!",
    polaroidCaption: "Golden Sunset Swim over Barcelona!",
    theme: "barcelona",
    palette: {
      skyTop: "#7c2d12",
      skyBottom: "#fb923c",
      waterSurface: "#38bdf8",
      waterMid: "#0369a1",
      waterDeep: "#0c4a6e",
      caustic: "#fed7aa",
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
    tagline: "Sunlit Olympic timber arches & roaring stands!",
    tessaQuote: "Pull, kick, GLIDE! Hold still on glide beat!",
    polaroidCaption: "Sydney Olympic Park — Pure Gold Glide!",
    theme: "sydney",
    palette: {
      skyTop: "#0ea5e9",
      skyBottom: "#bae6fd",
      waterSurface: "#06b6d4",
      waterMid: "#0284c7",
      waterDeep: "#075985",
      caustic: "#cffafe",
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
    tagline: "Sakura petals & electric night Butterfly Finals!",
    tessaQuote: "Wings of speed in Tokyo! Mom is cheering loudest!",
    polaroidCaption: "Tokyo Night Finals under Sakura Skies!",
    theme: "tokyo",
    palette: {
      skyTop: "#1e1b4b",
      skyBottom: "#4c1d95",
      waterSurface: "#38bdf8",
      waterMid: "#1d4ed8",
      waterDeep: "#1e3a8a",
      caustic: "#93c5fd",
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
    tagline: "Glowing neon soap-bubble walls of Olympic history!",
    tessaQuote: "Four laps of pure rhythm! Pace it and rocket home!",
    polaroidCaption: "Electric Night inside the Water Cube!",
    theme: "beijing",
    palette: {
      skyTop: "#020617",
      skyBottom: "#0c4a6e",
      waterSurface: "#22d3ee",
      waterMid: "#0284c7",
      waterDeep: "#082f49",
      caustic: "#67e8f9",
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
    tagline: "GRAND FINALS! All 4 strokes under the Eiffel Tower!",
    tessaQuote: "Grand Finals, Yohan! Best swimmer & best son ever!",
    polaroidCaption: "PARIS WORLD CHAMPION — Best Mom Hug!",
    theme: "paris",
    palette: {
      skyTop: "#0f172a",
      skyBottom: "#312e81",
      waterSurface: "#38bdf8",
      waterMid: "#0284c7",
      waterDeep: "#1e3a8a",
      caustic: "#fde68a",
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
    diveSkill: 0.92,
    turnSkill: 0.85,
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
    diveSkill: 0.96,
    turnSkill: 0.92,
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
    diveSkill: 0.93,
    turnSkill: 0.94,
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
    diveSkill: 0.89,
    turnSkill: 0.91,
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
    diveSkill: 0.95,
    turnSkill: 0.9,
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

const STORAGE_KEY = "yohans_swim_tournament_v2";
const GHOST_PREFIX = "yohans_swim_ghost_v2:";

export function loadProgress(): SaveProgress {
  if (typeof window === "undefined") return { ...DEFAULT_SAVE };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw) as Partial<SaveProgress>;
    return {
      ...DEFAULT_SAVE,
      ...parsed,
      upgrades: {
        ...DEFAULT_SAVE.upgrades,
        ...(parsed.upgrades ?? {}),
      },
      stageMedals: { ...(parsed.stageMedals ?? {}) },
      stageStars: { ...(parsed.stageStars ?? {}) },
      bestTimes: { ...(parsed.bestTimes ?? {}) },
      polaroidsUnlocked: Array.isArray(parsed.polaroidsUnlocked)
        ? parsed.polaroidsUnlocked
        : [],
      stats: {
        ...DEFAULT_SAVE.stats,
        ...(parsed.stats ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export function saveProgress(progress: SaveProgress): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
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
    return Array.isArray(parsed) && parsed.length > 5 ? parsed : null;
  } catch {
    return null;
  }
}

export function saveGhostReplay(
  venueId: string,
  eventId: EventKind,
  frames: GhostFrame[]
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `${GHOST_PREFIX}${venueId}:${eventId}`,
      JSON.stringify(frames)
    );
  } catch {
    // ignore storage quota
  }
}

export function formatSwimTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const hundredths = Math.floor((clamped - Math.floor(clamped)) * 100);
  const ss = secs.toString().padStart(2, "0");
  const hh = hundredths.toString().padStart(2, "0");
  return mins > 0 ? `${mins}:${ss}.${hh}` : `${ss}.${hh}`;
}

export function getVenueById(id: string): VenueConfig {
  return VENUES.find((v) => v.id === id) ?? VENUES[0];
}
