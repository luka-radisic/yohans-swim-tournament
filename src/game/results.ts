import { toHundredths } from "./data";
import type { RaceResult, SwimmerState } from "./types";

type Lane = Pick<SwimmerState, "lane" | "finishTime" | "totalDistanceMeters">;

function comparePerformance(a: Lane, b: Lane): number {
  if (a.finishTime === null && b.finishTime === null) {
    return b.totalDistanceMeters - a.totalDistanceMeters;
  }
  if (a.finishTime === null) return 1;
  if (b.finishTime === null) return -1;
  return toHundredths(a.finishTime) - toHundredths(b.finishTime);
}

// Six lanes require only 15 comparisons. Each strictly better performance
// adds one place, so ties share rank without sorting the engine's player slots.
type RankedLane = Lane & { rank: number };

export function updateRanks(swimmers: readonly RankedLane[]): void {
  for (let i = 0; i < swimmers.length; i++) {
    const current = swimmers[i];
    current.rank = 1;
    for (let j = 0; j < i; j++) {
      const previous = swimmers[j];
      const diff = comparePerformance(current, previous);
      if (diff > 0) current.rank++;
      else if (diff < 0) previous.rank++;
    }
  }
}

export function rankHeat<T extends RankedLane>(swimmers: readonly T[]): T[] {
  updateRanks(swimmers);
  return [...swimmers].sort((a, b) => a.rank - b.rank || a.lane - b.lane);
}

export function buildStandings(
  swimmers: readonly SwimmerState[],
  distance: number,
  elapsed: number,
): RaceResult["standings"] {
  const rows = swimmers.map((swimmer) => {
    const remaining = Math.max(0, distance - swimmer.totalDistanceMeters);
    const estimate = elapsed + remaining / Math.max(2.1, swimmer.vx);
    // An uncompleted lane cannot tie or beat a recorded finish.
    const time = swimmer.finishTime === null
      ? Math.max(toHundredths(elapsed) + 1, toHundredths(estimate))
      : toHundredths(swimmer.finishTime);
    return {
      lane: swimmer.lane, totalDistanceMeters: swimmer.totalDistanceMeters,
      finishTime: time / 100, rank: 0, estimated: swimmer.finishTime === null,
      name: swimmer.name, isPlayer: swimmer.isPlayer, kit: swimmer.kit,
    };
  });
  const sorted = rankHeat(rows);
  return sorted.map((swimmer) => ({
    lane: swimmer.lane,
    name: swimmer.name,
    isPlayer: swimmer.isPlayer,
    rank: swimmer.rank,
    time: swimmer.finishTime,
    estimated: swimmer.estimated,
    capColor: swimmer.kit.capColor,
    suitColor: swimmer.kit.suitPrimary,
    deltaToWinner: (toHundredths(swimmer.finishTime) - toHundredths(sorted[0].finishTime)) / 100,
  }));
}

type Performance = Pick<SwimmerState,
  "totalHits" | "perfectHits" | "greatHits" | "goodHits" |
  "cavitationCount" | "maxCombo" | "perfectTurns" | "jumpLabel"
>;

export function scoreRace(p1: Performance, rank: number) {
  const medal: RaceResult["medal"] =
    rank === 1 ? "gold" : rank === 2 ? "silver" : rank === 3 ? "bronze" : "none";
  const points = p1.perfectHits * 100 + p1.greatHits * 85 + p1.goodHits * 50;
  const rhythmAccuracy = p1.totalHits > 0 ? Math.min(100, Math.round(points / p1.totalHits)) : 0;
  const podium = medal !== "none";
  const cleanRhythm = p1.totalHits >= 6 && rhythmAccuracy >= 78 && p1.cavitationCount <= 1;
  const championAce = rank === 1 &&
    (p1.maxCombo >= 8 || p1.perfectTurns >= 1 || p1.jumpLabel === "PERFECT POP!");
  const starChecks = { podium, cleanRhythm, championAce };
  const base = { gold: 220, silver: 140, bronze: 95, none: 50 }[medal];
  const cleanBonus = p1.totalHits >= 6 && p1.cavitationCount === 0 ? 80 : 0;
  return {
    rank, medal, starChecks, rhythmAccuracy,
    starsEarned: Number(podium) + Number(cleanRhythm) + Number(championAce),
    coinsEarned: base + cleanBonus + Math.min(100, p1.maxCombo * 6),
  };
}
