"use client";

import React from "react";
import {
  ArrowLeft,
  Check,
  Coins,
  Heart,
  Lock,
  Medal,
  ShieldCheck,
  Sparkles,
  Trophy,
  Zap,
} from "lucide-react";
import { audioEngine } from "@/game/audio";
import {
  KIT_LIST,
  KITS,
  UPGRADE_INFO,
  VENUES,
  formatSwimTime,
} from "@/game/data";
import { KitId, SaveProgress, UpgradeLevels } from "@/game/types";
import {
  TessaPixelPortrait,
  VenuePixelThumbnail,
  YohanPixelPortrait,
} from "./PixelPortraits";

export function LockerRoomScreen({
  progress,
  onSelectKit,
  onBuyUpgrade,
  onTogglePureTrial,
  onBack,
}: {
  progress: SaveProgress;
  onSelectKit: (id: KitId) => void;
  onBuyUpgrade: (key: keyof UpgradeLevels) => void;
  onTogglePureTrial: () => void;
  onBack: () => void;
}) {
  return (
    <div className="w-full h-dvh bg-gradient-to-b from-slate-950 via-sky-950 to-slate-950 flex flex-col overflow-hidden">
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-950/95 border-b-2 border-sky-500/40">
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
              PRO SHOP &amp; YOHAN&apos;S KITS
            </h1>
            <p className="text-xs text-sky-300 font-semibold">
              Upgrade gear with Swim Coins &amp; equip Yohan&apos;s real-life caps &amp; kits!
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            aria-pressed={progress.pureTimeTrial}
            onClick={() => {
              audioEngine.playUiClick();
              onTogglePureTrial();
            }}
            className={`px-2.5 py-1.5 rounded-lg border-2 font-pixel text-[8px] flex items-center gap-1.5 ${
              progress.pureTimeTrial
                ? "bg-emerald-400 text-slate-950 border-emerald-200"
                : "bg-slate-900 text-slate-300 border-slate-700"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            PURE TIME-TRIAL {progress.pureTimeTrial ? "ON" : "OFF"}
          </button>
          <div className="px-3 py-1.5 rounded-lg bg-amber-400/20 border-2 border-amber-400 text-amber-300 font-pixel text-[10px] flex items-center gap-1.5">
            <Coins className="w-4 h-4" /> {progress.coins}
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto arcade-scroll p-4 sm:p-6 space-y-6">
        {/* SECTION 1: GEAR & TRAINING UPGRADES */}
        <section className="max-w-5xl mx-auto">
          <h2 className="font-pixel text-[10px] sm:text-xs text-sky-300 mb-3">
            TRAINING &amp; PRO GEAR UPGRADES
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {UPGRADE_INFO.map((u) => {
              const lv = progress.upgrades[u.key];
              const isMax = lv >= u.maxLevel;
              const cost = isMax ? 0 : u.costs[lv - 1];
              const canAfford = !isMax && progress.coins >= cost;

              return (
                <div
                  key={u.key}
                  className="pixel-card rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-pixel text-[10px] sm:text-xs text-amber-300">
                        {u.name}
                      </h3>
                      <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400 font-pixel text-[8px] text-sky-200">
                        LV {lv} / {u.maxLevel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1">{u.tagline}</p>
                    <p className="text-xs font-bold text-emerald-300 mt-1">
                      Current: {u.effectLabel(lv)}
                    </p>
                  </div>

                  {/* Level pips + Buy button */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex gap-1.5 flex-1">
                      {[1, 2, 3, 4, 5].map((p) => (
                        <div
                          key={p}
                          className={`h-2.5 flex-1 rounded-sm border ${
                            p <= lv
                              ? "bg-amber-400 border-yellow-200"
                              : "bg-slate-900 border-slate-700"
                          }`}
                        />
                      ))}
                    </div>

                    {isMax ? (
                      <span className="px-3 py-1.5 rounded-lg bg-emerald-500/25 border border-emerald-400 font-pixel text-[8px] text-emerald-300">
                        MAXED ★
                      </span>
                    ) : (
                      <button
                        disabled={!canAfford}
                        onClick={() => {
                          audioEngine.playUpgradeChime();
                          onBuyUpgrade(u.key);
                        }}
                        className={`arcade-btn px-3 py-1.5 rounded-lg font-pixel text-[8px] flex items-center gap-1 ${
                          canAfford
                            ? "bg-amber-400 text-slate-950"
                            : "bg-slate-800 text-slate-500 cursor-not-allowed"
                        }`}
                      >
                        <Coins className="w-3 h-3" /> {cost}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* SECTION 2: YOHAN'S REAL SWIM KITS & SECRET SPACE-CAT CAP */}
        <section className="max-w-5xl mx-auto">
          <h2 className="font-pixel text-[10px] sm:text-xs text-amber-300 mb-3">
            YOHAN&apos;S SWIM KITS &amp; CAPS
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                        : "bg-slate-950/75 border-slate-800 opacity-65"
                  }`}
                >
                  <div className="relative shrink-0">
                    <YohanPixelPortrait kit={kit} className="w-22 h-22" />
                    {!unlocked && (
                      <div className="absolute inset-0 bg-slate-950/70 rounded-lg flex items-center justify-center">
                        <Lock className="w-6 h-6 text-slate-300" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400 font-pixel text-[7px] text-sky-200">
                      {kit.badge}
                    </span>
                    <h3 className="font-pixel text-xs text-white mt-1.5">{kit.name}</h3>
                    <p className="text-xs text-slate-300 mt-0.5">{kit.subtitle}</p>

                    <div className="mt-3">
                      {equipped ? (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-pixel text-[9px]">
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
                        <span className="text-[11px] font-bold text-amber-300/85">
                          Unlock at Stage {kit.unlockStage} (or toggle ALL POOLS!)
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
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
      <header className="shrink-0 flex items-center justify-between px-4 py-3 bg-slate-950/95 border-b-2 border-amber-400/50">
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
              Yohan&apos;s career medals, clean rhythm races &amp; Best Mom Polaroids!
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto arcade-scroll p-4 sm:p-6">
        <div className="max-w-5xl mx-auto space-y-5">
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
              label="ZERO-MASH RACES"
              value={String(progress.stats.zeroMashRaces)}
              accent="border-emerald-400"
            />
            <CareerStat
              icon={<Heart className="w-5 h-5 text-rose-400 fill-rose-400" />}
              label="MOM BOOSTS"
              value={String(progress.stats.totalTessaBoosts)}
              accent="border-rose-400"
            />
          </div>

          <div className="pixel-card rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-3">
              <Heart className="w-4 h-4 text-rose-400 fill-rose-400" />
              <h2 className="font-pixel text-[10px] sm:text-xs text-rose-300">
                MOM TESSA&apos;S WORLD TOUR POLAROIDS ({progress.polaroidsUnlocked.length}/8)
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {VENUES.map((v) => {
                const earned = progress.polaroidsUnlocked.includes(v.id);
                const medal = progress.stageMedals[v.id];
                const best = progress.bestTimes[`${v.id}:${v.defaultEvent}`];
                return (
                  <div
                    key={v.id}
                    className={`rounded-xl p-2.5 border-2 ${
                      earned
                        ? "bg-amber-50 text-slate-900 border-amber-300 shadow-xl"
                        : "bg-slate-900/75 text-slate-500 border-slate-800"
                    }`}
                  >
                    <div className="relative">
                      <VenuePixelThumbnail
                        venue={v}
                        className={`w-full h-24 object-cover ${!earned ? "grayscale opacity-35" : ""}`}
                      />
                      {earned && (
                        <div className="absolute -bottom-3 right-1.5 flex -space-x-2">
                          <YohanPixelPortrait kit={kit} className="w-9 h-9" />
                          <TessaPixelPortrait className="w-9 h-9" />
                        </div>
                      )}
                    </div>
                    <div className="mt-3.5">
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
      title: "POP MARK START (SHORT KNIFE vs LONG WHIP)",
      color: "border-amber-400 text-amber-300",
      body: "Pick SHORT KNIFE (steep deep dive for a 15m underwater rocket!) or LONG WHIP (soar far through the air!), HOLD to coil power, and RELEASE right on the GREEN BEEP! Releasing early causes a False Start slip.",
    },
    {
      num: "02",
      title: "UNDERWATER 15M DOLPHIN KICKS & BREAKOUT",
      color: "border-sky-400 text-sky-300",
      body: "Tap right as cyan KICK marks hit the gold line to rocket underwater! Press SURFACE (W / ↑ / Space) early for a Short Dive, OR ride kicks into the GOLD 12–15m BREAKOUT GATE for a massive Hydro-Launch!",
    },
    {
      num: "03",
      title: "DDR RHYTHM MARKS — SPAMMING PUNISHES YOU!",
      color: "border-emerald-400 text-emerald-300",
      body: "Wait for each DDR arrow to enter the glowing GOLD HIT GATE! Mashing buttons early or twice triggers CAVITATION STALL (speed crashes, arms thrash froth, combo resets!). Breaststroke has a RED GLIDE bar — keep hands OFF!",
    },
    {
      num: "04",
      title: "ISO 2.5D CAMERA, FLIP TURNS & MOM TESSA BOOST!",
      color: "border-rose-400 text-rose-300",
      body: "Press C (or tap Camera) anytime to switch between Isometric 2.5D Broadcast, Side HD-2D, and Auto Broadcast! Nail the shrinking golden Flip-Turn Ring and trigger MOM TESSA MEGA-CHEER at 100% for golden invulnerable turbo!",
    },
  ];

  return (
    <div className="w-full h-dvh bg-gradient-to-b from-slate-950 via-sky-950 to-slate-950 flex flex-col overflow-hidden">
      <header className="shrink-0 flex items-center gap-3 px-4 py-3 bg-slate-950/95 border-b-2 border-sky-500/40">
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
            HOW TO SWIM LIKE A CHAMPION (DDR EDITION)
          </h1>
          <p className="text-xs text-sky-300 font-semibold">
            Precision Timing · Strict Anti-Spam · iPad, Fold 7 &amp; Steam Keyboard Controls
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

        <div className="max-w-4xl mx-auto mt-4 pixel-card-gold rounded-2xl p-4 flex items-center gap-4">
          <TessaPixelPortrait className="w-16 h-16 shrink-0" />
          <div>
            <div className="font-pixel text-[10px] text-amber-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" /> MOM TESSA&apos;S GOLDEN RULE:
            </div>
            <p className="text-xs sm:text-sm text-slate-100 mt-1">
              <strong>NEVER spam the buttons!</strong> One clean <strong>PERFECT</strong> stroke on the gold mark
              beats five frantic taps every single time — and builds your golden Flow wake &amp; Mom Tessa Mega-Cheer!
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
