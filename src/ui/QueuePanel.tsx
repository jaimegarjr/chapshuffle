import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { SessionAction, SessionSnapshot } from '../playback/SessionController';

const PANEL_ID = 'chapshuffle-queue';

export interface QueuePanelProps {
  session: SessionSnapshot;
  onAction: (action: SessionAction) => void;
}

function secondsToTimestamp(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function GripIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="lucide lucide-grip-vertical"
    >
      <circle cx="9" cy="12" r="1" />
      <circle cx="9" cy="5" r="1" />
      <circle cx="9" cy="19" r="1" />
      <circle cx="15" cy="12" r="1" />
      <circle cx="15" cy="5" r="1" />
      <circle cx="15" cy="19" r="1" />
    </svg>
  );
}

function ListXIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="lucide lucide-list-x"
    >
      <path d="M11 12H3" />
      <path d="M16 6H3" />
      <path d="M16 18H3" />
      <path d="m19 10-4 4" />
      <path d="m15 10 4 4" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="lucide lucide-x"
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="lucide lucide-search"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

function BanIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="lucide lucide-ban"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="m4.9 4.9 14.2 14.2" />
    </svg>
  );
}

function LoopIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="lucide lucide-repeat-2"
    >
      <path d="m17 2 4 4-4 4" />
      <path d="M3 11V9a4 4 0 0 1 4-4h14" />
      <path d="m7 22-4-4 4-4" />
      <path d="M21 13v2a4 4 0 0 1-4 4H3" />
    </svg>
  );
}

function ShuffleIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="lucide lucide-shuffle"
    >
      <path d="m18 14 4 4-4 4" />
      <path d="m18 2 4 4-4 4" />
      <path d="M2 18h1.4c1.3 0 2.5-.6 3.2-1.7l6.8-10.6C14.1 4.6 15.3 4 16.6 4H22" />
      <path d="M2 6h1.9c1.1 0 2.1.4 2.8 1.2" />
      <path d="M12.9 15.8c.7 1.3 2 2.2 3.5 2.2H22" />
    </svg>
  );
}

function SkipBackIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="lucide lucide-skip-back"
    >
      <polygon points="19 20 9 12 19 4 19 20" />
      <line x1="5" x2="5" y1="19" y2="5" />
    </svg>
  );
}

function SkipForwardIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="lucide lucide-skip-forward"
    >
      <polygon points="5 4 15 12 5 20 5 4" />
      <line x1="19" x2="19" y1="5" y2="19" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="lucide lucide-check"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function QueuePanel({
  session: { queue, allChapters, currentIndex, progress, loopMode, excludedSeconds },
  onAction,
}: QueuePanelProps) {
  const [isEditingExclusions, setIsEditingExclusions] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const [draftExcludedSeconds, setDraftExcludedSeconds] = useState<Set<number>>(
    () => new Set(excludedSeconds)
  );
  const atStart = currentIndex === 0;
  const atEnd = currentIndex >= queue.length - 1;
  const hasDraftExclusions = draftExcludedSeconds.size > 0;
  const draftIncludedCount = allChapters.filter(
    (chapter) => !draftExcludedSeconds.has(chapter.startSeconds)
  ).length;
  const baseChapters = isEditingExclusions ? allChapters : queue;
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isFiltering = normalizedQuery.length > 0;
  // Carry each chapter's index in the unfiltered list. Seek, reorder and the
  // active-row highlight are all positional, so a filtered row must still act
  // on where it really sits in the queue rather than on its filtered position.
  const visibleRows = baseChapters
    .map((chapter, index) => ({ chapter, index }))
    .filter(({ chapter }) => !isFiltering || chapter.title.toLowerCase().includes(normalizedQuery));
  const closeSearch = () => {
    setIsSearchOpen(false);
    setSearchQuery('');
  };
  const openExclusionEditor = () => {
    setDraftExcludedSeconds(new Set(excludedSeconds));
    setIsEditingExclusions(true);
  };
  const toggleDraftExclusion = (startSeconds: number) => {
    setDraftExcludedSeconds((current) => {
      const next = new Set(current);
      if (next.has(startSeconds)) {
        next.delete(startSeconds);
        return next;
      }
      const includedCount = allChapters.filter((chapter) => !next.has(chapter.startSeconds)).length;
      if (includedCount <= 1) return current;
      next.add(startSeconds);
      return next;
    });
  };
  // The field is mounted only while search is open, so focus it on reveal
  // rather than making the user click the box they just asked for.
  useEffect(() => {
    if (isSearchOpen) searchRef.current?.focus();
  }, [isSearchOpen]);
  const applyDraftExclusions = () => {
    onAction({
      type: 'apply-exclusions',
      excludedSeconds: new Set(draftExcludedSeconds),
    });
    setIsEditingExclusions(false);
    // The chapters just excluded are usually the ones being searched for, so
    // keeping the term would drop the user back into an empty queue view.
    closeSearch();
  };

  return (
    <div id={PANEL_ID} data-mode={isEditingExclusions ? 'exclusions' : 'queue'}>
      <div id="chapshuffle-queue-header" data-searching={isSearchOpen ? 'true' : 'false'}>
        {isSearchOpen ? (
          <>
            <span class="chapshuffle-search-icon" aria-hidden="true">
              <SearchIcon />
            </span>
            <input
              id="chapshuffle-search-input"
              ref={searchRef}
              type="text"
              value={searchQuery}
              placeholder="Search chapters"
              aria-label="Search chapters"
              spellcheck={false}
              autocomplete="off"
              onClick={(e: MouseEvent) => e.stopPropagation()}
              onInput={(e: Event) => setSearchQuery((e.currentTarget as HTMLInputElement).value)}
              // YouTube listens for bare keys on document (space toggles
              // playback, digits seek). Keep every keystroke inside the panel.
              onKeyDown={(e: KeyboardEvent) => {
                e.stopPropagation();
                if (e.key === 'Escape') closeSearch();
              }}
              onKeyUp={(e: KeyboardEvent) => e.stopPropagation()}
              onKeyPress={(e: KeyboardEvent) => e.stopPropagation()}
            />
            {isFiltering && (
              <span id="chapshuffle-search-status" role="status">
                {visibleRows.length}/{baseChapters.length}
              </span>
            )}
            <button
              id="chapshuffle-search-close"
              class="chapshuffle-nav-btn"
              title="Close search"
              aria-label="Close search"
              onClick={(e: MouseEvent) => {
                e.stopPropagation();
                closeSearch();
              }}
            >
              <XIcon />
            </button>
          </>
        ) : (
          <>
            <span id="chapshuffle-queue-title">
              {isEditingExclusions ? 'Edit Exclusions' : 'Shuffle Queue'}
            </span>
            <button
              id="chapshuffle-search-open"
              class="chapshuffle-nav-btn"
              title="Search chapters"
              aria-label="Search chapters"
              aria-expanded={false}
              onClick={(e: MouseEvent) => {
                e.stopPropagation();
                setIsSearchOpen(true);
              }}
            >
              <SearchIcon />
            </button>
          </>
        )}
      </div>
      <div id="chapshuffle-list">
        {isFiltering && visibleRows.length === 0 && (
          <div id="chapshuffle-search-empty">No chapters match "{searchQuery.trim()}"</div>
        )}
        {visibleRows.map(({ chapter, index: i }) => {
          const isExcluded = isEditingExclusions
            ? draftExcludedSeconds.has(chapter.startSeconds)
            : excludedSeconds.has(chapter.startSeconds);
          const isPlayableRow = !isEditingExclusions;
          // Reordering a filtered list would move a chapter past rows the
          // captain cannot see, so dragging is off while a search is active.
          const isDraggableRow = isPlayableRow && !isFiltering;
          const wouldExcludeLastIncluded =
            isEditingExclusions && !isExcluded && draftIncludedCount <= 1;
          return (
            <div
              key={chapter.startSeconds}
              data-index={String(i)}
              draggable={isDraggableRow}
              aria-pressed={isEditingExclusions ? isExcluded : undefined}
              aria-disabled={wouldExcludeLastIncluded ? true : undefined}
              class={`chapshuffle-item${isPlayableRow && i === currentIndex ? ' chapshuffle-active' : ''}${isExcluded ? ' chapshuffle-excluded' : ''}${isEditingExclusions ? ' chapshuffle-exclusion-row' : ''}${wouldExcludeLastIncluded ? ' chapshuffle-exclusion-locked' : ''}${isPlayableRow && !isDraggableRow ? ' chapshuffle-nodrag' : ''}`}
              onClick={(e: MouseEvent) => {
                e.stopPropagation();
                if (isEditingExclusions) {
                  if (!wouldExcludeLastIncluded) toggleDraftExclusion(chapter.startSeconds);
                } else {
                  onAction({ type: 'seek', index: i });
                }
              }}
              onDragStart={(e: DragEvent) => {
                if (!isDraggableRow) return;
                e.stopPropagation();
                e.dataTransfer?.setData('text/plain', String(i));
                if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(e: DragEvent) => {
                if (!isDraggableRow) return;
                e.preventDefault();
                e.stopPropagation();
                if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
              }}
              onDrop={(e: DragEvent) => {
                if (!isDraggableRow) return;
                e.preventDefault();
                e.stopPropagation();
                const fromIndex = Number(e.dataTransfer?.getData('text/plain'));
                if (!Number.isInteger(fromIndex)) return;
                onAction({ type: 'reorder', fromIndex, toIndex: i });
              }}
            >
              {isPlayableRow ? (
                <span
                  class="chapshuffle-drag-handle"
                  title={isDraggableRow ? 'Drag to reorder' : 'Clear the search to reorder'}
                  aria-hidden="true"
                >
                  <GripIcon />
                </span>
              ) : (
                <span class="chapshuffle-exclusion-mark" aria-hidden="true">
                  {isExcluded ? <BanIcon /> : <CheckIcon />}
                </span>
              )}
              <span class="chapshuffle-title">{chapter.title}</span>
              <span class="chapshuffle-time">{secondsToTimestamp(chapter.startSeconds)}</span>
              {isEditingExclusions && (
                <span class="chapshuffle-exclusion-state">
                  {isExcluded ? 'Excluded' : 'Included'}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {!isEditingExclusions && (
        <div id="chapshuffle-progress-track">
          <div id="chapshuffle-progress" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}
      <div id="chapshuffle-queue-footer">
        {isEditingExclusions ? (
          <>
            <button
              id="chapshuffle-exclusion-done"
              class="chapshuffle-footer-btn chapshuffle-primary"
              onClick={(e: MouseEvent) => {
                e.stopPropagation();
                applyDraftExclusions();
              }}
            >
              <CheckIcon />
              <span>Done</span>
            </button>
            <button
              id="chapshuffle-clear-exclusions"
              class="chapshuffle-footer-btn"
              disabled={!hasDraftExclusions}
              title="Clear all exclusions"
              onClick={(e: MouseEvent) => {
                e.stopPropagation();
                setDraftExcludedSeconds(new Set());
              }}
            >
              <XIcon />
              <span>Clear</span>
            </button>
          </>
        ) : (
          <>
            <button
              id="chapshuffle-loop"
              class="chapshuffle-footer-btn"
              aria-pressed={loopMode}
              title={loopMode ? 'Loop: on - click to disable' : 'Loop: off - click to enable'}
              onClick={(e: MouseEvent) => {
                e.stopPropagation();
                onAction({ type: 'toggle-loop' });
              }}
            >
              <LoopIcon />
            </button>
            <button
              class="chapshuffle-nav-btn"
              disabled={atStart}
              title="Previous chapter"
              onClick={(e: MouseEvent) => {
                e.stopPropagation();
                onAction({ type: 'previous' });
              }}
            >
              <SkipBackIcon />
            </button>
            <button
              id="chapshuffle-reshuffle"
              class="chapshuffle-footer-btn chapshuffle-primary"
              onClick={(e: MouseEvent) => {
                e.stopPropagation();
                onAction({ type: 'reshuffle' });
              }}
            >
              <ShuffleIcon />
              <span>Reshuffle</span>
            </button>
            <button
              class="chapshuffle-nav-btn"
              disabled={atEnd}
              title="Next chapter"
              onClick={(e: MouseEvent) => {
                e.stopPropagation();
                onAction({ type: 'next' });
              }}
            >
              <SkipForwardIcon />
            </button>
            <button
              id="chapshuffle-edit-exclusions"
              class="chapshuffle-footer-btn"
              title="Edit exclusions"
              onClick={(e: MouseEvent) => {
                e.stopPropagation();
                openExclusionEditor();
              }}
            >
              <ListXIcon />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function renderQueuePanel(container: Element, props: QueuePanelProps): void {
  render(<QueuePanel {...props} />, container);
}

export function unmountQueuePanel(container: Element): void {
  render(null, container);
}
