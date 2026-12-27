"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { applyRaceResult, buyUpgrade } from "@/game/progress";
import { audioEngine } from "@/game/audio";
import {
  DEFAULT_SAVE,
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

export function GameShell() {
  const [screen, setScreen] = useState<Screen>("title");
  const [progress, setProgress] = useState<SaveProgress>(DEFAULT_SAVE);
  const persisted = useRef(DEFAULT_SAVE);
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
    persisted.current = loaded;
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

  // Persist committed changes once, outside React's replayable state updaters.
  useEffect(() => {
    if (!hydrated || persisted.current === progress) return;
    saveProgress(progress);
    persisted.current = progress;
  }, [hydrated, progress]);

  const updateProgress = useCallback((patch: Partial<SaveProgress>) => {
    setProgress((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleBuyUpgrade = useCallback((key: keyof UpgradeLevels) => {
    setProgress((prev) => buyUpgrade(prev, key).updated);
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
    const { updated, result } = applyRaceResult(progress, rawResult);
    saveProgress(updated);
    persisted.current = updated;
    if (result.isNewBest && result.ghostFrames && result.ghostFrames.length > 5) {
      result.ghostSaved = saveGhostReplay(result.venueId, result.eventId, result.ghostFrames);
    }
    setProgress(updated);
    setLastResult({ ...result, ghostFrames: undefined });
    setScreen("podium");
  }, [progress]);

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
