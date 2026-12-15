import React from 'react';
import { CheckCircle2, Volume2, X } from 'lucide-react';
import type { CheckSummary, DiktaSettings, ShortcutAction } from '../types/dikta';
import { formatKeyLabel } from './SpeakersBar';
import { formatTime } from './PlayerDock';

interface SettingsModalProps {
  open: boolean;
  settings: DiktaSettings;
  recordingAction: ShortcutAction | null;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<DiktaSettings>) => void;
  onStartRecordAction: (action: ShortcutAction) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  recordingAction,
  onClose,
  onUpdateSettings,
  onStartRecordAction,
}) => {
  if (!open) return null;

  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

  const shortcutLabels: Array<[string, ShortcutAction]> = [
    ['Ortga sakrash', 'back'],
    ['Oldinga sakrash', 'fwd'],
    ['Sekinroq', 'slow'],
    ['Tezroq', 'fast'],
    ['Vaqt belgisini qo‘yish', 'stamp'],
  ];

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-40 grid place-items-center bg-black/40 p-4 backdrop-blur-xs"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sozlamalar"
        className="dk-paper max-h-[88vh] w-full max-w-[460px] overflow-y-auto rounded-[28px] p-6"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">Sozlamalar</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Space mode */}
        <div className="border-t border-slate-200/70 py-3 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">Space tugmasi</span>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              {(['toggle', 'hold'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onUpdateSettings({ spaceMode: m })}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                    settings.spaceMode === m
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {m === 'toggle' ? 'Bir bosish' : 'Ushlab turish'}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Yozayotganda so‘zdan keyingi Space bo‘sh joy qo‘yadi. Bo‘sh joydan keyingi Space yoki Ctrl+Space audioni boshqaradi.
          </p>
        </div>

        {/* AI Live Checking settings */}
        <div className="flex items-center justify-between border-t border-slate-200/70 py-3 dark:border-slate-800">
          <span className="text-sm font-medium">Jonli xato tekshiruvi</span>
          <button
            type="button"
            onClick={() => onUpdateSettings({ autoCheck: !settings.autoCheck })}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              settings.autoCheck
                ? 'bg-blue-600 text-white'
                : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {settings.autoCheck ? 'Yoqilgan' : 'O‘chirilgan'}
          </button>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200/70 py-3 dark:border-slate-800">
          <span className="text-sm font-medium">Jiddiy xatoda audioni pauza qilish</span>
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ autoPauseOnSerious: !settings.autoPauseOnSerious })
            }
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              settings.autoPauseOnSerious
                ? 'bg-blue-600 text-white'
                : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {settings.autoPauseOnSerious ? 'Yoqilgan' : 'O‘chirilgan'}
          </button>
        </div>

        {/* Keyboard shortcuts */}
        {shortcutLabels.map(([label, act]) => (
          <div
            key={act}
            className="flex items-center justify-between border-t border-slate-200/70 py-2.5 dark:border-slate-800"
          >
            <span className="text-sm">{label}</span>
            <button
              type="button"
              onClick={() => onStartRecordAction(act)}
              className={`font-mono-tabular rounded-lg px-2.5 py-1 text-xs font-medium ${
                recordingAction === act
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              {recordingAction === act
                ? 'Tugmalarni bosing… (Esc)'
                : formatKeyLabel(settings.keys[act])}
            </button>
          </div>
        ))}

        {/* Numeric steppers */}
        <div className="flex items-center justify-between border-t border-slate-200/70 py-2.5 dark:border-slate-800">
          <span className="text-sm">Sakrash (soniya)</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdateSettings({ skip: clamp(settings.skip - 1, 1, 15) })}
              className="h-7 w-7 rounded-full bg-slate-100 text-sm font-semibold dark:bg-slate-800"
            >
              −
            </button>
            <span className="font-mono-tabular w-8 text-center text-sm font-semibold">
              {settings.skip}
            </span>
            <button
              type="button"
              onClick={() => onUpdateSettings({ skip: clamp(settings.skip + 1, 1, 15) })}
              className="h-7 w-7 rounded-full bg-slate-100 text-sm font-semibold dark:bg-slate-800"
            >
              +
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200/70 py-2.5 dark:border-slate-800">
          <span className="text-sm">Pauzada ortga qaytish (soniya)</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  rw: clamp(Math.round((settings.rw - 0.1) * 10) / 10, 0, 5),
                })
              }
              className="h-7 w-7 rounded-full bg-slate-100 text-sm font-semibold dark:bg-slate-800"
            >
              −
            </button>
            <span className="font-mono-tabular w-8 text-center text-sm font-semibold">
              {settings.rw.toFixed(1)}
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  rw: clamp(Math.round((settings.rw + 0.1) * 10) / 10, 0, 5),
                })
              }
              className="h-7 w-7 rounded-full bg-slate-100 text-sm font-semibold dark:bg-slate-800"
            >
              +
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200/70 py-2.5 dark:border-slate-800">
          <span className="text-sm">Ovozni kuchaytirish</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  vol: clamp(Math.round((settings.vol - 0.25) * 4) / 4, 0.25, 3),
                })
              }
              className="h-7 w-7 rounded-full bg-slate-100 text-sm font-semibold dark:bg-slate-800"
            >
              −
            </button>
            <span className="font-mono-tabular w-11 text-center text-sm font-semibold">
              {Math.round(settings.vol * 100)}%
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  vol: clamp(Math.round((settings.vol + 0.25) * 4) / 4, 0.25, 3),
                })
              }
              className="h-7 w-7 rounded-full bg-slate-100 text-sm font-semibold dark:bg-slate-800"
            >
              +
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200/70 py-2.5 dark:border-slate-800">
          <span className="text-sm">Matn o‘lchami</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ fontSize: clamp(settings.fontSize - 1, 15, 28) })
              }
              className="h-7 w-7 rounded-full bg-slate-100 text-sm font-semibold dark:bg-slate-800"
            >
              −
            </button>
            <span className="font-mono-tabular w-8 text-center text-sm font-semibold">
              {settings.fontSize}
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ fontSize: clamp(settings.fontSize + 1, 15, 28) })
              }
              className="h-7 w-7 rounded-full bg-slate-100 text-sm font-semibold dark:bg-slate-800"
            >
              +
            </button>
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Tayyor
          </button>
        </div>
      </div>
    </div>
  );
};

interface ClearConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export const ClearConfirmModal: React.FC<ClearConfirmModalProps> = ({
  open,
  onClose,
  onConfirm,
}) => {
  if (!open) return null;

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-40 grid place-items-center bg-black/40 p-4 backdrop-blur-xs"
    >
      <div
        role="dialog"
        aria-modal="true"
        className="dk-paper w-full max-w-[380px] rounded-[28px] p-6"
      >
        <h2 className="font-display text-lg font-bold">Matn o‘chirilsinmi?</h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Daftardagi barcha yozuvlar o‘chiriladi.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
          >
            Bekor qilish
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
          >
            O‘chirish
          </button>
        </div>
      </div>
    </div>
  );
};

interface FinalReviewModalProps {
  open: boolean;
  summary: CheckSummary | null;
  onClose: () => void;
  onPlaySnippet: (sec: number) => void;
}

export const FinalReviewModal: React.FC<FinalReviewModalProps> = ({
  open,
  summary,
  onClose,
  onPlaySnippet,
}) => {
  if (!open || !summary) return null;

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-40 grid place-items-center bg-black/40 p-4 backdrop-blur-xs"
    >
      <div
        role="dialog"
        aria-modal="true"
        className="dk-paper flex max-h-[88vh] w-full max-w-[620px] flex-col overflow-hidden rounded-[28px]"
      >
        <div className="flex items-center justify-between border-b border-slate-200/80 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 className="font-display text-lg font-bold">Yakuniy tekshiruv</h2>
            <p className="font-mono-tabular mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Aniqlik {summary.accuracyPct}% · {summary.matchedWords}/{summary.totalTranscriptWords} so‘z to‘g‘ri · {summary.seriousCount} ta jiddiy farq
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          {summary.issues.length === 0 ? (
            <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-50/70 p-4 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              <span className="text-sm font-semibold">
                Script to‘liq va aniq yozilgan!
              </span>
            </div>
          ) : (
            summary.issues.map((iss) => {
              return (
                <div
                  key={iss.id}
                  className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-sm dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    {iss.messageUz}
                  </p>
                  {iss.expectedWord && (
                    <p className="mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      To‘g‘risi: “{iss.expectedWord}”
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onPlaySnippet(iss.audioTimeSec);
                        onClose();
                      }}
                      className="font-mono-tabular inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-slate-800 shadow-xs dark:bg-slate-800 dark:text-slate-100"
                    >
                      <Volume2 className="h-3 w-3 text-blue-600" aria-hidden="true" />
                      <span>Eshitish ({formatTime(iss.audioTimeSec)})</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
