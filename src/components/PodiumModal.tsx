"use client";

import React from "react";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Coins,
  Ghost,
  Heart,
  Home,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Star,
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
  onOpenShop: () => void;
  onMenu: () => void;
}

export function PodiumModal({
  result,
  kitId,
  onRematch,
  onNextStage,
  onOpenShop,
  onMenu,
}: PodiumModalProps) {
  const venue = getVenueById(result.venueId);
  const event = EVENTS[result.eventId];
  const kit = KITS[kitId] ?? KITS.club125;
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
      tessaLine: "Amazing swim, Yohan! Watch the DDR marks and grab Gold next heat!",
    },
    bronze: {
      title: "BRONZE MEDALIST!",
      badge: "bg-gradient-to-b from-amber-500 to-orange-700 text-white border-amber-300",
      tessaLine: "Podium finish!! Way to hold your rhythm on the final stretch, anak!",
    },
    none: {
      title: "BAWI TA NEXT HEAT!",
      badge: "bg-sky-600 text-white border-sky-300",
      tessaLine:
        result.cavitationCount >= 3
          ? "Too many spam stalls, anak! Slow down and hit the gold DDR marks — you'll fly!"
          : "Hindi dito nagtatapos! Bawi ta sa sunod — Mom loves you always!",
    },
  }[result.medal];

  return (
    <div className="w-full h-dvh bg-gradient-to-b from-slate-950 via-sky-950 to-slate-950 overflow-y-auto arcade-scroll p-3 sm:p-5 flex justify-center">
      <div className="my-auto min-w-0 pixel-card-gold rounded-2xl w-full max-w-5xl p-4 sm:p-6 space-y-4">
        {/* TOP BANNER: MEDAL + 3-STAR MASTERY + COINS */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-3 border-b-2 border-slate-700/80 pb-3.5">
          <div className="flex items-center gap-3.5">
            <YohanPixelPortrait kit={kit} className="w-18 h-18 sm:w-22 sm:h-22 shrink-0" />
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`px-2.5 py-1 rounded border-2 font-pixel text-[9px] sm:text-[10px] ${medalStyles.badge}`}
                >
                  #{result.rank} · {medalStyles.title}
                </span>
                {result.isNewBest && (
                  <span className="px-2 py-0.5 rounded bg-emerald-400 text-slate-950 font-pixel text-[8px]">
                    NEW PB!
                  </span>
                )}
                {result.isNewRecord && (
                  <span className="px-2 py-0.5 rounded bg-amber-300 text-slate-950 font-pixel text-[8px]">
                    WORLD RECORD!
                  </span>
                )}
                {result.ghostSaved && (
                  <span className="px-2 py-0.5 rounded bg-cyan-400 text-slate-950 font-pixel text-[8px] flex items-center gap-1">
                    <Ghost className="w-3 h-3" /> GHOST SAVED
                  </span>
                )}
              </div>
              <h2 className="font-pixel text-sm sm:text-base text-white mt-1.5">
                {venue.name} — {event.shortName}
              </h2>
              <p className="text-xs sm:text-sm text-sky-300 font-bold">
                Final Time:{" "}
                <span className="font-pixel text-amber-300 text-sm">
                  {formatSwimTime(result.finishTime)}s
                </span>{" "}
                · Reaction: {(result.reactionTime * 1000).toFixed(0)}ms ({result.jumpLabel})
              </p>
            </div>
          </div>

          {/* 3-STAR MASTERY + COINS EARNED */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="bg-slate-900/90 border border-amber-400/60 rounded-xl px-3.5 py-2 text-center">
              <div className="flex items-center justify-center gap-1">
                {[1, 2, 3].map((s) => (
                  <Star
                    key={s}
                    className={`w-6 h-6 ${
                      result.starsEarned >= s
                        ? "text-amber-300 fill-amber-300 drop-shadow-[0_0_8px_rgba(250,204,21,0.8)]"
                        : "text-slate-700"
                    }`}
                  />
                ))}
              </div>
              <div className="font-pixel text-[8px] text-amber-200 mt-1">
                +{result.coinsEarned} COINS
              </div>
            </div>

            {(result.newlyUnlockedStage || result.newlyUnlockedKit) && (
              <div className="flex flex-col gap-1">
                {result.newlyUnlockedStage && (
                  <div className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
                    <span className="font-pixel text-[8px] text-emerald-200">
                      STAGE {result.newlyUnlockedStage} UNLOCKED!
                    </span>
                  </div>
                )}
                {result.newlyUnlockedKit && (
                  <div className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400 flex items-center gap-1">
                    <Award className="w-3.5 h-3.5 text-amber-300" />
                    <span className="font-pixel text-[8px] text-amber-200">
                      KIT: {KITS[result.newlyUnlockedKit].name.toUpperCase()}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* MIDDLE GRID: 6-LANE RESULTS + TELEMETRY + MOM TESSA POLAROID */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-3">
            {/* 6-Lane Broadcast Scoreboard */}
            <div className="bg-slate-900/90 border-2 border-slate-700 rounded-xl p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  <span className="font-pixel text-[10px] text-sky-300">
                    6-LANE RESULTS
                  </span>
                </div>
                <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5" /> +{result.coinsEarned}
                </span>
              </div>
              <div className="space-y-1">
                {result.standings.map((row) => (
                  <div
                    key={row.lane}
                    className={`flex flex-wrap gap-1 items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-bold ${
                      row.isPlayer
                        ? "bg-amber-400/20 border border-amber-400 text-amber-200"
                        : "bg-slate-800/70 text-slate-200"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-pixel text-[9px] w-6 text-amber-300">
                        #{row.rank}
                      </span>
                      <span
                        className="w-3 h-3 rounded-full border border-white/60 inline-block"
                        style={{ backgroundColor: row.capColor }}
                      />
                      <span>{row.name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {row.deltaToWinner > 0 && (
                        <span className="text-[10px] text-slate-400">
                          +{row.deltaToWinner.toFixed(2)}s
                        </span>
                      )}
                      <span className="font-pixel text-[9px] tabular-nums">
                        {row.estimated && <span className="font-arcade text-xs">Est. </span>}
                        {formatSwimTime(row.time)}s
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Precision Swim Telemetry + 3-Star Checklist */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <StatTile label="RHYTHM %" value={`${result.rhythmAccuracy}%`} />
              <StatTile
                label="MASH STALLS"
                value={String(result.cavitationCount)}
                warn={result.cavitationCount > 0}
              />
              <StatTile label="BEST DIVE" value={`${result.bestUnderwaterGlide.toFixed(1)}m`} />
              <StatTile label="MAX FLOW" value={`x${result.maxCombo}`} />
            </div>

            <div className="grid grid-cols-3 gap-2 text-[11px] font-bold">
              <StarPill ok={result.starChecks.podium} label="★1 Podium Top 3" />
              <StarPill ok={result.starChecks.cleanRhythm} label="★2 Clean Rhythm" />
              <StarPill ok={result.starChecks.championAce} label="★3 Gold Ace" />
            </div>
          </div>

          {/* RIGHT: MOM TESSA "BEST MOM & #1 FAN" HD POLAROID */}
          <div className="bg-gradient-to-br from-rose-950/90 via-slate-900 to-amber-950/80 border-2 border-rose-400 rounded-xl p-3.5 flex flex-col justify-between gap-3 shadow-xl">
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-1 rounded-full bg-rose-500 text-white font-pixel text-[8px] flex items-center gap-1">
                <Heart className="w-3 h-3 fill-amber-300 text-amber-300" />
                BEST MOM &amp; #1 CHEERLEADER
              </span>
              <span className="text-xs font-bold text-amber-300">
                Mega-Cheers: {result.tessaBoostsUsed}
              </span>
            </div>

            {/* HD Polaroid over the actual World Pool Venue! */}
            <div className="bg-amber-50 text-slate-900 rounded-lg p-2.5 shadow-xl border-2 border-amber-200">
              <div className="relative rounded overflow-hidden">
                <img
                  src={venue.imageSrc}
                  alt={venue.name}
                  className="w-full h-32 object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent flex items-end justify-center gap-5 pb-2.5">
                  <div className="text-center">
                    <YohanPixelPortrait kit={kit} className="w-16 h-16 mx-auto shadow-xl" />
                    <div className="font-pixel text-[7px] text-amber-300 mt-1">YOHAN</div>
                  </div>
                  <Heart className="w-7 h-7 text-rose-400 fill-rose-400 mb-6 animate-pulse shrink-0" />
                  <div className="text-center">
                    <TessaPixelPortrait className="w-16 h-16 mx-auto shadow-xl" />
                    <div className="font-pixel text-[7px] text-rose-200 mt-1">MOM TESSA</div>
                  </div>
                </div>
              </div>
              <div className="mt-2 text-center font-bold text-xs text-slate-800">
                {venue.polaroidCaption}
              </div>
            </div>

            <p className="text-xs sm:text-sm text-rose-100 italic bg-slate-950/65 rounded-lg p-2.5 border border-rose-500/40">
              &ldquo;{medalStyles.tessaLine}&rdquo; — <strong className="text-amber-300">Mom Tessa</strong>
            </p>
          </div>
        </div>

        {/* BOTTOM ACTIONS */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t-2 border-slate-700/80">
          <button
            onClick={onOpenShop}
            className="arcade-btn px-4 py-3 rounded-xl bg-amber-500/20 border-amber-400 text-amber-200 font-pixel text-[9px] flex items-center gap-2"
          >
            <ShoppingBag className="w-4 h-4" /> PRO SHOP UPGRADES
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={onMenu}
              className="arcade-btn px-4 py-3 rounded-xl bg-slate-700 text-white font-pixel text-[9px] flex items-center gap-2"
            >
              <Home className="w-4 h-4" /> TOUR MAP
            </button>
            <button
              onClick={onRematch}
              className="arcade-btn px-4 py-3 rounded-xl bg-sky-400 text-slate-950 font-pixel text-[9px] flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> RACE PB GHOST
            </button>
            {nextVenue && result.mode === "tour" && result.medal !== "none" && (
              <button
                onClick={() => onNextStage(nextVenue.id)}
                className="arcade-btn px-5 py-3 rounded-xl bg-gradient-to-r from-amber-300 to-yellow-400 text-slate-950 font-pixel text-[9px] flex items-center gap-2"
              >
                NEXT: {nextVenue.city.toUpperCase()} <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatTile({
  label,
  value,
  warn = false,
}: {
  label: string;
  value: string;
  warn?: boolean;
}) {
  return (
    <div
      className={`rounded-lg px-2.5 py-2 border ${
        warn ? "bg-rose-950/60 border-rose-500/70" : "bg-slate-900/90 border-slate-700"
      }`}
    >
      <div className="text-[10px] text-slate-400 font-bold">{label}</div>
      <div className={`font-pixel text-xs mt-0.5 ${warn ? "text-rose-300" : "text-sky-300"}`}>
        {value}
      </div>
    </div>
  );
}

function StarPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div
      className={`px-2 py-1.5 rounded-lg border flex items-center justify-center gap-1 ${
        ok
          ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
          : "bg-slate-900/80 border-slate-700 text-slate-500"
      }`}
    >
      <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${ok ? "text-emerald-300" : "text-slate-600"}`} />
      <span className="truncate">{label}</span>
    </div>
  );
}
