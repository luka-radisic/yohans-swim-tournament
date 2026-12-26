import { getVenueById, KIT_LIST, toHundredths, UPGRADE_INFO, VENUES } from "./data";
import type { KitId, RaceResult, SaveProgress, UpgradeLevels } from "./types";

const MEDAL_RANK = { bronze: 1, silver: 2, gold: 3 } as const;

export function buyUpgrade(prev: SaveProgress, key: keyof UpgradeLevels): {
  updated: SaveProgress;
  purchased: boolean;
} {
  const info = UPGRADE_INFO.find((item) => item.key === key);
  if (!info) return { updated: prev, purchased: false };
  const level = prev.upgrades[key];
  if (level >= info.maxLevel) return { updated: prev, purchased: false };
  const cost = info.costs[level - 1];
  if (cost === undefined || prev.coins < cost) return { updated: prev, purchased: false };
  return {
    purchased: true,
    updated: {
      ...prev,
      coins: prev.coins - cost,
      upgrades: {
        ...prev.upgrades,
        [key]: level + 1,
      },
    },
  };
}

// Keep even a saturated imported counter safe to save and reload after an award.
function addCount(current: number, earned: number): number {
  return Math.min(Number.MAX_SAFE_INTEGER, current + earned);
}

export function applyRaceResult(prev: SaveProgress, rawResult: RaceResult) {
  const venue = getVenueById(rawResult.venueId);
  const bestKey = `${rawResult.venueId}:${rawResult.eventId}`;
  const prevBest = prev.bestTimes[bestKey];
  const finishTime = toHundredths(rawResult.finishTime) / 100;
  const isNewBest = prevBest === undefined || finishTime < prevBest;

  const nextBestTimes = isNewBest
    ? { ...prev.bestTimes, [bestKey]: finishTime }
    : prev.bestTimes;

  const nextStageMedals = { ...prev.stageMedals };
  if (rawResult.medal !== "none") {
    const existing = nextStageMedals[venue.id];
    if (!existing || MEDAL_RANK[rawResult.medal] > MEDAL_RANK[existing]) {
      nextStageMedals[venue.id] = rawResult.medal;
    }
  }

  const prevStars = prev.stageStars[venue.id] ?? 0;
  const newStarsGain = Math.max(0, rawResult.starsEarned - prevStars);
  const nextStageStars = {
    ...prev.stageStars,
    [venue.id]: Math.max(prevStars, rawResult.starsEarned),
  };

  const nextPolaroids =
    rawResult.medal !== "none" && !prev.polaroidsUnlocked.includes(venue.id)
      ? [...prev.polaroidsUnlocked, venue.id]
      : prev.polaroidsUnlocked;

  let nextUnlockedStage = prev.unlockedStage;
  let newlyUnlockedStage: number | undefined;
  if (
    rawResult.mode === "tour" &&
    rawResult.medal !== "none" &&
    venue.stage === prev.unlockedStage &&
    venue.stage < VENUES.length
  ) {
    nextUnlockedStage = venue.stage + 1;
    newlyUnlockedStage = nextUnlockedStage;
  }

  let newlyUnlockedKit: KitId | undefined;
  if (newlyUnlockedStage) {
    const uk = KIT_LIST.find((k) => k.unlockStage === newlyUnlockedStage);
    if (uk) newlyUnlockedKit = uk.id;
  }

  const totalCoinsEarned =
    rawResult.coinsEarned + (isNewBest ? 75 : 0) + newStarsGain * 100;

  const nextStats = {
    racesCompleted: addCount(prev.stats.racesCompleted, 1),
    goldMedals: addCount(prev.stats.goldMedals, rawResult.medal === "gold" ? 1 : 0),
    silverMedals: addCount(prev.stats.silverMedals, rawResult.medal === "silver" ? 1 : 0),
    bronzeMedals: addCount(prev.stats.bronzeMedals, rawResult.medal === "bronze" ? 1 : 0),
    bestReaction:
      prev.stats.bestReaction === null
        ? rawResult.reactionTime
        : Math.min(prev.stats.bestReaction, rawResult.reactionTime),
    longestCombo: Math.max(prev.stats.longestCombo, rawResult.maxCombo),
    totalTessaBoosts: addCount(prev.stats.totalTessaBoosts, rawResult.tessaBoostsUsed),
    zeroMashRaces: addCount(prev.stats.zeroMashRaces, rawResult.cavitationCount === 0 ? 1 : 0),
  };

  const updated: SaveProgress = {
    ...prev,
    coins: addCount(prev.coins, totalCoinsEarned),
    unlockedStage: nextUnlockedStage,
    stageMedals: nextStageMedals,
    stageStars: nextStageStars,
    bestTimes: nextBestTimes,
    polaroidsUnlocked: nextPolaroids,
    stats: nextStats,
  };

  const result: RaceResult = {
    ...rawResult,
    finishTime,
    coinsEarned: totalCoinsEarned,
    isNewBest,
    ghostSaved: false,
    newlyUnlockedStage,
    newlyUnlockedKit,
  };
  return { updated, result };
}
