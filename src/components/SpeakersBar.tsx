import React, { useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { Speaker } from '../types/dikta';

export const SPEAKER_PALETTE = [
  '#1d4ed8',
  '#dc2626',
  '#059669',
  '#ea580c',
  '#7c3aed',
  '#db2777',
  '#0891b2',
  '#a16207',
  '#4338ca',
  '#475569',
  '#be123c',
  '#15803d',
];

export function formatKeyLabel(k: string): string {
  if (!k) return 'Tugma qo‘yish';
  return k
    .replace(/Key|Digit/g, '')
    .replace('Numpad', 'Num')
    .replace('ArrowLeft', '←')
    .replace('ArrowRight', '→')
    .replace('ArrowUp', '↑')
    .replace('ArrowDown', '↓');
}

interface SpeakersBarProps {
  speakers: Speaker[];
  currentSpeakerId: number;
  recordingKeyId: number | null;
  onSelectSpeaker: (id: number) => void;
  onUpdateSpeaker: (id: number, patch: Partial<Speaker>) => void;
  onDeleteSpeaker: (id: number) => void;
  onAddSpeaker: () => void;
  onStartRecordKey: (speakerId: number) => void;
}

export const SpeakersBar: React.FC<SpeakersBarProps> = ({
  speakers,
  currentSpeakerId,
  recordingKeyId,
  onSelectSpeaker,
  onUpdateSpeaker,
  onDeleteSpeaker,
  onAddSpeaker,
  onStartRecordKey,
}) => {
  const [paletteSpeakerId, setPaletteSpeakerId] = useState<number | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: PointerEvent) => {
      if (
        popRef.current &&
        !popRef.current.contains(e.target as Node) &&
        !(e.target as HTMLElement).closest('[data-speaker-dot]')
      ) {
        setPaletteSpeakerId(null);
      }
    };
    window.addEventListener('pointerdown', handleOutside);
    return () => window.removeEventListener('pointerdown', handleOutside);
  }, []);

  const activePaletteSpeaker = speakers.find((s) => s.id === paletteSpeakerId);

  return (
    <section className="mb-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-display mr-1 text-sm font-semibold text-slate-700 dark:text-slate-200">
          Suhbatdoshlar
        </span>

        {speakers.map((s) => {
          const isSelected = s.id === currentSpeakerId;
          const isRecording = recordingKeyId === s.id;
          return (
            <div
              key={s.id}
              onMouseDown={(e) => {
                if (!(e.target as HTMLElement).closest('input')) {
                  e.preventDefault();
                }
              }}
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  onSelectSpeaker(s.id);
                }
              }}
              className={`relative flex items-center gap-1.5 rounded-full py-1 pl-2 pr-2 transition-all ${
                isSelected
                  ? 'dk-paper ring-2 ring-blue-600 dark:ring-blue-400'
                  : 'dk-glass hover:bg-white/60 dark:hover:bg-slate-800/70'
              }`}
            >
              <button
                type="button"
                data-speaker-dot
                onClick={(e) => {
                  e.stopPropagation();
                  setPaletteSpeakerId(paletteSpeakerId === s.id ? null : s.id);
                }}
                title="Rangni o‘zgartirish"
                aria-label={`${s.name} rangini o‘zgartirish`}
                className="h-5 w-5 shrink-0 rounded-full border-2 border-white shadow-sm dark:border-slate-800"
                style={{ backgroundColor: s.color }}
              />

              <input
                type="text"
                value={s.name}
                maxLength={18}
                aria-label="Suhbatdosh nomi"
                onChange={(e) =>
                  onUpdateSpeaker(s.id, {
                    name: e.target.value.replace(/[\\"]/g, '') || '?',
                  })
                }
                onFocus={() => onSelectSpeaker(s.id)}
                className="w-24 bg-transparent text-sm font-semibold text-slate-900 outline-none dark:text-slate-100"
              />

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onStartRecordKey(s.id);
                }}
                title="Tezkor tugma biriktirish"
                className={`font-mono-tabular shrink-0 rounded-md px-2 py-0.5 text-xs transition-colors ${
                  isRecording
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-900/10 text-slate-700 hover:bg-slate-900/15 dark:bg-white/10 dark:text-slate-200'
                }`}
              >
                {isRecording ? 'Tugma bosing…' : formatKeyLabel(s.keyCombo)}
              </button>

              {speakers.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteSpeaker(s.id);
                  }}
                  title="O‘chirish"
                  aria-label={`${s.name} ni o‘chirish`}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-500 hover:bg-black/10 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}

              {activePaletteSpeaker?.id === s.id && (
                <div
                  ref={popRef}
                  className="dk-paper absolute left-0 top-10 z-30 grid grid-cols-4 gap-2 rounded-2xl p-3"
                >
                  {SPEAKER_PALETTE.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        onUpdateSpeaker(s.id, { color: c });
                        setPaletteSpeakerId(null);
                      }}
                      aria-label={`Rang ${c}`}
                      className={`h-8 w-8 rounded-full border-2 border-white shadow-sm ${
                        s.color === c ? 'ring-2 ring-blue-600 ring-offset-1' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <input
                    type="color"
                    value={s.color}
                    aria-label="Boshqa rang tanlash"
                    onChange={(e) => onUpdateSpeaker(s.id, { color: e.target.value })}
                    className="col-span-4 h-8 w-full cursor-pointer rounded-md border-0 bg-transparent"
                  />
                </div>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onAddSpeaker}
          title="Suhbatdosh qo‘shish"
          aria-label="Yangi suhbatdosh qo‘shish"
          className="dk-glass inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-700 transition-transform active:scale-95 dark:text-slate-200"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        Gapirayotgan odamni tanlang yoki tezkor tugmasini bosing. Yozuv shu odamning nomida va rangida davom etadi.
      </p>
    </section>
  );
};
