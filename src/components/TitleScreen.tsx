"use client";

import React from "react";
import {
  Award,
  BookOpen,
  Coins,
  Heart,
  Maximize2,
  Minimize2,
  Music,
  Play,
  ShoppingBag,
  Star,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { audioEngine } from "@/game/audio";
import { KITS } from "@/game/data";
import { SaveProgress } from "@/game/types";
import { TessaPixelPortrait, YohanPixelPortrait } from "./PixelPortraits";

interface TitleScreenProps {
  progress: SaveProgress;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onUpdateProgress: (patch: Partial<SaveProgress>) => void;
  onOpenTour: () => void;
  onOpenQuick: () => void;
  onOpenVersus: () => void;
  onOpenLocker: () => void;
  onOpenTrophies: () => void;
  onOpenHowTo: () => void;
}

export function TitleScreen({
  progress,
  isFullscreen,
  onToggleFullscreen,
  onUpdateProgress,
  onOpenTour,
  onOpenQuick,
  onOpenVersus,
  onOpenLocker,
  onOpenTrophies,
  onOpenHowTo,
}: TitleScreenProps) {
  const kit = KITS[progress.selectedKit] ?? KITS.club125;
  const totalStars = Object.values(progress.stageStars).reduce((a, b) => a + b, 0);

  const handleAction = (fn: () => void) => {
    audioEngine.unlock();
    audioEngine.preloadVoices();
    audioEngine.playUiClick();
    audioEngine.setMusic("menu");
    fn();
  };

  return (
    <div className="relative w-full h-dvh overflow-hidden bg-slate-950 flex flex-col justify-between">
      {/* FULL-BLEED 4K STEAM HD-2D KEY ART BACKDROP! */}
      <img
        src="/art/title-keyart.jpg"
        alt="Yohan's Swim Tournament Key Art"
        className="absolute inset-0 w-full h-full object-cover object-top opacity-90"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-slate-950/45 via-slate-950/15 to-slate-950/95" />

      {/* TOP BAR: CLUB CREST + COINS / STARS + AUDIO & FULLSCREEN */}
      <header className="relative z-10 flex items-center justify-between gap-2 px-3 sm:px-6 pt-3">
        <div className="flex items-center gap-2">
          <div className="bg-slate-950/85 border-2 border-red-500/80 rounded-lg px-2.5 py-1.5 backdrop-blur-sm">
            <span className="font-pixel text-[8px] sm:text-[10px] text-amber-300">
              12.5 SWIM CLUB
            </span>
            <span className="text-xs text-slate-300 font-bold hidden md:inline">
              {" "}· Dumaguete City, PH
            </span>
          </div>
          <div className="bg-slate-950/85 border border-amber-400/70 rounded-lg px-2.5 py-1.5 flex items-center gap-2 text-xs font-bold backdrop-blur-sm">
            <span className="flex items-center gap-1 text-amber-300">
              <Coins className="w-3.5 h-3.5" /> {progress.coins}
            </span>
            <span className="text-slate-600">|</span>
            <span className="flex items-center gap-1 text-yellow-300">
              <Star className="w-3.5 h-3.5 fill-yellow-300" /> {totalStars}/24
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              audioEngine.unlock();
              const next = !progress.musicEnabled;
              audioEngine.configure({ musicEnabled: next });
              if (next) audioEngine.setMusic("menu");
              onUpdateProgress({ musicEnabled: next });
            }}
            className={`px-2.5 py-1.5 rounded-lg border-2 font-pixel text-[8px] flex items-center gap-1.5 ${
              progress.musicEnabled
                ? "bg-sky-400 border-sky-200 text-slate-950"
                : "bg-slate-900/90 border-slate-700 text-slate-400"
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">OST</span>
          </button>
          <button
            onClick={() => {
              audioEngine.unlock();
              const next = !progress.soundEnabled;
              audioEngine.configure({ soundEnabled: next, voicesEnabled: next });
              onUpdateProgress({ soundEnabled: next, voicesEnabled: next });
            }}
            className={`px-2.5 py-1.5 rounded-lg border-2 font-pixel text-[8px] flex items-center gap-1.5 ${
              progress.soundEnabled
                ? "bg-emerald-400 border-emerald-200 text-slate-950"
                : "bg-slate-900/90 border-slate-700 text-slate-400"
            }`}
          >
            {progress.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">SFX</span>
          </button>
          <button
            onClick={onToggleFullscreen}
            aria-label="Fullscreen"
            className="px-2.5 py-1.5 rounded-lg border-2 bg-amber-400 border-amber-200 text-slate-950 font-pixel text-[8px] flex items-center gap-1.5"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">FULL</span>
          </button>
        </div>
      </header>

      {/* CENTER HERO SHOWCASE + STEAM MENU BUTTONS (positioned lower so Yohan's 4K key art shines above!) */}
      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto arcade-scroll flex flex-col items-center justify-end px-3 sm:px-6 pb-3 sm:pb-5 pt-24 sm:pt-36 gap-2.5 sm:gap-3 max-w-4xl w-full mx-auto">
        <div className="flex items-center justify-center gap-3 sm:gap-5">
          <div className="flex flex-col items-center">
            <YohanPixelPortrait
              kit={kit}
              className="w-14 h-14 sm:w-20 sm:h-20 ring-2 ring-amber-400 shadow-2xl"
            />
            <span className="mt-1 px-2 py-0.5 rounded bg-red-600 font-pixel text-[7px] sm:text-[8px] text-white shadow">
              YOHAN DACLAN
            </span>
          </div>

          <div className="px-4 py-2 rounded-2xl bg-slate-950/88 border-2 border-amber-400/90 backdrop-blur-md shadow-2xl text-center">
            <div className="font-pixel text-[8px] sm:text-[9px] text-sky-300 tracking-widest">
              4K HD-2D · ISOMETRIC &amp; SIDE VIEW
            </div>
            <h1 className="font-pixel text-base sm:text-2xl md:text-3xl text-transparent bg-clip-text bg-gradient-to-b from-yellow-200 via-amber-300 to-orange-400 drop-shadow-[0_3px_0_rgba(2,6,23,1)] leading-snug mt-0.5">
              YOHAN&apos;S SWIM
              <br />
              TOURNAMENT
            </h1>
            <div className="mt-0.5 flex items-center justify-center gap-2 text-[10px] sm:text-xs font-bold text-amber-200">
              <span>WINGS OF SPEED</span>
              <span className="text-sky-400">•</span>
              <span>PRECISION RHYTHM EDITION</span>
            </div>
          </div>

          <div className="flex flex-col items-center">
            <TessaPixelPortrait className="w-14 h-14 sm:w-20 sm:h-20 ring-2 ring-rose-400 shadow-2xl" />
            <span className="mt-1 px-2 py-0.5 rounded bg-rose-600 font-pixel text-[7px] sm:text-[8px] text-amber-200 flex items-center gap-1 shadow">
              <Heart className="w-2.5 h-2.5 fill-amber-300 text-amber-300" />
              MOM TESSA
            </span>
          </div>
        </div>

        {/* MAIN ACTION GRID */}
        <div className="w-full max-w-2xl grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
          <button
            onClick={() => handleAction(onOpenTour)}
            className="arcade-btn sm:col-span-2 py-4 px-5 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 text-slate-950 flex items-center justify-center gap-3"
          >
            <Play className="w-6 h-6 fill-slate-950 shrink-0" />
            <div className="text-left">
              <div className="font-pixel text-xs sm:text-sm">WORLD POOL TOUR</div>
              <div className="text-xs font-bold text-slate-900">
                8 World Pools · 3-Star Mastery · PB Ghosts!
              </div>
            </div>
          </button>

          <button
            onClick={() => handleAction(onOpenQuick)}
            className="arcade-btn py-4 px-4 rounded-xl bg-gradient-to-b from-sky-300 to-sky-500 text-slate-950 flex items-center justify-center gap-2.5"
          >
            <Swords className="w-5 h-5 shrink-0" />
            <div className="text-left">
              <div className="font-pixel text-[10px] sm:text-xs">QUICK SWIM</div>
              <div className="text-[11px] font-bold text-slate-900">
                Any Pool &amp; Stroke
              </div>
            </div>
          </button>

          <button
            onClick={() => handleAction(onOpenVersus)}
            className="arcade-btn py-3 px-4 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 text-slate-950 flex items-center justify-center gap-2"
          >
            <Users className="w-4 h-4 shrink-0" />
            <span className="font-pixel text-[9px] sm:text-[10px]">2P VERSUS</span>
          </button>

          <button
            onClick={() => handleAction(onOpenLocker)}
            className="arcade-btn py-3 px-4 rounded-xl bg-slate-900/95 hover:bg-slate-800 text-sky-200 flex items-center justify-center gap-2"
          >
            <ShoppingBag className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="font-pixel text-[9px] sm:text-[10px]">PRO SHOP &amp; KITS</span>
          </button>

          <button
            onClick={() => handleAction(onOpenTrophies)}
            className="arcade-btn py-3 px-4 rounded-xl bg-slate-900/95 hover:bg-slate-800 text-amber-200 flex items-center justify-center gap-2"
          >
            <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="font-pixel text-[9px] sm:text-[10px]">
              MEDALS ({progress.stats.goldMedals}G)
            </span>
          </button>
        </div>

        <button
          onClick={() => handleAction(onOpenHowTo)}
          className="px-4 py-2 rounded-full bg-slate-950/90 hover:bg-slate-800 border-2 border-sky-400/80 text-sky-200 font-pixel text-[9px] flex items-center gap-2 shadow-lg"
        >
          <BookOpen className="w-3.5 h-3.5 text-amber-300" />
          HOW TO PLAY: DDR RHYTHM MARKS · NO MASHING · 15m DIVE · ISO VIEW
        </button>
      </main>

      {/* DEDICATION FOOTER */}
      <footer className="relative z-10 px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center justify-center gap-3 text-[11px] sm:text-xs font-bold text-slate-200">
        <span className="flex items-center gap-1 text-amber-300">
          <Award className="w-3.5 h-3.5" /> Starring Yohan Travis Daclan
        </span>
        <span className="text-slate-500">|</span>
        <span className="flex items-center gap-1 text-rose-300">
          <Heart className="w-3.5 h-3.5 fill-rose-400" /> #1 Cheerleader: Mom Tessa
        </span>
      </footer>
    </div>
  );
}
