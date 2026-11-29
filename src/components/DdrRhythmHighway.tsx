"use client";

import React from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Hand,
  RotateCw,
  Zap,
} from "lucide-react";
import { RaceHudSnapshot, RhythmNotePreview } from "@/game/types";

interface DdrRhythmHighwayProps {
  hud: RaceHudSnapshot;
  onSelectDiveStyle: (style: "short" | "long") => void;
}

/**
 * Crisp 4K Steam-grade DDR Swimming Timing Highway!
 * Clearly telegraphs EVERY beat, arrow, dolphin kick, glide-rest, and flip turn —
 * and gives unmistakable feedback when player nails PERFECT timing or triggers ANTI-SPAM CAVITATION!
 */
export function DdrRhythmHighway({
  hud,
  onSelectDiveStyle,
}: DdrRhythmHighwayProps) {
  const { p1, countdownStage, raceState } = hud;

  // ==================== PHASE 1: START BLOCK POP-MARK + SHORT/LONG JUMP ====================
  if (p1.phase === "block_ready" || p1.phase === "block_charge") {
    const isGo = countdownStage === "go";
    const isMarks = countdownStage === "marks";
    return (
      <div className="w-full max-w-2xl mx-auto px-3 py-2 rounded-xl bg-slate-950/90 border-2 border-sky-400/70 backdrop-blur-md shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          {/* Strobe Signal Lights */}
          <div className="flex items-center gap-2">
            <span
              className={`w-3.5 h-3.5 rounded-full border ${
                countdownStage === "ready"
                  ? "bg-red-500 border-red-200 shadow-[0_0_12px_#ef4444]"
                  : "bg-red-950 border-red-800"
              }`}
            />
            <span
              className={`w-3.5 h-3.5 rounded-full border ${
                isMarks
                  ? "bg-amber-400 border-yellow-100 shadow-[0_0_12px_#facc15]"
                  : "bg-amber-950 border-amber-800"
              }`}
            />
            <span
              className={`w-3.5 h-3.5 rounded-full border ${
                isGo
                  ? "bg-emerald-400 border-emerald-100 shadow-[0_0_16px_#4ade80] animate-ping"
                  : "bg-emerald-950 border-emerald-800"
              }`}
            />
            <span
              className={`font-pixel text-[10px] sm:text-xs ml-1 ${
                isGo
                  ? "text-emerald-300"
                  : isMarks
                    ? "text-amber-300"
                    : "text-sky-300"
              }`}
            >
              {isGo
                ? "GO!! RELEASE NOW (POP MARK!)"
                : isMarks
                  ? "TAKE YOUR MARKS — HOLD TO COIL!"
                  : "SWIMMERS READY — PICK DIVE & HOLD!"}
            </span>
          </div>

          {/* Short Knife Dive vs Long Whip Jump Selector! */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onSelectDiveStyle("short")}
              className={`px-2 py-0.5 rounded font-bold text-[11px] border transition ${
                p1.diveStyle === "short"
                  ? "bg-sky-400 text-slate-950 border-white"
                  : "bg-slate-800 text-slate-300 border-slate-600"
              }`}
            >
              SHORT KNIFE (Deep 15m)
            </button>
            <button
              onClick={() => onSelectDiveStyle("long")}
              className={`px-2 py-0.5 rounded font-bold text-[11px] border transition ${
                p1.diveStyle === "long"
                  ? "bg-amber-400 text-slate-950 border-white"
                  : "bg-slate-800 text-slate-300 border-slate-600"
              }`}
            >
              LONG WHIP (Far Flight)
            </button>
          </div>
        </div>

        {/* Spring Coil Power Gauge */}
        <div className="relative h-5 rounded-md bg-slate-900 border border-slate-700 overflow-hidden">
          <div className="absolute inset-y-0 left-0 w-[45%] bg-sky-500/30" />
          <div className="absolute inset-y-0 left-[45%] w-[40%] bg-emerald-500/45 border-x border-emerald-300/60" />
          <div className="absolute inset-y-0 left-[60%] w-[16%] bg-amber-400/65" />
          <div
            className="absolute inset-y-0 w-2 bg-white shadow-[0_0_12px_#ffffff] rounded-sm transition-none"
            style={{ left: `calc(${Math.round(p1.chargeValue * 96)}%)` }}
          />
          <div className="relative z-10 h-full flex items-center justify-between px-2.5 text-[10px] font-bold tracking-wide text-white drop-shadow">
            <span>LIGHT COIL</span>
            <span className="text-amber-200">★ PEAK POWER COIL ★</span>
            <span>MAX</span>
          </div>
        </div>
      </div>
    );
  }

  // ==================== PHASE 2: UNDERWATER DIVE & 15M BREAKOUT GATE ====================
  if (p1.phase === "underwater") {
    const pct15 = Math.min(100, (p1.underwaterDistance / 15) * 100);
    return (
      <div className="w-full max-w-2xl mx-auto px-3 py-2 rounded-xl bg-slate-950/90 border-2 border-cyan-400/80 backdrop-blur-md shadow-2xl space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs font-bold">
          <span className="text-cyan-300 font-pixel text-[9px] sm:text-[10px]">
            UNDERWATER: {p1.underwaterDistance.toFixed(1)}m / 15.0m
          </span>
          <span
            className={`px-2 py-0.5 rounded font-pixel text-[8px] sm:text-[9px] ${
              p1.inBreakoutGate
                ? "bg-amber-400 text-slate-950 animate-pulse"
                : "bg-slate-800 text-sky-200"
            }`}
          >
            {p1.inBreakoutGate
              ? "★ GOLD BREAKOUT GATE! PRESS SURFACE (W / SPACE)!"
              : "TAP ON KICK MARKS · SURFACE EARLY = SHORT DIVE"}
          </span>
          <span className={p1.oxygen < 30 ? "text-rose-400 animate-pulse" : "text-sky-300"}>
            O2 {Math.round(p1.oxygen)}%
          </span>
        </div>

        {/* 15m Distance Bar + Gold Breakout Zone (11.8m–15.0m) */}
        <div className="relative h-4 rounded bg-slate-900 border border-slate-700 overflow-hidden">
          <div className="absolute inset-y-0 left-[78%] right-0 bg-amber-400/35 border-l-2 border-amber-300" />
          <div
            className="h-full bg-gradient-to-r from-sky-500 via-cyan-400 to-amber-300 transition-all duration-75"
            style={{ width: `${pct15}%` }}
          />
          <span className="absolute right-1.5 top-0 bottom-0 flex items-center text-[9px] font-bold text-rose-300">
            15m RED LINE
          </span>
        </div>

        {/* Mini Dolphin Kick DDR Timing Strip */}
        <DdrHighwayStrip
          notes={p1.upcomingNotes}
          lockout={p1.lockoutActive}
          heat={p1.cavitationHeat}
          beatFrac={p1.beatFrac}
        />
      </div>
    );
  }

  // ==================== PHASE 3: ACTIVE SWIMMING DDR RHYTHM HIGHWAY ====================
  if (p1.phase === "swimming" && (raceState === "racing" || raceState === "photo_finish")) {
    const judgeBadge = getJudgeStyle(p1.lastJudge, p1.lastJudgeDeltaMs);
    return (
      <div
        className={`w-full max-w-2xl mx-auto px-3 py-1.5 rounded-xl backdrop-blur-md shadow-2xl border-2 transition-colors ${
          p1.lockoutActive || p1.cavitationHeat >= 2
            ? "bg-rose-950/92 border-rose-500"
            : p1.boostActive
              ? "bg-amber-950/88 border-amber-400"
              : "bg-slate-950/88 border-sky-400/70"
        }`}
      >
        {/* Top Row: Stroke Grammar Cue + Live Timing Judgment + Stamina */}
        <div className="flex items-center justify-between gap-2 mb-1 text-[11px] font-bold">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/70 text-sky-200 uppercase text-[10px]">
              {p1.stroke}
            </span>
            <span className="text-slate-200 truncate hidden sm:inline">
              {p1.stroke === "butterfly"
                ? "DUAL FLY PULL → KICK"
                : p1.stroke === "breaststroke"
                  ? "PULL → KICK → GLIDE (NO PRESS!)"
                  : "ALTERNATE ◄ L · R ► ON MARK"}
            </span>
          </div>

          {/* Crisp Live Judgment Pill! */}
          {judgeBadge ? (
            <span
              className={`px-2.5 py-0.5 rounded font-pixel text-[8px] sm:text-[9px] border ${judgeBadge.cls}`}
            >
              {judgeBadge.label}
            </span>
          ) : (
            <span className="text-[10px] text-amber-300 font-pixel">
              {hud.bpm} BPM
            </span>
          )}

          {/* Stamina Bar */}
          <div className="flex items-center gap-1.5 shrink-0">
            <span className={`text-[10px] ${p1.lacticWall ? "text-rose-400 animate-pulse" : "text-emerald-300"}`}>
              {p1.lacticWall ? "LACTIC!" : "STM"}
            </span>
            <div className="w-14 sm:w-20 h-2.5 bg-slate-900 rounded-sm overflow-hidden border border-slate-700">
              <div
                className={`h-full transition-all duration-100 ${
                  p1.lacticWall
                    ? "bg-rose-500"
                    : p1.stamina < 30
                      ? "bg-amber-400"
                      : "bg-emerald-400"
                }`}
                style={{ width: `${Math.round(p1.stamina)}%` }}
              />
            </div>
          </div>
        </div>

        {/* THE DDR NOTE HIGHWAY! */}
        <DdrHighwayStrip
          notes={p1.upcomingNotes}
          lockout={p1.lockoutActive}
          heat={p1.cavitationHeat}
          beatFrac={p1.beatFrac}
        />
      </div>
    );
  }

  return null;
}

function DdrHighwayStrip({
  notes,
  lockout,
  heat,
  beatFrac,
}: {
  notes: RhythmNotePreview[];
  lockout: boolean;
  heat: number;
  beatFrac: number;
}) {
  // Hit Gate sits at left = 16%; notes glide smoothly from right (100%) -> Hit Gate (16%)!
  const gatePct = 16;
  const pxPerBeatPct = 26;
  const onBeatPulse = !lockout && Math.abs(beatFrac - 0.5) < 0.14;

  return (
    <div className="relative h-10 rounded-lg bg-slate-900/95 border border-slate-700 overflow-hidden">
      {/* Subtle track guide rails */}
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-slate-700/70" />

      {/* Glowing Precision Hit Receptor Gate (pulses right on the beat!) */}
      <div
        className={`absolute top-1 bottom-1 w-11 -ml-5 rounded-lg border-2 flex items-center justify-center transition-all duration-75 ${
          lockout
            ? "bg-rose-500/35 border-rose-400 shadow-[0_0_16px_rgba(244,63,94,0.7)]"
            : onBeatPulse
              ? "bg-amber-300/40 border-yellow-100 scale-105 shadow-[0_0_24px_rgba(253,224,71,0.95)]"
              : "bg-amber-400/20 border-amber-300 shadow-[0_0_14px_rgba(250,204,21,0.5)]"
        }`}
        style={{ left: `${gatePct}%` }}
      >
        <div className={`w-1 h-full rounded-full ${onBeatPulse ? "bg-white" : "bg-amber-300/80"}`} />
      </div>

      {/* Gliding DDR Arrow / Chord / Glide Notes! */}
      {notes.map((n) => {
        if (n.consumed) return null;
        const leftPct = gatePct + n.offsetBeats * pxPerBeatPct;
        if (leftPct < -8 || leftPct > 106) return null;
        const near = Math.abs(n.offsetBeats) < 0.16;
        const cfg = getNoteVisual(n.kind);

        return (
          <div
            key={`${n.kind}-${n.id}`}
            style={{ left: `${leftPct}%` }}
            className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-8 px-2.5 rounded-lg border-2 flex items-center gap-1 font-pixel text-[8px] sm:text-[9px] shadow-md whitespace-nowrap ${
              cfg.cls
            } ${near ? "scale-110 ring-2 ring-white" : ""}`}
          >
            {cfg.icon}
            <span>{cfg.label}</span>
          </div>
        );
      })}

      {/* Anti-Spam Cavitation Lockout Overlay Banner */}
      {lockout && (
        <div className="absolute inset-0 bg-rose-950/75 flex items-center justify-center gap-1.5 font-pixel text-[9px] text-rose-200 animate-pulse">
          <AlertTriangle className="w-4 h-4 text-amber-300" />
          <span>
            {heat >= 2
              ? "SPAM CAVITATION STALL! WAIT FOR THE MARK!"
              : "STROKE STALL — HIT THE GOLD LINE!"}
          </span>
        </div>
      )}
    </div>
  );
}

function getNoteVisual(kind: RhythmNotePreview["kind"]) {
  switch (kind) {
    case "L":
      return {
        label: "L",
        icon: <ArrowLeft className="w-3.5 h-3.5" />,
        cls: "bg-sky-500 border-sky-200 text-slate-950",
      };
    case "R":
      return {
        label: "R",
        icon: <ArrowRight className="w-3.5 h-3.5" />,
        cls: "bg-emerald-400 border-emerald-100 text-slate-950",
      };
    case "BOTH":
      return {
        label: "BOTH",
        icon: <Zap className="w-3.5 h-3.5" />,
        cls: "bg-amber-400 border-yellow-100 text-slate-950",
      };
    case "KICK":
      return {
        label: "KICK",
        icon: <ArrowUp className="w-3.5 h-3.5" />,
        cls: "bg-cyan-400 border-cyan-100 text-slate-950",
      };
    case "GLIDE":
      return {
        label: "GLIDE",
        icon: <Hand className="w-3.5 h-3.5" />,
        cls: "bg-rose-600/90 border-rose-200 text-white",
      };
    case "TURN":
      return {
        label: "TURN!",
        icon: <RotateCw className="w-3.5 h-3.5" />,
        cls: "bg-yellow-300 border-white text-slate-950",
      };
    case "BREAKOUT":
      return {
        label: "UP!",
        icon: <ArrowUp className="w-3.5 h-3.5" />,
        cls: "bg-amber-400 border-white text-slate-950",
      };
    default:
      return {
        label: "O2",
        icon: <Zap className="w-3 h-3" />,
        cls: "bg-sky-400 border-white text-slate-950",
      };
  }
}

function getJudgeStyle(judge: RaceHudSnapshot["p1"]["lastJudge"], deltaMs: number) {
  if (!judge) return null;
  switch (judge) {
    case "PERFECT":
      return {
        label: `★ PERFECT (${deltaMs >= 0 ? "+" : ""}${deltaMs}ms)`,
        cls: "bg-amber-400 text-slate-950 border-yellow-100",
      };
    case "GREAT":
      return {
        label: `GREAT (${deltaMs >= 0 ? "+" : ""}${deltaMs}ms)`,
        cls: "bg-emerald-500 text-slate-950 border-emerald-200",
      };
    case "GOOD":
      return {
        label: `GOOD (${deltaMs >= 0 ? "+" : ""}${deltaMs}ms)`,
        cls: "bg-sky-500 text-slate-950 border-sky-200",
      };
    case "EARLY_MISS":
      return {
        label: `◄ EARLY SLIP (${deltaMs}ms)`,
        cls: "bg-rose-600 text-white border-rose-300",
      };
    case "LATE_MISS":
      return {
        label: `LATE DRAG (+${deltaMs}ms) ►`,
        cls: "bg-rose-600 text-white border-rose-300",
      };
    case "GLIDE_VIOLATION":
      return {
        label: "✕ GLIDE BROKEN!",
        cls: "bg-rose-600 text-white border-rose-300",
      };
    case "WRONG_ARM":
      return {
        label: "✕ WRONG ARM!",
        cls: "bg-orange-500 text-slate-950 border-orange-200",
      };
    case "MASH_CAVITATION":
      return {
        label: "✕ MASH CAVITATION!",
        cls: "bg-rose-600 text-white border-rose-300",
      };
  }
}
