import React from 'react';
import {
  CheckCheck,
  Copy,
  Moon,
  Settings,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';

interface TopBarProps {
  theme: 'light' | 'dark';
  tutorOpen: boolean;
  seriousCount: number;
  hasTranscript: boolean;
  onCopy: () => void;
  onClearAsk: () => void;
  onOpenReview: () => void;
  onToggleTutor: () => void;
  onOpenSettings: () => void;
  onToggleTheme: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  theme,
  tutorOpen,
  seriousCount,
  hasTranscript,
  onCopy,
  onClearAsk,
  onOpenReview,
  onToggleTutor,
  onOpenSettings,
  onToggleTheme,
}) => {
  return (
    <header
      className="dk-glass fixed left-1/2 top-3 z-20 flex w-[min(1160px,calc(100%-20px))] -translate-x-1/2 items-center justify-between gap-4 rounded-full px-5 py-2"
      style={{ top: 'calc(10px + env(safe-area-inset-top, 0px))' }}
    >
      <span className="font-display shrink-0 whitespace-nowrap text-xl font-bold tracking-tight">
        Dikta
      </span>

      <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onCopy}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-blue-600"
          title="Matnni nusxa olish"
        >
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Nusxa olish</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClearAsk}
          className="hidden md:inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-blue-600"
          title="Daftarni tozalash"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Tozalash</span>
        </button>

        {hasTranscript && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onOpenReview}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-blue-600"
            title="To‘liq yakuniy tekshiruv"
          >
            <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Tekshiruv</span>
          </button>
        )}

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onOpenSettings}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-blue-600"
          title="Sozlamalar"
        >
          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Sozlamalar</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onToggleTheme}
          aria-label="Mavzuni almashtirish"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onToggleTutor}
          className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
            tutorOpen
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-500 dark:hover:bg-blue-400'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>AI Ustoz</span>
          {seriousCount > 0 && (
            <span className="font-mono-tabular ml-0.5 text-xs opacity-90">
              ({seriousCount})
            </span>
          )}
        </button>
      </div>
    </header>
  );
};
