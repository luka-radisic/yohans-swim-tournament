"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  Flame,
  Lock,
  Medal,
  Play,
  Sparkles,
  Unlock,
} from "lucide-react";
import { audioEngine } from "@/game/audio";
import { EVENT_LIST, EVENTS, VENUES, formatSwimTime } from "@/game/data";
import {
  DifficultyMode,
  EventKind,
  GameMode,
  SaveProgress,
  VenueConfig,
} from "@/game/types";
import { VenuePixelThumbnail } from "./PixelPortraits";

interface TourMapScreenProps {
  mode: GameMode;
  progress: SaveProgress;
  onUpdateProgress: (patch: Partial<SaveProgress>) => void;
  onBack: () => void;
  onStartRace: (venue: VenueConfig, eventId: EventKind, mode: GameMode) => void;
}

export function TourMapScreen({
  mode,
  progress,
  onUpdateProgress,
  onBack,
  onStartRace,
}: TourMapScreenProps) {
  const [selectedVenueId, setSelectedVenueId] = useState<string>(
    VENUES[Math.min(progress.unlockedStage - 1, VENUES.length - 1)]?.id ?? VENUES[0].id
  );
  const [selectedEvent, setSelectedEvent] = useState<EventKind>(
    VENUES[Math.min(progress.unlockedStage - 1, VENUES.length - 1)]?.defaultEvent ?? "50m_free"
  );

  const activeVenue = VENUES.find((v) => v.id === selectedVenueId) ?? VENUES[0];
  const effectiveEventId: EventKind =
    mode === "tour" ? activeVenue.defaultEvent : selectedEvent;
  const effectiveEvent = EVENTS[effectiveEventId];

  const isVenueUnlocked = (v: VenueConfig) =>
    mode !== "tour" ||
    progress.unlockAllOverride ||
    v.stage <= progress.unlockedStage;

  const setDifficulty = (d: DifficultyMode) => {
    audioEngine.playUiClick();
    onUpdateProgress({ difficulty: d });
  };

  return (
    <div className="w-full h-dvh bg-gradient-to-b from-slate-950 via-sky-950 to-slate-950 flex flex-col overflow-hidden">
      {/* HEADER */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-2.5 bg-slate-950/90 border-b-2 border-sky-500/40">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => {
              audioEngine.playUiClick();
              onBack();
            }}
            className="arcade-btn px-3 py-2 rounded-lg bg-slate-800 text-white font-pixel text-[9px] flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> BACK
          </button>
          <div>
            <h1 className="font-pixel text-xs sm:text-sm text-amber-300">
              {mode === "tour"
                ? "WORLD POOL TOUR (8 VENUES)"
                : mode === "versus"
                  ? "2-PLAYER SPLIT-SCREEN RACE"
                  : "QUICK SWIM SELECT"}
            </h1>
            <p className="text-xs text-sky-300 font-semibold">
              {mode === "tour"
                ? "Win a medal at each pool to advance from Dumaguete to Paris!"
                : "Pick any world-famous pool and any stroke event!"}
            </p>
          </div>
        </div>

        {/* DIFFICULTY & UNLOCK ALL CONTROLS */}
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg overflow-hidden border-2 border-slate-700 bg-slate-900">
            <button
              onClick={() => setDifficulty("arcade")}
              className={`px-2.5 py-1.5 font-pixel text-[8px] ${
                progress.difficulty === "arcade"
                  ? "bg-emerald-400 text-slate-950"
                  : "text-slate-400"
              }`}
            >
              ARCADE
            </button>
            <button
              onClick={() => setDifficulty("pro")}
              className={`px-2.5 py-1.5 font-pixel text-[8px] flex items-center gap-1 ${
                progress.difficulty === "pro"
                  ? "bg-amber-400 text-slate-950"
                  : "text-slate-400"
              }`}
            >
              <Flame className="w-3 h-3" /> PRO
            </button>
          </div>

          {mode === "tour" && (
            <button
              onClick={() => {
                audioEngine.playUiClick();
                onUpdateProgress({
                  unlockAllOverride: !progress.unlockAllOverride,
                });
              }}
              className={`px-2.5 py-1.5 rounded-lg border-2 font-pixel text-[8px] flex items-center gap-1 ${
                progress.unlockAllOverride
                  ? "bg-amber-400/20 border-amber-400 text-amber-300"
                  : "bg-slate-900 border-slate-700 text-slate-400"
              }`}
            >
              {progress.unlockAllOverride ? (
                <Unlock className="w-3 h-3" />
              ) : (
                <Lock className="w-3 h-3" />
              )}
              ALL POOLS
            </button>
          )}
        </div>
      </header>

      {/* BODY: 8 POOL GRID */}
      <main className="flex-1 min-h-0 overflow-y-auto arcade-scroll p-3 sm:p-5">
        <div className="max-w-6xl mx-auto space-y-4">
          {/* EVENT PICKER (for Quick Race & 2P Versus!) */}
          {mode !== "tour" && (
            <div className="pixel-card rounded-xl p-3">
              <div className="font-pixel text-[9px] text-sky-300 mb-2">
                CHOOSE SWIM EVENT &amp; STROKE
              </div>
              <div className="flex flex-wrap gap-1.5">
                {EVENT_LIST.map((ev) => (
                  <button
                    key={ev.id}
                    onClick={() => {
                      audioEngine.playUiClick();
                      setSelectedEvent(ev.id);
                    }}
                    className={`px-3 py-1.5 rounded-lg border-2 font-pixel text-[8px] sm:text-[9px] transition ${
                      selectedEvent === ev.id
                        ? "bg-amber-400 border-yellow-100 text-slate-950"
                        : "bg-slate-900 border-slate-700 text-sky-200 hover:border-sky-400"
                    }`}
                  >
                    {ev.shortName}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 8 WORLD-FAMOUS POOLS CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {VENUES.map((venue) => {
              const unlocked = isVenueUnlocked(venue);
              const isSelected = venue.id === activeVenue.id;
              const medal = progress.stageMedals[venue.id];
              const bestKey = `${venue.id}:${
                mode === "tour" ? venue.defaultEvent : selectedEvent
              }`;
              const best = progress.bestTimes[bestKey];

              return (
                <button
                  key={venue.id}
                  disabled={!unlocked}
                  onClick={() => {
                    audioEngine.playUiClick();
                    setSelectedVenueId(venue.id);
                    if (mode === "tour") setSelectedEvent(venue.defaultEvent);
                  }}
                  className={`text-left rounded-xl p-2.5 border-2 transition flex flex-col gap-2 relative ${
                    !unlocked
                      ? "bg-slate-950/80 border-slate-800 opacity-55 cursor-not-allowed"
                      : isSelected
                        ? "bg-slate-900 border-amber-400 ring-2 ring-amber-300/60 shadow-xl"
                        : "bg-slate-900/80 border-slate-700 hover:border-sky-400"
                  }`}
                >
                  <div className="relative">
                    <VenuePixelThumbnail venue={venue} className="w-full h-24 object-cover" />
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/90 border border-sky-400 font-pixel text-[8px] text-amber-300">
                      STG {venue.stage} · {venue.flag}
                    </span>
                    {!unlocked && (
                      <div className="absolute inset-0 bg-slate-950/65 flex items-center justify-center rounded-sm">
                        <Lock className="w-6 h-6 text-slate-400" />
                      </div>
                    )}
                    {medal && (
                      <span
                        className={`absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded font-pixel text-[7px] flex items-center gap-0.5 ${
                          medal === "gold"
                            ? "bg-amber-400 text-slate-950"
                            : medal === "silver"
                              ? "bg-slate-200 text-slate-950"
                              : "bg-orange-500 text-white"
                        }`}
                      >
                        <Medal className="w-3 h-3" /> {medal.toUpperCase()}
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="font-pixel text-[9px] text-white leading-snug">
                      {venue.name}
                    </div>
                    <div className="text-[11px] text-sky-300 font-semibold">
                      {venue.city}, {venue.country}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] font-bold">
                      <span className="text-emerald-300">
                        {EVENTS[venue.defaultEvent].shortName}
                      </span>
                      {best ? (
                        <span className="text-amber-300 font-pixel text-[8px]">
                          PB {formatSwimTime(best)}s
                        </span>
                      ) : (
                        <span className="text-slate-500 text-[10px]">
                          {unlocked ? "READY" : "LOCKED"}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </main>

      {/* STICKY SELECTED POOL LAUNCH FOOTER */}
      <footer className="shrink-0 bg-slate-950/95 border-t-2 border-amber-400/60 px-3 sm:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="min-w-0 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="font-pixel text-xs text-amber-300">
                {activeVenue.name}
              </span>
              <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400 text-sky-200 font-pixel text-[8px]">
                {effectiveEvent.name}
              </span>
              <span className="text-xs text-rose-300 font-bold flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> &ldquo;{activeVenue.tessaQuote}&rdquo;
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">{effectiveEvent.description}</p>
          </div>

          <button
            onClick={() => {
              audioEngine.unlock();
              audioEngine.playUiClick();
              onStartRace(activeVenue, effectiveEventId, mode);
            }}
            className="arcade-btn shrink-0 px-7 py-3.5 rounded-xl bg-gradient-to-b from-emerald-300 via-emerald-400 to-teal-500 text-slate-950 font-pixel text-xs flex items-center gap-2.5"
          >
            <Play className="w-5 h-5 fill-slate-950" />
            DIVE IN &amp; SWIM!
          </button>
        </div>
      </footer>
    </div>
  );
}
