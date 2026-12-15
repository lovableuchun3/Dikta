import type {
  CheckIssue,
  CheckSummary,
  NotebookBlock,
  TranscriptData,
  TranscriptWord,
} from '../types/dikta';

export interface UserWordToken {
  blockIndex: number;
  charStart: number;
  charEnd: number;
  raw: string;
  norm: string;
}

const NUMBER_EQUIV: Record<string, string> = {
  '0': 'zero',
  '1': 'one',
  '2': 'two',
  '3': 'three',
  '4': 'four',
  '5': 'five',
  '6': 'six',
  '7': 'seven',
  '8': 'eight',
  '9': 'nine',
  '10': 'ten',
  '11': 'eleven',
  '12': 'twelve',
  '13': 'thirteen',
  '14': 'fourteen',
  '15': 'fifteen',
  '16': 'sixteen',
  '17': 'seventeen',
  '18': 'eighteen',
  '19': 'nineteen',
  '20': 'twenty',
  '30': 'thirty',
  '40': 'forty',
  '50': 'fifty',
  '60': 'sixty',
  '70': 'seventy',
  '80': 'eighty',
  '90': 'ninety',
  '100': 'hundred',
};

const UK_US_EQUIV: Record<string, string> = {
  colour: 'color',
  colours: 'colors',
  favourite: 'favorite',
  favourites: 'favorites',
  favour: 'favor',
  honour: 'honor',
  neighbour: 'neighbor',
  neighbours: 'neighbors',
  centre: 'center',
  centres: 'centers',
  theatre: 'theater',
  metre: 'meter',
  metres: 'meters',
  kilometre: 'kilometer',
  kilometres: 'kilometers',
  travelling: 'traveling',
  travelled: 'traveled',
  cancelled: 'canceled',
  realise: 'realize',
  realised: 'realized',
  organise: 'organize',
  organised: 'organized',
  recognise: 'recognize',
  recognised: 'recognized',
  analyse: 'analyze',
  analysed: 'analyzed',
  practise: 'practice',
  licence: 'license',
  grey: 'gray',
  programme: 'program',
  programmes: 'programs',
  catalogue: 'catalog',
  dialogue: 'dialog',
  cheque: 'check',
  apologise: 'apologize',
  emphasise: 'emphasize',
  summarise: 'summarize',
  memorise: 'memorize',
  behaviour: 'behavior',
  labour: 'labor',
  flavour: 'flavor',
  humour: 'humor',
  defence: 'defense',
  offence: 'offense',
  aeroplane: 'airplane',
  tyre: 'tire',
  ok: 'okay',
  yeah: 'yes',
  yep: 'yes',
  alright: 'all right',
  gonna: 'going to',
  wanna: 'want to',
  gotta: 'got to',
};

const CONTRACTION_EXPAND: Record<string, string[]> = {
  "i'm": ['i', 'am'],
  "you're": ['you', 'are'],
  "we're": ['we', 'are'],
  "they're": ['they', 'are'],
  "he's": ['he', 'is'],
  "she's": ['she', 'is'],
  "it's": ['it', 'is'],
  "that's": ['that', 'is'],
  "there's": ['there', 'is'],
  "here's": ['here', 'is'],
  "what's": ['what', 'is'],
  "who's": ['who', 'is'],
  "where's": ['where', 'is'],
  "let's": ['let', 'us'],
  "i've": ['i', 'have'],
  "you've": ['you', 'have'],
  "we've": ['we', 'have'],
  "they've": ['they', 'have'],
  "i'll": ['i', 'will'],
  "you'll": ['you', 'will'],
  "he'll": ['he', 'will'],
  "she'll": ['she', 'will'],
  "we'll": ['we', 'will'],
  "they'll": ['they', 'will'],
  "it'll": ['it', 'will'],
  "i'd": ['i', 'would'],
  "you'd": ['you', 'would'],
  "he'd": ['he', 'would'],
  "she'd": ['she', 'would'],
  "we'd": ['we', 'would'],
  "they'd": ['they', 'would'],
  "don't": ['do', 'not'],
  "doesn't": ['does', 'not'],
  "didn't": ['did', 'not'],
  "won't": ['will', 'not'],
  "can't": ['can', 'not'],
  cannot: ['can', 'not'],
  "couldn't": ['could', 'not'],
  "wouldn't": ['would', 'not'],
  "shouldn't": ['should', 'not'],
  "isn't": ['is', 'not'],
  "aren't": ['are', 'not'],
  "wasn't": ['was', 'not'],
  "weren't": ['were', 'not'],
  "haven't": ['have', 'not'],
  "hasn't": ['has', 'not'],
  "hadn't": ['had', 'not'],
};

// Conversational fillers/backchannels that STT often omits or varies (hmm, mhm, ok, um, uh, etc.)
const OPTIONAL_FILLERS = new Set([
  'hmm',
  'hm',
  'hmmm',
  'mm',
  'mmm',
  'mhm',
  'mmhmm',
  'uh',
  'um',
  'umm',
  'er',
  'erm',
  'ah',
  'oh',
  'ooh',
  'uhhuh',
  'ok',
  'okay',
  'yeah',
  'yep',
  'huh',
]);

const MINOR_FUNCTION_WORDS = new Set([
  'um',
  'uh',
  'oh',
  'ah',
  'well',
  'so',
  'just',
]);

const CRITICAL_NEGATIONS = new Set([
  'not',
  'no',
  'never',
  "don't",
  "doesn't",
  "didn't",
  "won't",
  "can't",
  'cannot',
  "shouldn't",
  "wouldn't",
  "couldn't",
  "isn't",
  "aren't",
  "wasn't",
  "weren't",
]);

export function normalizeToken(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');
  if (!cleaned) return '';
  if (NUMBER_EQUIV[cleaned]) return NUMBER_EQUIV[cleaned];
  if (UK_US_EQUIV[cleaned]) return UK_US_EQUIV[cleaned];
  return cleaned;
}

function expandNormalizedParts(norm: string): string[] {
  if (!norm) return [];
  if (CONTRACTION_EXPAND[norm]) return CONTRACTION_EXPAND[norm];
  const spaceMapped = UK_US_EQUIV[norm];
  if (spaceMapped && spaceMapped.includes(' ')) {
    return spaceMapped.split(' ');
  }
  return [norm];
}

export function isEditDistanceOne(a: string, b: string): boolean {
  const al = a.length;
  const bl = b.length;
  if (Math.abs(al - bl) > 1) return false;
  if (a === b) return true;
  if (al > 64 || bl > 64) return false;

  if (al === bl) {
    let diffs = 0;
    for (let i = 0; i < al; i++) {
      if (a.charCodeAt(i) !== b.charCodeAt(i)) {
        diffs++;
        if (diffs > 1) return false;
      }
    }
    return diffs === 1;
  }

  const shorter = al < bl ? a : b;
  const longer = al < bl ? b : a;
  let i = 0;
  let j = 0;
  let skipped = false;
  while (i < shorter.length && j < longer.length) {
    if (shorter.charCodeAt(i) === longer.charCodeAt(j)) {
      i++;
      j++;
    } else {
      if (skipped) return false;
      skipped = true;
      j++;
    }
  }
  return true;
}

function wordsMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.indexOf("'") !== -1 || b.indexOf("'") !== -1) {
    if (a.replace(/'/g, '') === b.replace(/'/g, '')) return true;
  }
  return false;
}

export function extractUserTokens(blocks: NotebookBlock[], skipTrailingIncomplete: boolean): UserWordToken[] {
  const rawTokens: UserWordToken[] = [];

  for (let blockIndex = 0; blockIndex < blocks.length; blockIndex++) {
    const text = blocks[blockIndex].text || '';
    if (!text) continue;

    const ignoredRanges: Array<[number, number]> = [];
    if (text.indexOf('[') !== -1) {
      const tsRe = /\[\d+:\d{2}\]/g;
      let tsMatch: RegExpExecArray | null;
      while ((tsMatch = tsRe.exec(text)) !== null) {
        ignoredRanges.push([tsMatch.index, tsMatch.index + tsMatch[0].length]);
      }
    }

    // Split on hyphens & punctuation so "well-known" == "well known" and punctuation is ignored
    const wordRe = /[A-Za-z0-9'’‘]+/g;
    let m: RegExpExecArray | null;
    while ((m = wordRe.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (ignoredRanges.length > 0) {
        let inside = false;
        for (let k = 0; k < ignoredRanges.length; k++) {
          if (start >= ignoredRanges[k][0] && end <= ignoredRanges[k][1]) {
            inside = true;
            break;
          }
        }
        if (inside) continue;
      }
      const norm = normalizeToken(m[0]);
      if (!norm) continue;
      const parts = expandNormalizedParts(norm);
      for (const p of parts) {
        rawTokens.push({
          blockIndex,
          charStart: start,
          charEnd: end,
          raw: m[0],
          norm: p,
        });
      }
    }
  }

  if (skipTrailingIncomplete && rawTokens.length > 0 && blocks.length > 0) {
    const lastBlock = blocks[blocks.length - 1];
    const lastText = lastBlock?.text || '';
    const lastToken = rawTokens[rawTokens.length - 1];
    if (
      lastToken.blockIndex === blocks.length - 1 &&
      lastToken.charEnd === lastText.length &&
      lastText.length > 0 &&
      !/[\s.,!?;:]$/.test(lastText)
    ) {
      const targetEnd = lastToken.charEnd;
      while (
        rawTokens.length > 0 &&
        rawTokens[rawTokens.length - 1].blockIndex === blocks.length - 1 &&
        rawTokens[rawTokens.length - 1].charEnd === targetEnd
      ) {
        rawTokens.pop();
      }
    }
  }

  return rawTokens;
}

function buildNormalizedRefWords(transcript: TranscriptData): TranscriptWord[] {
  const refWords: TranscriptWord[] = [];
  for (let s = 0; s < transcript.segments.length; s++) {
    const seg = transcript.segments[s];
    for (let w = 0; w < seg.words.length; w++) {
      const orig = seg.words[w];
      // Split hyphenated reference tokens too so "healthy-center" == "healthy center"
      const subParts = orig.word.split(/[-–—]+/).filter(Boolean);
      for (const sp of subParts) {
        const norm = normalizeToken(sp);
        if (!norm) continue;
        const expanded = expandNormalizedParts(norm);
        for (const p of expanded) {
          refWords.push({
            word: sp.replace(/^[.,!?;:"'()[\]]+|[.,!?;:"'()[\]]+$/g, '') || orig.word,
            norm: p,
            startSec: orig.startSec,
            endSec: orig.endSec,
            segmentIndex: orig.segmentIndex,
          });
        }
      }
    }
  }
  return refWords;
}

function findStartRefIndex(
  userTokens: UserWordToken[],
  refWords: TranscriptWord[],
  currentAudioSec: number
): number {
  const nonFillerUser = userTokens.filter((t) => !OPTIONAL_FILLERS.has(t.norm));
  if (nonFillerUser.length < 2 || refWords.length === 0) return 0;

  // 1. Check if user's first non-filler words match near the start of the audio (first 25 ref words)
  const headLimit = Math.min(25, refWords.length);
  for (let r = 0; r < headLimit; r++) {
    if (wordsMatch(nonFillerUser[0].norm, refWords[r].norm)) {
      if (r + 1 < refWords.length && wordsMatch(nonFillerUser[1].norm, refWords[r + 1].norm)) {
        return 0;
      }
      if (
        nonFillerUser.length >= 3 &&
        r + 2 < refWords.length &&
        wordsMatch(nonFillerUser[2].norm, refWords[r + 2].norm)
      ) {
        return 0;
      }
    }
  }

  // 2. Only anchor deeper into the transcript if we find a strong 3-word consecutive match
  if (nonFillerUser.length >= 3) {
    const u0 = nonFillerUser[0].norm;
    const u1 = nonFillerUser[1].norm;
    const u2 = nonFillerUser[2].norm;
    let bestIdx = 0;
    let bestDist = Infinity;

    for (let r = 0; r < refWords.length - 2; r++) {
      if (
        wordsMatch(u0, refWords[r].norm) &&
        wordsMatch(u1, refWords[r + 1].norm) &&
        wordsMatch(u2, refWords[r + 2].norm)
      ) {
        const timeDiff = Math.abs(refWords[r].startSec - currentAudioSec);
        if (timeDiff < bestDist) {
          bestDist = timeDiff;
          bestIdx = r;
        }
      }
    }
    return bestIdx;
  }

  return 0;
}

export function checkDictationLive(
  blocks: NotebookBlock[],
  transcript: TranscriptData | null,
  options: {
    currentAudioSec: number;
    strictness: 'serious' | 'detailed';
    isFinalReview?: boolean;
    isTranscriptComplete?: boolean;
  }
): CheckSummary {
  const empty: CheckSummary = {
    matchedWords: 0,
    totalExpectedSoFar: 0,
    totalTranscriptWords: 0,
    seriousCount: 0,
    minorCount: 0,
    accuracyPct: 100,
    issues: [],
    matchedPrefixTokens: 0,
    blockStatuses: {},
  };

  if (!transcript || transcript.segments.length === 0) return empty;

  const refWords = buildNormalizedRefWords(transcript);
  if (refWords.length === 0) return empty;

  const allUserTokens = extractUserTokens(blocks, !options.isFinalReview);
  if (allUserTokens.length === 0) {
    return {
      ...empty,
      totalTranscriptWords: refWords.length,
    };
  }

  // Strip conversational fillers/backchannels (hmm, ok, okay, um, uh, etc.) before alignment so they never cause false errors or alignment jumps
  const userTokens = allUserTokens.filter((ut) => !OPTIONAL_FILLERS.has(ut.norm));
  const alignedRefWords = refWords.filter((rw) => !OPTIONAL_FILLERS.has(rw.norm));

  if (userTokens.length === 0 || alignedRefWords.length === 0) {
    return {
      ...empty,
      totalTranscriptWords: refWords.length,
    };
  }

  const startRef = options.isFinalReview
    ? 0
    : findStartRefIndex(userTokens, alignedRefWords, options.currentAudioSec);

  const windowEnd = options.isFinalReview
    ? alignedRefWords.length
    : Math.min(
        alignedRefWords.length,
        startRef + Math.max(userTokens.length + 36, Math.ceil(userTokens.length * 1.4))
      );

  const refSlice = alignedRefWords.slice(startRef, windowEnd);
  const N = userTokens.length;
  const M = refSlice.length;

  const INF = 1_000_000_000;
  const band = Math.max(70, Math.abs(N - M) + 36);
  const stride = M + 1;
  const dp = new Int32Array((N + 1) * stride);
  const op = new Uint8Array((N + 1) * stride);
  dp.fill(INF);

  dp[0] = 0;
  for (let i = 1; i <= Math.min(N, band); i++) {
    dp[i * stride] = i * 2;
    op[i * stride] = 3;
  }
  for (let j = 1; j <= Math.min(M, band); j++) {
    dp[j] = j * 2;
    op[j] = 2;
  }

  for (let i = 1; i <= N; i++) {
    const uNorm = userTokens[i - 1].norm;
    const uPrev = i >= 2 ? userTokens[i - 2].norm : '';
    const uLen = uNorm.length;
    const row = i * stride;
    const prevRow = (i - 1) * stride;
    const prev2Row = (i - 2) * stride;
    const jMin = Math.max(1, i - band);
    const jMax = Math.min(M, i + band);

    for (let j = jMin; j <= jMax; j++) {
      const rNorm = refSlice[j - 1].norm;
      const rPrev = j >= 2 ? refSlice[j - 2].norm : '';
      const matched = wordsMatch(uNorm, rNorm);
      let subCost = 2;
      if (matched) {
        subCost = 0;
      } else if (uLen >= 4 && Math.abs(uLen - rNorm.length) <= 1 && isEditDistanceOne(uNorm, rNorm)) {
        subCost = 1;
      }

      let bestCost = dp[prevRow + j - 1] + subCost;
      let bestOp = matched ? 0 : 1;

      const del = dp[row + j - 1] + 2;
      if (del < bestCost) {
        bestCost = del;
        bestOp = 2;
      }

      const ins = dp[prevRow + j] + 2;
      if (ins < bestCost) {
        bestCost = ins;
        bestOp = 3;
      }

      // 2 user words == 1 compound reference word (e.g. "health care" == "healthcare")
      if (i >= 2 && uPrev.length + uLen === rNorm.length && uPrev + uNorm === rNorm) {
        const c21 = dp[prev2Row + j - 1];
        if (c21 <= bestCost) {
          bestCost = c21;
          bestOp = 4;
        }
      }

      // 1 compound user word == 2 reference words (e.g. "healthcare" == "health care")
      if (j >= 2 && uLen === rPrev.length + rNorm.length && uNorm === rPrev + rNorm) {
        const c12 = dp[prevRow + j - 2];
        if (c12 <= bestCost) {
          bestCost = c12;
          bestOp = 5;
        }
      }

      dp[row + j] = bestCost;
      op[row + j] = bestOp;
    }
  }

  let bestJ = M;
  if (!options.isFinalReview) {
    let bestCost = INF;
    const jStart = Math.max(0, N - band);
    const jEnd = Math.min(M, N + band);
    for (let j = jStart; j <= jEnd; j++) {
      const c = dp[N * stride + j];
      if (c < bestCost) {
        bestCost = c;
        bestJ = j;
      }
    }
  }

  type Step =
    | { type: 'match'; ui: number; ri: number }
    | { type: 'sub'; ui: number; ri: number }
    | { type: 'missing'; ri: number }
    | { type: 'extra'; ui: number };

  const steps: Step[] = [];
  let ci = N;
  let cj = bestJ;
  while (ci > 0 || cj > 0) {
    const code = op[ci * stride + cj];
    if (ci >= 2 && cj >= 1 && code === 4) {
      steps.push({ type: 'match', ui: ci - 1, ri: cj - 1 });
      steps.push({ type: 'match', ui: ci - 2, ri: cj - 1 });
      ci -= 2;
      cj -= 1;
    } else if (ci >= 1 && cj >= 2 && code === 5) {
      steps.push({ type: 'match', ui: ci - 1, ri: cj - 1 });
      ci -= 1;
      cj -= 2;
    } else if (ci > 0 && cj > 0 && (code === 0 || code === 1)) {
      steps.push({ type: code === 0 ? 'match' : 'sub', ui: ci - 1, ri: cj - 1 });
      ci--;
      cj--;
    } else if (cj > 0 && (ci === 0 || code === 2)) {
      steps.push({ type: 'missing', ri: cj - 1 });
      cj--;
    } else {
      steps.push({ type: 'extra', ui: ci - 1 });
      ci--;
    }
  }
  steps.reverse();

  const issues: CheckIssue[] = [];
  let matchedWords = 0;
  let lastMatchedUserToken: UserWordToken | null = null;

  const getContext = (ri: number) => {
    const before = refSlice
      .slice(Math.max(0, ri - 3), ri)
      .map((w) => w.word)
      .join(' ');
    const after = refSlice
      .slice(ri + 1, Math.min(refSlice.length, ri + 4))
      .map((w) => w.word)
      .join(' ');
    return { before, after };
  };

  const emitSingleSub = (ut: UserWordToken, rw: TranscriptWord, ri: number) => {
    if (OPTIONAL_FILLERS.has(ut.norm) || OPTIONAL_FILLERS.has(rw.norm)) {
      matchedWords++;
      lastMatchedUserToken = ut;
      return;
    }
    const isMinorTypo =
      ut.norm.length >= 5 &&
      rw.norm.length >= 5 &&
      isEditDistanceOne(ut.norm, rw.norm) &&
      !CRITICAL_NEGATIONS.has(rw.norm) &&
      !CRITICAL_NEGATIONS.has(ut.norm);

    const severity = isMinorTypo ? 'minor' : 'serious';
    const ctx = getContext(ri);
    const lineNum = ut.blockIndex + 1;
    issues.push({
      id: `sub-${ut.blockIndex}-${ut.charStart}-${ri}`,
      kind: 'substitution',
      severity,
      blockIndex: ut.blockIndex,
      charStart: ut.charStart,
      charEnd: ut.charEnd,
      userWord: ut.raw,
      expectedWord: rw.word,
      expectedSegmentIndex: rw.segmentIndex,
      audioTimeSec: rw.startSec,
      contextBefore: ctx.before,
      contextAfter: ctx.after,
      messageUz: `${lineNum}-qism: "${ut.raw}" o‘rniga "${rw.word}" yozilishi kerak`,
    });
    lastMatchedUserToken = ut;
  };

  let idx = 0;
  while (idx < steps.length) {
    const st = steps[idx];
    if (st.type === 'match') {
      matchedWords++;
      lastMatchedUserToken = userTokens[st.ui];
      idx++;
      continue;
    }

    // Collect contiguous non-match run between two matched words
    const run: Array<Exclude<Step, { type: 'match' }>> = [];
    while (idx < steps.length && steps[idx].type !== 'match') {
      run.push(steps[idx] as Exclude<Step, { type: 'match' }>);
      idx++;
    }
    const isAtVeryEnd = idx === steps.length;

    // If all steps in the run are 1-to-1 substitutions, emit each directly over its own word
    if (run.every((s) => s.type === 'sub')) {
      for (const s of run) {
        const subStep = s as { type: 'sub'; ui: number; ri: number };
        emitSingleSub(userTokens[subStep.ui], refSlice[subStep.ri], subStep.ri);
      }
      continue;
    }

    const runUsers: UserWordToken[] = [];
    const runRefs: Array<{ word: TranscriptWord; ri: number }> = [];
    for (const s of run) {
      if (s.type === 'sub') {
        runUsers.push(userTokens[s.ui]);
        runRefs.push({ word: refSlice[s.ri], ri: s.ri });
      } else if (s.type === 'extra') {
        if (!OPTIONAL_FILLERS.has(userTokens[s.ui].norm)) {
          runUsers.push(userTokens[s.ui]);
        }
      } else if (s.type === 'missing') {
        if (!OPTIONAL_FILLERS.has(refSlice[s.ri].norm)) {
          runRefs.push({ word: refSlice[s.ri], ri: s.ri });
        }
      }
    }

    // Mixed run (both wrong/extra user word(s) and expected audio word(s)):
    // Merge into a single replacement showing the exact expected word(s) over the user's phrase!
    if (runUsers.length > 0 && runRefs.length > 0) {
      const targetBlock = runUsers[0].blockIndex;
      const sameBlockUsers = runUsers.filter((u) => u.blockIndex === targetBlock);
      const firstU = sameBlockUsers[0];
      const lastU = sameBlockUsers[sameBlockUsers.length - 1];
      const firstRef = runRefs[0];
      const expectedPhrase = runRefs.map((r) => r.word.word).join(' ');
      const userPhrase =
        blocks[targetBlock]?.text.slice(firstU.charStart, lastU.charEnd) || firstU.raw;
      const ctx = getContext(firstRef.ri);
      const lineNum = targetBlock + 1;

      issues.push({
        id: `sub-${targetBlock}-${firstU.charStart}-${firstRef.ri}`,
        kind: 'substitution',
        severity: 'serious',
        blockIndex: targetBlock,
        charStart: firstU.charStart,
        charEnd: lastU.charEnd,
        userWord: userPhrase,
        expectedWord: expectedPhrase,
        expectedSegmentIndex: firstRef.word.segmentIndex,
        audioTimeSec: firstRef.word.startSec,
        contextBefore: ctx.before,
        contextAfter: ctx.after,
        messageUz: `${lineNum}-qism: "${userPhrase}" o‘rniga "${expectedPhrase}" yozilishi kerak`,
      });
      lastMatchedUserToken = lastU;
      continue;
    }

    // Pure missing words (user skipped word(s) between two matches)
    if (runUsers.length === 0 && runRefs.length > 0) {
      const realMissing = runRefs.map((r) => r.word);
      const hasContentOrNegation =
        realMissing.length >= 2 ||
        realMissing.some(
          (w) => CRITICAL_NEGATIONS.has(w.norm) || !MINOR_FUNCTION_WORDS.has(w.norm)
        );
      const severity = hasContentOrNegation ? 'serious' : 'minor';
      if (options.strictness === 'serious' && severity === 'minor') continue;

      const isBeforeFirst = !lastMatchedUserToken;
      const anchorToken = lastMatchedUserToken || userTokens[0];
      const firstMissing = realMissing[0];
      const ctx = getContext(runRefs[0].ri);
      const lineNum = anchorToken.blockIndex + 1;
      const expectedPhrase = realMissing.map((w) => w.word).join(' ');

      issues.push({
        id: `miss-${anchorToken.blockIndex}-${isBeforeFirst ? anchorToken.charStart : anchorToken.charEnd}-${firstMissing.startSec}`,
        kind: 'missing',
        severity,
        blockIndex: anchorToken.blockIndex,
        charStart: anchorToken.charStart,
        charEnd: isBeforeFirst ? anchorToken.charStart : anchorToken.charEnd,
        userWord: anchorToken.raw,
        expectedWord: expectedPhrase,
        expectedSegmentIndex: firstMissing.segmentIndex,
        audioTimeSec: firstMissing.startSec,
        contextBefore: ctx.before,
        contextAfter: ctx.after,
        messageUz: `${lineNum}-qismda "${anchorToken.raw}" atrofida "${expectedPhrase}" so‘zi tushib qolgan`,
      });
      continue;
    }

    // Pure extra word(s) where nothing was spoken in audio at this spot
    if (runUsers.length > 0 && runRefs.length === 0) {
      if (isAtVeryEnd && options.isTranscriptComplete === false) {
        continue;
      }
      for (const ut of runUsers) {
        const isSerious = !MINOR_FUNCTION_WORDS.has(ut.norm) || CRITICAL_NEGATIONS.has(ut.norm);
        const severity = isSerious ? 'serious' : 'minor';
        if (options.strictness === 'serious' && severity === 'minor') continue;

        const lineNum = ut.blockIndex + 1;
        issues.push({
          id: `extra-${ut.blockIndex}-${ut.charStart}`,
          kind: 'extra',
          severity,
          blockIndex: ut.blockIndex,
          charStart: ut.charStart,
          charEnd: ut.charEnd,
          userWord: ut.raw,
          expectedWord: '',
          expectedSegmentIndex: 0,
          audioTimeSec: options.currentAudioSec,
          contextBefore: '',
          contextAfter: '',
          messageUz: `${lineNum}-qism: "${ut.raw}" so‘zi audioda aytilmagan`,
        });
      }
    }
  }

  const seriousCount = issues.filter((i) => i.severity === 'serious').length;
  const minorCount = issues.filter((i) => i.severity === 'minor').length;
  const totalExpectedSoFar = Math.max(1, bestJ);
  const accuracyPct = Math.max(
    0,
    Math.min(100, Math.round((matchedWords / totalExpectedSoFar) * 100))
  );

  const blockStatuses: Record<number, 'clean' | 'warning' | 'error'> = {};
  for (let b = 0; b < blocks.length; b++) {
    blockStatuses[b] = 'clean';
  }
  for (let k = 0; k < issues.length; k++) {
    const iss = issues[k];
    if (iss.severity === 'serious') {
      blockStatuses[iss.blockIndex] = 'error';
    } else if (blockStatuses[iss.blockIndex] !== 'error') {
      blockStatuses[iss.blockIndex] = 'warning';
    }
  }

  return {
    matchedWords,
    totalExpectedSoFar,
    totalTranscriptWords: alignedRefWords.length,
    seriousCount,
    minorCount,
    accuracyPct,
    issues,
    matchedPrefixTokens: bestJ,
    blockStatuses,
  };
}
