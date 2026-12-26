/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Flashlight, FlashlightOff, Footprints, Volume2, VolumeX } from 'lucide-react';
import { BookOverlay } from './components/BookOverlay';
import { TouchJoystick } from './components/TouchJoystick';
import { CellGameEngine } from './game/engine';
import { BIG_HEAD_STOP_KILL_SECONDS, HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  battery: 100,
  torchOn: true,
  phantomFrozen: false,
  phantomVisible: true,
  phantomZone: 'corridor',
  phantomDistance: 11.4,
  survivedSeconds: 0,
  bestSeconds: 0,
  muted: false,
  breachWarning: 0,
  dangerLevel: 0,
  contextLost: false,
  objective: 'find_fuse',
  hasFuse: false,
  doorUnlocked: false,
  greenLightActive: false,
  nearFuseBox: false,
  pickupNotice: null,
  lookingAtBook: false,
  stamina: 100,
  isRunning: false,
  bigHeadActive: false,
  bigHeadStopTimer: 0,
  fusesCollectedCount: 0,
  fusesInstalledCount: 0,
  inFinalRoom: false,
  finalFusesCollected: 0,
  finalFusesInstalled: 0,
  nearCageBox: false,
  sisterFree: false,
  dialogueText: null,
  dialogueSpeaker: null,
};

const OBJECTIVE_TEXT: Record<HudSnapshot['objective'], string> = {
  find_fuse: 'Find the fuse',
  put_fuse: 'Put fuse in the box',
  escape: 'Escape Cell 333',
  enter_room333: 'Enter Room 333',
  final_fuses: 'Collect 3 fuses',
};

function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<CellGameEngine | null>(null);
  const lookPointerIdRef = useRef<number | null>(null);
  const lastLookRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const gameOverTimeRef = useRef<number>(0);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [canRestart, setCanRestart] = useState(false);
  const [readingBook, setReadingBook] = useState(false);
  const [bookPage, setBookPage] = useState(0);
  const [endingStage, setEndingStage] = useState(0);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new CellGameEngine(container, (snapshot) => {
      setHud((prev) => {
        const enteredEnd =
          prev.phase === 'playing' &&
          (snapshot.phase === 'gameover' || snapshot.phase === 'escaped');
        if (enteredEnd) {
          gameOverTimeRef.current = performance.now();
          setCanRestart(false);
          window.setTimeout(() => setCanRestart(true), 520);
        }
        return snapshot;
      });
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Multi-step black screen ending sequence: white text -> red 2077 text -> THE END
  useEffect(() => {
    if (hud.phase !== 'ending') {
      setEndingStage(0);
      return;
    }
    setEndingStage(0);
    setCanRestart(false);

    const t1 = window.setTimeout(() => setEndingStage(1), 450);
    const t2 = window.setTimeout(() => {
      setEndingStage(2);
      engineRef.current?.playEndingGlitch();
    }, 3100);
    const t3 = window.setTimeout(() => {
      setEndingStage(3);
      gameOverTimeRef.current = performance.now();
      setCanRestart(true);
    }, 5600);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [hud.phase]);

  const handleJoystickChange = useCallback((x: number, y: number) => {
    engineRef.current?.setJoystick(x, y);
  }, []);

  const handleStart = useCallback(() => {
    setReadingBook(false);
    setBookPage(0);
    setEndingStage(0);
    engineRef.current?.startGame();
  }, []);

  const handleRestartTap = useCallback(() => {
    if (!canRestart || performance.now() - gameOverTimeRef.current < 480) return;
    setReadingBook(false);
    setBookPage(0);
    setEndingStage(0);
    engineRef.current?.startGame();
  }, [canRestart]);

  const handleOpenBook = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setBookPage(0);
    setReadingBook(true);
    engineRef.current?.setReadingBook(true);
  }, []);

  const handleCloseBook = useCallback(() => {
    setReadingBook(false);
    engineRef.current?.setReadingBook(false);
  }, []);

  const handlePrevPage = useCallback(() => {
    setBookPage((p) => {
      if (p <= 0) return 0;
      engineRef.current?.playPageTurn();
      return p - 1;
    });
  }, []);

  const handleNextPage = useCallback(() => {
    setBookPage((p) => {
      if (p >= 2) return 2;
      engineRef.current?.playPageTurn();
      return p + 1;
    });
  }, []);

  const handleToggleTorch = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    engineRef.current?.toggleTorch();
  }, []);

  const handleRunDown = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    engineRef.current?.setRunning(true);
  }, []);

  const handleRunUp = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    engineRef.current?.setRunning(false);
  }, []);

  const handleToggleMute = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    engineRef.current?.toggleMute();
  }, []);

  const handlePlaceFuse = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    engineRef.current?.placeFuse();
  }, []);

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (hud.phase !== 'playing') return;
    if (lookPointerIdRef.current !== null) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lookPointerIdRef.current = e.pointerId;
    lastLookRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerIdRef.current) return;
    const dx = e.clientX - lastLookRef.current.x;
    const dy = e.clientY - lastLookRef.current.y;
    lastLookRef.current = { x: e.clientX, y: e.clientY };
    engineRef.current?.applyLookDelta(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerIdRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    lookPointerIdRef.current = null;
  };

  const batteryPct = Math.ceil(hud.battery);
  const batteryBarColor =
    batteryPct <= 18 ? '#ef4444' : batteryPct <= 35 ? '#f59e0b' : '#f3f1ed';
  const staminaPct = Math.ceil(hud.stamina);
  const staminaBarColor =
    staminaPct <= 22 ? '#ef4444' : hud.isRunning ? '#fbbf24' : '#94a3b8';
  const vignetteOpacity =
    hud.phase === 'playing'
      ? Math.min(
          0.72,
          hud.dangerLevel * 0.36 +
            hud.breachWarning * 0.34 +
            (hud.bigHeadActive ? (hud.bigHeadStopTimer / BIG_HEAD_STOP_KILL_SECONDS) * 0.42 : 0),
        )
      : 0;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#050203] select-none">
      {/* Isolated WebGL canvas container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Right-side drag-to-look touch surface (and fallback full-screen look above center) */}
      {hud.phase === 'playing' && (
        <div
          aria-label="Look around area"
          onPointerDown={handleLookDown}
          onPointerMove={handleLookMove}
          onPointerUp={handleLookUp}
          onPointerCancel={handleLookUp}
          className="absolute inset-0 z-10 touch-none"
        />
      )}

      {/* Atmospheric red danger vignette */}
      {hud.phase === 'playing' && vignetteOpacity > 0.02 && !hud.greenLightActive && (
        <div
          className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-150"
          style={{
            opacity: vignetteOpacity,
            background:
              'radial-gradient(circle at center, rgba(120,0,0,0) 42%, rgba(165,12,16,0.92) 100%)',
          }}
        />
      )}

      {/* Brief green wash while ceiling light turns green for 2 seconds */}
      {hud.phase === 'playing' && hud.greenLightActive && (
        <div
          className="pointer-events-none absolute inset-0 z-20"
          style={{
            background:
              'radial-gradient(circle at center, rgba(34,197,94,0.14) 20%, rgba(21,128,61,0.48) 100%)',
          }}
        />
      )}

      {/* Context lost graceful fallback */}
      {hud.contextLost && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#090405] p-6 text-center">
          <p className="font-display text-4xl font-bold tracking-wider text-red-500">
            Graphics Context Interrupted
          </p>
          <p className="mt-2 text-sm text-neutral-300">
            Please reload the page to restore Cell 333.
          </p>
        </div>
      )}

      {/* ── PLAYING HUD ───────────────────────────────────────────────────── */}
      {hud.phase === 'playing' && (
        <>
          {/* Compact Top HUD Strip */}
          <div className="pointer-events-none absolute top-0 left-0 right-0 z-30 flex items-start justify-between gap-3 px-4 pt-[max(14px,env(safe-area-inset-top))] sm:px-6">
            {/* Battery & Stamina Bars */}
            <div className="flex flex-col gap-2 min-w-[116px] sm:min-w-[162px]">
              <div className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-2 text-[11px] tracking-wide text-neutral-200 font-mono-tech">
                  <span>BATTERY</span>
                  <span style={{ color: batteryPct <= 18 ? '#f87171' : '#f3f1ed' }}>
                    {batteryPct}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden border border-white/25 bg-black/75">
                  <div
                    className="h-full transition-[width] duration-75 ease-linear"
                    style={{
                      width: `${Math.max(0, Math.min(100, hud.battery))}%`,
                      backgroundColor: batteryBarColor,
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-2 text-[11px] tracking-wide text-neutral-300 font-mono-tech">
                  <span>STAMINA</span>
                  <span style={{ color: staminaPct <= 22 ? '#f87171' : '#cbd5e1' }}>
                    {staminaPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden border border-white/20 bg-black/75">
                  <div
                    className="h-full transition-[width] duration-75 ease-linear"
                    style={{
                      width: `${Math.max(0, Math.min(100, hud.stamina))}%`,
                      backgroundColor: staminaBarColor,
                    }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 text-[10px] tracking-wide text-neutral-400 font-mono-tech whitespace-nowrap">
                <span>{formatTime(hud.survivedSeconds)}</span>
                <span aria-hidden="true">/</span>
                <span>{hud.torchOn && hud.battery > 0 ? 'ON' : hud.battery <= 0 ? 'DEAD' : 'OFF'}</span>
              </div>
            </div>

            {/* Objective text on top */}
            <div className="flex flex-col items-center text-center pt-0.5 max-w-[185px] sm:max-w-sm">
              <div className="flex items-baseline gap-2">
                <p
                  className="font-display text-lg sm:text-2xl font-bold tracking-[0.06em] leading-tight whitespace-nowrap"
                  style={{
                    color:
                      hud.sisterFree || hud.doorUnlocked
                        ? '#4ade80'
                        : hud.hasFuse
                          ? '#fbbf24'
                          : '#f3f1ed',
                  }}
                >
                  {hud.inFinalRoom
                    ? hud.sisterFree
                      ? 'Sister free'
                      : hud.finalFusesCollected >= 3
                        ? 'Open the cage'
                        : OBJECTIVE_TEXT.final_fuses
                    : OBJECTIVE_TEXT[hud.objective]}
                </p>
                {hud.inFinalRoom && !hud.sisterFree && (
                  <span className="font-mono-tech text-[11px] text-amber-300">
                    {hud.finalFusesCollected}/3
                  </span>
                )}
                {!hud.inFinalRoom && !hud.doorUnlocked && (
                  <span className="font-mono-tech text-[11px] text-neutral-300">
                    {hud.fusesCollectedCount}/2
                  </span>
                )}
              </div>
              {hud.pickupNotice && (
                <p className="mt-0.5 font-mono-tech text-[11px] tracking-[0.14em] text-neutral-200">
                  {hud.pickupNotice}
                </p>
              )}
              {hud.bigHeadActive && !hud.inFinalRoom && (
                <div className="mt-2 flex flex-col items-center gap-1">
                  <p className="font-display text-sm sm:text-lg font-bold tracking-[0.12em] text-red-500 whitespace-nowrap">
                    KEEP RUNNING. DO NOT STOP.
                  </p>
                  {hud.bigHeadStopTimer > 0.08 && (
                    <div className="h-1.5 w-32 overflow-hidden border border-red-400/60 bg-black/80">
                      <div
                        className="h-full bg-red-500 transition-[width] duration-75 ease-linear"
                        style={{
                          width: `${Math.min(100, (hud.bigHeadStopTimer / BIG_HEAD_STOP_KILL_SECONDS) * 100)}%`,
                        }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Mute Button */}
            <button
              type="button"
              onPointerDown={handleToggleMute}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border border-white/20 bg-black/70 text-neutral-200 active:scale-95 transition-transform focus-visible:outline-2 focus-visible:outline-red-500"
            >
              {hud.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
          </div>

          {/* Minimal Center Crosshair + Subtle Lock Indicator */}
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-2">
            <div
              className="h-2.5 w-2.5 rounded-full border transition-colors duration-100"
              style={{
                borderColor: hud.phantomFrozen
                  ? 'rgba(255, 240, 214, 0.95)'
                  : hud.phantomZone === 'room'
                    ? 'rgba(239, 68, 68, 0.8)'
                    : 'rgba(255, 255, 255, 0.42)',
                backgroundColor: hud.phantomFrozen ? 'rgba(255, 240, 214, 0.85)' : 'transparent',
              }}
            />
            {hud.phantomFrozen && (
              <span className="font-mono-tech text-[10px] tracking-[0.18em] text-[#fff0d6]">
                FROZEN
              </span>
            )}
            {hud.breachWarning > 0 && !hud.phantomFrozen && (
              <span className="font-mono-tech text-[11px] font-semibold tracking-[0.16em] text-red-400">
                DOOR
              </span>
            )}
            {((hud.nearFuseBox && !hud.doorUnlocked) || (hud.nearCageBox && !hud.sisterFree)) &&
              hud.hasFuse &&
              !readingBook && (
                <button
                  type="button"
                  onPointerDown={handlePlaceFuse}
                  className="pointer-events-auto mt-3 h-12 border border-amber-300 bg-amber-600/95 px-6 font-display text-xl font-bold tracking-[0.14em] text-black active:scale-95 transition-transform"
                >
                  PUT FUSE
                </button>
              )}
            {hud.lookingAtBook &&
              !readingBook &&
              !((hud.nearFuseBox && !hud.doorUnlocked) && hud.hasFuse) && (
                <button
                  type="button"
                  onPointerDown={handleOpenBook}
                  className="pointer-events-auto mt-3 flex h-12 items-center gap-2 border border-[#d6c7b8]/70 bg-[#241819]/95 px-6 font-display text-xl font-bold tracking-[0.14em] text-[#f3ece2] active:scale-95 transition-transform"
                >
                  <BookOpen className="h-5 w-5" />
                  <span>READ</span>
                </button>
              )}
          </div>

          {/* Dialogue Subtitles (Room 333 Phantom/Sister & Distant Corridor "Bhaiya...") */}
          {hud.dialogueText && (
            <div className="pointer-events-none absolute left-4 right-4 bottom-[max(134px,calc(env(safe-area-inset-bottom)+118px))] z-30 flex justify-center">
              {hud.inFinalRoom ? (
                <div
                  className="max-w-md border px-5 py-2.5 text-center"
                  style={{
                    backgroundColor:
                      hud.dialogueSpeaker === 'phantom'
                        ? 'rgba(22, 4, 6, 0.88)'
                        : 'rgba(10, 18, 28, 0.84)',
                    borderColor:
                      hud.dialogueSpeaker === 'phantom'
                        ? 'rgba(239, 68, 68, 0.72)'
                        : 'rgba(125, 211, 252, 0.65)',
                  }}
                >
                  <p
                    className={
                      hud.dialogueSpeaker === 'phantom'
                        ? 'font-display text-xl sm:text-2xl font-bold tracking-[0.08em] text-red-400'
                        : 'font-mono-tech text-xs sm:text-sm font-semibold tracking-[0.04em] text-sky-100'
                    }
                  >
                    {hud.dialogueText}
                  </p>
                </div>
              ) : (
                <p
                  className="font-mono-tech text-sm sm:text-base italic tracking-[0.22em] text-sky-100/80"
                  style={{ textShadow: '0 0 12px rgba(125, 211, 252, 0.35)' }}
                >
                  {hud.dialogueText}
                </p>
              )}
            </div>
          )}

          {/* Bottom Controls: Left Joystick & Right RUN + TORCH Buttons */}
          <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-30 flex items-end justify-between px-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:px-8 sm:pb-8">
            <div className="pointer-events-auto flex flex-col items-center gap-1.5">
              <TouchJoystick onChange={handleJoystickChange} />
            </div>

            <div className="pointer-events-auto flex items-end gap-4">
              {/* Hold-to-Run mobile button */}
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onPointerDown={handleRunDown}
                  onPointerUp={handleRunUp}
                  onPointerCancel={handleRunUp}
                  aria-label="Hold to run"
                  className="flex h-[68px] w-[68px] items-center justify-center rounded-full border-2 active:scale-95 transition-transform focus-visible:outline-2 focus-visible:outline-amber-400 touch-none"
                  style={{
                    backgroundColor: hud.isRunning
                      ? 'rgba(245, 158, 11, 0.92)'
                      : hud.stamina <= 4
                        ? 'rgba(30, 12, 14, 0.7)'
                        : 'rgba(18, 12, 14, 0.78)',
                    borderColor: hud.isRunning
                      ? '#fde68a'
                      : hud.bigHeadActive
                        ? 'rgba(239, 68, 68, 0.85)'
                        : 'rgba(255, 255, 255, 0.32)',
                    color: hud.isRunning ? '#120d0a' : '#e8e4e2',
                  }}
                >
                  <Footprints className="h-7 w-7" />
                </button>
                <span className="font-mono-tech text-[11px] tracking-wider text-neutral-300">
                  RUN
                </span>
              </div>

              {/* Torch toggle button */}
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onPointerDown={handleToggleTorch}
                  aria-label={hud.torchOn ? 'Turn torch off' : 'Turn torch on'}
                  className="flex h-[74px] w-[74px] items-center justify-center rounded-full border-2 active:scale-95 transition-transform focus-visible:outline-2 focus-visible:outline-red-500 touch-none"
                  style={{
                    backgroundColor:
                      hud.torchOn && hud.battery > 0
                        ? 'rgba(245, 224, 184, 0.92)'
                        : hud.battery <= 0
                          ? 'rgba(30, 12, 14, 0.72)'
                          : 'rgba(18, 12, 14, 0.78)',
                    borderColor:
                      hud.torchOn && hud.battery > 0
                        ? '#fff4dc'
                        : hud.battery <= 0
                          ? 'rgba(153, 27, 27, 0.55)'
                          : 'rgba(255, 255, 255, 0.32)',
                    color:
                      hud.torchOn && hud.battery > 0
                        ? '#120d0a'
                        : hud.battery <= 0
                          ? '#7f1d1d'
                          : '#e8e4e2',
                  }}
                >
                  {hud.torchOn && hud.battery > 0 ? (
                    <Flashlight className="h-8 w-8" />
                  ) : (
                    <FlashlightOff className="h-8 w-8" />
                  )}
                </button>
                <span className="font-mono-tech text-[11px] tracking-wider text-neutral-300">
                  TORCH
                </span>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ── CELL 333 BOOK READER OVERLAY ───────────────────────────────────── */}
      {hud.phase === 'playing' && readingBook && (
        <BookOverlay
          page={bookPage}
          onPrev={handlePrevPage}
          onNext={handleNextPage}
          onClose={handleCloseBook}
        />
      )}

      {/* ── TITLE OVERLAY (live 3D Cell 333 visible behind) ───────────────── */}
      {hud.phase === 'title' && (
        <div
          className="absolute inset-0 z-40 flex flex-col items-center justify-between px-6 py-[max(44px,env(safe-area-inset-top))] pb-[max(42px,env(safe-area-inset-bottom))] text-center"
          style={{
            background:
              'linear-gradient(180deg, rgba(5,2,3,0.72) 0%, rgba(5,2,3,0.18) 48%, rgba(5,2,3,0.82) 100%)',
          }}
        >
          <div className="flex flex-col items-center gap-1">
            <p className="font-mono-tech text-xs tracking-[0.28em] text-red-400">
              3:33 AM
            </p>
            <h1 className="font-display animate-title-flicker text-[clamp(3.2rem,11vw,5.6rem)] font-bold leading-[0.88] tracking-[0.06em] text-red-500">
              RED PHANTOM
            </h1>
            <p className="font-display text-2xl sm:text-3xl font-semibold tracking-[0.22em] text-neutral-200">
              CELL 333
            </p>
          </div>

          <div className="flex flex-col items-center gap-5 max-w-sm">
            <p className="font-mono-tech text-xs sm:text-sm leading-relaxed text-neutral-200">
              Shine your torch on the Phantom to freeze him. When the light turns off or you look away, he moves closer.
            </p>

            <button
              type="button"
              onClick={handleStart}
              className="h-14 min-w-[200px] border border-red-400 bg-red-700 px-10 font-display text-2xl font-bold tracking-[0.2em] text-white transition-colors hover:bg-red-600 active:scale-95 focus-visible:outline-2 focus-visible:outline-white"
            >
              PLAY
            </button>

            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-neutral-400 font-mono-tech">
              <span>Left stick to walk</span>
              <span aria-hidden="true">·</span>
              <span>Drag right to look</span>
              <span aria-hidden="true">·</span>
              <span>60s battery</span>
            </div>

            {hud.bestSeconds > 0 && (
              <p className="font-mono-tech text-xs text-neutral-300">
                Best {formatTime(hud.bestSeconds)}
              </p>
            )}
          </div>
        </div>
      )}

      {/* ── RED SCREEN GAME OVER OVERLAY (tap anywhere to restart) ─────────── */}
      {hud.phase === 'gameover' && (
        <div
          role="button"
          tabIndex={0}
          onClick={handleRestartTap}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') handleRestartTap();
          }}
          className="animate-red-flash absolute inset-0 z-50 flex flex-col items-center justify-center gap-6 px-6 text-center cursor-pointer touch-manipulation"
          style={{
            background:
              'radial-gradient(circle at center, rgba(168, 8, 12, 0.88) 0%, rgba(92, 4, 8, 0.96) 65%, rgba(38, 0, 2, 0.99) 100%)',
          }}
        >
          <h2 className="font-display text-[clamp(4rem,15vw,7rem)] font-bold leading-none tracking-[0.08em] text-white">
            GAME OVER
          </h2>

          <div className="flex items-center gap-3 font-mono-tech text-sm sm:text-base text-red-100">
            <span>Survived {formatTime(hud.survivedSeconds)}</span>
            <span aria-hidden="true">·</span>
            <span>Best {formatTime(hud.bestSeconds)}</span>
          </div>

          <p className="mt-4 font-display text-2xl font-semibold tracking-[0.22em] text-white/95 border-t border-white/35 pt-4 px-8">
            {canRestart ? 'TAP TO RESTART' : ' '}
          </p>
        </div>
      )}

      {/* ── ESCAPED VICTORY OVERLAY (tap anywhere to play again) ───────────── */}
      {hud.phase === 'escaped' && (
        <div
          role="button"
          tabIndex={0}
          onClick={handleRestartTap}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') handleRestartTap();
          }}
          className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-6 px-6 text-center cursor-pointer touch-manipulation"
          style={{
            background:
              'radial-gradient(circle at center, rgba(22, 101, 52, 0.9) 0%, rgba(6, 44, 24, 0.97) 68%, rgba(2, 18, 10, 0.99) 100%)',
          }}
        >
          <h2 className="font-display text-[clamp(3.6rem,14vw,6.4rem)] font-bold leading-none tracking-[0.1em] text-white">
            ESCAPED
          </h2>
          <p className="font-mono-tech text-xs tracking-[0.22em] text-emerald-200">
            CELL 333 CLEARED
          </p>

          <div className="flex items-center gap-3 font-mono-tech text-sm sm:text-base text-emerald-100">
            <span>Time {formatTime(hud.survivedSeconds)}</span>
            <span aria-hidden="true">·</span>
            <span>Best {formatTime(hud.bestSeconds)}</span>
          </div>

          <p className="mt-4 font-display text-2xl font-semibold tracking-[0.22em] text-white/95 border-t border-white/35 pt-4 px-8">
            {canRestart ? 'TAP TO PLAY AGAIN' : ' '}
          </p>
        </div>
      )}

      {/* ── FINAL BLACK SCREEN ENDING SEQUENCE ────────────────────────────── */}
      {hud.phase === 'ending' && (
        <div
          role={endingStage >= 3 ? 'button' : undefined}
          tabIndex={endingStage >= 3 ? 0 : -1}
          onClick={() => {
            if (endingStage >= 3) handleRestartTap();
          }}
          onKeyDown={(e) => {
            if (endingStage >= 3 && (e.key === 'Enter' || e.key === ' ')) handleRestartTap();
          }}
          className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-8 bg-black px-8 text-center touch-manipulation"
          style={{ cursor: endingStage >= 3 ? 'pointer' : 'default' }}
        >
          <p
            className="max-w-lg font-mono-tech text-base sm:text-xl leading-relaxed tracking-wide text-white transition-opacity duration-700"
            style={{ opacity: endingStage >= 1 ? 1 : 0 }}
          >
            We escaped... but Phantom&apos;s code entered the AI.
          </p>

          <p
            className="font-display text-[clamp(2.4rem,9vw,4.4rem)] font-bold tracking-[0.14em] text-red-500 transition-opacity duration-700"
            style={{ opacity: endingStage >= 2 ? 1 : 0 }}
          >
            2077. A7 is coming.
          </p>

          <div
            className="mt-6 flex flex-col items-center gap-4 transition-opacity duration-700"
            style={{ opacity: endingStage >= 3 ? 1 : 0 }}
          >
            <h2 className="font-display text-[clamp(2.8rem,10vw,4.8rem)] font-bold tracking-[0.24em] text-white">
              THE END
            </h2>
            <p className="border-t border-white/30 pt-4 px-8 font-display text-xl sm:text-2xl font-semibold tracking-[0.2em] text-neutral-300">
              TAP TO PLAY AGAIN
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
