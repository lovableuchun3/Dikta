import React, { useEffect, useRef } from 'react';
import {
  FileAudio,
  Loader2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import type { CheckIssue } from '../types/dikta';

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

interface PlayerDockProps {
  fileName: string;
  hasAudio: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  rate: number;
  skipSec: number;
  peaks: number[] | null;
  modeText: string;
  transcribeStatus: 'idle' | 'preparing' | 'transcribing' | 'ready' | 'error';
  transcribeProgress?: { done: number; total: number } | null;
  transcribeError: string;
  wordCount: number;
  accuracyPct: number | null;
  seriousCount: number;
  loopActive: boolean;
  issues: CheckIssue[];
  onPickAudio: () => void;
  onTogglePlay: () => void;
  onSeekDelta: (deltaSec: number) => void;
  onSeekTo: (timeSec: number) => void;
  onChangeRate: (delta: number) => void;
  onToggleLoopSegment: () => void;
  onRetryTranscribe: () => void;
}

export const PlayerDock: React.FC<PlayerDockProps> = ({
  fileName,
  hasAudio,
  isPlaying,
  currentTime,
  duration,
  rate,
  skipSec,
  peaks,
  modeText,
  transcribeStatus,
  transcribeProgress,
  transcribeError,
  wordCount,
  accuracyPct,
  seriousCount,
  loopActive,
  issues,
  onPickAudio,
  onTogglePlay,
  onSeekDelta,
  onSeekTo,
  onChangeRate,
  onToggleLoopSegment,
  onRetryTranscribe,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const cx = cv.getContext('2d');
    if (!cx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (!w || !h) return;

    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }

    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx.clearRect(0, 0, w, h);

    const isDark = document.documentElement.classList.contains('dark');
    const accColor = isDark ? '#60a5fa' : '#2563eb';
    const mutColor = isDark ? '#64748b' : '#94a3b8';

    const count = peaks ? peaks.length : 84;
    const bw = w / count;
    const progress = duration > 0 ? currentTime / duration : 0;

    for (let i = 0; i < count; i++) {
      const val = peaks ? Math.max(0.08, peaks[i]) : 0.14;
      const bh = val * h * 0.86;
      const played = (i + 0.5) / count <= progress;
      cx.globalAlpha = played ? 1 : 0.42;
      cx.fillStyle = played ? accColor : mutColor;
      cx.beginPath();
      cx.roundRect(
        i * bw + bw * 0.16,
        (h - bh) / 2,
        Math.max(1.5, bw * 0.68),
        bh,
        2
      );
      cx.fill();
    }

    // Subtle issue markers along timeline
    if (duration > 0 && issues.length > 0) {
      cx.globalAlpha = 0.9;
      for (const iss of issues) {
        if (iss.severity !== 'serious') continue;
        const x = Math.min(w - 2, Math.max(2, (iss.audioTimeSec / duration) * w));
        cx.fillStyle = '#dc2626';
        cx.fillRect(x - 1, 0, 2, 5);
        cx.fillRect(x - 1, h - 5, 2, 5);
      }
    }

    cx.globalAlpha = 1;
  }, [peaks, currentTime, duration, issues]);

  const seekByPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onSeekTo(ratio * duration);
  };

  return (
    <footer
      onMouseDown={(e) => {
        if (!(e.target as HTMLElement).closest('input')) {
          e.preventDefault();
        }
      }}
      className="dk-glass fixed left-1/2 z-20 w-[min(820px,calc(100%-20px))] -translate-x-1/2 rounded-[30px] px-4 pb-3 pt-2.5 sm:px-5"
      style={{ bottom: 'calc(10px + env(safe-area-inset-bottom, 0px))' }}
    >
      {/* Clean unboxed metadata strip */}
      <div className="mb-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-300">
        <span>{modeText}</span>
        {transcribeStatus === 'preparing' && (
          <>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400">
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              Audio tayyorlanmoqda…
            </span>
          </>
        )}
        {transcribeStatus === 'transcribing' && (
          <>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400">
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              {transcribeProgress && transcribeProgress.total > 1
                ? `Tahlil: ${transcribeProgress.done}/${transcribeProgress.total} qism${
                    transcribeProgress.done > 0 ? ' · Jonli tekshiruv yoqilgan' : ''
                  }`
                : 'AI audioni matnga o‘girmoqda…'}
            </span>
          </>
        )}
        {transcribeStatus === 'ready' && (
          <>
            <span aria-hidden="true">·</span>
            <span>AI tahlil tayyor</span>
            {accuracyPct !== null && wordCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular font-medium">
                  Aniqlik {accuracyPct}%
                </span>
              </>
            )}
            {seriousCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-red-600 dark:text-red-400">
                  {seriousCount} ta jiddiy xato
                </span>
              </>
            )}
          </>
        )}
        {transcribeStatus === 'error' && (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-red-600 dark:text-red-400">
              {transcribeError || 'Tahlilda xatolik'}
            </span>
            <button
              type="button"
              onClick={onRetryTranscribe}
              className="underline hover:text-slate-900 dark:hover:text-white"
            >
              Qayta urinish
            </button>
          </>
        )}
      </div>

      {/* Waveform timeline */}
      <div className="flex items-center gap-3">
        <span className="font-mono-tabular w-12 text-center text-xs text-slate-600 dark:text-slate-300">
          {formatTime(currentTime)}
        </span>
        <canvas
          ref={canvasRef}
          aria-label="Audio to‘lqin shakli. Bosib joyni tanlang"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            seekByPointer(e);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              seekByPointer(e);
            }
          }}
          className="h-12 min-w-0 flex-1 cursor-pointer touch-none"
        />
        <span className="font-mono-tabular w-12 text-center text-xs text-slate-600 dark:text-slate-300">
          {formatTime(duration)}
        </span>
      </div>

      {/* Controls row */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onPickAudio}
          title={fileName || 'Audio fayl tanlash'}
          className="inline-flex max-w-[180px] items-center gap-1.5 rounded-full bg-white/55 px-3.5 py-2 text-xs font-medium text-slate-800 shadow-xs transition-colors hover:bg-white/80 dark:bg-white/10 dark:text-slate-100 dark:hover:bg-white/15"
        >
          <FileAudio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{fileName || 'Audio tanlash'}</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSeekDelta(-skipSec)}
            disabled={!hasAudio}
            className="font-mono-tabular inline-flex items-center gap-1 rounded-full bg-white/55 px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-white/80 disabled:opacity-45 dark:bg-white/10 dark:text-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>−{skipSec}s</span>
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pauza' : 'Play'}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-white shadow-md transition-transform hover:bg-blue-700 active:scale-95 dark:bg-blue-500 dark:hover:bg-blue-400"
          >
            {isPlaying ? (
              <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
            ) : (
              <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSeekDelta(skipSec)}
            disabled={!hasAudio}
            className="font-mono-tabular inline-flex items-center gap-1 rounded-full bg-white/55 px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-white/80 disabled:opacity-45 dark:bg-white/10 dark:text-slate-100"
          >
            <span>+{skipSec}s</span>
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleLoopSegment}
            disabled={!hasAudio}
            title="Shu 4 soniyalik joyni takrorlab eshitish"
            aria-label="4 soniyalik takrorlash"
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors disabled:opacity-45 ${
              loopActive
                ? 'bg-blue-600 text-white'
                : 'bg-white/55 text-slate-700 hover:bg-white/80 dark:bg-white/10 dark:text-slate-200'
            }`}
          >
            <Repeat className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChangeRate(-0.1)}
            aria-label="Sekinroq"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/55 text-sm font-semibold hover:bg-white/80 dark:bg-white/10"
          >
            −
          </button>
          <span className="font-mono-tabular w-11 text-center text-xs font-semibold">
            {rate.toFixed(1)}×
          </span>
          <button
            type="button"
            onClick={() => onChangeRate(0.1)}
            aria-label="Tezroq"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/55 text-sm font-semibold hover:bg-white/80 dark:bg-white/10"
          >
            +
          </button>
        </div>
      </div>
    </footer>
  );
};
