import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  HelpCircle,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type { CheckIssue, CheckSummary, TutorMessage } from '../types/dikta';
import { formatTime } from './PlayerDock';

interface TutorDrawerProps {
  open: boolean;
  tab: 'check' | 'chat';
  hasTranscript: boolean;
  transcribeStatus: 'idle' | 'preparing' | 'transcribing' | 'ready' | 'error';
  strictness: 'serious' | 'detailed';
  checkSummary: CheckSummary;
  hintsByIssue: Record<string, { text: string; level: number; loading: boolean }>;
  chatMessages: TutorMessage[];
  chatLoading: boolean;
  chatDeepMode: boolean;
  onClose: () => void;
  onTabChange: (tab: 'check' | 'chat') => void;
  onStrictnessChange: (s: 'serious' | 'detailed') => void;
  onPlaySnippet: (sec: number) => void;
  onRequestHint: (issue: CheckIssue, nextLevel: number) => void;
  onApplyFix: (issue: CheckIssue) => void;
  onSendChat: (text: string) => void;
  onToggleDeepMode: (deep: boolean) => void;
  onClearChat: () => void;
}

const QUICK_PROMPTS = [
  'Oxirgi yozgan gapimni tekshirib ber',
  'Tez aytilgan joyini tushunishga yordam ber',
  'Nega bu yerda xato chiqyapti?',
];

export const TutorDrawer: React.FC<TutorDrawerProps> = ({
  open,
  tab,
  hasTranscript,
  transcribeStatus,
  strictness,
  checkSummary,
  hintsByIssue,
  chatMessages,
  chatLoading,
  chatDeepMode,
  onClose,
  onTabChange,
  onStrictnessChange,
  onPlaySnippet,
  onRequestHint,
  onApplyFix,
  onSendChat,
  onToggleDeepMode,
  onClearChat,
}) => {
  const [input, setInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && tab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [open, tab, chatMessages]);

  if (!open) return null;

  const submitChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || chatLoading) return;
    setInput('');
    onSendChat(trimmed);
  };

  return (
    <aside
      aria-label="AI Ustoz paneli"
      className="dk-paper flex h-[calc(100vh-195px)] min-h-[420px] flex-col overflow-hidden rounded-[28px] lg:sticky lg:top-20"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-3.5 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <h2 className="font-display text-base font-bold">AI Ustoz</h2>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onTabChange('check')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                tab === 'check'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              Tekshiruv
            </button>
            <button
              type="button"
              onClick={() => onTabChange('chat')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                tab === 'chat'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              <MessageSquare className="h-3 w-3" aria-hidden="true" />
              Suhbat
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="AI Ustoz panelini yopish"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-black/5 dark:text-slate-400 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Tab 1: Live Checking */}
      {tab === 'check' && (
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {!hasTranscript ? (
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-300">
              {transcribeStatus === 'preparing' || transcribeStatus === 'transcribing' ? (
                <div className="flex items-center gap-2.5">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
                  <span>
                    Audio avtomatik tahlil qilinmoqda. Tayyor bo‘lgach, har bir yozgan so‘zingiz jonli tekshiriladi.
                  </span>
                </div>
              ) : (
                <p>
                  Inglizcha audio yuklang — tizim uni darhol matnga o‘girib saqlaydi (sizga ko‘rsatmasdan) va yozayotganingizda jiddiy xatolarni jonli tekshirib boradi.
                </p>
              )}
            </div>
          ) : (
            <>
              {/* Clean unboxed summary stats + strictness toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-3 text-xs dark:border-slate-800">
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                    {checkSummary.accuracyPct}% aniqlik
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    {checkSummary.matchedWords}/{checkSummary.totalTranscriptWords} so‘z
                  </span>
                </div>

                <div className="flex items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => onStrictnessChange('serious')}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                      strictness === 'serious'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Faqat jiddiy
                  </button>
                  <button
                    type="button"
                    onClick={() => onStrictnessChange('detailed')}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                      strictness === 'detailed'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Batafsil
                  </button>
                </div>
              </div>

              {checkSummary.issues.length === 0 ? (
                <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/25 bg-emerald-50/70 p-4 text-sm text-emerald-900 dark:border-emerald-400/20 dark:bg-emerald-950/30 dark:text-emerald-200">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">Ajoyib! Hozircha jiddiy xato yo‘q</p>
                    <p className="mt-0.5 text-xs opacity-85">
                      Audioni eshitib yozishda davom eting. Xato chiqsa shu yerda darhol ogohlantiramiz.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {checkSummary.issues.map((iss) => {
                    const hintState = hintsByIssue[iss.id];
                    const isSerious = iss.severity === 'serious';

                    return (
                      <div
                        key={iss.id}
                        className={`rounded-2xl border p-3.5 text-sm ${
                          isSerious
                            ? 'border-red-500/25 bg-red-50/60 dark:border-red-400/25 dark:bg-red-950/25'
                            : 'border-amber-500/25 bg-amber-50/60 dark:border-amber-400/25 dark:bg-amber-950/20'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <AlertTriangle
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              isSerious
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {iss.messageUz}
                            </p>
                            {iss.expectedWord ? (
                              <p className="mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                Yozilishi kerak: “{iss.expectedWord}”
                              </p>
                            ) : (
                              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                                Ortiqcha so‘z: “{iss.userWord}”
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onApplyFix(iss)}
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>To‘g‘rilash</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onPlaySnippet(iss.audioTimeSec)}
                            className="font-mono-tabular inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                          >
                            <Volume2 className="h-3 w-3 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                            <span>Eshitish ({formatTime(iss.audioTimeSec)})</span>
                          </button>

                          <button
                            type="button"
                            disabled={hintState?.loading}
                            onClick={() => onRequestHint(iss, 3)}
                            className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 dark:bg-blue-500"
                          >
                            {hintState?.loading ? (
                              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                            ) : (
                              <HelpCircle className="h-3 w-3" aria-hidden="true" />
                            )}
                            <span>Tushuntirish</span>
                          </button>
                        </div>

                        {hintState?.text && (
                          <div className="mt-2.5 rounded-xl bg-white/85 p-2.5 text-xs leading-relaxed text-slate-800 dark:bg-slate-900/70 dark:text-slate-200">
                            {hintState.text}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Tab 2: Fast Streaming Multi-Turn AI Tutor Chat */}
      {tab === 'chat' && (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200/70 px-5 py-2 text-xs dark:border-slate-800">
            <div className="flex items-center rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => onToggleDeepMode(false)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  !chatDeepMode
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Tezkor javob
              </button>
              <button
                type="button"
                onClick={() => onToggleDeepMode(true)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                  chatDeepMode
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Chuqur tahlil
              </button>
            </div>

            {chatMessages.length > 0 && (
              <button
                type="button"
                onClick={onClearChat}
                className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Yangi suhbat</span>
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            {chatMessages.length === 0 ? (
              <div className="space-y-3">
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Audiodagi tushunarsiz joylar va xatolar bo‘yicha so‘rang — aniq to‘g‘ri variantini va nima uchun shunday yozilishini tezda tushuntirib beraman.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onSendChat(q)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {msg.text || (chatLoading ? '…' : '')}
                  </div>
                </div>
              ))
            )}

            {chatLoading && chatMessages[chatMessages.length - 1]?.role === 'user' && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl bg-slate-100 px-3.5 py-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Yozmoqda…</span>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={submitChat}
            className="flex items-center gap-2 border-t border-slate-200/80 px-4 py-3 dark:border-slate-800"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Savol yozing (masalan: shu joyda nima deyapti?)…"
              className="min-w-0 flex-1 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={!input.trim() || chatLoading}
              aria-label="Yuborish"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white transition-colors hover:bg-blue-700 disabled:opacity-45"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      )}
    </aside>
  );
};
