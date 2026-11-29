"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Home,
  Heart,
  Zap,
  ArrowUp,
} from "lucide-react";
import { audioEngine } from "@/game/audio";
import { formatSwimTime } from "@/game/data";
import { SwimRaceEngine } from "@/game/engine";
import {
  DifficultyMode,
  EventKind,
  GameMode,
  KitId,
  RaceHudSnapshot,
  RaceResult,
  VenueConfig,
} from "@/game/types";

interface RaceViewProps {
  venue: VenueConfig;
  eventId: EventKind;
  mode: GameMode;
  difficulty: DifficultyMode;
  p1KitId: KitId;
  p2KitId?: KitId;
  soundEnabled: boolean;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onToggleSound: () => void;
  onExit: () => void;
  onFinish: (result: RaceResult) => void;
}

export function RaceView({
  venue,
  eventId,
  mode,
  difficulty,
  p1KitId,
  p2KitId,
  soundEnabled,
  isFullscreen,
  onToggleFullscreen,
  onToggleSound,
  onExit,
  onFinish,
}: RaceViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SwimRaceEngine | null>(null);
  const [hud, setHud] = useState<RaceHudSnapshot | null>(null);
  const hudRef = useRef<RaceHudSnapshot | null>(null);
  hudRef.current = hud;
  const [paused, setPaused] = useState(false);
  const [raceKey, setRaceKey] = useState(0);

  // Track visual pressed states for arcade feedback
  const [p1LeftDown, setP1LeftDown] = useState(false);
  const [p1RightDown, setP1RightDown] = useState(false);
  const [p2LeftDown, setP2LeftDown] = useState(false);
  const [p2RightDown, setP2RightDown] = useState(false);

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setPaused(false);

    const engine = new SwimRaceEngine(canvas, {
      venue,
      eventId,
      mode,
      difficulty,
      p1KitId,
      p2KitId,
      onHudUpdate: (snap) => setHud(snap),
      onFinish: (res) => onFinishRef.current(res),
    });
    engineRef.current = engine;
    engine.start();

    return () => {
      engine.stop();
      engineRef.current = null;
    };
  }, [venue, eventId, mode, difficulty, p1KitId, p2KitId, raceKey]);

  const togglePause = useCallback(() => {
    audioEngine.playUiClick();
    setPaused((prev) => {
      const next = !prev;
      engineRef.current?.setPaused(next);
      return next;
    });
  }, []);

  const handleRestart = useCallback(() => {
    audioEngine.playUiClick();
    setRaceKey((k) => k + 1);
  }, []);

  // Keyboard support for Mac / Desktop / External iPad Keyboard!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const code = e.code;
      if (code === "Escape" || code === "KeyP") {
        togglePause();
        return;
      }
      const eng = engineRef.current;
      if (!eng) return;

      if (mode === "versus") {
        // P1: A / D / W (surface) / Q or E (boost)
        if (code === "KeyA") {
          setP1LeftDown(true);
          eng.handleInputDown(0, "L");
        } else if (code === "KeyD") {
          setP1RightDown(true);
          eng.handleInputDown(0, "R");
        } else if (code === "KeyW") {
          eng.triggerManualBreakout(0);
        } else if (code === "KeyS" || code === "ShiftLeft") {
          eng.triggerTessaBoost(0);
        }
        // P2: ArrowLeft / ArrowRight / ArrowUp / ArrowDown
        if (code === "ArrowLeft") {
          setP2LeftDown(true);
          eng.handleInputDown(1, "L");
        } else if (code === "ArrowRight") {
          setP2RightDown(true);
          eng.handleInputDown(1, "R");
        } else if (code === "ArrowUp") {
          eng.triggerManualBreakout(1);
        } else if (code === "ArrowDown" || code === "ShiftRight") {
          eng.triggerTessaBoost(1);
        }
      } else {
        // Single-player: A/ArrowLeft = L, D/ArrowRight = R, Space = BOTH (Butterfly/Dive/Boost), W/ArrowUp = Surface!
        if (code === "KeyA" || code === "ArrowLeft") {
          e.preventDefault();
          setP1LeftDown(true);
          eng.handleInputDown(0, "L");
        } else if (code === "KeyD" || code === "ArrowRight") {
          e.preventDefault();
          setP1RightDown(true);
          eng.handleInputDown(0, "R");
        } else if (code === "Space") {
          e.preventDefault();
          const cur = hudRef.current;
          if (cur?.p1.cheerMeter && cur.p1.cheerMeter >= 100 && cur.p1.phase === "swimming") {
            eng.triggerTessaBoost(0);
          } else {
            setP1LeftDown(true);
            setP1RightDown(true);
            eng.handleInputDown(0, "BOTH");
          }
        } else if (code === "KeyW" || code === "ArrowUp") {
          e.preventDefault();
          eng.triggerManualBreakout(0);
        } else if (code === "KeyB" || code === "ShiftLeft" || code === "ShiftRight") {
          e.preventDefault();
          eng.triggerTessaBoost(0);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      const eng = engineRef.current;
      if (!eng) return;

      if (mode === "versus") {
        if (code === "KeyA") {
          setP1LeftDown(false);
          eng.handleInputUp(0, "L");
        } else if (code === "KeyD") {
          setP1RightDown(false);
          eng.handleInputUp(0, "R");
        } else if (code === "ArrowLeft") {
          setP2LeftDown(false);
          eng.handleInputUp(1, "L");
        } else if (code === "ArrowRight") {
          setP2RightDown(false);
          eng.handleInputUp(1, "R");
        }
      } else {
        if (code === "KeyA" || code === "ArrowLeft") {
          setP1LeftDown(false);
          eng.handleInputUp(0, "L");
        } else if (code === "KeyD" || code === "ArrowRight") {
          setP1RightDown(false);
          eng.handleInputUp(0, "R");
        } else if (code === "Space") {
          setP1LeftDown(false);
          setP1RightDown(false);
          eng.handleInputUp(0, "BOTH");
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [mode, togglePause]);

  const p1 = hud?.p1;
  const p2 = hud?.p2;

  const isStartPhase = p1?.phase === "block_ready" || p1?.phase === "block_charge";
  const isUnderwater = p1?.phase === "underwater";
  const isButterfly = p1?.phase === "swimming" && p1?.stroke === "butterfly";
  const isBreast = p1?.phase === "swimming" && p1?.stroke === "breaststroke";
  const isTurn = Boolean(p1?.turnWindowOpen);
  const boostReady = (p1?.cheerMeter ?? 0) >= 100 && !p1?.boostActive;

  const leftHighlight =
    isTurn ||
    isStartPhase ||
    isUnderwater ||
    isButterfly ||
    (p1?.phase === "swimming" && p1?.expectedSide === "L");
  const rightHighlight =
    isTurn ||
    isStartPhase ||
    isUnderwater ||
    isButterfly ||
    (p1?.phase === "swimming" && p1?.expectedSide === "R");

  return (
    <div className="relative flex flex-col w-full h-dvh bg-slate-950 overflow-hidden select-none">
      {/* TOP LED STADIUM HUD BAR */}
      <header className="shrink-0 z-20 flex items-center justify-between gap-2 px-2.5 sm:px-4 py-1.5 bg-slate-950/95 border-b-2 border-sky-500/40">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 rounded bg-red-600 border border-red-400 font-pixel text-[9px] sm:text-[10px] text-white shrink-0">
            {venue.flag}
          </span>
          <div className="min-w-0">
            <div className="font-pixel text-[9px] sm:text-[11px] text-amber-300 truncate">
              {venue.name}
            </div>
            <div className="text-[11px] sm:text-xs text-sky-300 font-semibold leading-tight truncate">
              {hud?.event.name ?? eventId} ·{" "}
              <span className="uppercase text-emerald-300">
                {p1?.stroke ?? "freestyle"}
              </span>{" "}
              · Lap {(p1?.lap ?? 0) + 1}/{p1?.totalLaps ?? 1}
            </div>
          </div>
        </div>

        {/* CENTER LIVE LED TIMER + RANK */}
        <div className="flex items-center gap-2 sm:gap-3 bg-slate-900 border-2 border-slate-700 rounded-md px-2.5 sm:px-3.5 py-1">
          <div className="text-center">
            <div className="text-[9px] uppercase tracking-wider text-slate-400 font-bold leading-none">
              TIME
            </div>
            <div className="font-pixel text-xs sm:text-sm text-amber-300 tabular-nums">
              {formatSwimTime(hud?.elapsed ?? 0)}
            </div>
          </div>
          <div className="h-6 w-px bg-slate-700" />
          <div className="text-center">
            <div className="text-[9px] uppercase tracking-wider text-slate-400 font-bold leading-none">
              RANK
            </div>
            <div className="font-pixel text-xs sm:text-sm text-emerald-400">
              #{p1?.rank ?? 1}
            </div>
          </div>
          {(p1?.combo ?? 0) >= 2 && (
            <>
              <div className="hidden sm:block h-6 w-px bg-slate-700" />
              <div className="hidden sm:block text-center">
                <div className="text-[9px] uppercase tracking-wider text-amber-400 font-bold leading-none">
                  FLOW
                </div>
                <div className="font-pixel text-xs text-amber-300">
                  x{p1?.combo}
                </div>
              </div>
            </>
          )}
        </div>

        {/* RIGHT UTILITY BUTTONS */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={onToggleSound}
            aria-label="Toggle sound"
            className="p-1.5 sm:p-2 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sky-300"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            onClick={onToggleFullscreen}
            aria-label="Toggle fullscreen"
            className="p-1.5 sm:p-2 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sky-300"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
          <button
            onClick={togglePause}
            aria-label="Pause"
            className="p-1.5 sm:p-2 rounded bg-amber-500 hover:bg-amber-400 border border-amber-300 text-slate-950 font-bold"
          >
            {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* MAIN 16-BIT PIXEL CANVAS STAGE */}
      <main className="relative flex-1 min-h-0 w-full bg-slate-950 flex items-center justify-center overflow-hidden">
        <canvas
          ref={canvasRef}
          className="pixelated w-full h-full block"
        />

        {/* MOM TESSA LIVE CHEER TICKER PILL (top-left over pool) */}
        {hud?.tessaSign && (
          <div className="pointer-events-none absolute top-2 left-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-600/90 border border-amber-300 shadow-lg">
            <Heart className="w-3.5 h-3.5 text-amber-300 fill-amber-300 shrink-0" />
            <span className="font-pixel text-[8px] sm:text-[9px] text-white tracking-tight">
              MOM TESSA: {hud.tessaSign}
            </span>
          </div>
        )}

        {/* PAUSE OVERLAY */}
        {paused && (
          <div className="absolute inset-0 z-30 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="pixel-card-gold rounded-xl p-5 sm:p-6 w-full max-w-sm text-center space-y-4">
              <h2 className="font-pixel text-base sm:text-lg text-amber-300">
                RACE PAUSED
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                Take a breather! Mom Tessa is saving your towel.
              </p>
              <div className="grid grid-cols-1 gap-2.5">
                <button
                  onClick={togglePause}
                  className="arcade-btn w-full py-3 rounded-lg bg-emerald-500 text-slate-950 font-pixel text-xs flex items-center justify-center gap-2"
                >
                  <Play className="w-4 h-4" /> RESUME SWIM
                </button>
                <button
                  onClick={handleRestart}
                  className="arcade-btn w-full py-3 rounded-lg bg-sky-500 text-slate-950 font-pixel text-xs flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" /> RESTART RACE
                </button>
                <button
                  onClick={() => {
                    audioEngine.playUiClick();
                    onExit();
                  }}
                  className="arcade-btn w-full py-3 rounded-lg bg-slate-700 text-white font-pixel text-xs flex items-center justify-center gap-2"
                >
                  <Home className="w-4 h-4" /> TOUR MENU
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* BOTTOM TACTILE CONTROLLER DOCK (ERGONOMIC FOR iPAD + FOLD 7 + MOBILE + DESKTOP!) */}
      {mode === "versus" ? (
        /* 2-PLAYER SPLIT CONTROLLER DOCK */
        <footer className="shrink-0 z-20 bg-slate-950 border-t-2 border-amber-400/50 px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid grid-cols-2 gap-2">
          {/* P1 YOHAN CONTROLS */}
          <div className="flex flex-col gap-1.5 bg-slate-900/90 border-2 border-red-500/60 rounded-lg p-1.5">
            <div className="flex items-center justify-between px-1">
              <span className="font-pixel text-[8px] text-amber-300">
                P1: YOHAN (#{p1?.rank ?? 1})
              </span>
              <button
                onPointerDown={(e) => {
                  e.preventDefault();
                  engineRef.current?.triggerTessaBoost(0);
                }}
                disabled={(p1?.cheerMeter ?? 0) < 100}
                className={`px-2 py-0.5 rounded font-pixel text-[8px] ${
                  (p1?.cheerMeter ?? 0) >= 100
                    ? "bg-amber-400 text-slate-950 animate-boost-glow"
                    : "bg-slate-800 text-slate-500"
                }`}
              >
                BOOST {Math.round(p1?.cheerMeter ?? 0)}%
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onPointerDown={(e) => {
                  e.preventDefault();
                  setP1LeftDown(true);
                  engineRef.current?.handleInputDown(0, "L");
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  setP1LeftDown(false);
                  engineRef.current?.handleInputUp(0, "L");
                }}
                onPointerCancel={() => {
                  setP1LeftDown(false);
                  engineRef.current?.handleInputUp(0, "L");
                }}
                className={`arcade-btn py-3.5 rounded-lg font-pixel text-[10px] ${
                  p1LeftDown ? "arcade-btn-pressed bg-sky-300" : "bg-sky-500"
                } text-slate-950`}
              >
                {p1?.turnWindowOpen ? "TURN!" : "◄ LEFT (A)"}
              </button>
              <button
                onPointerDown={(e) => {
                  e.preventDefault();
                  setP1RightDown(true);
                  engineRef.current?.handleInputDown(0, "R");
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  setP1RightDown(false);
                  engineRef.current?.handleInputUp(0, "R");
                }}
                onPointerCancel={() => {
                  setP1RightDown(false);
                  engineRef.current?.handleInputUp(0, "R");
                }}
                className={`arcade-btn py-3.5 rounded-lg font-pixel text-[10px] ${
                  p1RightDown ? "arcade-btn-pressed bg-emerald-300" : "bg-emerald-500"
                } text-slate-950`}
              >
                {p1?.turnWindowOpen ? "TURN!" : "RIGHT (D) ►"}
              </button>
            </div>
          </div>

          {/* P2 CHALLENGER CONTROLS */}
          <div className="flex flex-col gap-1.5 bg-slate-900/90 border-2 border-sky-500/60 rounded-lg p-1.5">
            <div className="flex items-center justify-between px-1">
              <span className="font-pixel text-[8px] text-sky-300">
                P2: CHALLENGER (#{p2?.rank ?? 2})
              </span>
              <button
                onPointerDown={(e) => {
                  e.preventDefault();
                  engineRef.current?.triggerTessaBoost(1);
                }}
                disabled={(p2?.cheerMeter ?? 0) < 100}
                className={`px-2 py-0.5 rounded font-pixel text-[8px] ${
                  (p2?.cheerMeter ?? 0) >= 100
                    ? "bg-amber-400 text-slate-950 animate-boost-glow"
                    : "bg-slate-800 text-slate-500"
                }`}
              >
                BOOST {Math.round(p2?.cheerMeter ?? 0)}%
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onPointerDown={(e) => {
                  e.preventDefault();
                  setP2LeftDown(true);
                  engineRef.current?.handleInputDown(1, "L");
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  setP2LeftDown(false);
                  engineRef.current?.handleInputUp(1, "L");
                }}
                onPointerCancel={() => {
                  setP2LeftDown(false);
                  engineRef.current?.handleInputUp(1, "L");
                }}
                className={`arcade-btn py-3.5 rounded-lg font-pixel text-[10px] ${
                  p2LeftDown ? "arcade-btn-pressed bg-amber-300" : "bg-amber-500"
                } text-slate-950`}
              >
                {p2?.turnWindowOpen ? "TURN!" : "◄ LEFT (←)"}
              </button>
              <button
                onPointerDown={(e) => {
                  e.preventDefault();
                  setP2RightDown(true);
                  engineRef.current?.handleInputDown(1, "R");
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  setP2RightDown(false);
                  engineRef.current?.handleInputUp(1, "R");
                }}
                onPointerCancel={() => {
                  setP2RightDown(false);
                  engineRef.current?.handleInputUp(1, "R");
                }}
                className={`arcade-btn py-3.5 rounded-lg font-pixel text-[10px] ${
                  p2RightDown ? "arcade-btn-pressed bg-rose-300" : "bg-rose-500"
                } text-slate-950`}
              >
                {p2?.turnWindowOpen ? "TURN!" : "RIGHT (→) ►"}
              </button>
            </div>
          </div>
        </footer>
      ) : (
        /* SINGLE-PLAYER ERGONOMIC TABLET / FOLD 7 CONTROLLER DOCK */
        <footer className="shrink-0 z-20 bg-slate-950/95 border-t-2 border-sky-500/40 px-2.5 sm:px-5 py-2 pb-[max(0.55rem,env(safe-area-inset-bottom))]">
          <div className="max-w-5xl mx-auto grid grid-cols-[1fr_auto_1fr] items-stretch gap-2.5 sm:gap-4">
            {/* LEFT THUMB PAD */}
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                setP1LeftDown(true);
                engineRef.current?.handleInputDown(0, "L");
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                setP1LeftDown(false);
                engineRef.current?.handleInputUp(0, "L");
              }}
              onPointerLeave={() => {
                if (p1LeftDown) {
                  setP1LeftDown(false);
                  engineRef.current?.handleInputUp(0, "L");
                }
              }}
              onPointerCancel={() => {
                setP1LeftDown(false);
                engineRef.current?.handleInputUp(0, "L");
              }}
              className={`arcade-btn rounded-xl py-3 sm:py-4 px-3 flex flex-col items-center justify-center gap-1 ${
                isTurn
                  ? "bg-amber-400 text-slate-950"
                  : p1LeftDown
                    ? "arcade-btn-pressed bg-sky-300 text-slate-950"
                    : leftHighlight
                      ? "bg-sky-500 text-slate-950 ring-2 ring-sky-200"
                      : "bg-slate-800 text-sky-300"
              }`}
            >
              <span className="font-pixel text-[10px] sm:text-xs">
                {isStartPhase
                  ? "HOLD & RELEASE POP!"
                  : isUnderwater
                    ? "HOLD: DIVE LONGER"
                    : isTurn
                      ? "FLIP TURN!"
                      : isButterfly
                        ? "LEFT WING"
                        : isBreast
                          ? `BREAST: ${(p1?.breastStage ?? "pull").toUpperCase()}`
                          : "◄ LEFT STROKE"}
              </span>
              <span className="text-[10px] sm:text-xs font-bold opacity-80">
                {isStartPhase
                  ? "Release on GREEN BEEP (A)"
                  : isUnderwater
                    ? "Or tap to Dolphin Kick (A)"
                    : "Key: A or ←"}
              </span>
            </button>

            {/* CENTER ACTION: MOM TESSA SUPER-BOOST / BUTTERFLY SURGE / SURFACE UP! */}
            <div className="flex flex-col justify-between gap-1.5 min-w-[128px] sm:min-w-[180px]">
              {isUnderwater ? (
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    engineRef.current?.triggerManualBreakout(0);
                  }}
                  className="arcade-btn flex-1 rounded-xl px-3 py-2 bg-cyan-400 text-slate-950 flex flex-col items-center justify-center gap-0.5"
                >
                  <span className="font-pixel text-[9px] sm:text-[10px] flex items-center gap-1">
                    <ArrowUp className="w-3.5 h-3.5" /> SURFACE NOW!
                  </span>
                  <span className="text-[10px] font-bold">
                    {(p1?.underwaterDistance ?? 0).toFixed(1)}m / 15m (W/↑)
                  </span>
                </button>
              ) : isButterfly && !boostReady ? (
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setP1LeftDown(true);
                    setP1RightDown(true);
                    engineRef.current?.handleInputDown(0, "BOTH");
                  }}
                  onPointerUp={(e) => {
                    e.preventDefault();
                    setP1LeftDown(false);
                    setP1RightDown(false);
                    engineRef.current?.handleInputUp(0, "BOTH");
                  }}
                  className="arcade-btn flex-1 rounded-xl px-3 py-2 bg-amber-400 text-slate-950 flex flex-col items-center justify-center gap-0.5"
                >
                  <span className="font-pixel text-[9px] sm:text-[10px] flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5" /> FLY SURGE!
                  </span>
                  <span className="text-[10px] font-bold">
                    Tap BOTH or Space
                  </span>
                </button>
              ) : (
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    engineRef.current?.triggerTessaBoost(0);
                  }}
                  disabled={!boostReady}
                  className={`arcade-btn flex-1 rounded-xl px-3 py-2 flex flex-col items-center justify-center gap-1 ${
                    boostReady
                      ? "bg-gradient-to-b from-amber-300 to-rose-500 text-slate-950 animate-boost-glow"
                      : p1?.boostActive
                        ? "bg-amber-400 text-slate-950"
                        : "bg-slate-900 text-slate-300 border-slate-700"
                  }`}
                >
                  <span className="font-pixel text-[8px] sm:text-[10px] flex items-center gap-1">
                    <Heart
                      className={`w-3.5 h-3.5 ${
                        boostReady || p1?.boostActive
                          ? "text-rose-700 fill-rose-700"
                          : "text-rose-400 fill-rose-400"
                      }`}
                    />
                    {p1?.boostActive
                      ? "TESSA BOOST ON!"
                      : boostReady
                        ? "MOM TESSA BOOST!"
                        : "MOM CHEER"}
                  </span>
                  {/* Live Tessa Cheer Progress Bar */}
                  <div className="w-full h-2.5 bg-slate-950/70 rounded-sm overflow-hidden border border-slate-700">
                    <div
                      className="h-full bg-gradient-to-r from-rose-500 via-amber-400 to-yellow-300 transition-all duration-100"
                      style={{
                        width: `${p1?.boostActive ? 100 : Math.round(p1?.cheerMeter ?? 0)}%`,
                      }}
                    />
                  </div>
                </button>
              )}
            </div>

            {/* RIGHT THUMB PAD */}
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                setP1RightDown(true);
                engineRef.current?.handleInputDown(0, "R");
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                setP1RightDown(false);
                engineRef.current?.handleInputUp(0, "R");
              }}
              onPointerLeave={() => {
                if (p1RightDown) {
                  setP1RightDown(false);
                  engineRef.current?.handleInputUp(0, "R");
                }
              }}
              onPointerCancel={() => {
                setP1RightDown(false);
                engineRef.current?.handleInputUp(0, "R");
              }}
              className={`arcade-btn rounded-xl py-3 sm:py-4 px-3 flex flex-col items-center justify-center gap-1 ${
                isTurn
                  ? "bg-amber-400 text-slate-950"
                  : p1RightDown
                    ? "arcade-btn-pressed bg-emerald-300 text-slate-950"
                    : rightHighlight
                      ? "bg-emerald-500 text-slate-950 ring-2 ring-emerald-200"
                      : "bg-slate-800 text-emerald-300"
              }`}
            >
              <span className="font-pixel text-[10px] sm:text-xs">
                {isStartPhase
                  ? "HOLD & RELEASE POP!"
                  : isUnderwater
                    ? "TAP: DOLPHIN KICK!"
                    : isTurn
                      ? "FLIP TURN!"
                      : isButterfly
                        ? "RIGHT WING"
                        : isBreast
                          ? `BREAST: ${(p1?.breastStage ?? "pull").toUpperCase()}`
                          : "RIGHT STROKE ►"}
              </span>
              <span className="text-[10px] sm:text-xs font-bold opacity-80">
                {isStartPhase
                  ? "Short or Long Arc (D)"
                  : isUnderwater
                    ? "Chain kicks to 15m! (D)"
                    : "Key: D or →"}
              </span>
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
