import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ClearConfirmModal,
  FinalReviewModal,
  SettingsModal,
} from './components/Modals';
import {
  NotebookEditor,
  type NotebookEditorHandle,
} from './components/NotebookEditor';
import { formatTime, PlayerDock } from './components/PlayerDock';
import { SPEAKER_PALETTE, SpeakersBar } from './components/SpeakersBar';
import { TopBar } from './components/TopBar';
import { TutorDrawer } from './components/TutorDrawer';
import type {
  CheckIssue,
  CheckSummary,
  DiktaSettings,
  NotebookBlock,
  ShortcutAction,
  TranscriptData,
  TutorMessage,
} from './types/dikta';
import { prepareAudioFile } from './utils/audioPrep';
import { checkDictationLive } from './utils/dictationChecker';

const DEFAULT_SETTINGS: DiktaSettings = {
  speakers: [
    { id: 1, name: 'Speaker 1', color: '#1d4ed8', keyCombo: 'Shift+Alt+Digit1' },
    { id: 2, name: 'Speaker 2', color: '#ea580c', keyCombo: 'Shift+Alt+Digit2' },
  ],
  keys: {
    back: 'Alt+ArrowLeft',
    fwd: 'Alt+ArrowRight',
    slow: 'Alt+ArrowDown',
    fast: 'Alt+ArrowUp',
    stamp: 'Alt+KeyT',
  },
  skip: 3,
  rw: 0.5,
  spaceMode: 'toggle',
  vol: 1,
  fontSize: 19,
  theme: '',
  currentSpeakerId: 1,
  nextSpeakerId: 3,
  autoCheck: true,
  strictness: 'serious',
  autoPauseOnSerious: false,
  rate: 1,
};

const MOD_CODES = new Set([
  'ControlLeft',
  'ControlRight',
  'ShiftLeft',
  'ShiftRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
]);

const RESERVED_COMBOS =
  /^(Ctrl\+(Shift\+)?Key[TNW]|Ctrl\+(Shift\+)?Tab|Ctrl\+Page(Up|Down)|Ctrl\+Digit\d|Alt\+F4)$/;

function loadSavedSettings(): DiktaSettings {
  try {
    const raw = JSON.parse(localStorage.getItem('dk-s') || '{}');
    if (raw && typeof raw === 'object') {
      if (Array.isArray(raw.speakers)) {
        return { ...DEFAULT_SETTINGS, ...raw };
      }
      // Migrate legacy v2 format from Dikta HTML
      if (Array.isArray(raw.sp)) {
        return {
          ...DEFAULT_SETTINGS,
          speakers: raw.sp.map((s: { id: number; n: string; c: string; k: string }) => ({
            id: s.id,
            name: s.n,
            color: s.c,
            keyCombo: s.k,
          })),
          keys: raw.keys || DEFAULT_SETTINGS.keys,
          skip: raw.skip || 3,
          rw: raw.rw ?? 0.5,
          spaceMode: raw.sm || 'toggle',
          vol: raw.vol || 1,
          fontSize: raw.fs || 19,
          theme: raw.th || '',
          currentSpeakerId: raw.cur || 1,
          nextSpeakerId: raw.nid || 3,
          rate: raw.rate || 1,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SETTINGS;
}

function loadSavedBlocks(fallbackSpeakerId: number): NotebookBlock[] {
  try {
    const raw = JSON.parse(localStorage.getItem('dk-d') || '[]');
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.map((item, idx) => {
        if (Array.isArray(item)) {
          return {
            id: `b-init-${idx}`,
            speakerId: Number(item[0]) || fallbackSpeakerId,
            text: String(item[1] || ''),
          };
        }
        return {
          id: String(item.id || `b-init-${idx}`),
          speakerId: Number(item.speakerId) || fallbackSpeakerId,
          text: String(item.text || ''),
        };
      });
    }
  } catch {
    // ignore storage errors
  }
  return [{ id: 'b-init-0', speakerId: fallbackSpeakerId, text: '' }];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function eventToCombo(e: KeyboardEvent): string {
  if (MOD_CODES.has(e.code)) return '';
  return [
    e.ctrlKey && 'Ctrl',
    e.shiftKey && 'Shift',
    e.altKey && 'Alt',
    e.metaKey && 'Meta',
    e.code,
  ]
    .filter(Boolean)
    .join('+');
}

export default function App() {
  const [settings, setSettings] = useState<DiktaSettings>(() => loadSavedSettings());
  const [blocks, setBlocks] = useState<NotebookBlock[]>(() =>
    loadSavedBlocks(loadSavedSettings().currentSpeakerId)
  );
  const initialBlocksRef = useRef<NotebookBlock[]>(blocks);

  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light');
  const [toastMsg, setToastMsg] = useState('');
  const toastTimerRef = useRef<number | null>(null);

  // Audio player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const lastFileRef = useRef<File | null>(null);
  const fileKeyRef = useRef<string>('');
  const lastPosSaveRef = useRef<number>(0);
  const heldSpaceRef = useRef<boolean>(false);
  const snippetTimerRef = useRef<number | null>(null);
  const loopAnchorRef = useRef<number | null>(null);

  const [fileName, setFileName] = useState('');
  const [hasAudio, setHasAudio] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [peaks, setPeaks] = useState<number[] | null>(null);
  const [editorFocused, setEditorFocused] = useState(false);
  const [loopActive, setLoopActive] = useState(false);

  // Transcription & AI Checking state
  const [transcribeStatus, setTranscribeStatus] = useState<
    'idle' | 'preparing' | 'transcribing' | 'ready' | 'error'
  >('idle');
  const [transcribeProgress, setTranscribeProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [transcribeError, setTranscribeError] = useState('');
  const [transcript, setTranscript] = useState<TranscriptData | null>(null);
  const [checkSummary, setCheckSummary] = useState<CheckSummary>({
    matchedWords: 0,
    totalExpectedSoFar: 0,
    totalTranscriptWords: 0,
    seriousCount: 0,
    minorCount: 0,
    accuracyPct: 100,
    issues: [],
    matchedPrefixTokens: 0,
    blockStatuses: {},
  });

  // Tutor drawer & modals
  const [tutorOpen, setTutorOpen] = useState(false);
  const [tutorTab, setTutorTab] = useState<'check' | 'chat'>('check');
  const [hintsByIssue, setHintsByIssue] = useState<
    Record<string, { text: string; level: number; loading: boolean }>
  >({});
  const [chatMessages, setChatMessages] = useState<TutorMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatDeepMode, setChatDeepMode] = useState(false);
  const currentTimeRef = useRef(0);
  const lastUiTimeUpdateRef = useRef(0);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [finalReviewSummary, setFinalReviewSummary] = useState<CheckSummary | null>(null);

  // Key recording state
  const [recordingSpeakerId, setRecordingSpeakerId] = useState<number | null>(null);
  const [recordingAction, setRecordingAction] = useState<ShortcutAction | null>(null);

  const editorRef = useRef<NotebookEditorHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(''), 2600);
  }, []);

  // Theme application
  useEffect(() => {
    const applyTheme = () => {
      const target: 'light' | 'dark' =
        settings.theme ||
        (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      setResolvedTheme(target);
      document.documentElement.classList.toggle('dark', target === 'dark');
    };
    applyTheme();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', applyTheme);
    return () => mq.removeEventListener('change', applyTheme);
  }, [settings.theme]);

  // Persist settings & blocks (debounced)
  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem('dk-s', JSON.stringify(settings));
      } catch {
        // ignore quota errors
      }
    }, 250);
    return () => window.clearTimeout(t);
  }, [settings]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem('dk-d', JSON.stringify(blocks));
      } catch {
        // ignore quota errors
      }
    }, 300);
    return () => window.clearTimeout(t);
  }, [blocks]);

  const updateSettings = useCallback((patch: Partial<DiktaSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  // Initialize Audio element once
  useEffect(() => {
    const a = new Audio();
    audioRef.current = a;

    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => setIsPlaying(false);
    const onTimeUpdate = () => {
      const ct = a.currentTime || 0;
      currentTimeRef.current = ct;

      // Throttle React state updates to ~4fps so typing and editor stay lag-free
      const now = Date.now();
      if (now - lastUiTimeUpdateRef.current >= 250) {
        lastUiTimeUpdateRef.current = now;
        setCurrentTime(ct);
      }

      // Handle 4s segment loop
      if (loopAnchorRef.current !== null && ct >= loopAnchorRef.current + 4) {
        a.currentTime = loopAnchorRef.current;
      }

      if (fileKeyRef.current && now - lastPosSaveRef.current > 3000) {
        lastPosSaveRef.current = now;
        try {
          localStorage.setItem(fileKeyRef.current, String(ct));
        } catch {
          // ignore
        }
      }
    };
    const onLoadedMeta = () => {
      setDuration(a.duration || 0);
      a.playbackRate = settings.rate;
      try {
        const savedPos = Number(localStorage.getItem(fileKeyRef.current) || 0);
        if (savedPos > 3 && savedPos < (a.duration || 0) - 2) {
          a.currentTime = savedPos;
          currentTimeRef.current = savedPos;
          setCurrentTime(savedPos);
        }
      } catch {
        // ignore
      }
    };

    a.addEventListener('play', onPlay);
    a.addEventListener('pause', onPause);
    a.addEventListener('ended', onEnded);
    a.addEventListener('timeupdate', onTimeUpdate);
    a.addEventListener('loadedmetadata', onLoadedMeta);

    return () => {
      a.pause();
      if (a.src) URL.revokeObjectURL(a.src);
      a.removeEventListener('play', onPlay);
      a.removeEventListener('pause', onPause);
      a.removeEventListener('ended', onEnded);
      a.removeEventListener('timeupdate', onTimeUpdate);
      a.removeEventListener('loadedmetadata', onLoadedMeta);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync playbackRate & volume boost
  const applyVolume = useCallback((vol: number) => {
    const a = audioRef.current;
    if (!a) return;
    if (vol > 1 && !gainNodeRef.current) {
      try {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new Ctx();
        const gn = ctx.createGain();
        ctx.createMediaElementSource(a).connect(gn);
        gn.connect(ctx.destination);
        audioCtxRef.current = ctx;
        gainNodeRef.current = gn;
      } catch {
        audioCtxRef.current = null;
        gainNodeRef.current = null;
      }
    }
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = vol;
      a.volume = 1;
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
    } else {
      a.volume = Math.min(1, vol);
    }
  }, []);

  useEffect(() => {
    const a = audioRef.current;
    if (a) {
      a.playbackRate = settings.rate;
      a.defaultPlaybackRate = settings.rate;
    }
  }, [settings.rate]);

  useEffect(() => {
    applyVolume(settings.vol);
  }, [settings.vol, applyVolume]);

  const playAudio = useCallback(() => {
    const a = audioRef.current;
    if (!a || !a.src) return;
    applyVolume(settings.vol);
    a.play().catch(() => {});
  }, [applyVolume, settings.vol]);

  const pauseAudio = useCallback(
    (withRewind = true) => {
      const a = audioRef.current;
      if (!a || a.paused) return;
      a.pause();
      if (withRewind && settings.rw > 0) {
        a.currentTime = Math.max(0, a.currentTime - settings.rw);
        setCurrentTime(a.currentTime);
      }
    },
    [settings.rw]
  );

  const togglePlay = useCallback(() => {
    const a = audioRef.current;
    if (!a || !a.src) {
      fileInputRef.current?.click();
      return;
    }
    if (a.paused) playAudio();
    else pauseAudio(true);
  }, [playAudio, pauseAudio]);

  const seekDelta = useCallback((delta: number) => {
    const a = audioRef.current;
    if (!a || !a.src) return;
    a.currentTime = clamp(a.currentTime + delta, 0, a.duration || 0);
    setCurrentTime(a.currentTime);
  }, []);

  const seekTo = useCallback((sec: number) => {
    const a = audioRef.current;
    if (!a || !a.src) return;
    a.currentTime = clamp(sec, 0, a.duration || 0);
    setCurrentTime(a.currentTime);
  }, []);

  const playSnippet = useCallback(
    (sec: number) => {
      const a = audioRef.current;
      if (!a || !a.src) return;
      if (snippetTimerRef.current) window.clearTimeout(snippetTimerRef.current);
      const start = Math.max(0, sec - 0.8);
      a.currentTime = clamp(start, 0, a.duration || 0);
      setCurrentTime(a.currentTime);
      playAudio();
      snippetTimerRef.current = window.setTimeout(() => {
        if (!a.paused) {
          a.pause();
        }
      }, 3600);
    },
    [playAudio]
  );

  const toggleLoopSegment = useCallback(() => {
    if (loopActive) {
      loopAnchorRef.current = null;
      setLoopActive(false);
      showToast('Takrorlash o‘chirildi');
    } else {
      const start = Math.max(0, (audioRef.current?.currentTime || 0) - 2);
      loopAnchorRef.current = start;
      setLoopActive(true);
      if (audioRef.current) {
        audioRef.current.currentTime = start;
        playAudio();
      }
      showToast(`${formatTime(start)}–${formatTime(start + 4)} takrorlanmoqda`);
    }
  }, [loopActive, playAudio, showToast]);

  // Automatic parallel chunked STT upload & progressive merge
  const transcribeFile = useCallback(
    async (file: File) => {
      const targetKey = `dk-p:${file.name}${file.size}`;
      const cacheKey = `dk-tr:${file.name}:${file.size}`;
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached) as TranscriptData;
          if (parsed && Array.isArray(parsed.segments) && parsed.segments.length > 0) {
            setTranscript(parsed);
            setTranscribeStatus('ready');
            setTranscribeProgress(null);
            setTranscribeError('');
            showToast('Audio tahlili xotiradan yuklandi');
            return;
          }
        }
      } catch {
        // ignore corrupt cache
      }

      setTranscribeStatus('preparing');
      setTranscribeProgress(null);
      setTranscribeError('');
      const prepared = await prepareAudioFile(file);
      if (fileKeyRef.current !== targetKey) return;

      setPeaks(prepared.peaks);
      if (prepared.durationSec > 0) setDuration(prepared.durationSec);

      const chunks = prepared.chunks;
      if (chunks.length === 0) return;

      setTranscribeStatus('transcribing');
      setTranscribeProgress({ done: 0, total: chunks.length });

      const chunkResults: Array<TranscriptData['segments'] | null> = new Array(
        chunks.length
      ).fill(null);
      let completedCount = 0;

      const mergeAndPublish = () => {
        if (fileKeyRef.current !== targetKey) return;
        const mergedSegments: TranscriptData['segments'] = [];
        let segIdx = 0;
        for (const segs of chunkResults) {
          if (!segs) continue;
          for (const seg of segs) {
            mergedSegments.push({
              ...seg,
              index: segIdx,
              words: seg.words.map((w) => ({ ...w, segmentIndex: segIdx })),
            });
            segIdx++;
          }
        }
        const merged: TranscriptData = {
          fileName: file.name,
          durationSec:
            prepared.durationSec ||
            mergedSegments[mergedSegments.length - 1]?.endSec ||
            0,
          language: 'en',
          fullText: mergedSegments.map((s) => s.text).join(' '),
          segments: mergedSegments,
          createdAt: Date.now(),
        };
        setTranscript(merged);
        return merged;
      };

      const processChunk = async (chunkIndex: number) => {
        const chunk = chunks[chunkIndex];
        const chunkDur =
          chunk.endSec > chunk.startSec
            ? chunk.endSec - chunk.startSec
            : prepared.durationSec;

        const res = await fetch('/api/transcribe', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'x-mime-type': chunk.mimeType,
            'x-file-name': encodeURIComponent(file.name),
            'x-duration-sec': String(chunkDur || 0),
            'x-chunk-start': String(chunk.startSec || 0),
          },
          body: chunk.blob,
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || `Server xatoligi (${res.status})`);
        }
        if (fileKeyRef.current !== targetKey) return;

        chunkResults[chunkIndex] = (data as TranscriptData).segments || [];
        completedCount++;
        setTranscribeProgress({ done: completedCount, total: chunks.length });
        const merged = mergeAndPublish();
        if (chunkIndex === 0 && chunks.length > 1 && merged && merged.segments.length > 0) {
          showToast('Boshlang‘ich qism tayyor — yozishni boshlashingiz mumkin!');
        }
      };

      try {
        // Priority 1: Process Chunk 0 immediately so live checking turns on in ~3-4s
        await processChunk(0);
        if (fileKeyRef.current !== targetKey) return;

        // Priority 2: Process remaining chunks in parallel (concurrency = 5)
        const remaining = chunks.slice(1).map((c) => c.index);
        let cursor = 0;
        const workerCount = Math.min(5, remaining.length);
        const workers = Array.from({ length: workerCount }, async () => {
          while (cursor < remaining.length) {
            if (fileKeyRef.current !== targetKey) return;
            const idx = remaining[cursor++];
            await processChunk(idx);
          }
        });
        await Promise.all(workers);

        if (fileKeyRef.current !== targetKey) return;
        const finalMerged = mergeAndPublish();
        setTranscribeStatus('ready');
        setTranscribeProgress(null);

        if (finalMerged && finalMerged.segments.length > 0) {
          try {
            localStorage.setItem(cacheKey, JSON.stringify(finalMerged));
          } catch {
            // ignore localStorage full
          }
          showToast('Butun audio to‘liq va aniq tahlil qilindi!');
        } else {
          setTranscribeStatus('error');
          setTranscribeError('Audioda nutq aniqlanmadi.');
        }
      } catch (err) {
        if (fileKeyRef.current !== targetKey) return;
        const msg =
          err instanceof Error ? err.message : 'Audioni tahlil qilib bo‘lmadi';
        setTranscribeStatus('error');
        setTranscribeError(msg);
      }
    },
    [showToast]
  );

  const loadAudioFile = useCallback(
    (file: File | undefined) => {
      if (!file) return;
      const a = audioRef.current;
      if (!a) return;

      if (a.src) URL.revokeObjectURL(a.src);
      lastFileRef.current = file;
      const fKey = `dk-p:${file.name}${file.size}`;
      fileKeyRef.current = fKey;
      a.defaultPlaybackRate = settings.rate;
      a.src = URL.createObjectURL(file);

      setFileName(file.name);
      setHasAudio(true);
      setPeaks(null);
      setTranscript(null);
      setHintsByIssue({});
      loopAnchorRef.current = null;
      setLoopActive(false);

      void transcribeFile(file);
    },
    [settings.rate, transcribeFile]
  );

  // Drag & drop audio anywhere
  useEffect(() => {
    const onDragOver = (e: DragEvent) => e.preventDefault();
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      const files = [...(e.dataTransfer?.files || [])];
      const audioFile = files.find(
        (x) =>
          /^(audio|video)\//.test(x.type) ||
          /\.(ogg|oga|opus|m4a|mp3|wav|flac|aac|webm)$/i.test(x.name)
      );
      if (audioFile) loadAudioFile(audioFile);
    };
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
    };
  }, [loadAudioFile]);

  // Live debounced checking (decoupled from audio timeupdate ticks so typing never stutters)
  useEffect(() => {
    if (!settings.autoCheck || !transcript) {
      setCheckSummary((prev) => ({
        ...prev,
        issues: [],
        seriousCount: 0,
        minorCount: 0,
      }));
      return;
    }

    const timer = window.setTimeout(() => {
      const summary = checkDictationLive(blocks, transcript, {
        currentAudioSec: currentTimeRef.current,
        strictness: settings.strictness,
        isTranscriptComplete: transcribeStatus === 'ready',
      });
      setCheckSummary(summary);
    }, 320);

    return () => window.clearTimeout(timer);
  }, [
    blocks,
    transcript,
    transcribeStatus,
    settings.autoCheck,
    settings.strictness,
  ]);

  const wordCount = useMemo(() => {
    const joined = blocks.map((b) => b.text).join(' ');
    return (joined.match(/\S+/g) || []).length;
  }, [blocks]);

  // 1-click fix handler: replaces wrong word, inserts missing phrase, or removes extra word
  const applyIssueFix = useCallback(
    (issue: CheckIssue) => {
      const targetBlock = blocks[issue.blockIndex];
      if (!targetBlock) return;

      const text = targetBlock.text || '';
      let updatedText = text;

      if (issue.kind === 'substitution' && issue.expectedWord) {
        let replacement = issue.expectedWord;
        const origSlice = text.slice(issue.charStart, issue.charEnd);
        if (origSlice && origSlice[0] === origSlice[0].toUpperCase() && replacement[0]) {
          replacement = replacement[0].toUpperCase() + replacement.slice(1);
        }
        updatedText =
          text.slice(0, issue.charStart) + replacement + text.slice(issue.charEnd);
      } else if (issue.kind === 'missing' && issue.expectedWord) {
        const insertAt = issue.charEnd;
        const before = text.slice(0, insertAt);
        const after = text.slice(insertAt);
        const needsLeadingSpace = before.length > 0 && !/\s$/.test(before);
        const needsTrailingSpace = after.length > 0 && !/^[\s.,!?;:]/.test(after);
        updatedText =
          before +
          (needsLeadingSpace ? ' ' : '') +
          issue.expectedWord +
          (needsTrailingSpace ? ' ' : '') +
          after;
      } else if (issue.kind === 'extra') {
        const before = text.slice(0, issue.charStart);
        const after = text.slice(issue.charEnd);
        updatedText = (before + after).replace(/\s{2,}/g, ' ').trimStart();
      }

      const nextBlocks = blocks.map((b, idx) =>
        idx === issue.blockIndex ? { ...b, text: updatedText } : b
      );
      editorRef.current?.replaceAllBlocks(nextBlocks);
      if (settings.autoCheck && transcript) {
        setCheckSummary(
          checkDictationLive(nextBlocks, transcript, {
            currentAudioSec: currentTimeRef.current,
            strictness: settings.strictness,
            isTranscriptComplete: transcribeStatus === 'ready',
          })
        );
      }
    },
    [blocks, settings.autoCheck, settings.strictness, transcribeStatus, transcript]
  );

  // Request progressive AI hint (never spoils unless level >= 3)
  const requestHint = useCallback(
    async (issue: CheckIssue, nextLevel = 1) => {
      setTutorOpen(true);
      setTutorTab('check');
      setHintsByIssue((prev) => ({
        ...prev,
        [issue.id]: {
          text: prev[issue.id]?.text || '',
          level: nextLevel,
          loading: true,
        },
      }));

      const segIdx = issue.expectedSegmentIndex;
      const nearby =
        transcript?.segments
          .slice(Math.max(0, segIdx - 1), segIdx + 2)
          .map((s) => s.text)
          .join(' ') || '';

      try {
        const res = await fetch('/api/tutor/hint', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            issue,
            userContextText: blocks[issue.blockIndex]?.text || '',
            transcriptWindow: nearby,
            hintLevel: nextLevel,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'Maslahat olib bo‘lmadi');
        setHintsByIssue((prev) => ({
          ...prev,
          [issue.id]: {
            text: data.hint || 'Audioni diqqat bilan qayta eshitib ko‘ring.',
            level: nextLevel,
            loading: false,
          },
        }));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Xatolik yuz berdi';
        setHintsByIssue((prev) => ({
          ...prev,
          [issue.id]: {
            text: msg,
            level: nextLevel,
            loading: false,
          },
        }));
      }
    },
    [blocks, transcript]
  );

  // Fast SSE-streaming chat with AI Ustoz
  const sendChat = useCallback(
    async (text: string) => {
      const userMsg: TutorMessage = {
        id: `m-${Date.now()}`,
        role: 'user',
        text,
        createdAt: Date.now(),
      };
      const aiMsgId = `m-${Date.now()}-ai`;
      const nextHistory = [...chatMessages, userMsg];
      setChatMessages([...nextHistory, { id: aiMsgId, role: 'assistant', text: '', createdAt: Date.now() }]);
      setChatLoading(true);

      const audioSec = currentTimeRef.current;
      const nearbySegments = transcript
        ? transcript.segments
            .filter(
              (s) =>
                s.endSec >= Math.max(0, audioSec - 15) &&
                s.startSec <= audioSec + 20
            )
            .map((s) => `[${formatTime(s.startSec)}] ${s.text}`)
            .join('\n')
        : '';

      const issuesText =
        checkSummary.issues.length > 0
          ? checkSummary.issues.map((i) => `- ${i.messageUz}`).join('\n')
          : 'Hozircha xato aniqlanmadi.';

      try {
        const res = await fetch('/api/tutor/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
            currentAudioSec: audioSec,
            userFullText: blocks.map((b) => b.text).join('\n'),
            nearbyTranscriptWindow: nearbySegments,
            issuesSummary: issuesText,
            deepMode: chatDeepMode,
          }),
        });

        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('text/event-stream') || !res.body) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData?.error || 'Javob olib bo‘lmadi');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const payload = line.slice(6).trim();
            if (!payload) continue;
            try {
              const evt = JSON.parse(payload) as {
                delta?: string;
                error?: string;
                done?: boolean;
              };
              if (evt.error) throw new Error(evt.error);
              if (evt.delta) {
                accumulated += evt.delta;
                const snapshot = accumulated;
                setChatMessages((prev) =>
                  prev.map((m) => (m.id === aiMsgId ? { ...m, text: snapshot } : m))
                );
              }
            } catch (parseErr) {
              if (parseErr instanceof Error && parseErr.message !== 'Unexpected end of JSON input') {
                if (!payload.startsWith('{')) continue;
                throw parseErr;
              }
            }
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Server xatoligi';
        setChatMessages((prev) =>
          prev.map((m) =>
            m.id === aiMsgId ? { ...m, text: `Xatolik: ${msg}` } : m
          )
        );
      } finally {
        setChatLoading(false);
      }
    },
    [blocks, chatDeepMode, chatMessages, checkSummary.issues, transcript]
  );

  // Hotkey & Spacebar handling
  const keyOwner = useCallback(
    (combo: string): string | null => {
      const sp = settings.speakers.find((s) => s.keyCombo === combo);
      if (sp) return sp.name;
      const act = (Object.keys(settings.keys) as ShortcutAction[]).find(
        (k) => settings.keys[k] === combo
      );
      return act ? 'boshqa amal' : null;
    },
    [settings.speakers, settings.keys]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Recording shortcut mode
      if (recordingSpeakerId !== null || recordingAction !== null) {
        e.preventDefault();
        e.stopPropagation();
        if (e.code === 'Escape') {
          setRecordingSpeakerId(null);
          setRecordingAction(null);
          return;
        }
        const combo = eventToCombo(e);
        if (!combo) return;
        if (RESERVED_COMBOS.test(combo)) {
          showToast('Brauzer bu tugmani sahifaga bermaydi. Boshqasini tanlang');
          return;
        }
        if (!/Ctrl|Alt|Meta/.test(combo) && !/^(Shift\+)?F\d+$/.test(combo)) {
          showToast('Harf yoki raqam bilan birga Ctrl yoki Alt bosing');
          return;
        }
        const owner = keyOwner(combo);
        if (owner) {
          showToast(`Bu tugma band: ${owner}`);
          return;
        }
        if (recordingSpeakerId !== null) {
          setSettings((prev) => ({
            ...prev,
            speakers: prev.speakers.map((s) =>
              s.id === recordingSpeakerId ? { ...s, keyCombo: combo } : s
            ),
          }));
          setRecordingSpeakerId(null);
        } else if (recordingAction !== null) {
          setSettings((prev) => ({
            ...prev,
            keys: { ...prev.keys, [recordingAction]: combo },
          }));
          setRecordingAction(null);
        }
        return;
      }

      const anyModalOpen = settingsOpen || clearOpen || reviewOpen;
      if (e.key === 'Escape') {
        if (anyModalOpen) {
          setSettingsOpen(false);
          setClearOpen(false);
          setReviewOpen(false);
          return;
        }
        if (editorRef.current?.isFocused()) {
          e.preventDefault();
          editorRef.current.blurEditor();
          return;
        }
      }

      const ae = document.activeElement;
      const inFormInput = Boolean(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName));

      if (e.code === 'Space' && !anyModalOpen && !e.altKey && !e.metaKey && !inFormInput) {
        const edFocused = editorRef.current?.isFocused();
        if (e.ctrlKey || !edFocused || editorRef.current?.spaceIsAudio()) {
          e.preventDefault();
          e.stopPropagation();
          if (!e.repeat) {
            if (!audioRef.current?.src) {
              fileInputRef.current?.click();
            } else if (settings.spaceMode === 'hold') {
              if (!heldSpaceRef.current) {
                heldSpaceRef.current = true;
                playAudio();
              }
            } else {
              togglePlay();
            }
          }
          return;
        }
        if (e.repeat) {
          e.preventDefault();
          return;
        }
      }

      // Wake editor when typing regular characters in listening mode
      if (
        !anyModalOpen &&
        !inFormInput &&
        !editorRef.current?.isFocused() &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        e.key.length === 1 &&
        e.key !== ' '
      ) {
        editorRef.current?.focusEditor();
      }

      const combo = eventToCombo(e);
      if (!combo) return;

      const spMatch = settings.speakers.find((s) => s.keyCombo === combo);
      if (spMatch) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) {
          editorRef.current?.switchToSpeaker(spMatch.id);
          updateSettings({ currentSpeakerId: spMatch.id });
        }
        return;
      }

      const actionMatch = (Object.keys(settings.keys) as ShortcutAction[]).find(
        (k) => settings.keys[k] === combo
      );
      if (actionMatch) {
        e.preventDefault();
        e.stopPropagation();
        if (actionMatch === 'back') seekDelta(-settings.skip);
        else if (actionMatch === 'fwd') seekDelta(settings.skip);
        else if (actionMatch === 'slow')
          updateSettings({ rate: Math.round(clamp(settings.rate - 0.1, 0.5, 2) * 10) / 10 });
        else if (actionMatch === 'fast')
          updateSettings({ rate: Math.round(clamp(settings.rate + 0.1, 0.5, 2) * 10) / 10 });
        else if (actionMatch === 'stamp' && audioRef.current?.src) {
          editorRef.current?.insertTextAtCaret(`[${formatTime(currentTime)}] `);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && heldSpaceRef.current) {
        e.preventDefault();
        heldSpaceRef.current = false;
        pauseAudio(true);
      }
    };

    const onBlur = () => {
      if (heldSpaceRef.current) {
        heldSpaceRef.current = false;
        pauseAudio(true);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    recordingSpeakerId,
    recordingAction,
    settingsOpen,
    clearOpen,
    reviewOpen,
    settings,
    currentTime,
    keyOwner,
    showToast,
    playAudio,
    pauseAudio,
    togglePlay,
    seekDelta,
    updateSettings,
  ]);

  const copyFormattedNotebook = useCallback(() => {
    const getName = (id: number) =>
      settings.speakers.find((s) => s.id === id)?.name || '?';
    let out = '';
    let prevId: number | null = null;
    for (const b of blocks) {
      if (!b.text.trim() && b.speakerId === prevId) continue;
      if (b.speakerId !== prevId) {
        out += `${out ? '\n\n' : ''}${getName(b.speakerId)}: ${b.text}`;
        prevId = b.speakerId;
      } else {
        out += `\n${b.text}`;
      }
    }
    navigator.clipboard.writeText(out).then(
      () => showToast('Nusxa olindi'),
      () => showToast('Nusxa olib bo‘lmadi')
    );
  }, [blocks, settings.speakers, showToast]);

  const modeText = editorFocused
    ? settings.spaceMode === 'hold'
      ? 'Yozish: Space bosib turing (Ctrl+Space: har joyda)'
      : 'Yozish: Space bo‘sh joy / Play (Ctrl+Space: audio)'
    : settings.spaceMode === 'hold'
      ? 'Eshitish rejimi · Space ni bosib turing'
      : 'Eshitish rejimi · Space: play / pauza';

  return (
    <div className="min-h-screen">
      <div className="dk-ambient" aria-hidden="true" />

      <TopBar
        theme={resolvedTheme}
        tutorOpen={tutorOpen}
        seriousCount={checkSummary.seriousCount}
        hasTranscript={Boolean(transcript)}
        onCopy={copyFormattedNotebook}
        onClearAsk={() => setClearOpen(true)}
        onOpenReview={() => {
          const full = checkDictationLive(blocks, transcript, {
            currentAudioSec: currentTime,
            strictness: settings.strictness,
            isFinalReview: true,
          });
          setFinalReviewSummary(full);
          setReviewOpen(true);
        }}
        onToggleTutor={() => setTutorOpen((p) => !p)}
        onOpenSettings={() => setSettingsOpen(true)}
        onToggleTheme={() =>
          updateSettings({ theme: resolvedTheme === 'dark' ? 'light' : 'dark' })
        }
      />

      {/* Toast notification */}
      {toastMsg && (
        <div
          role="status"
          className="dk-paper fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-full px-5 py-2 text-sm font-medium shadow-lg"
        >
          {toastMsg}
        </div>
      )}

      {/* Main Content */}
      <main
        className={`mx-auto px-4 pb-52 pt-22 transition-all sm:px-6 ${
          tutorOpen ? 'max-w-[1280px]' : 'max-w-[900px]'
        }`}
      >
        <div
          className={`grid gap-6 ${
            tutorOpen ? 'lg:grid-cols-[minmax(0,1fr)_390px] lg:items-start' : 'grid-cols-1'
          }`}
        >
          <div>
            <SpeakersBar
              speakers={settings.speakers}
              currentSpeakerId={settings.currentSpeakerId}
              recordingKeyId={recordingSpeakerId}
              onSelectSpeaker={(id) => {
                editorRef.current?.switchToSpeaker(id);
                updateSettings({ currentSpeakerId: id });
              }}
              onUpdateSpeaker={(id, patch) => {
                setSettings((prev) => ({
                  ...prev,
                  speakers: prev.speakers.map((s) =>
                    s.id === id ? { ...s, ...patch } : s
                  ),
                }));
              }}
              onDeleteSpeaker={(id) => {
                const remaining = settings.speakers.filter((s) => s.id !== id);
                if (remaining.length === 0) return;
                const fallbackId = remaining[0].id;
                editorRef.current?.reassignSpeaker(id, fallbackId);
                setSettings((prev) => ({
                  ...prev,
                  speakers: remaining,
                  currentSpeakerId:
                    prev.currentSpeakerId === id ? fallbackId : prev.currentSpeakerId,
                }));
                showToast(`Yozuvlari ${remaining[0].name} ga o‘tkazildi`);
              }}
              onAddSpeaker={() => {
                const num = settings.speakers.length + 1;
                const color =
                  SPEAKER_PALETTE.find(
                    (c) => !settings.speakers.some((s) => s.color === c)
                  ) || SPEAKER_PALETTE[0];
                const candidateKey = `Shift+Alt+Digit${num}`;
                const keyCombo = num < 10 && !keyOwner(candidateKey) ? candidateKey : '';
                const newId = settings.nextSpeakerId;
                setSettings((prev) => ({
                  ...prev,
                  nextSpeakerId: prev.nextSpeakerId + 1,
                  speakers: [
                    ...prev.speakers,
                    { id: newId, name: `Speaker ${num}`, color, keyCombo },
                  ],
                }));
              }}
              onStartRecordKey={(id) => {
                setRecordingAction(null);
                setRecordingSpeakerId((prev) => (prev === id ? null : id));
              }}
            />

            <NotebookEditor
              ref={editorRef}
              initialBlocks={initialBlocksRef.current}
              speakers={settings.speakers}
              currentSpeakerId={settings.currentSpeakerId}
              fontSize={settings.fontSize}
              wordCount={wordCount}
              issues={settings.autoCheck ? checkSummary.issues : []}
              hasAudio={hasAudio}
              onBlocksChange={setBlocks}
              onActiveSpeakerDetected={(id) => updateSettings({ currentSpeakerId: id })}
              onFocusChange={setEditorFocused}
              onClickTimestamp={(sec) => {
                seekTo(sec);
                showToast(`Audio ${formatTime(sec)} ga o‘tdi`);
              }}
              onApplyFix={applyIssueFix}
            />
          </div>

          <TutorDrawer
            open={tutorOpen}
            tab={tutorTab}
            hasTranscript={Boolean(transcript)}
            transcribeStatus={transcribeStatus}
            strictness={settings.strictness}
            checkSummary={checkSummary}
            hintsByIssue={hintsByIssue}
            chatMessages={chatMessages}
            chatLoading={chatLoading}
            chatDeepMode={chatDeepMode}
            onClose={() => setTutorOpen(false)}
            onTabChange={setTutorTab}
            onStrictnessChange={(strictness) => updateSettings({ strictness })}
            onPlaySnippet={playSnippet}
            onRequestHint={requestHint}
            onApplyFix={applyIssueFix}
            onSendChat={sendChat}
            onToggleDeepMode={setChatDeepMode}
            onClearChat={() => setChatMessages([])}
          />
        </div>
      </main>

      <PlayerDock
        fileName={fileName}
        hasAudio={hasAudio}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        rate={settings.rate}
        skipSec={settings.skip}
        peaks={peaks}
        modeText={modeText}
        transcribeStatus={transcribeStatus}
        transcribeProgress={transcribeProgress}
        transcribeError={transcribeError}
        wordCount={wordCount}
        accuracyPct={transcript ? checkSummary.accuracyPct : null}
        seriousCount={checkSummary.seriousCount}
        loopActive={loopActive}
        issues={settings.autoCheck ? checkSummary.issues : []}
        onPickAudio={() => fileInputRef.current?.click()}
        onTogglePlay={togglePlay}
        onSeekDelta={seekDelta}
        onSeekTo={seekTo}
        onChangeRate={(delta) =>
          updateSettings({
            rate: Math.round(clamp(settings.rate + delta, 0.5, 2) * 10) / 10,
          })
        }
        onToggleLoopSegment={toggleLoopSegment}
        onRetryTranscribe={() => {
          if (lastFileRef.current) void transcribeFile(lastFileRef.current);
        }}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,video/*,.ogg,.oga,.opus,.m4a,.mp3,.wav"
        hidden
        onChange={(e) => {
          loadAudioFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        recordingAction={recordingAction}
        onClose={() => {
          setSettingsOpen(false);
          setRecordingAction(null);
        }}
        onUpdateSettings={updateSettings}
        onStartRecordAction={(act) => {
          setRecordingSpeakerId(null);
          setRecordingAction((prev) => (prev === act ? null : act));
        }}
      />

      <ClearConfirmModal
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={() => {
          editorRef.current?.replaceAllBlocks([
            {
              id: `b-${Date.now()}`,
              speakerId: settings.currentSpeakerId,
              text: '',
            },
          ]);
          setClearOpen(false);
        }}
      />

      <FinalReviewModal
        open={reviewOpen}
        summary={finalReviewSummary}
        onClose={() => setReviewOpen(false)}
        onPlaySnippet={playSnippet}
      />
    </div>
  );
}
