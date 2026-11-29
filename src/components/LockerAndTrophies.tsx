"use client";

import React from "react";
import {
  ArrowLeft,
  Award,
  Check,
  Heart,
  Lock,
  Medal,
  Sparkles,
  Trophy,
  Zap,
} from "lucide-react";
import { audioEngine } from "@/game/audio";
import { KIT_LIST, KITS, VENUES, formatSwimTime } from "@/game/data";
import { KitId, SaveProgress } from "@/game/types";
import {
  TessaPixelPortrait,
  VenuePixelThumbnail,
  YohanPixelPortrait,
} from "./PixelPortraits";

export function LockerRoomScreen({
  progress,
  onSelectKit,
  onBack,
}: {
  progress: SaveProgress;
  onSelectKit: (id: KitId) => void;
  onBack: () => void;
}) {
  return (
    <div className="w-full h-dvh bg-gradient-to-b from-slate-950 via-sky-950 to-slate-950 flex flex-col overflow-hidden">
      <header className="shrink-0 flex items-center justify-between px-4 py-3 bg-slate-950/90 border-b-2 border-sky-500/40">
        <div className="flex items-center gap-3">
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
              YOHAN&apos;S LOCKER ROOM
            </h1>
            <p className="text-xs text-sky-300 font-semibold">
              Equip Yohan&apos;s real-life swim kits, goggles &amp; secret Cosmic Space-Cat Cap!
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto arcade-scroll p-4 sm:p-6">
        <div className="max-w-4xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
          {KIT_LIST.map((kit) => {
            const unlocked =
              progress.unlockAllOverride ||
              kit.unlockStage === 0 ||
              progress.unlockedStage >= kit.unlockStage;
            const equipped = progress.selectedKit === kit.id;

            return (
              <div
                key={kit.id}
                className={`rounded-2xl p-4 border-2 flex items-center gap-4 transition ${
                  equipped
                    ? "pixel-card-gold"
                    : unlocked
                      ? "pixel-card"
                      : "bg-slate-950/70 border-slate-800 opacity-65"
                }`}
              >
                <div className="relative shrink-0">
                  <YohanPixelPortrait kit={kit} className="w-20 h-20" />
                  {!unlocked && (
                    <div className="absolute inset-0 bg-slate-950/65 rounded-md flex items-center justify-center">
                      <Lock className="w-6 h-6 text-slate-300" />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400 font-pixel text-[7px] text-sky-200">
                    {kit.badge}
                  </span>
                  <h2 className="font-pixel text-xs text-white mt-1.5">{kit.name}</h2>
                  <p className="text-xs text-slate-300 mt-0.5">{kit.subtitle}</p>

                  <div className="mt-3">
                    {equipped ? (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-pixel text-[9px]">
                        <Check className="w-3.5 h-3.5" /> EQUIPPED
                      </span>
                    ) : unlocked ? (
                      <button
                        onClick={() => {
                          audioEngine.playUiClick();
                          onSelectKit(kit.id);
                        }}
                        className="arcade-btn px-3.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-pixel text-[9px]"
                      >
                        WEAR KIT
                      </button>
                    ) : (
                      <span className="text-[11px] font-bold text-amber-300/80">
                        Unlock at Tour Stage {kit.unlockStage} (or enable All Pools!)
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}

export function MedalCabinetScreen({
  progress,
  onBack,
}: {
  progress: SaveProgress;
  onBack: () => void;
}) {
  const kit = KITS[progress.selectedKit] ?? KITS.club125;

  return (
    <div className="w-full h-dvh bg-gradient-to-b from-slate-950 via-sky-950 to-slate-950 flex flex-col overflow-hidden">
      <header className="shrink-0 flex items-center justify-between px-4 py-3 bg-slate-950/90 border-b-2 border-amber-400/50">
        <div className="flex items-center gap-3">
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
              MEDAL CABINET &amp; MOM TESSA ALBUM
            </h1>
            <p className="text-xs text-sky-300 font-semibold">
              Yohan&apos;s career medals, best times &amp; Best Mom Polaroid memories!
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto arcade-scroll p-4 sm:p-6">
        <div className="max-w-5xl mx-auto space-y-5">
          {/* CAREER MEDAL TOTALS */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <CareerStat
              icon={<Trophy className="w-5 h-5 text-amber-300" />}
              label="GOLD MEDALS"
              value={String(progress.stats.goldMedals)}
              accent="border-amber-400"
            />
            <CareerStat
              icon={<Medal className="w-5 h-5 text-slate-200" />}
              label="SILVER / BRONZE"
              value={`${progress.stats.silverMedals} / ${progress.stats.bronzeMedals}`}
              accent="border-sky-400"
            />
            <CareerStat
              icon={<Zap className="w-5 h-5 text-emerald-300" />}
              label="BEST REACTION"
              value={
                progress.stats.bestReaction !== null
                  ? `${progress.stats.bestReaction.toFixed(2)}s`
                  : "--"
              }
              accent="border-emerald-400"
            />
            <CareerStat
              icon={<Heart className="w-5 h-5 text-rose-400 fill-rose-400" />}
              label="MOM BOOSTS"
              value={String(progress.stats.totalTessaBoosts)}
              accent="border-rose-400"
            />
          </div>

          {/* MOM TESSA BEST MOM POLAROID GALLERY */}
          <div className="pixel-card rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-3">
              <Heart className="w-4 h-4 text-rose-400 fill-rose-400" />
              <h2 className="font-pixel text-[10px] sm:text-xs text-rose-300">
                MOM TESSA&apos;S WORLD TOUR POLAROIDS ({progress.polaroidsUnlocked.length}/8)
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {VENUES.map((v) => {
                const earned = progress.polaroidsUnlocked.includes(v.id);
                const medal = progress.stageMedals[v.id];
                const best = progress.bestTimes[`${v.id}:${v.defaultEvent}`];
                return (
                  <div
                    key={v.id}
                    className={`rounded-xl p-2.5 border-2 ${
                      earned
                        ? "bg-amber-50 text-slate-900 border-amber-300 shadow-lg"
                        : "bg-slate-900/70 text-slate-500 border-slate-800"
                    }`}
                  >
                    <div className="relative">
                      <VenuePixelThumbnail
                        venue={v}
                        className={`w-full h-20 object-cover ${!earned ? "grayscale opacity-35" : ""}`}
                      />
                      {earned && (
                        <div className="absolute -bottom-3 right-1.5 flex -space-x-2">
                          <YohanPixelPortrait kit={kit} className="w-8 h-8" />
                          <TessaPixelPortrait className="w-8 h-8" />
                        </div>
                      )}
                    </div>
                    <div className="mt-3">
                      <div className="font-pixel text-[8px] leading-snug">
                        {v.city.toUpperCase()}
                      </div>
                      <div className="text-[11px] font-bold mt-0.5">
                        {earned ? v.polaroidCaption : "Win a medal here to unlock!"}
                      </div>
                      {medal && (
                        <div className="mt-1 flex items-center justify-between text-[10px] font-bold text-amber-700">
                          <span className="uppercase">{medal} MEDAL</span>
                          {best && <span>{formatSwimTime(best)}s</span>}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export function HowToPlayScreen({ onBack }: { onBack: () => void }) {
  const steps = [
    {
      num: "01",
      title: "POP MARK START (SHORT OR LONG JUMP!)",
      color: "border-amber-400 text-amber-300",
      body: "At 'Take Your Marks', HOLD either thumb pad (or Space) to charge the Jump Arc Needle. Release right on the GREEN POP MARK BEEP! Release early in the cyan bar for a Quick Short Jump, or hit the GOLD LONG POP zone to soar far across the water!",
    },
    {
      num: "02",
      title: "UNDERWATER DIVE (LONGER OR SHORTER!)",
      color: "border-sky-400 text-sky-300",
      body: "On splashdown, HOLD the Left Pad to stay deep in streamline & TAP the Right Pad on the pulse for Dolphin Kicks! Release early for a Short Dive, or ride your kicks right up to the red 15m line and tap SURFACE NOW (or release) for a Pro Breakout burst!",
    },
    {
      num: "03",
      title: "RHYTHM STROKES (DON'T MASH — FEEL THE BEAT!)",
      color: "border-emerald-400 text-emerald-300",
      body: "Watch the glowing Beat Diamond glide into the green/gold sweet spot: Freestyle & Backstroke alternate LEFT then RIGHT; Butterfly taps BOTH thumbs (or FLY SURGE / Space) for Wings of Speed; Breaststroke follows PULL -> GLIDE -> KICK!",
    },
    {
      num: "04",
      title: "FLIP TURNS & MOM TESSA SUPER-BOOST!",
      color: "border-rose-400 text-rose-300",
      body: "Near the wall, tap inside the shrinking golden TURN RING for a lightning flip-turn! Perfect strokes charge Mom Tessa's Heart Meter — tap MOM TESSA BOOST when full so she blasts her golden megaphone and rockets Yohan to Gold!",
    },
  ];

  return (
    <div className="w-full h-dvh bg-gradient-to-b from-slate-950 via-sky-950 to-slate-950 flex flex-col overflow-hidden">
      <header className="shrink-0 flex items-center gap-3 px-4 py-3 bg-slate-950/90 border-b-2 border-sky-500/40">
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
            HOW TO SWIM LIKE A CHAMPION
          </h1>
          <p className="text-xs text-sky-300 font-semibold">
            Built for iPad, Fold 7 Unfolded, Phones &amp; Keyboard (A / D / Space / W)
          </p>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto arcade-scroll p-4 sm:p-6">
        <div className="max-w-4xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
          {steps.map((st) => (
            <div key={st.num} className={`pixel-card rounded-2xl p-4 border-2 ${st.color}`}>
              <div className="flex items-center gap-2 mb-2">
                <span className="px-2 py-0.5 rounded bg-slate-950 font-pixel text-[10px]">
                  {st.num}
                </span>
                <h2 className="font-pixel text-[10px] leading-snug">{st.title}</h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed font-medium">
                {st.body}
              </p>
            </div>
          ))}
        </div>

        <div className="max-w-4xl mx-auto mt-4 pixel-card-gold rounded-2xl p-4 flex items-center gap-3">
          <TessaPixelPortrait className="w-14 h-14 shrink-0" />
          <div>
            <div className="font-pixel text-[10px] text-amber-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" /> MOM TESSA&apos;S PRO TIP:
            </div>
            <p className="text-xs sm:text-sm text-slate-100 mt-1">
              Start on <strong>ARCADE</strong> mode for relaxed rhythm &amp; auto-breathing, then switch to{" "}
              <strong>PRO</strong> mode when you&apos;re ready to manage breaths every 4 strokes and hunt World Records!
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

function CareerStat({
  icon,
  label,
  value,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <div className={`pixel-card rounded-xl p-3.5 border-2 ${accent} flex items-center gap-3`}>
      <div className="p-2 rounded-lg bg-slate-950">{icon}</div>
      <div>
        <div className="text-[10px] text-slate-400 font-bold">{label}</div>
        <div className="font-pixel text-sm text-white mt-0.5">{value}</div>
      </div>
    </div>
  );
}
