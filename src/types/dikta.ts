export interface Speaker {
  id: number;
  name: string;
  color: string;
  keyCombo: string;
}

export interface TranscriptWord {
  word: string;
  norm: string;
  startSec: number;
  endSec: number;
  segmentIndex: number;
}

export interface TranscriptSegment {
  index: number;
  startSec: number;
  endSec: number;
  speaker: string;
  text: string;
  words: TranscriptWord[];
}

export interface TranscriptData {
  fileName: string;
  durationSec: number;
  language: string;
  fullText: string;
  segments: TranscriptSegment[];
  createdAt: number;
}

export interface NotebookBlock {
  id: string;
  speakerId: number;
  text: string;
}

export type ShortcutAction = 'back' | 'fwd' | 'slow' | 'fast' | 'stamp';

export interface DiktaSettings {
  speakers: Speaker[];
  keys: Record<ShortcutAction, string>;
  skip: number;
  rw: number;
  spaceMode: 'toggle' | 'hold';
  vol: number;
  fontSize: number;
  theme: '' | 'light' | 'dark';
  currentSpeakerId: number;
  nextSpeakerId: number;
  autoCheck: boolean;
  strictness: 'serious' | 'detailed';
  autoPauseOnSerious: boolean;
  rate: number;
}

export type IssueKind = 'substitution' | 'missing' | 'extra';
export type IssueSeverity = 'serious' | 'minor';

export interface CheckIssue {
  id: string;
  kind: IssueKind;
  severity: IssueSeverity;
  blockIndex: number;
  charStart: number;
  charEnd: number;
  userWord: string;
  expectedWord: string;
  expectedSegmentIndex: number;
  audioTimeSec: number;
  contextBefore: string;
  contextAfter: string;
  messageUz: string;
}

export interface CheckSummary {
  matchedWords: number;
  totalExpectedSoFar: number;
  totalTranscriptWords: number;
  seriousCount: number;
  minorCount: number;
  accuracyPct: number;
  issues: CheckIssue[];
  matchedPrefixTokens: number;
  blockStatuses: Record<number, 'clean' | 'warning' | 'error'>;
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  audioJumpSec?: number;
  createdAt: number;
}
