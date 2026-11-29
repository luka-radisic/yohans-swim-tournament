"use client";

import React, { useCallback, useEffect, useState } from "react";
import { audioEngine } from "@/game/audio";
import {
  DEFAULT_SAVE,
  KIT_LIST,
  VENUES,
  getVenueById,
  loadProgress,
  saveProgress,
} from "@/game/data";
import {
  EventKind,
  GameMode,
  KitId,
  RaceResult,
  SaveProgress,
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

  // Hydrate saved career & register offline PWA service worker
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

    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const updateProgress = useCallback((patch: Partial<SaveProgress>) => {
    setProgress((prev) => {
      const next: SaveProgress = {
        ...prev,
        ...patch,
        stageMedals: patch.stageMedals ?? prev.stageMedals,
        bestTimes: patch.bestTimes ?? prev.bestTimes,
        polaroidsUnlocked: patch.polaroidsUnlocked ?? prev.polaroidsUnlocked,
        stats: patch.stats ?? prev.stats,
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

  const handleRaceFinish = useCallback(
    (rawResult: RaceResult) => {
      const venue = getVenueById(rawResult.venueId);
      const bestKey = `${rawResult.venueId}:${rawResult.eventId}`;

      setProgress((prev) => {
        const prevBest = prev.bestTimes[bestKey];
        const isNewBest = prevBest === undefined || rawResult.finishTime < prevBest;
        const nextBestTimes = isNewBest
          ? { ...prev.bestTimes, [bestKey]: Number(rawResult.finishTime.toFixed(2)) }
          : prev.bestTimes;

        const nextStageMedals = { ...prev.stageMedals };
        if (rawResult.medal !== "none") {
          const existing = nextStageMedals[venue.id];
          if (
            !existing ||
            MEDAL_RANK[rawResult.medal] > MEDAL_RANK[existing]
          ) {
            nextStageMedals[venue.id] = rawResult.medal;
          }
        }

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

        // Check if a new Kit was unlocked by reaching this stage!
        let newlyUnlockedKit: KitId | undefined;
        if (newlyUnlockedStage) {
          const unlockedKit = KIT_LIST.find(
            (k) => k.unlockStage === newlyUnlockedStage
          );
          if (unlockedKit) newlyUnlockedKit = unlockedKit.id;
        }

        const nextStats = {
          racesCompleted: prev.stats.racesCompleted + 1,
          goldMedals:
            prev.stats.goldMedals + (rawResult.medal === "gold" ? 1 : 0),
          silverMedals:
            prev.stats.silverMedals + (rawResult.medal === "silver" ? 1 : 0),
          bronzeMedals:
            prev.stats.bronzeMedals + (rawResult.medal === "bronze" ? 1 : 0),
          bestReaction:
            prev.stats.bestReaction === null
              ? rawResult.reactionTime
              : Math.min(prev.stats.bestReaction, rawResult.reactionTime),
          longestCombo: Math.max(prev.stats.longestCombo, rawResult.maxCombo),
          totalTessaBoosts:
            prev.stats.totalTessaBoosts + rawResult.tessaBoostsUsed,
        };

        const updated: SaveProgress = {
          ...prev,
          unlockedStage: nextUnlockedStage,
          stageMedals: nextStageMedals,
          bestTimes: nextBestTimes,
          polaroidsUnlocked: nextPolaroids,
          stats: nextStats,
        };
        saveProgress(updated);

        setLastResult({
          ...rawResult,
          isNewBest,
          newlyUnlockedStage,
          newlyUnlockedKit,
        });
        return updated;
      });

      setScreen("podium");
    },
    []
  );

  if (!hydrated) {
    return (
      <div className="w-full h-dvh bg-slate-950 flex items-center justify-center">
        <div className="font-pixel text-xs text-amber-300 animate-pulse">
          LOADING POOL...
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
        p1KitId={progress.selectedKit}
        p2KitId={progress.selectedKit === "club125" ? "dumaguete" : "club125"}
        soundEnabled={progress.soundEnabled}
        isFullscreen={isFullscreen}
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
        onBack={() => setScreen("title")}
      />
    );
  }

  if (screen === "trophies") {
    return (
      <MedalCabinetScreen
        progress={progress}
        onBack={() => setScreen("title")}
      />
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
