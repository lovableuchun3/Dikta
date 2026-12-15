import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { CheckIssue, NotebookBlock, Speaker } from '../types/dikta';

export interface NotebookEditorHandle {
  focusEditor: () => void;
  blurEditor: () => void;
  isFocused: () => boolean;
  spaceIsAudio: () => boolean;
  switchToSpeaker: (id: number) => void;
  insertTextAtCaret: (text: string) => void;
  replaceAllBlocks: (blocks: NotebookBlock[]) => void;
  reassignSpeaker: (fromId: number, toId: number) => NotebookBlock[];
}

interface UnderlineBox {
  id: string;
  severity: 'serious' | 'minor';
  kind: 'underline' | 'caret';
  left: number;
  top: number;
  width: number;
  height: number;
}

interface InlineChip {
  id: string;
  issue: CheckIssue;
  label: string;
  left: number;
  top: number;
}

interface NotebookEditorProps {
  initialBlocks: NotebookBlock[];
  speakers: Speaker[];
  currentSpeakerId: number;
  fontSize: number;
  wordCount: number;
  issues: CheckIssue[];
  hasAudio: boolean;
  onBlocksChange: (blocks: NotebookBlock[]) => void;
  onActiveSpeakerDetected: (id: number) => void;
  onFocusChange: (focused: boolean) => void;
  onClickTimestamp: (sec: number) => void;
  onApplyFix: (issue: CheckIssue) => void;
}

function createBlockId(): string {
  return `b-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export const NotebookEditor = forwardRef<NotebookEditorHandle, NotebookEditorProps>(
  (
    {
      initialBlocks,
      speakers,
      currentSpeakerId,
      fontSize,
      wordCount,
      issues,
      hasAudio,
      onBlocksChange,
      onActiveSpeakerDetected,
      onFocusChange,
      onClickTimestamp,
      onApplyFix,
    },
    ref
  ) => {
    const paperRef = useRef<HTMLDivElement | null>(null);
    const edRef = useRef<HTMLDivElement | null>(null);
    const savedRangeRef = useRef<Range | null>(null);
    const initializedRef = useRef(false);
    const currentSpeakerRef = useRef(currentSpeakerId);
    currentSpeakerRef.current = currentSpeakerId;

    const speakersRef = useRef(speakers);
    speakersRef.current = speakers;

    const [underlineBoxes, setUnderlineBoxes] = useState<UnderlineBox[]>([]);
    const [inlineChips, setInlineChips] = useState<InlineChip[]>([]);

    const makeDomBlock = useCallback((speakerId: number, text = '', id = createBlockId()) => {
      const div = document.createElement('div');
      div.className = 'dk-block';
      div.dataset.s = String(speakerId);
      div.dataset.id = id;
      if (text) {
        div.textContent = text;
      } else {
        div.innerHTML = '<br>';
      }
      return div;
    }, []);

    const readBlocksFromDom = useCallback((): NotebookBlock[] => {
      const ed = edRef.current;
      if (!ed) return [];
      return [...ed.children].map((el) => {
        const htmlEl = el as HTMLElement;
        return {
          id: htmlEl.dataset.id || createBlockId(),
          speakerId: Number(htmlEl.dataset.s) || currentSpeakerRef.current,
          text: htmlEl.innerText.replace(/\n$/, ''),
        };
      });
    }, []);

    const placeCaret = useCallback((el: Element, atEnd = true) => {
      const r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(!atEnd);
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(r);
      }
    }, []);

    const getCurrentBlock = useCallback((): HTMLElement | null => {
      const ed = edRef.current;
      if (!ed) return null;
      const sel = window.getSelection();
      const node: Node | null =
        sel && sel.rangeCount > 0 && ed.contains(sel.anchorNode) ? sel.anchorNode : null;
      if (node) {
        const elem = node.nodeType === 1 ? (node as Element) : node.parentElement;
        const found = elem?.closest('.dk-block') as HTMLElement | null;
        if (found) return found;
      }
      return ed.lastElementChild as HTMLElement | null;
    }, []);

    const normalizeDomChildren = useCallback(() => {
      const ed = edRef.current;
      if (!ed) return;
      if (!ed.firstChild) {
        ed.appendChild(makeDomBlock(currentSpeakerRef.current));
        return;
      }
      [...ed.childNodes].forEach((node) => {
        if (
          node.nodeType === 3 ||
          !(node as HTMLElement).classList?.contains('dk-block')
        ) {
          const wrap = makeDomBlock(currentSpeakerRef.current);
          wrap.innerHTML = '';
          node.parentNode?.replaceChild(wrap, node);
          wrap.appendChild(node);
        } else {
          const el = node as HTMLElement;
          if (!el.dataset.id) el.dataset.id = createBlockId();
          if (!el.dataset.s) el.dataset.s = String(currentSpeakerRef.current);
        }
      });
    }, [makeDomBlock]);

    useEffect(() => {
      if (initializedRef.current) return;
      const ed = edRef.current;
      if (!ed) return;
      initializedRef.current = true;
      ed.innerHTML = '';
      const blocksToRender =
        initialBlocks.length > 0
          ? initialBlocks
          : [{ id: createBlockId(), speakerId: currentSpeakerId, text: '' }];
      blocksToRender.forEach((b) => {
        const validSpeaker = speakers.some((s) => s.id === b.speakerId)
          ? b.speakerId
          : speakers[0]?.id || 1;
        ed.appendChild(makeDomBlock(validSpeaker, b.text, b.id));
      });
    }, [initialBlocks, speakers, currentSpeakerId, makeDomBlock]);

    // Update dynamic CSS for speaker labels & colors
    const speakerCss = speakers
      .map(
        (s) => `
      .dk-block[data-s="${s.id}"] { --sp-c: ${s.color}; --sp-n: "${s.name.replace(/"/g, '\\"')}"; }
      .dk-block[data-s="${s.id}"] + .dk-block[data-s="${s.id}"]::before { display: none; }
      #dk-editor[data-cur="${s.id}"] { caret-color: color-mix(in srgb, ${s.color}, #fff var(--dk-lt)); }
    `
      )
      .join('\n');

    useImperativeHandle(
      ref,
      () => ({
        focusEditor: () => {
          const ed = edRef.current;
          if (!ed) return;
          ed.focus({ preventScroll: true });
          if (savedRangeRef.current) {
            const sel = window.getSelection();
            if (sel) {
              sel.removeAllRanges();
              sel.addRange(savedRangeRef.current);
            }
          } else if (ed.lastElementChild) {
            placeCaret(ed.lastElementChild, true);
          }
          onFocusChange(true);
        },
        blurEditor: () => {
          edRef.current?.blur();
        },
        isFocused: () => document.activeElement === edRef.current,
        spaceIsAudio: () => {
          const ed = edRef.current;
          const sel = window.getSelection();
          if (!ed || !sel || !sel.rangeCount || !ed.contains(sel.anchorNode)) return true;
          if (!sel.isCollapsed) return false;
          let n: Node | null = sel.anchorNode;
          let o = sel.anchorOffset;
          if (n && n.nodeType === 1) {
            n = o > 0 ? n.childNodes[o - 1] : null;
            o = n ? (n.textContent || '').length : 0;
          }
          return !(n && n.nodeType === 3 && o > 0) || /\s/.test((n.textContent || '')[o - 1]);
        },
        switchToSpeaker: (id: number) => {
          const ed = edRef.current;
          if (!ed) return;
          const sel = window.getSelection();
          const had = Boolean(sel && sel.rangeCount > 0 && ed.contains(sel.anchorNode));
          ed.focus({ preventScroll: true });
          const block = getCurrentBlock();
          if (!block) return;
          if (!had) placeCaret(block, true);

          if (!(block.textContent || '').trim()) {
            block.dataset.s = String(id);
            placeCaret(block, false);
          } else if (Number(block.dataset.s) !== id) {
            const next = makeDomBlock(id);
            block.after(next);
            placeCaret(next, false);
            next.scrollIntoView({ block: 'center', behavior: 'smooth' });
          }
          onBlocksChange(readBlocksFromDom());
        },
        insertTextAtCaret: (text: string) => {
          const ed = edRef.current;
          if (!ed) return;
          ed.focus({ preventScroll: true });
          document.execCommand('insertText', false, text);
          normalizeDomChildren();
          onBlocksChange(readBlocksFromDom());
        },
        replaceAllBlocks: (blocks: NotebookBlock[]) => {
          const ed = edRef.current;
          if (!ed) return;
          const wasFocused = document.activeElement === ed;
          const activeBlock = getCurrentBlock();
          const activeBlockIdx = activeBlock ? [...ed.children].indexOf(activeBlock) : -1;

          ed.innerHTML = '';
          const list =
            blocks.length > 0
              ? blocks
              : [{ id: createBlockId(), speakerId: currentSpeakerRef.current, text: '' }];
          list.forEach((b) => ed.appendChild(makeDomBlock(b.speakerId, b.text, b.id)));

          if (wasFocused) {
            const targetIdx =
              activeBlockIdx >= 0 && activeBlockIdx < ed.children.length
                ? activeBlockIdx
                : ed.children.length - 1;
            const targetEl = ed.children[targetIdx];
            if (targetEl) placeCaret(targetEl, true);
          }

          onBlocksChange(readBlocksFromDom());
        },
        reassignSpeaker: (fromId: number, toId: number) => {
          const ed = edRef.current;
          if (ed) {
            ed.querySelectorAll(`.dk-block[data-s="${fromId}"]`).forEach((el) => {
              (el as HTMLElement).dataset.s = String(toId);
            });
          }
          const updated = readBlocksFromDom();
          onBlocksChange(updated);
          return updated;
        },
      }),
      [
        getCurrentBlock,
        makeDomBlock,
        normalizeDomChildren,
        onBlocksChange,
        onFocusChange,
        placeCaret,
        readBlocksFromDom,
      ]
    );

    // Track active block speaker when moving caret
    useEffect(() => {
      const handleSelChange = () => {
        const ed = edRef.current;
        const sel = window.getSelection();
        if (!ed || !sel || !sel.rangeCount || !ed.contains(sel.anchorNode)) return;
        const block = getCurrentBlock();
        if (block) {
          const spId = Number(block.dataset.s);
          if (
            spId !== currentSpeakerRef.current &&
            speakersRef.current.some((s) => s.id === spId)
          ) {
            onActiveSpeakerDetected(spId);
          }
        }
      };
      document.addEventListener('selectionchange', handleSelChange);
      return () => document.removeEventListener('selectionchange', handleSelChange);
    }, [getCurrentBlock, onActiveSpeakerDetected]);

    // Compute underlines & persistent above-the-word correction chips without mutating contentEditable DOM
    const computeOverlays = useCallback(() => {
      const ed = edRef.current;
      const paper = paperRef.current;
      if (!ed || !paper || issues.length === 0) {
        setUnderlineBoxes([]);
        setInlineChips([]);
        return;
      }

      const paperRect = paper.getBoundingClientRect();
      const boxes: UnderlineBox[] = [];
      const rawChips: InlineChip[] = [];

      const findRange = (blockEl: HTMLElement, startIdx: number, endIdx: number): Range | null => {
        const walker = document.createTreeWalker(blockEl, NodeFilter.SHOW_TEXT);
        let offset = 0;
        let startNode: Node | null = null;
        let startOffset = 0;
        let endNode: Node | null = null;
        let endOffset = 0;

        let currentNode = walker.nextNode();
        while (currentNode) {
          const len = (currentNode.textContent || '').length;
          if (!startNode && offset + len >= startIdx) {
            startNode = currentNode;
            startOffset = Math.max(0, startIdx - offset);
          }
          if (startNode && offset + len >= endIdx) {
            endNode = currentNode;
            endOffset = Math.max(0, endIdx - offset);
            break;
          }
          offset += len;
          currentNode = walker.nextNode();
        }
        if (!startNode || !endNode) return null;
        const r = document.createRange();
        r.setStart(startNode, startOffset);
        r.setEnd(endNode, endOffset);
        return r;
      };

      for (const iss of issues) {
        const blockEl = ed.children[iss.blockIndex] as HTMLElement | undefined;
        if (!blockEl) continue;

        try {
          if (iss.kind === 'missing') {
            const insertBefore = iss.charStart === iss.charEnd;
            const lookupStart = iss.charStart;
            const lookupEnd = insertBefore
              ? Math.min((blockEl.textContent || '').length, iss.charStart + 1)
              : iss.charEnd;
            const range = findRange(blockEl, lookupStart, Math.max(lookupStart, lookupEnd));
            if (!range) continue;
            const rects = range.getClientRects();
            if (rects.length === 0) continue;

            const anchorRect = insertBefore ? rects[0] : rects[rects.length - 1];
            const x = insertBefore
              ? anchorRect.left - paperRect.left
              : anchorRect.left + anchorRect.width - paperRect.left;
            const top = anchorRect.top - paperRect.top;

            boxes.push({
              id: `${iss.id}-caret`,
              severity: iss.severity,
              kind: 'caret',
              left: x,
              top: top + 3,
              width: 2,
              height: Math.max(12, anchorRect.height - 6),
            });

            if (iss.expectedWord) {
              rawChips.push({
                id: iss.id,
                issue: iss,
                label: `+ ${iss.expectedWord}`,
                left: Math.max(8, x - 4),
                top: Math.max(4, top - 17),
              });
            }
            continue;
          }

          const range = findRange(blockEl, iss.charStart, iss.charEnd);
          if (!range) continue;
          const rects = range.getClientRects();
          let firstRect: DOMRect | null = null;

          for (let rIdx = 0; rIdx < rects.length; rIdx++) {
            const rect = rects[rIdx];
            if (rect.width < 2 || rect.height < 2) continue;
            if (!firstRect) firstRect = rect;
            boxes.push({
              id: `${iss.id}-${rIdx}`,
              severity: iss.severity,
              kind: 'underline',
              left: rect.left - paperRect.left,
              top: rect.top - paperRect.top,
              width: rect.width,
              height: rect.height,
            });
          }

          if (firstRect) {
            const label =
              iss.kind === 'substitution' && iss.expectedWord
                ? iss.expectedWord
                : '×';
            rawChips.push({
              id: iss.id,
              issue: iss,
              label,
              left: Math.max(8, firstRect.left - paperRect.left),
              top: Math.max(4, firstRect.top - paperRect.top - 17),
            });
          }
        } catch {
          // Ignore stale range during rapid edits
        }
      }

      // Resolve horizontal collisions on the same visual line so chips never overlap
      rawChips.sort((a, b) => {
        if (Math.abs(a.top - b.top) > 12) return a.top - b.top;
        return a.left - b.left;
      });

      const maxWidth = paperRect.width || 720;
      let prevTop = -999;
      let prevRight = -999;

      const laidOutChips = rawChips.map((chip) => {
        const estWidth = Math.max(24, chip.label.length * 7.1 + 14);
        let nextLeft = chip.left;
        if (Math.abs(chip.top - prevTop) <= 12 && nextLeft < prevRight + 4) {
          nextLeft = prevRight + 4;
        }
        nextLeft = Math.min(nextLeft, Math.max(8, maxWidth - estWidth - 10));
        prevTop = chip.top;
        prevRight = nextLeft + estWidth;
        return { ...chip, left: nextLeft };
      });

      setUnderlineBoxes(boxes);
      setInlineChips(laidOutChips);
    }, [issues]);

    useLayoutEffect(() => {
      computeOverlays();
    }, [computeOverlays, fontSize]);

    useEffect(() => {
      const onResize = () => computeOverlays();
      window.addEventListener('resize', onResize);
      return () => window.removeEventListener('resize', onResize);
    }, [computeOverlays]);

    const inputSyncTimerRef = useRef<number | null>(null);

    const flushBlocksNow = useCallback(() => {
      if (inputSyncTimerRef.current) {
        window.clearTimeout(inputSyncTimerRef.current);
        inputSyncTimerRef.current = null;
      }
      onBlocksChange(readBlocksFromDom());
    }, [onBlocksChange, readBlocksFromDom]);

    useEffect(() => {
      return () => {
        if (inputSyncTimerRef.current) {
          window.clearTimeout(inputSyncTimerRef.current);
        }
      };
    }, []);

    return (
      <div className="space-y-3">
        <style>{speakerCss}</style>
        <style>{`
          .dk-block {
            padding: 3px 0;
            margin: 0;
            white-space: pre-wrap;
            overflow-wrap: anywhere;
            min-height: 2.1em;
            color: color-mix(in srgb, var(--sp-c, #334155), #fff var(--dk-lt));
          }
          .dk-block::before {
            content: var(--sp-n, "");
            display: block;
            margin-top: 16px;
            margin-bottom: 4px;
            margin-right: 10px;
            font-family: var(--font-display);
            font-size: 12px;
            font-weight: 700;
            letter-spacing: 0.01em;
            color: color-mix(in srgb, var(--sp-c, #334155), #fff var(--dk-lt));
            opacity: 0.88;
            user-select: none;
            pointer-events: none;
          }
          .dk-block:first-child::before {
            margin-top: 0;
          }
        `}</style>

        {/* Notebook Paper */}
        <article
          ref={paperRef}
          className="dk-paper relative rounded-[28px] px-6 pb-7 pt-9 sm:px-8 sm:pt-10"
        >
          {/* Background wavy underlines & missing-word insertion ticks */}
          <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[28px]">
            {underlineBoxes.map((box) => {
              if (box.kind === 'caret') {
                return (
                  <div
                    key={box.id}
                    className="absolute"
                    style={{
                      left: `${box.left}px`,
                      top: `${box.top}px`,
                      width: '2px',
                      height: `${box.height}px`,
                      backgroundColor: 'rgba(16, 185, 129, 0.78)',
                    }}
                  />
                );
              }
              const isSerious = box.severity === 'serious';
              return (
                <div
                  key={box.id}
                  className="absolute"
                  style={{
                    left: `${box.left}px`,
                    top: `${box.top}px`,
                    width: `${box.width}px`,
                    height: `${box.height}px`,
                    borderBottom: isSerious
                      ? '2px wavy rgba(220, 38, 38, 0.82)'
                      : '2px dotted rgba(217, 119, 6, 0.75)',
                    backgroundColor: isSerious
                      ? 'rgba(220, 38, 38, 0.05)'
                      : 'rgba(217, 119, 6, 0.04)',
                  }}
                />
              );
            })}
          </div>

          {/* Foreground persistent correction chips directly above wrong/missing words */}
          <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-[28px]">
            {inlineChips.map((chip) => {
              const isExtra = chip.issue.kind === 'extra';
              return (
                <button
                  key={chip.id}
                  type="button"
                  title={
                    isExtra
                      ? `Audioda yo‘q: “${chip.issue.userWord}” (bosib olib tashlash)`
                      : `Bosib to‘g‘rilash: “${chip.label}”`
                  }
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onApplyFix(chip.issue)}
                  style={{
                    left: `${chip.left}px`,
                    top: `${chip.top}px`,
                  }}
                  className={`pointer-events-auto absolute inline-flex h-[16px] cursor-pointer items-center rounded px-1.5 font-sans text-[11px] font-bold leading-none shadow-xs transition-transform hover:scale-105 ${
                    isExtra
                      ? 'border border-rose-400/50 bg-rose-100/95 text-rose-800 hover:bg-rose-200 dark:border-rose-500/45 dark:bg-rose-950/95 dark:text-rose-200'
                      : 'border border-emerald-500/45 bg-emerald-100/95 text-emerald-900 hover:bg-emerald-200 dark:border-emerald-400/45 dark:bg-emerald-950/95 dark:text-emerald-200'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <div
            id="dk-editor"
            ref={edRef}
            data-cur={currentSpeakerId}
            contentEditable
            suppressContentEditableWarning
            spellCheck={false}
            role="textbox"
            aria-multiline="true"
            aria-label="Inglizcha diktant daftari"
            style={{ fontSize: `${fontSize}px`, lineHeight: 2.2 }}
            className="relative z-10 min-h-[50vh] outline-none"
            onFocus={() => onFocusChange(true)}
            onBlur={() => {
              const ed = edRef.current;
              const sel = window.getSelection();
              if (ed && sel && sel.rangeCount > 0 && ed.contains(sel.anchorNode)) {
                savedRangeRef.current = sel.getRangeAt(0).cloneRange();
              }
              flushBlocksNow();
              setTimeout(() => onFocusChange(false), 0);
            }}
            onBeforeInput={(e) => {
              const native = e.nativeEvent as InputEvent;
              if (native.inputType?.startsWith('format')) {
                e.preventDefault();
              }
            }}
            onPaste={(e) => {
              e.preventDefault();
              const plain = e.clipboardData.getData('text/plain');
              document.execCommand('insertText', false, plain);
              normalizeDomChildren();
              flushBlocksNow();
            }}
            onInput={() => {
              normalizeDomChildren();
              if (inputSyncTimerRef.current) {
                window.clearTimeout(inputSyncTimerRef.current);
              }
              inputSyncTimerRef.current = window.setTimeout(() => {
                onBlocksChange(readBlocksFromDom());
              }, 240);
            }}
            onClick={() => {
              if (!hasAudio) return;
              const sel = window.getSelection();
              const node = sel?.anchorNode;
              if (!sel || !sel.isCollapsed || !node || node.nodeType !== 3) return;
              const text = node.textContent || '';
              const re = /\[(\d+):(\d\d)\]/g;
              const offset = sel.anchorOffset;
              let m: RegExpExecArray | null;
              while ((m = re.exec(text)) !== null) {
                if (offset > m.index && offset < m.index + m[0].length) {
                  const sec = Number(m[1]) * 60 + Number(m[2]);
                  onClickTimestamp(sec);
                  return;
                }
              }
            }}
          />

          <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              {issues.length > 0
                ? 'So‘z ustidagi yashil variantni bossangiz darhol tuzatiladi'
                : 'Audio eshitish: Space · Vaqt belgisi: Alt+T'}
            </span>
            <span className="font-mono-tabular">{wordCount} so‘z</span>
          </div>
        </article>
      </div>
    );
  }
);

NotebookEditor.displayName = 'NotebookEditor';
