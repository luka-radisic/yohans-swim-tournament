"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Camera,
  Heart,
  Home,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { audioEngine } from "@/game/audio";
import { formatSwimTime } from "@/game/data";
import { SwimRaceEngine } from "@/game/engine";
import {
  CameraMode,
  DifficultyMode,
  EventKind,
  GameMode,
  KitId,
  RaceHudSnapshot,
  RaceResult,
  UpgradeLevels,
  VenueConfig,
} from "@/game/types";
import { DdrRhythmHighway } from "./DdrRhythmHighway";
import { TessaPixelPortrait } from "./PixelPortraits";

interface RaceViewProps {
  venue: VenueConfig;
  eventId: EventKind;
  mode: GameMode;
  difficulty: DifficultyMode;
  cameraMode: CameraMode;
  p1KitId: KitId;
  p2KitId?: KitId;
  upgrades: UpgradeLevels;
  pureTimeTrial: boolean;
  ghostEnabled: boolean;
  soundEnabled: boolean;
  isFullscreen: boolean;
  onChangeCameraMode: (m: CameraMode) => void;
  onToggleFullscreen: () => void;
  onToggleSound: () => void;
  onExit: () => void;
  onFinish: (result: RaceResult) => void;
}

const CAMERA_CYCLE: CameraMode[] = ["auto", "iso", "side"];
const CAMERA_LABELS: Record<CameraMode, string> = {
  auto: "AUTO CAM",
  iso: "ISO 2.5D",
  side: "SIDE HD-2D",
};

export function RaceView({
  venue,
  eventId,
  mode,
  difficulty,
  cameraMode,
  p1KitId,
  p2KitId,
  upgrades,
  pureTimeTrial,
  ghostEnabled,
  soundEnabled,
  isFullscreen,
  onChangeCameraMode,
  onToggleFullscreen,
  onToggleSound,
  onExit,
  onFinish,
}: RaceViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SwimRaceEngine | null>(null);
  const [hud, setHud] = useState<RaceHudSnapshot | null>(null);
  const spaceHeld = useRef(false);

  const [paused, setPaused] = useState(false);
  const [raceKey, setRaceKey] = useState(0);
  const [p1LeftDown, setP1LeftDown] = useState(false);
  const [p1RightDown, setP1RightDown] = useState(false);

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setPaused(false);
    setP1LeftDown(false);
    setP1RightDown(false);
    spaceHeld.current = false;
    setHud(null);

    const engine = new SwimRaceEngine(canvas, {
      venue,
      eventId,
      mode,
      difficulty,
      cameraMode,
      p1KitId,
      p2KitId,
      upgrades,
      pureTimeTrial,
      ghostEnabled,
      onHudUpdate: (snap) => setHud(snap),
      onFinish: (res) => onFinishRef.current(res),
    });
    engineRef.current = engine;
    const pauseWhenHidden = () => {
      if (!document.hidden) return;
      spaceHeld.current = false;
      engine.setPaused(true);
      setPaused(true);
      setP1LeftDown(false);
      setP1RightDown(false);
    };
    document.addEventListener("visibilitychange", pauseWhenHidden);
    pauseWhenHidden();
    engine.start();

    return () => {
      document.removeEventListener("visibilitychange", pauseWhenHidden);
      engine.stop();
      engineRef.current = null;
    };
    // cameraMode synced live via separate effect so toggling camera NEVER resets race!
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venue, eventId, mode, difficulty, p1KitId, p2KitId, pureTimeTrial, ghostEnabled, raceKey]);

  useEffect(() => {
    engineRef.current?.setCameraMode(cameraMode);
  }, [cameraMode]);

  const cycleCamera = useCallback(() => {
    audioEngine.playUiClick();
    const next = CAMERA_CYCLE[(CAMERA_CYCLE.indexOf(cameraMode) + 1) % CAMERA_CYCLE.length];
    onChangeCameraMode(next);
  }, [cameraMode, onChangeCameraMode]);

  const togglePause = useCallback(() => {
    audioEngine.playUiClick();
    spaceHeld.current = false;
    engineRef.current?.setPaused(!paused);
    setP1LeftDown(false);
    setP1RightDown(false);
    setPaused(!paused);
  }, [paused]);

  const handleRestart = useCallback(() => {
    audioEngine.playUiClick();
    setRaceKey((k) => k + 1);
  }, []);

  // Zero-drop Steam Keyboard Controls!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const code = e.code;
      if (code === "Escape" || code === "KeyP") {
        togglePause();
        return;
      }
      if (paused && code !== "KeyR") return;
      if (code === "KeyC") {
        cycleCamera();
        return;
      }
      if (code === "KeyR") {
        handleRestart();
        return;
      }
      const eng = engineRef.current;
      if (!eng) return;

      if (mode === "versus") {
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
        if (code === "ArrowLeft") eng.handleInputDown(1, "L");
        else if (code === "ArrowRight") eng.handleInputDown(1, "R");
        else if (code === "ArrowUp") eng.triggerManualBreakout(1);
        else if (code === "ArrowDown" || code === "ShiftRight") eng.triggerTessaBoost(1);
      } else {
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
          spaceHeld.current = eng.handleSpaceDown();
          if (spaceHeld.current) {
            setP1LeftDown(true);
            setP1RightDown(true);
          }
        } else if (code === "KeyW" || code === "ArrowUp") {
          e.preventDefault();
          eng.triggerManualBreakout(0);
        } else if (code === "ShiftLeft" || code === "ShiftRight" || code === "KeyB") {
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
        } else if (code === "ArrowLeft") eng.handleInputUp(1, "L");
        else if (code === "ArrowRight") eng.handleInputUp(1, "R");
      } else {
        if (code === "KeyA" || code === "ArrowLeft") {
          setP1LeftDown(false);
          eng.handleInputUp(0, "L");
        } else if (code === "KeyD" || code === "ArrowRight") {
          setP1RightDown(false);
          eng.handleInputUp(0, "R");
        } else if (code === "Space" && spaceHeld.current) {
          spaceHeld.current = false;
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
  }, [mode, paused, togglePause, cycleCamera, handleRestart]);

  const p1 = hud?.p1;
  const isStart = p1?.phase === "block_ready" || p1?.phase === "block_charge";
  const isUnderwater = p1?.phase === "underwater";
  const isDualStroke =
    p1?.phase === "swimming" &&
    (p1.stroke === "butterfly" || p1.stroke === "breaststroke") &&
    p1.strokeCycleStep === 0;
  const isGlideRest =
    p1?.phase === "swimming" && p1.stroke === "breaststroke" && p1.strokeCycleStep === 2;
  const isTurn = Boolean(p1?.turnWindowOpen);
  const boostReady = (p1?.cheerMeter ?? 0) >= 100 && !p1?.boostActive;

  return (
    <div className="relative flex flex-col w-full h-dvh bg-slate-950 overflow-hidden select-none">
      {/* TOP OLYMPIC BROADCAST HUD BAR */}
      <header className="shrink-0 z-20 flex items-center justify-between gap-2 px-2.5 sm:px-4 py-1.5 bg-slate-950/95 border-b border-sky-500/40">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 rounded bg-red-600 border border-red-400 font-pixel text-[9px] text-white shrink-0">
            {venue.flag}
          </span>
          <div className="min-w-0">
            <div className="font-pixel text-[9px] sm:text-[10px] text-amber-300 truncate">
              {venue.name}
            </div>
            <div className="text-[11px] sm:text-xs text-sky-300 font-bold leading-tight truncate">
              {hud?.event.shortName ?? eventId} · Lap {(p1?.lap ?? 0) + 1}/{p1?.totalLaps ?? 1} ·{" "}
              <span className="text-emerald-300">{(p1?.speed ?? 0).toFixed(2)} m/s</span>
            </div>
          </div>
        </div>

        {/* CENTER BROADCAST CLOCK + RANK + PB GHOST SPLIT */}
        <div className="flex items-center gap-2 sm:gap-3 bg-slate-900/95 border border-slate-700 rounded-lg px-2.5 sm:px-3.5 py-1">
          <div className="text-center">
            <div className="text-[9px] text-slate-400 font-bold leading-none">TIME</div>
            <div className="font-pixel text-xs sm:text-sm text-amber-300 tabular-nums">
              {formatSwimTime(hud?.elapsed ?? 0)}
            </div>
          </div>
          <div className="h-6 w-px bg-slate-700" />
          <div className="text-center">
            <div className="text-[9px] text-slate-400 font-bold leading-none">POS</div>
            <div className="font-pixel text-xs sm:text-sm text-emerald-400">
              #{p1?.rank ?? 1}
            </div>
          </div>
          {(p1?.combo ?? 0) >= 2 && (
            <>
              <div className="h-6 w-px bg-slate-700" />
              <div className="text-center">
                <div className="text-[9px] text-amber-400 font-bold leading-none">FLOW</div>
                <div className="font-pixel text-xs text-amber-300">x{p1?.combo}</div>
              </div>
            </>
          )}
          {hud?.ghostDeltaSec !== null && hud?.ghostDeltaSec !== undefined && (
            <>
              <div className="hidden md:block h-6 w-px bg-slate-700" />
              <div className="hidden md:block text-center">
                <div className="text-[9px] text-cyan-300 font-bold leading-none">PB GHOST</div>
                <div
                  className={`font-pixel text-[10px] tabular-nums ${
                    hud.ghostDeltaSec <= 0 ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {hud.ghostDeltaSec <= 0
                    ? `${hud.ghostDeltaSec.toFixed(2)}s`
                    : `+${hud.ghostDeltaSec.toFixed(2)}s`}
                </div>
              </div>
            </>
          )}
        </div>

        {/* RIGHT UTILITY: LIVE CAMERA SWITCHER + AUDIO + FULLSCREEN + PAUSE */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={cycleCamera}
            title="Switch Camera (Key: C)"
            className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400 text-sky-200 font-pixel text-[8px] flex items-center gap-1.5"
          >
            <Camera className="w-3.5 h-3.5 text-amber-300" />
            <span className="hidden sm:inline">{CAMERA_LABELS[cameraMode]}</span>
          </button>
          <button
            onClick={onToggleSound}
            aria-label="Sound"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sky-300"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            onClick={onToggleFullscreen}
            aria-label="Fullscreen"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sky-300"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            onClick={togglePause}
            aria-label="Pause"
            className="p-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 border border-amber-200 text-slate-950 font-bold"
          >
            {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* MAIN 4K RETINA DUAL-CAMERA CANVAS STAGE */}
      <main className="relative flex-1 min-h-0 w-full bg-slate-950 overflow-hidden">
        <canvas ref={canvasRef} className="w-full h-full block" />
        {hud?.canvasUnavailable && (
          <div role="status" className="absolute inset-x-0 top-1/3 text-center text-amber-200">
            Pool view unavailable. Timing and controls are still active.
          </div>
        )}

        {/* EXPRESSIVE OLLIOLLI-STYLE MOM TESSA CORNER POPUP (ZERO OCCLUSION!) */}
        {hud?.tessa.popupVisible && hud.tessa.popupText && (
          <div className="pointer-events-none absolute top-2.5 left-2.5 z-10 flex items-center gap-2.5 max-w-[290px] sm:max-w-sm pr-3.5 pl-1.5 py-1.5 rounded-xl bg-slate-950/90 border-2 shadow-2xl backdrop-blur-md transition-all"
            style={{
              borderColor:
                hud.tessa.popupTone === "warn"
                  ? "#fb7185"
                  : hud.tessa.popupTone === "gold"
                    ? "#facc15"
                    : "#38bdf8",
            }}
          >
            <TessaPixelPortrait className="w-11 h-11 sm:w-12 sm:h-12 shrink-0 rounded-lg" />
            <div className="min-w-0">
              <div className="flex items-center gap-1 font-pixel text-[8px] text-rose-300">
                <Heart className="w-3 h-3 fill-rose-400 text-rose-400 shrink-0" />
                MOM TESSA
              </div>
              <div className="text-xs font-bold text-white leading-snug">
                {hud.tessa.popupText}
              </div>
            </div>
          </div>
        )}

        {/* LIVE MINI POOL PROGRESS TRACKER (Top-Right over pool) */}
        {p1 && (
          <div className="pointer-events-none absolute top-2.5 right-2.5 z-10 bg-slate-950/80 border border-slate-700 rounded-lg px-2.5 py-1.5 backdrop-blur-sm">
            <div className="flex items-center justify-between gap-3 text-[10px] font-bold text-sky-200 mb-1">
              <span>{Math.round(p1.totalDistanceMeters)}m / {hud?.event.distanceMeters}m</span>
              <span className="text-amber-300">{CAMERA_LABELS[cameraMode]}</span>
            </div>
            <div className="w-28 sm:w-36 h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-sky-400 via-cyan-300 to-amber-300"
                style={{
                  width: `${Math.min(100, (p1.totalDistanceMeters / (hud?.event.distanceMeters ?? 50)) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* CRISP 4K DDR RHYTHM HIGHWAY FLOATING CLEANLY AT BOTTOM OF VIEWPORT! */}
        {hud && (
          <div className="absolute bottom-2 left-2 right-2 z-10">
            <DdrRhythmHighway
              hud={hud}
              onSelectDiveStyle={(st) => {
                audioEngine.playUiClick();
                engineRef.current?.setDiveStyle(0, st);
              }}
            />
          </div>
        )}

        {/* PAUSE MODAL */}
        {paused && (
          <div className="absolute inset-0 z-30 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="pixel-card-gold rounded-2xl p-5 sm:p-6 w-full max-w-sm text-center space-y-4">
              <h2 className="font-pixel text-base text-amber-300">RACE PAUSED</h2>
              <p className="text-xs sm:text-sm text-slate-300">
                Hit the DDR marks cleanly — spamming triggers Cavitation Stall! Press{" "}
                <strong className="text-sky-300">C</strong> anytime to switch between{" "}
                <strong className="text-amber-300">Isometric 2.5D</strong> and{" "}
                <strong className="text-sky-300">Side HD-2D</strong>!
              </p>
              <div className="grid grid-cols-1 gap-2.5">
                <button
                  onClick={togglePause}
                  className="arcade-btn w-full py-3 rounded-xl bg-emerald-400 text-slate-950 font-pixel text-xs flex items-center justify-center gap-2"
                >
                  <Play className="w-4 h-4" /> RESUME SWIM
                </button>
                <button
                  onClick={handleRestart}
                  className="arcade-btn w-full py-3 rounded-xl bg-sky-400 text-slate-950 font-pixel text-xs flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" /> INSTANT RESTART (R)
                </button>
                <button
                  onClick={() => {
                    audioEngine.playUiClick();
                    onExit();
                  }}
                  className="arcade-btn w-full py-3 rounded-xl bg-slate-700 text-white font-pixel text-xs flex items-center justify-center gap-2"
                >
                  <Home className="w-4 h-4" /> TOUR MENU
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* BOTTOM TACTILE CONTROLLER DOCK (ERGONOMIC FOR iPAD, FOLD 7, MOBILE & DESKTOP!) */}
      <footer inert={paused} className="shrink-0 z-20 bg-slate-950 border-t border-sky-500/40 px-2.5 sm:px-5 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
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
            className={`arcade-btn rounded-xl py-3 sm:py-3.5 px-3 flex flex-col items-center justify-center gap-0.5 ${
              p1?.lockoutActive
                ? "bg-rose-900/90 text-rose-200 border-rose-500"
                : isGlideRest
                  ? "bg-rose-950/90 text-rose-300 border-rose-500/70"
                  : isTurn
                    ? "bg-amber-400 text-slate-950"
                    : p1LeftDown
                      ? "arcade-btn-pressed bg-sky-300 text-slate-950"
                      : isStart || isUnderwater || isDualStroke || p1?.expectedSide === "L"
                        ? "bg-sky-500 text-slate-950 ring-2 ring-sky-200"
                        : "bg-slate-800 text-sky-300"
            }`}
          >
            <span className="font-pixel text-[10px] sm:text-xs">
              {isStart
                ? "HOLD: SHORT KNIFE"
                : isUnderwater
                  ? "TAP: DOLPHIN KICK"
                  : isTurn
                    ? "FLIP TURN!"
                    : isGlideRest
                      ? "✕ GLIDE — HANDS OFF!"
                      : isDualStroke
                        ? "◄ DUAL PULL (L+R)"
                        : "◄ LEFT (A)"}
            </span>
            <span className="text-[10px] sm:text-xs font-bold opacity-85">
              {isStart
                ? "Release on GREEN BEEP"
                : isUnderwater
                  ? "Hit cyan kick marks!"
                  : "Key: A or ←"}
            </span>
          </button>

          {/* CENTER: BREAKOUT / FLY DUAL BUTTON / MOM TESSA MEGA-CHEER! */}
          <div className="flex flex-col justify-between gap-1 min-w-[136px] sm:min-w-[195px]">
            {isUnderwater ? (
              <button
                onPointerDown={(e) => {
                  e.preventDefault();
                  engineRef.current?.triggerManualBreakout(0);
                }}
                className={`arcade-btn flex-1 rounded-xl px-3 py-2 flex flex-col items-center justify-center gap-0.5 ${
                  p1?.inBreakoutGate
                    ? "bg-amber-400 text-slate-950 animate-boost-glow"
                    : "bg-cyan-400 text-slate-950"
                }`}
              >
                <span className="font-pixel text-[9px] sm:text-[10px] flex items-center gap-1">
                  <ArrowUp className="w-3.5 h-3.5" />
                  {p1?.inBreakoutGate ? "GOLD BREAKOUT!" : "SURFACE NOW"}
                </span>
                <span className="text-[10px] font-bold">Key: W / ↑ / Space</span>
              </button>
            ) : isDualStroke && !boostReady ? (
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
                  <Zap className="w-3.5 h-3.5" />
                  {p1?.stroke === "butterfly" ? "FLY PULL (BOTH!)" : "BREAST PULL!"}
                </span>
                <span className="text-[10px] font-bold">Tap Center or Space</span>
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
                <span className="font-pixel text-[8px] sm:text-[9px] flex items-center gap-1">
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      boostReady || p1?.boostActive
                        ? "text-rose-800 fill-rose-800"
                        : "text-rose-400 fill-rose-400"
                    }`}
                  />
                  {p1?.boostActive
                    ? "MEGA-CHEER ON!"
                    : boostReady
                      ? "MOM TESSA BOOST!"
                      : `MOM CHEER ${Math.round(p1?.cheerMeter ?? 0)}%`}
                </span>
                <div className="w-full h-2.5 bg-slate-950/75 rounded-sm overflow-hidden border border-slate-700">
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
            className={`arcade-btn rounded-xl py-3 sm:py-3.5 px-3 flex flex-col items-center justify-center gap-0.5 ${
              p1?.lockoutActive
                ? "bg-rose-900/90 text-rose-200 border-rose-500"
                : isGlideRest
                  ? "bg-rose-950/90 text-rose-300 border-rose-500/70"
                  : isTurn
                    ? "bg-amber-400 text-slate-950"
                    : p1RightDown
                      ? "arcade-btn-pressed bg-emerald-300 text-slate-950"
                      : isStart || isUnderwater || isDualStroke || p1?.expectedSide === "R"
                        ? "bg-emerald-500 text-slate-950 ring-2 ring-emerald-200"
                        : "bg-slate-800 text-emerald-300"
            }`}
          >
            <span className="font-pixel text-[10px] sm:text-xs">
              {isStart
                ? "HOLD: LONG WHIP"
                : isUnderwater
                  ? "TAP: DOLPHIN KICK"
                  : isTurn
                    ? "FLIP TURN!"
                    : isGlideRest
                      ? "✕ GLIDE — HANDS OFF!"
                      : isDualStroke
                        ? "DUAL PULL (L+R) ►"
                        : p1?.stroke === "butterfly" || p1?.stroke === "breaststroke"
                          ? "KICK SNAP (D) ►"
                          : "RIGHT (D) ►"}
            </span>
            <span className="text-[10px] sm:text-xs font-bold opacity-85">
              {isStart
                ? "Release on GREEN BEEP"
                : isUnderwater
                  ? "Chain kicks to 15m!"
                  : "Key: D or →"}
            </span>
          </button>
        </div>
      </footer>
    </div>
  );
}
