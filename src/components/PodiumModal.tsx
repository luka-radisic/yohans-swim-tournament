"use client";

import React from "react";
import {
  ArrowRight,
  Award,
  Heart,
  Home,
  RotateCcw,
  Sparkles,
  Trophy,
} from "lucide-react";
import { EVENTS, KITS, VENUES, formatSwimTime, getVenueById } from "@/game/data";
import { KitId, RaceResult } from "@/game/types";
import { TessaPixelPortrait, YohanPixelPortrait } from "./PixelPortraits";

interface PodiumModalProps {
  result: RaceResult;
  kitId: KitId;
  onRematch: () => void;
  onNextStage: (nextVenueId: string) => void;
  onMenu: () => void;
}

export function PodiumModal({
  result,
  kitId,
  onRematch,
  onNextStage,
  onMenu,
}: PodiumModalProps) {
  const venue = getVenueById(result.venueId);
  const event = EVENTS[result.eventId];
  const kit = KITS[kitId];
  const nextVenue = VENUES.find((v) => v.stage === venue.stage + 1);

  const medalStyles = {
    gold: {
      title: "GOLD MEDAL CHAMPION!",
      badge: "bg-gradient-to-b from-yellow-300 to-amber-500 text-slate-950 border-yellow-100",
      tessaLine: "That's my champion! Wings of Speed, Yohan! Mom is SO proud of you!",
    },
    silver: {
      title: "SILVER MEDALIST!",
      badge: "bg-gradient-to-b from-slate-200 to-slate-400 text-slate-950 border-white",
      tessaLine: "Amazing swim, Yohan! So close to gold — Bawi ta next heat, anak!",
    },
    bronze: {
      title: "BRONZE MEDALIST!",
      badge: "bg-gradient-to-b from-amber-500 to-orange-700 text-white border-amber-300",
      tessaLine: "Podium finish!! Way to push through the final lap, Yohan!",
    },
    none: {
      title: "GREAT EFFORT, YOHAN!",
      badge: "bg-sky-600 text-white border-sky-300",
      tessaLine: "Hindi dito nagtatapos! Bawi ta sa sunod — Mom loves you always!",
    },
  }[result.medal];

  return (
    <div className="w-full h-dvh bg-gradient-to-b from-slate-950 via-sky-950 to-slate-950 overflow-y-auto arcade-scroll p-3 sm:p-5 flex items-center justify-center">
      <div className="pixel-card-gold rounded-2xl w-full max-w-4xl p-4 sm:p-6 space-y-4">
        {/* TOP VICTORY BANNER */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-b-2 border-slate-700/80 pb-3.5">
          <div className="flex items-center gap-3">
            <YohanPixelPortrait kit={kit} className="w-16 h-16 sm:w-20 sm:h-20 shrink-0" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2.5 py-1 rounded border-2 font-pixel text-[9px] sm:text-[11px] ${medalStyles.badge}`}
                >
                  #{result.rank} · {medalStyles.title}
                </span>
                {result.isNewBest && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 font-pixel text-[8px]">
                    NEW PB!
                  </span>
                )}
                {result.isNewRecord && (
                  <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-pixel text-[8px]">
                    WORLD RECORD!
                  </span>
                )}
              </div>
              <h2 className="font-pixel text-sm sm:text-base text-white mt-1.5">
                {venue.name} — {event.shortName}
              </h2>
              <p className="text-xs sm:text-sm text-sky-300 font-semibold">
                Final Time:{" "}
                <span className="font-pixel text-amber-300 text-sm">
                  {formatSwimTime(result.finishTime)}s
                </span>{" "}
                · Reaction: {result.reactionTime.toFixed(2)}s ({result.jumpLabel})
              </p>
            </div>
          </div>

          {/* UNLOCK CALLOUTS */}
          {(result.newlyUnlockedStage || result.newlyUnlockedKit) && (
            <div className="flex flex-col gap-1.5 shrink-0">
              {result.newlyUnlockedStage && (
                <div className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border-2 border-emerald-400 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-300" />
                  <span className="font-pixel text-[8px] text-emerald-200">
                    STAGE {result.newlyUnlockedStage} UNLOCKED!
                  </span>
                </div>
              )}
              {result.newlyUnlockedKit && (
                <div className="px-3 py-1.5 rounded-lg bg-amber-500/20 border-2 border-amber-400 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-amber-300" />
                  <span className="font-pixel text-[8px] text-amber-200">
                    NEW KIT: {KITS[result.newlyUnlockedKit].name.toUpperCase()}!
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* MIDDLE GRID: STANDINGS + TELEMETRY + MOM TESSA BEST MOM POLAROID! */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* LEFT: SCOREBOARD + SWIM TELEMETRY */}
          <div className="space-y-3">
            <div className="bg-slate-900/90 border-2 border-slate-700 rounded-xl p-3">
              <div className="flex items-center gap-1.5 mb-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span className="font-pixel text-[10px] text-sky-300">
                  OFFICIAL RESULTS
                </span>
              </div>
              <div className="space-y-1.5">
                {result.standings.map((row) => (
                  <div
                    key={`${row.rank}-${row.name}`}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold ${
                      row.isPlayer
                        ? "bg-amber-400/20 border border-amber-400 text-amber-200"
                        : "bg-slate-800/70 text-slate-200"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-pixel text-[10px] w-6 text-amber-300">
                        #{row.rank}
                      </span>
                      <span
                        className="w-3 h-3 rounded-full border border-white/60 inline-block"
                        style={{ backgroundColor: row.capColor }}
                      />
                      <span>{row.name}</span>
                    </div>
                    <span className="font-pixel text-[10px] tabular-nums">
                      {formatSwimTime(row.time)}s
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* SWIM MECHANICS STATS */}
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-2 gap-2">
              <StatTile label="JUMP ENTRY" value={`${result.diveAirDistance.toFixed(1)}m`} />
              <StatTile
                label="BEST UNDERWATER"
                value={`${result.bestUnderwaterGlide.toFixed(1)}m`}
              />
              <StatTile label="STROKE RHYTHM" value={`${result.rhythmAccuracy}%`} />
              <StatTile
                label="MAX FLOW / TURNS"
                value={`x${result.maxCombo} / ${result.perfectTurns}`}
              />
            </div>
          </div>

          {/* RIGHT: MOM TESSA "BEST MOM & #1 FAN" POLAROID CARD! */}
          <div className="bg-gradient-to-br from-rose-950/90 via-slate-900 to-amber-950/80 border-2 border-rose-400 rounded-xl p-3.5 flex flex-col justify-between gap-3 shadow-lg">
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-1 rounded-full bg-rose-500 text-white font-pixel text-[8px] flex items-center gap-1">
                <Heart className="w-3 h-3 fill-amber-300 text-amber-300" />
                BEST MOM & #1 CHEERLEADER
              </span>
              <span className="text-[11px] font-bold text-amber-300">
                Boosts: {result.tessaBoostsUsed}
              </span>
            </div>

            {/* Pixel Polaroid Snapshot! */}
            <div className="bg-amber-50 text-slate-900 rounded-lg p-2.5 shadow-xl border-2 border-amber-200">
              <div className="bg-gradient-to-r from-sky-900 via-blue-900 to-rose-900 rounded p-2.5 flex items-center justify-center gap-4">
                <div className="text-center">
                  <YohanPixelPortrait kit={kit} className="w-16 h-16 mx-auto" />
                  <div className="font-pixel text-[7px] text-amber-300 mt-1">
                    YOHAN
                  </div>
                </div>
                <Heart className="w-7 h-7 text-rose-400 fill-rose-400 animate-pulse shrink-0" />
                <div className="text-center">
                  <TessaPixelPortrait className="w-16 h-16 mx-auto" />
                  <div className="font-pixel text-[7px] text-rose-200 mt-1">
                    MOM TESSA
                  </div>
                </div>
              </div>
              <div className="mt-2 text-center font-bold text-xs text-slate-800">
                {venue.polaroidCaption}
              </div>
            </div>

            <p className="text-xs sm:text-sm text-rose-100 italic bg-slate-950/60 rounded-lg p-2.5 border border-rose-500/40">
              &ldquo;{medalStyles.tessaLine}&rdquo; — <strong className="text-amber-300">Mom Tessa</strong>
            </p>
          </div>
        </div>

        {/* BOTTOM ACTION BUTTONS */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t-2 border-slate-700/80">
          <button
            onClick={onMenu}
            className="arcade-btn px-4 py-3 rounded-xl bg-slate-700 text-white font-pixel text-[10px] flex items-center gap-2"
          >
            <Home className="w-4 h-4" /> TOUR MAP
          </button>
          <button
            onClick={onRematch}
            className="arcade-btn px-4 py-3 rounded-xl bg-sky-500 text-slate-950 font-pixel text-[10px] flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> SWIM AGAIN
          </button>
          {nextVenue && result.mode === "tour" && result.medal !== "none" && (
            <button
              onClick={() => onNextStage(nextVenue.id)}
              className="arcade-btn px-5 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 font-pixel text-[10px] flex items-center gap-2"
            >
              NEXT POOL: {nextVenue.city.toUpperCase()} <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-slate-900/90 border border-slate-700 rounded-lg px-2.5 py-2">
      <div className="text-[10px] text-slate-400 font-bold tracking-wide">{label}</div>
      <div className="font-pixel text-xs text-sky-300 mt-0.5">{value}</div>
    </div>
  );
}
