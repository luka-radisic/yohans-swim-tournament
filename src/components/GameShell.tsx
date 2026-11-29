"use client";

import React, { useCallback, useEffect, useState } from "react";
import { audioEngine } from "@/game/audio";
import {
  DEFAULT_SAVE,
  KIT_LIST,
  VENUES,
  getVenueById,
  loadProgress,
  saveGhostReplay,
  saveProgress,
} from "@/game/data";
import {
  CameraMode,
  EventKind,
  GameMode,
  KitId,
  RaceResult,
  SaveProgress,
  UpgradeLevels,
  VenueConfig,
} from "@/game/types";
import {
  HowToPlayScreen,
  LockerRoomScreen,
  MedalCabinetScreen,
} from "./LockerAndTrophies";
import { PodiumModal } from "./PodiumModal";
import { RaceView } from "./RaceView";
import { TitleScreen } from "./TitleScreen";
import { TourMapScreen } from "./TourMapScreen";

type Screen =
  | "title"
  | "tour"
  | "quick"
  | "versus"
  | "locker"
  | "trophies"
  | "howto"
  | "race"
  | "podium";

const MEDAL_RANK = { bronze: 1, silver: 2, gold: 3 } as const;

export function GameShell() {
  const [screen, setScreen] = useState<Screen>("title");
  const [progress, setProgress] = useState<SaveProgress>(DEFAULT_SAVE);
  const [hydrated, setHydrated] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [activeRace, setActiveRace] = useState<{
    venue: VenueConfig;
    eventId: EventKind;
    mode: GameMode;
  }>({
    venue: VENUES[0],
    eventId: "50m_free",
    mode: "tour",
  });

  const [lastResult, setLastResult] = useState<RaceResult | null>(null);

  useEffect(() => {
    const loaded = loadProgress();
    setProgress(loaded);
    audioEngine.configure({
      soundEnabled: loaded.soundEnabled,
      musicEnabled: loaded.musicEnabled,
      voicesEnabled: loaded.voicesEnabled,
    });
    setHydrated(true);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const updateProgress = useCallback((patch: Partial<SaveProgress>) => {
    setProgress((prev) => {
      const next: SaveProgress = {
        ...prev,
        ...patch,
        upgrades: patch.upgrades ?? prev.upgrades,
        stageMedals: patch.stageMedals ?? prev.stageMedals,
        stageStars: patch.stageStars ?? prev.stageStars,
        bestTimes: patch.bestTimes ?? prev.bestTimes,
        polaroidsUnlocked: patch.polaroidsUnlocked ?? prev.polaroidsUnlocked,
        stats: patch.stats ?? prev.stats,
      };
      saveProgress(next);
      return next;
    });
  }, []);

  const handleBuyUpgrade = useCallback((key: keyof UpgradeLevels, cost: number) => {
    setProgress((prev) => {
      if (prev.coins < cost || prev.upgrades[key] >= 5) return prev;
      const next: SaveProgress = {
        ...prev,
        coins: prev.coins - cost,
        upgrades: {
          ...prev.upgrades,
          [key]: prev.upgrades[key] + 1,
        },
      };
      saveProgress(next);
      return next;
    });
  }, []);

  const toggleFullscreen = useCallback(() => {
    audioEngine.playUiClick();
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const toggleSound = useCallback(() => {
    audioEngine.unlock();
    const next = !progress.soundEnabled;
    audioEngine.configure({ soundEnabled: next, voicesEnabled: next });
    updateProgress({ soundEnabled: next, voicesEnabled: next });
  }, [progress.soundEnabled, updateProgress]);

  const startRace = useCallback(
    (venue: VenueConfig, eventId: EventKind, mode: GameMode) => {
      setActiveRace({ venue, eventId, mode });
      setLastResult(null);
      setScreen("race");
    },
    []
  );

  const handleRaceFinish = useCallback((rawResult: RaceResult) => {
    const venue = getVenueById(rawResult.venueId);
    const bestKey = `${rawResult.venueId}:${rawResult.eventId}`;

    setProgress((prev) => {
      const prevBest = prev.bestTimes[bestKey];
      const isNewBest = prevBest === undefined || rawResult.finishTime < prevBest;
      let ghostSaved = false;
      if (isNewBest && rawResult.ghostFrames && rawResult.ghostFrames.length > 5) {
        saveGhostReplay(rawResult.venueId, rawResult.eventId, rawResult.ghostFrames);
        ghostSaved = true;
      }

      const nextBestTimes = isNewBest
        ? { ...prev.bestTimes, [bestKey]: Number(rawResult.finishTime.toFixed(2)) }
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
        venue.stage >= prev.unlockedStage &&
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
        racesCompleted: prev.stats.racesCompleted + 1,
        goldMedals: prev.stats.goldMedals + (rawResult.medal === "gold" ? 1 : 0),
        silverMedals: prev.stats.silverMedals + (rawResult.medal === "silver" ? 1 : 0),
        bronzeMedals: prev.stats.bronzeMedals + (rawResult.medal === "bronze" ? 1 : 0),
        bestReaction:
          prev.stats.bestReaction === null
            ? rawResult.reactionTime
            : Math.min(prev.stats.bestReaction, rawResult.reactionTime),
        longestCombo: Math.max(prev.stats.longestCombo, rawResult.maxCombo),
        totalTessaBoosts: prev.stats.totalTessaBoosts + rawResult.tessaBoostsUsed,
        zeroMashRaces:
          prev.stats.zeroMashRaces + (rawResult.cavitationCount === 0 ? 1 : 0),
      };

      const updated: SaveProgress = {
        ...prev,
        coins: prev.coins + totalCoinsEarned,
        unlockedStage: nextUnlockedStage,
        stageMedals: nextStageMedals,
        stageStars: nextStageStars,
        bestTimes: nextBestTimes,
        polaroidsUnlocked: nextPolaroids,
        stats: nextStats,
      };
      saveProgress(updated);

      setLastResult({
        ...rawResult,
        coinsEarned: totalCoinsEarned,
        isNewBest,
        ghostSaved,
        newlyUnlockedStage,
        newlyUnlockedKit,
      });
      return updated;
    });

    setScreen("podium");
  }, []);

  if (!hydrated) {
    return (
      <div className="w-full h-dvh bg-slate-950 flex items-center justify-center">
        <div className="font-pixel text-xs text-amber-300 animate-pulse">
          PREPARING OLYMPIC POOL...
        </div>
      </div>
    );
  }

  if (screen === "race") {
    return (
      <RaceView
        venue={activeRace.venue}
        eventId={activeRace.eventId}
        mode={activeRace.mode}
        difficulty={progress.difficulty}
        cameraMode={progress.cameraMode}
        p1KitId={progress.selectedKit}
        p2KitId={progress.selectedKit === "club125" ? "dumaguete" : "club125"}
        upgrades={progress.upgrades}
        pureTimeTrial={progress.pureTimeTrial}
        ghostEnabled={progress.ghostEnabled}
        soundEnabled={progress.soundEnabled}
        isFullscreen={isFullscreen}
        onChangeCameraMode={(m: CameraMode) => updateProgress({ cameraMode: m })}
        onToggleFullscreen={toggleFullscreen}
        onToggleSound={toggleSound}
        onExit={() => {
          audioEngine.setMusic("menu");
          setScreen(activeRace.mode === "tour" ? "tour" : "title");
        }}
        onFinish={handleRaceFinish}
      />
    );
  }

  if (screen === "podium" && lastResult) {
    return (
      <PodiumModal
        result={lastResult}
        kitId={progress.selectedKit}
        onRematch={() => {
          audioEngine.playUiClick();
          startRace(activeRace.venue, activeRace.eventId, activeRace.mode);
        }}
        onNextStage={(nextId) => {
          audioEngine.playUiClick();
          const nextV = getVenueById(nextId);
          startRace(nextV, nextV.defaultEvent, "tour");
        }}
        onOpenShop={() => {
          audioEngine.playUiClick();
          audioEngine.setMusic("menu");
          setScreen("locker");
        }}
        onMenu={() => {
          audioEngine.playUiClick();
          audioEngine.setMusic("menu");
          setScreen(activeRace.mode === "tour" ? "tour" : "title");
        }}
      />
    );
  }

  if (screen === "tour" || screen === "quick" || screen === "versus") {
    return (
      <TourMapScreen
        mode={screen}
        progress={progress}
        onUpdateProgress={updateProgress}
        onBack={() => setScreen("title")}
        onStartRace={startRace}
      />
    );
  }

  if (screen === "locker") {
    return (
      <LockerRoomScreen
        progress={progress}
        onSelectKit={(id) => updateProgress({ selectedKit: id })}
        onBuyUpgrade={handleBuyUpgrade}
        onTogglePureTrial={() =>
          updateProgress({ pureTimeTrial: !progress.pureTimeTrial })
        }
        onBack={() => setScreen("title")}
      />
    );
  }

  if (screen === "trophies") {
    return (
      <MedalCabinetScreen progress={progress} onBack={() => setScreen("title")} />
    );
  }

  if (screen === "howto") {
    return <HowToPlayScreen onBack={() => setScreen("title")} />;
  }

  return (
    <TitleScreen
      progress={progress}
      isFullscreen={isFullscreen}
      onToggleFullscreen={toggleFullscreen}
      onUpdateProgress={updateProgress}
      onOpenTour={() => setScreen("tour")}
      onOpenQuick={() => setScreen("quick")}
      onOpenVersus={() => setScreen("versus")}
      onOpenLocker={() => setScreen("locker")}
      onOpenTrophies={() => setScreen("trophies")}
      onOpenHowTo={() => setScreen("howto")}
    />
  );
}
