import assert from "node:assert/strict";
import { test } from "node:test";
import { formatSwimTime, parseProgress, VENUES } from "../src/game/data";
import { applyRaceResult, buyUpgrade } from "../src/game/progress";
import { rankHeat, scoreRace } from "../src/game/results";
import type { RaceResult } from "../src/game/types";

const empty = {
  totalHits: 0, perfectHits: 0, greatHits: 0, goodHits: 0, cavitationCount: 0,
  maxCombo: 0, perfectTurns: 0, jumpLabel: "NONE" as const,
};

test("clock rounds once, including decimal boundaries and minute carries", () => {
  for (const [input, output] of [
    [0, "00.00"], [1.005, "01.01"], [18.2, "18.20"], [59.994, "59.99"],
    [59.995, "1:00.00"], [120.01, "2:00.01"], [-1, "00.00"], [NaN, "00.00"],
    [Infinity, "00.00"],
  ] as const) assert.equal(formatSwimTime(input), output);
});

test("equal hundredths share places, with stable lane order and unchanged player slots", () => {
  const lanes = [20.004, 20.005, 19.996, 20.014, 20.02].map((finishTime, lane) =>
    ({ finishTime, lane, rank: 0, totalDistanceMeters: 50 }));
  const reversed = [...lanes].reverse();
  const sorted = rankHeat(reversed);
  assert.deepEqual(sorted.map((s) => s.lane), [0, 2, 1, 3, 4]);
  assert.deepEqual(sorted.map((s) => s.rank), [1, 1, 3, 3, 5]);
  assert.equal(reversed[0].lane, 4);
});

test("a recorded touch beats all unfinished lanes, tied distances share live place", () => {
  const lanes = [40, 48, 48, 50].map((totalDistanceMeters, lane) =>
    ({ finishTime: lane === 3 ? 18 : null, lane, rank: 0, totalDistanceMeters }));
  rankHeat(lanes);
  assert.deepEqual(lanes.map((s) => s.rank), [4, 2, 2, 1]);
});

test("medal payouts and podium stars do not grant free accuracy or clean bonuses", () => {
  for (const [rank, medal, coins] of [
    [1, "gold", 220], [2, "silver", 140], [3, "bronze", 95], [4, "none", 50],
  ] as const) {
    const score = scoreRace(empty, rank);
    assert.equal(score.medal, medal);
    assert.equal(score.coinsEarned, coins);
    assert.equal(score.starsEarned, rank <= 3 ? 1 : 0);
    assert.equal(score.rhythmAccuracy, 0);
  }
});

test("weighted accuracy includes misses, and clean rhythm needs six hits and at most one stall", () => {
  const hits = { ...empty, perfectHits: 3, greatHits: 2, totalHits: 6, cavitationCount: 1 };
  assert.equal(scoreRace(hits, 2).rhythmAccuracy, 78);
  assert.equal(scoreRace(hits, 2).starChecks.cleanRhythm, true);
  assert.equal(scoreRace({ ...hits, totalHits: 5 }, 2).starChecks.cleanRhythm, false);
  assert.equal(scoreRace({ ...hits, cavitationCount: 2 }, 2).starChecks.cleanRhythm, false);
  assert.equal(scoreRace({ ...hits, greatHits: 1, goodHits: 1 }, 2).starChecks.cleanRhythm, false);
});

test("gold ace, clean swim and capped combo stack, with ace restricted to first place", () => {
  const hits = { ...empty, perfectHits: 8, totalHits: 8, maxCombo: 20 };
  assert.equal(scoreRace(hits, 1).starsEarned, 3);
  assert.equal(scoreRace(hits, 1).coinsEarned, 400);
  assert.equal(scoreRace(hits, 2).starsEarned, 2);
  assert.equal(scoreRace({ ...empty, perfectTurns: 1 }, 1).starChecks.championAce, true);
  assert.equal(scoreRace({ ...empty, jumpLabel: "PERFECT POP!" }, 1).starChecks.championAce, true);
});

const race: RaceResult = {
  ...scoreRace(empty, 1), venueId: VENUES[0].id, eventId: "50m_free",
  mode: "tour", difficulty: "arcade", finishTime: 20.01, isNewBest: false,
  isNewRecord: false, ghostSaved: false, reactionTime: 0.22, jumpLabel: "NONE",
  diveAirDistance: 3, bestUnderwaterGlide: 10, perfectCount: 0, cavitationCount: 0,
  maxCombo: 0, perfectTurns: 0, tessaBoostsUsed: 0, standings: [],
};

test("a repeat at the same official time never pays PB or star bonuses twice", () => {
  const initial = parseProgress(null);
  const first = applyRaceResult(initial, race);
  assert.equal(first.result.coinsEarned, 220 + 75 + 100);
  assert.equal(first.result.newlyUnlockedStage, 2);
  assert.equal(first.result.newlyUnlockedKit, "dumaguete");
  const again = applyRaceResult(first.updated, { ...race, finishTime: 20.006 });
  assert.equal(again.result.isNewBest, false);
  assert.equal(again.result.coinsEarned, 220);
  assert.equal(again.updated.coins, initial.coins + 395 + 220);
  assert.equal(again.updated.stats.racesCompleted, 2);
  assert.deepEqual(again.updated.polaroidsUnlocked, [race.venueId]);
  assert.deepEqual(initial, parseProgress(null));
});

test("a slower swim retains the strongest medal and stars, and only improved stars pay", () => {
  const first = applyRaceResult(parseProgress(null), race);
  const second = applyRaceResult(first.updated, {
    ...race, ...scoreRace({ ...empty, totalHits: 8, perfectHits: 8 }, 3), finishTime: 22,
  });
  assert.equal(second.result.coinsEarned, 95 + 80 + 100);
  assert.equal(second.updated.stageMedals[race.venueId], "gold");
  const third = applyRaceResult(second.updated, { ...race, finishTime: 19.99 });
  assert.equal(third.result.coinsEarned, 220 + 75);
  assert.equal(third.updated.stageStars[race.venueId], 2);
  assert.equal(third.updated.bestTimes[`${race.venueId}:50m_free`], 19.99);
});

test("only a podium at the current tour stage advances progression", () => {
  for (const result of [
    { ...race, mode: "quick" as const }, { ...race, mode: "versus" as const },
    { ...race, venueId: VENUES[3].id }, { ...race, ...scoreRace(empty, 4) },
  ]) assert.equal(applyRaceResult(parseProgress(null), result).updated.unlockedStage, 1);
  const last = applyRaceResult(parseProgress({ unlockedStage: VENUES.length }), {
    ...race, venueId: VENUES[VENUES.length - 1].id,
  });
  assert.equal(last.result.newlyUnlockedStage, undefined);
});

test("buyUpgrade enforces authoritative tier pricing and blocks double-purchase or max overflow", () => {
  const start = parseProgress({ coins: 400, upgrades: { suit: 1 } });
  const first = buyUpgrade(start, "suit");
  assert.equal(first.purchased, true);
  assert.equal(first.updated.upgrades.suit, 2);
  assert.equal(first.updated.coins, 260); // 400 - 140

  // Lv 2 -> 3 costs 300, so 260 coins cannot buy it even if clicked again rapidly.
  const second = buyUpgrade(first.updated, "suit");
  assert.equal(second.purchased, false);
  assert.equal(second.updated.upgrades.suit, 2);
  assert.equal(second.updated.coins, 260);

  // Maxed upgrade never deducts coins.
  const maxed = parseProgress({ coins: 5000, upgrades: { suit: 5 } });
  const third = buyUpgrade(maxed, "suit");
  assert.equal(third.purchased, false);
  assert.equal(third.updated.coins, 5000);
});

test("saturated counters stay safe through race awards and reload", () => {
  const max = Number.MAX_SAFE_INTEGER;
  const initial = parseProgress({
    coins: max - 1,
    stats: { racesCompleted: max, goldMedals: max, zeroMashRaces: max, totalTessaBoosts: max },
  });
  const { updated } = applyRaceResult(initial, { ...race, tessaBoostsUsed: 2 });
  assert.equal(updated.coins, max);
  assert.equal(updated.stats.goldMedals, max);
  assert.equal(updated.stats.racesCompleted, max);
  assert.equal(updated.stats.zeroMashRaces, max);
  assert.equal(updated.stats.totalTessaBoosts, max);
  assert.deepEqual(parseProgress(updated), updated);
});

test("10,000 seeded six-lane heats preserve official ties, lane order and player slots", () => {
  let seed = 0x98765;
  const next = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 2 ** 32 * n);
  };
  for (let i = 0; i < 10_000; i++) {
    const rows = Array.from({ length: 6 }, (_, lane) => {
      // Generate integer milliseconds so the reference uses exact decimal rounding.
      const ms = 20_000 + next(40);
      const finished = next(3) > 0;
      const distance = next(4);
      return {
        lane, rank: 0, finishTime: finished ? ms / 1000 : null,
        totalDistanceMeters: finished ? 50 : distance,
        order: finished ? Math.floor((ms + 5) / 10) : 3000 - distance,
      };
    });
    for (let j = 5; j > 0; j--) {
      const k = next(j + 1);
      [rows[j], rows[k]] = [rows[k], rows[j]];
    }
    const original = rows.slice();
    const sorted = rankHeat(rows);
    const expected = original.slice().sort((a, b) => a.order - b.order || a.lane - b.lane);
    for (let j = 0; j < 6; j++) {
      assert.equal(rows[j], original[j]);
      assert.equal(sorted[j], expected[j]);
      assert.equal(sorted[j].rank, 1 + expected.findIndex(r => r.order === expected[j].order));
    }
  }
});
